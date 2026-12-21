// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20Burn {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

interface IERC721Receiver {
    function onERC721Received(
        address operator,
        address from,
        uint256 tokenId,
        bytes calldata data
    ) external returns (bytes4);
}

/// @title AQI Name Service
/// @notice ERC-721 registry for transferable `.aqi` names on PulseChain.
contract AQINameService {
    string public constant symbol = "AQINS";

    address public constant AQI_TOKEN = 0x4F9c985a762875f0A12C11eBA850b2945aEFD964;
    address public constant BURN_ADDRESS = 0x000000000000000000000000000000000000dEaD;
    uint256 public constant BURN_PER_YEAR = 200_000 * 1e18;
    uint256 public constant THREE_CHAR_BURN_PER_YEAR = 1_000_000 * 1e18;
    uint256 public constant MIN_YEARS = 1;
    uint256 public constant MAX_YEARS = 5;
    uint256 public constant YEAR = 365 days;
    uint256 public constant GRACE_PERIOD = 28 days;
    uint256 public constant MIN_NAME_LENGTH = 3;
    uint256 public constant MAX_NAME_LENGTH = 32;
    bytes32 public constant AQI_NODE = keccak256(abi.encodePacked(bytes32(0), keccak256("aqi")));

    uint256 public totalAQIBurned;
    uint256 public totalRegistered;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    mapping(uint256 => string) private _tokenName;
    mapping(bytes32 => uint256) private _nameToken;
    mapping(uint256 => uint256) private _expiresAt;
    mapping(uint256 => address) private _targets;
    mapping(uint256 => mapping(bytes32 => string)) private _texts;
    mapping(address => string) private _primaryName;
    mapping(address => uint256[]) private _ownedTokens;
    mapping(uint256 => uint256) private _ownedIndex;
    mapping(bytes32 => uint256) private _nodeToken;
    mapping(bytes32 => address) private _reverseNodeOwner;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    event NameRegistered(string name, address indexed owner, uint256 expiresAt, uint256 burned);
    event NameRenewed(string name, address indexed owner, uint256 expiresAt, uint256 burned);
    event NameReclaimed(string name, address indexed previousOwner, address indexed newOwner);
    event TargetChanged(string name, address indexed target);
    event PrimaryNameChanged(address indexed user, string name);
    event TextChanged(string name, string key, string value);

    function name() external pure returns (string memory) {
        return "AQINameService";
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x01ffc9a7 ||
            interfaceId == 0x80ac58cd ||
            interfaceId == 0x5b5e139f ||
            interfaceId == 0x3b3b57de ||
            interfaceId == 0x59d1d43c ||
            interfaceId == 0x691f3431;
    }

    function balanceOf(address owner) external view returns (uint256) {
        require(owner != address(0), "zero owner");
        return _balances[owner];
    }

    function ownerOf(uint256 tokenId) public view returns (address) {
        address owner = _owners[tokenId];
        require(owner != address(0), "missing token");
        return owner;
    }

    function getApproved(uint256 tokenId) external view returns (address) {
        require(_owners[tokenId] != address(0), "missing token");
        return _tokenApprovals[tokenId];
    }

    function isApprovedForAll(address owner, address operator) external view returns (bool) {
        return _operatorApprovals[owner][operator];
    }

    function approve(address to, uint256 tokenId) external {
        address owner = ownerOf(tokenId);
        require(msg.sender == owner || _operatorApprovals[owner][msg.sender], "not authorized");
        _tokenApprovals[tokenId] = to;
        emit Approval(owner, to, tokenId);
    }

    function setApprovalForAll(address operator, bool approved) external {
        require(operator != msg.sender, "self approval");
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function transferFrom(address from, address to, uint256 tokenId) public {
        require(_isApprovedOrOwner(msg.sender, tokenId), "not authorized");
        _transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        safeTransferFrom(from, to, tokenId, "");
    }

    function safeTransferFrom(
        address from,
        address to,
        uint256 tokenId,
        bytes memory data
    ) public {
        require(_isApprovedOrOwner(msg.sender, tokenId), "not authorized");
        _transfer(from, to, tokenId);
        _checkReceiver(from, to, tokenId, data);
    }

    function tokenOfOwnerByIndex(address owner, uint256 index) external view returns (uint256) {
        require(index < _ownedTokens[owner].length, "index");
        return _ownedTokens[owner][index];
    }

    function namesOf(address owner) external view returns (string[] memory names) {
        uint256[] storage ids = _ownedTokens[owner];
        names = new string[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            names[i] = _tokenName[ids[i]];
        }
    }

    function tokenIdOf(string calldata rawName) external pure returns (uint256) {
        string memory n = _normalize(rawName);
        return uint256(keccak256(bytes(n)));
    }

    function nameOf(uint256 tokenId) external view returns (string memory) {
        require(_owners[tokenId] != address(0), "missing token");
        return _tokenName[tokenId];
    }

    /// @notice Burn price for a name and term. 3-character pricing lives only here.
    function burnCost(string calldata rawName, uint256 years_) public pure returns (uint256) {
        require(years_ >= MIN_YEARS && years_ <= MAX_YEARS, "years");
        string memory n = _normalize(rawName);
        uint256 perYear = BURN_PER_YEAR;
        if (bytes(n).length == 3) {
            perYear = THREE_CHAR_BURN_PER_YEAR;
        }
        return perYear * years_;
    }

    function register(string calldata rawName, uint256 years_) external {
        require(years_ >= MIN_YEARS && years_ <= MAX_YEARS, "years");
        string memory n = _normalize(rawName);
        bytes32 key = keccak256(bytes(n));
        uint256 tokenId = uint256(key);
        uint256 expiry = _expiresAt[tokenId];
        bool minted = _owners[tokenId] != address(0);

        // Lowercase-normalized names share one token ID, so an active or grace-period
        // registration cannot be duplicated under another spelling.
        if (minted) {
            require(block.timestamp > expiry + GRACE_PERIOD, "taken");
        }

        uint256 cost = burnCost(rawName, years_);
        _burnAQI(cost);

        uint256 newExpiry = block.timestamp + (years_ * YEAR);

        if (minted) {
            address previous = _owners[tokenId];
            _clearRecords(n, tokenId, previous);
            emit NameReclaimed(n, previous, msg.sender);
            _transfer(previous, msg.sender, tokenId);
        } else {
            _mint(msg.sender, tokenId, n);
            totalRegistered += 1;
        }

        _expiresAt[tokenId] = newExpiry;
        emit NameRegistered(n, msg.sender, newExpiry, cost);
    }

    function renew(string calldata rawName, uint256 years_) external {
        require(years_ >= MIN_YEARS && years_ <= MAX_YEARS, "years");
        string memory n = _normalize(rawName);
        uint256 tokenId = uint256(keccak256(bytes(n)));
        address owner = _owners[tokenId];
        require(owner != address(0), "unregistered");
        require(msg.sender == owner, "not owner");
        uint256 expiry = _expiresAt[tokenId];
        require(block.timestamp <= expiry + GRACE_PERIOD, "expired");

        uint256 newExpiry = expiry + (years_ * YEAR);
        require(newExpiry <= block.timestamp + (MAX_YEARS * YEAR), "cap");

        uint256 cost = burnCost(rawName, years_);
        _burnAQI(cost);
        _expiresAt[tokenId] = newExpiry;
        emit NameRenewed(n, msg.sender, newExpiry, cost);
    }

    function resolve(string calldata rawName) external view returns (address) {
        string memory n = _normalizeOrEmpty(rawName);
        if (bytes(n).length == 0) return address(0);
        uint256 tokenId = uint256(keccak256(bytes(n)));
        if (!_isLive(tokenId)) return address(0);
        address target = _targets[tokenId];
        if (target != address(0)) return target;
        return _owners[tokenId];
    }

    function reverseResolve(address user) external view returns (string memory) {
        string memory n = _primaryName[user];
        if (bytes(n).length == 0) return "";
        uint256 tokenId = uint256(keccak256(bytes(n)));
        if (!_isLive(tokenId) || _owners[tokenId] != user) return "";
        return n;
    }

    function setPrimaryName(string calldata rawName) external {
        string memory n = _normalize(rawName);
        uint256 tokenId = uint256(keccak256(bytes(n)));
        require(_isLive(tokenId), "inactive");
        require(_owners[tokenId] == msg.sender, "not owner");
        _primaryName[msg.sender] = n;
        _reverseNodeOwner[reverseNode(msg.sender)] = msg.sender;
        emit PrimaryNameChanged(msg.sender, n);
    }

    function clearPrimaryName() external {
        _clearPrimary(msg.sender);
    }

    function setTarget(string calldata rawName, address target) external {
        string memory n = _normalize(rawName);
        uint256 tokenId = uint256(keccak256(bytes(n)));
        require(_isLive(tokenId), "inactive");
        require(_owners[tokenId] == msg.sender, "not owner");
        _targets[tokenId] = target;
        emit TargetChanged(n, target);
    }

    function setText(
        string calldata rawName,
        string calldata recordKey,
        string calldata value
    ) external {
        string memory n = _normalize(rawName);
        uint256 tokenId = uint256(keccak256(bytes(n)));
        require(_isLive(tokenId), "inactive");
        require(_owners[tokenId] == msg.sender, "not owner");
        require(_allowedKey(recordKey), "key");
        _texts[tokenId][keccak256(bytes(recordKey))] = value;
        emit TextChanged(n, recordKey, value);
    }

    function getText(string calldata rawName, string calldata recordKey) external view returns (string memory) {
        string memory n = _normalizeOrEmpty(rawName);
        if (bytes(n).length == 0) return "";
        uint256 tokenId = uint256(keccak256(bytes(n)));
        if (!_isLive(tokenId)) return "";
        return _texts[tokenId][keccak256(bytes(recordKey))];
    }

    function isAvailable(string calldata rawName) external view returns (bool) {
        string memory n = _normalizeOrEmpty(rawName);
        if (bytes(n).length == 0) return false;
        uint256 tokenId = uint256(keccak256(bytes(n)));
        if (_owners[tokenId] == address(0)) return true;
        return block.timestamp > _expiresAt[tokenId] + GRACE_PERIOD;
    }

    function expiresAt(string calldata rawName) external view returns (uint256) {
        string memory n = _normalizeOrEmpty(rawName);
        if (bytes(n).length == 0) return 0;
        return _expiresAt[uint256(keccak256(bytes(n)))];
    }

    function graceEndsAt(string calldata rawName) external view returns (uint256) {
        string memory n = _normalizeOrEmpty(rawName);
        if (bytes(n).length == 0) return 0;
        uint256 expiry = _expiresAt[uint256(keccak256(bytes(n)))];
        if (expiry == 0) return 0;
        return expiry + GRACE_PERIOD;
    }

    function targetOf(string calldata rawName) external view returns (address) {
        string memory n = _normalizeOrEmpty(rawName);
        if (bytes(n).length == 0) return address(0);
        return _targets[uint256(keccak256(bytes(n)))];
    }

    function nodeOf(string calldata label) public pure returns (bytes32) {
        return _nodeForLabel(_normalize(label));
    }

    function reverseNode(address user) public pure returns (bytes32) {
        bytes32 reverseRegistrar = keccak256(abi.encodePacked(bytes32(0), keccak256("reverse")));
        bytes32 addrReverse = keccak256(abi.encodePacked(reverseRegistrar, keccak256("addr")));
        return keccak256(abi.encodePacked(addrReverse, keccak256(bytes(_toHexString(user)))));
    }

    function addr(bytes32 node) external view returns (address) {
        uint256 tokenId = _nodeToken[node];
        if (!_isLive(tokenId)) return address(0);
        address target = _targets[tokenId];
        if (target != address(0)) return target;
        return _owners[tokenId];
    }

    function text(bytes32 node, string calldata key) external view returns (string memory) {
        uint256 tokenId = _nodeToken[node];
        if (!_isLive(tokenId)) return "";
        return _texts[tokenId][keccak256(bytes(key))];
    }

    function name(bytes32 node) external view returns (string memory) {
        uint256 tokenId = _nodeToken[node];
        if (_isLive(tokenId)) {
            return string.concat(_tokenName[tokenId], ".aqi");
        }
        address user = _reverseNodeOwner[node];
        if (user == address(0)) return "";
        string memory primary = _primaryName[user];
        if (bytes(primary).length == 0) return "";
        uint256 primaryId = uint256(keccak256(bytes(primary)));
        if (!_isLive(primaryId) || _owners[primaryId] != user) return "";
        return string.concat(primary, ".aqi");
    }

    function _nodeForLabel(string memory label) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(AQI_NODE, keccak256(bytes(label))));
    }

    function _clearPrimary(address user) internal {
        delete _primaryName[user];
        delete _reverseNodeOwner[reverseNode(user)];
        emit PrimaryNameChanged(user, "");
    }

    function _toHexString(address account) internal pure returns (string memory) {
        bytes16 alphabet = "0123456789abcdef";
        bytes memory data = abi.encodePacked(account);
        bytes memory out = new bytes(40);
        for (uint256 i = 0; i < 20; i++) {
            out[i * 2] = alphabet[uint8(data[i] >> 4)];
            out[i * 2 + 1] = alphabet[uint8(data[i] & 0x0f)];
        }
        return string(out);
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        require(_owners[tokenId] != address(0), "missing token");
        string memory n = _tokenName[tokenId];
        uint256 expiry = _expiresAt[tokenId];
        string memory expiryDate = _formatDate(expiry);
        string memory svg = _svg(n, expiryDate, tokenId);
        string memory json = string.concat(
            '{"name":"',
            n,
            '.aqi","description":"Aquarian .aqi name on PulseChain. Fully on-chain artwork.","image":"data:image/svg+xml;base64,',
            _base64(bytes(svg)),
            '","attributes":[{"trait_type":"Name","value":"',
            n,
            '.aqi"},{"trait_type":"Expires","value":"',
            expiryDate,
            '"}]}'
        );
        return string.concat("data:application/json;base64,", _base64(bytes(json)));
    }

    function _mint(address to, uint256 tokenId, string memory n) internal {
        require(to != address(0), "zero recipient");
        require(_owners[tokenId] == address(0), "minted");
        _balances[to] += 1;
        _owners[tokenId] = to;
        _tokenName[tokenId] = n;
        _nameToken[keccak256(bytes(n))] = tokenId;
        _nodeToken[_nodeForLabel(n)] = tokenId;
        _addOwned(to, tokenId);
        emit Transfer(address(0), to, tokenId);
    }

    function _transfer(address from, address to, uint256 tokenId) internal {
        require(to != address(0), "zero recipient");
        require(_owners[tokenId] == from, "wrong from");
        delete _tokenApprovals[tokenId];
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[tokenId] = to;
        _removeOwned(from, tokenId);
        _addOwned(to, tokenId);

        string memory n = _tokenName[tokenId];
        if (keccak256(bytes(_primaryName[from])) == keccak256(bytes(n))) {
            _clearPrimary(from);
        }
        emit Transfer(from, to, tokenId);
    }

    function _clearRecords(string memory n, uint256 tokenId, address previous) internal {
        delete _targets[tokenId];
        delete _texts[tokenId][keccak256("x")];
        delete _texts[tokenId][keccak256("telegram")];
        delete _texts[tokenId][keccak256("avatar")];
        delete _texts[tokenId][keccak256("url")];
        if (keccak256(bytes(_primaryName[previous])) == keccak256(bytes(n))) {
            _clearPrimary(previous);
        }
    }

    function _burnAQI(uint256 cost) internal {
        (bool ok, bytes memory data) = AQI_TOKEN.call(
            abi.encodeWithSelector(IERC20Burn.transferFrom.selector, msg.sender, BURN_ADDRESS, cost)
        );
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "burn failed");
        totalAQIBurned += cost;
    }

    function _isLive(uint256 tokenId) internal view returns (bool) {
        if (_owners[tokenId] == address(0)) return false;
        return block.timestamp <= _expiresAt[tokenId] + GRACE_PERIOD;
    }

    function _isApprovedOrOwner(address spender, uint256 tokenId) internal view returns (bool) {
        address owner = ownerOf(tokenId);
        return (spender == owner ||
            _tokenApprovals[tokenId] == spender ||
            _operatorApprovals[owner][spender]);
    }

    function _checkReceiver(address from, address to, uint256 tokenId, bytes memory data) internal {
        if (to.code.length == 0) return;
        try IERC721Receiver(to).onERC721Received(msg.sender, from, tokenId, data) returns (bytes4 retval) {
            require(retval == IERC721Receiver.onERC721Received.selector, "unsafe receiver");
        } catch {
            revert("unsafe receiver");
        }
    }

    function _addOwned(address owner, uint256 tokenId) internal {
        _ownedIndex[tokenId] = _ownedTokens[owner].length;
        _ownedTokens[owner].push(tokenId);
    }

    function _removeOwned(address owner, uint256 tokenId) internal {
        uint256[] storage list = _ownedTokens[owner];
        uint256 index = _ownedIndex[tokenId];
        uint256 last = list.length - 1;
        if (index != last) {
            uint256 lastId = list[last];
            list[index] = lastId;
            _ownedIndex[lastId] = index;
        }
        list.pop();
        delete _ownedIndex[tokenId];
    }

    function _allowedKey(string calldata recordKey) internal pure returns (bool) {
        bytes32 key = keccak256(bytes(recordKey));
        return
            key == keccak256("x") ||
            key == keccak256("telegram") ||
            key == keccak256("avatar") ||
            key == keccak256("url");
    }

    function _normalize(string memory rawName) internal pure returns (string memory) {
        string memory n = _normalizeOrEmpty(rawName);
        require(bytes(n).length != 0, "invalid name");
        return n;
    }

    function _normalizeOrEmpty(string memory rawName) internal pure returns (string memory) {
        bytes memory input = bytes(rawName);
        uint256 len = input.length;
        if (len >= 4) {
            if (
                input[len - 4] == "." &&
                _lower(input[len - 3]) == "a" &&
                _lower(input[len - 2]) == "q" &&
                _lower(input[len - 1]) == "i"
            ) {
                len -= 4;
            }
        }
        if (len < MIN_NAME_LENGTH || len > MAX_NAME_LENGTH) return "";

        bytes memory out = new bytes(len);
        for (uint256 i = 0; i < len; i++) {
            bytes1 c = _lower(input[i]);
            bool ok = (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c == "-";
            if (!ok) return "";
            out[i] = c;
        }
        if (out[0] == "-" || out[len - 1] == "-") return "";
        return string(out);
    }

    function _lower(bytes1 c) internal pure returns (bytes1) {
        if (c >= "A" && c <= "Z") {
            return bytes1(uint8(c) + 32);
        }
        return c;
    }

    function _svg(
        string memory n,
        string memory expiryDate,
        uint256 tokenId
    ) internal pure returns (string memory) {
        string memory shortId = _hexSlice(tokenId);
        return
            string.concat(
                '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="600" viewBox="0 0 420 600">',
                "<defs>",
                '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
                '<stop offset="0%" stop-color="#06102a"/>',
                '<stop offset="55%" stop-color="#0a1d4d"/>',
                '<stop offset="100%" stop-color="#041526"/>',
                "</linearGradient>",
                '<linearGradient id="glow" x1="0" y1="0" x2="1" y2="0">',
                '<stop offset="0%" stop-color="#67f3ff"/>',
                '<stop offset="100%" stop-color="#7aa7ff"/>',
                "</linearGradient>",
                "</defs>",
                '<rect width="420" height="600" rx="28" fill="url(#bg)"/>',
                '<rect x="16" y="16" width="388" height="568" rx="22" fill="none" stroke="url(#glow)" stroke-width="2"/>',
                '<circle cx="210" cy="118" r="46" fill="none" stroke="#67f3ff" stroke-width="2"/>',
                '<circle cx="210" cy="118" r="28" fill="#0b2a55" stroke="#9be7ff" stroke-width="1.5"/>',
                '<text x="210" y="126" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="#e8fbff">AQI</text>',
                '<text x="210" y="196" text-anchor="middle" font-family="Georgia, serif" font-size="16" fill="#67f3ff" letter-spacing="4">AQUARIAN NAME</text>',
                '<text x="210" y="268" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#ffffff">',
                n,
                ".aqi</text>",
                '<text x="210" y="330" text-anchor="middle" font-family="Verdana, sans-serif" font-size="14" fill="#9ec4e8">Expires ',
                expiryDate,
                "</text>",
                '<text x="210" y="520" text-anchor="middle" font-family="Verdana, sans-serif" font-size="12" fill="#67f3ff">PulseChain AQINS</text>',
                '<text x="210" y="548" text-anchor="middle" font-family="monospace" font-size="11" fill="#7aa7ff">',
                shortId,
                "</text>",
                "</svg>"
            );
    }

    function _hexSlice(uint256 value) internal pure returns (string memory) {
        bytes16 alphabet = "0123456789abcdef";
        bytes memory out = new bytes(10);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = 0; i < 8; i++) {
            out[9 - i] = alphabet[value & 0xf];
            value >>= 4;
        }
        return string(out);
    }

    function _formatDate(uint256 timestamp) internal pure returns (string memory) {
        uint256 z = timestamp / 86400 + 719468;
        uint256 era = z / 146097;
        uint256 doe = z - era * 146097;
        uint256 yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        uint256 y = yoe + era * 400;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;
        uint256 d = doy - (153 * mp + 2) / 5 + 1;
        uint256 m = mp < 10 ? mp + 3 : mp - 9;
        y = m <= 2 ? y + 1 : y;
        return string.concat(_pad4(y), "-", _pad2(m), "-", _pad2(d));
    }

    function _pad2(uint256 value) internal pure returns (string memory) {
        bytes memory out = new bytes(2);
        out[0] = bytes1(uint8(48 + (value / 10) % 10));
        out[1] = bytes1(uint8(48 + (value % 10)));
        return string(out);
    }

    function _pad4(uint256 value) internal pure returns (string memory) {
        bytes memory out = new bytes(4);
        out[0] = bytes1(uint8(48 + (value / 1000) % 10));
        out[1] = bytes1(uint8(48 + (value / 100) % 10));
        out[2] = bytes1(uint8(48 + (value / 10) % 10));
        out[3] = bytes1(uint8(48 + (value % 10)));
        return string(out);
    }

    function _base64(bytes memory data) internal pure returns (string memory) {
        if (data.length == 0) return "";
        string memory table = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        uint256 encodedLen = 4 * ((data.length + 2) / 3);
        bytes memory result = new bytes(encodedLen);
        bytes memory tableBytes = bytes(table);
        uint256 i;
        uint256 j;
        for (i = 0; i + 3 <= data.length; i += 3) {
            uint256 n = (uint256(uint8(data[i])) << 16) |
                (uint256(uint8(data[i + 1])) << 8) |
                uint256(uint8(data[i + 2]));
            result[j++] = tableBytes[(n >> 18) & 63];
            result[j++] = tableBytes[(n >> 12) & 63];
            result[j++] = tableBytes[(n >> 6) & 63];
            result[j++] = tableBytes[n & 63];
        }
        if (i < data.length) {
            uint256 n = uint256(uint8(data[i])) << 16;
            result[j++] = tableBytes[(n >> 18) & 63];
            if (i + 1 < data.length) {
                n |= uint256(uint8(data[i + 1])) << 8;
                result[j++] = tableBytes[(n >> 12) & 63];
                result[j++] = tableBytes[(n >> 6) & 63];
                result[j++] = "=";
            } else {
                result[j++] = tableBytes[(n >> 12) & 63];
                result[j++] = "=";
                result[j++] = "=";
            }
        }
        return string(result);
    }
}
