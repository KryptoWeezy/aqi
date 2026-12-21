window.AQI_NS_ARTIFACT = {
  "contractName": "AQINameService",
  "abi": [
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "owner",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "approved",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "Approval",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "owner",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "operator",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "bool",
          "name": "approved",
          "type": "bool"
        }
      ],
      "name": "ApprovalForAll",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "name",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "previousOwner",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "newOwner",
          "type": "address"
        }
      ],
      "name": "NameReclaimed",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "name",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "owner",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "uint256",
          "name": "expiresAt",
          "type": "uint256"
        },
        {
          "indexed": false,
          "internalType": "uint256",
          "name": "burned",
          "type": "uint256"
        }
      ],
      "name": "NameRegistered",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "name",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "owner",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "uint256",
          "name": "expiresAt",
          "type": "uint256"
        },
        {
          "indexed": false,
          "internalType": "uint256",
          "name": "burned",
          "type": "uint256"
        }
      ],
      "name": "NameRenewed",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "user",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "name",
          "type": "string"
        }
      ],
      "name": "PrimaryNameChanged",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "name",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "target",
          "type": "address"
        }
      ],
      "name": "TargetChanged",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "name",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "key",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "value",
          "type": "string"
        }
      ],
      "name": "TextChanged",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "from",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "to",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "Transfer",
      "type": "event"
    },
    {
      "inputs": [],
      "name": "AQI_NODE",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "AQI_TOKEN",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "BURN_ADDRESS",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "BURN_PER_YEAR",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "GRACE_PERIOD",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "MAX_NAME_LENGTH",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "MAX_YEARS",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "MIN_NAME_LENGTH",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "MIN_YEARS",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "THREE_CHAR_BURN_PER_YEAR",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "YEAR",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "node",
          "type": "bytes32"
        }
      ],
      "name": "addr",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "to",
          "type": "address"
        },
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "approve",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "owner",
          "type": "address"
        }
      ],
      "name": "balanceOf",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        },
        {
          "internalType": "uint256",
          "name": "years_",
          "type": "uint256"
        }
      ],
      "name": "burnCost",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "clearPrimaryName",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        }
      ],
      "name": "expiresAt",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "getApproved",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "recordKey",
          "type": "string"
        }
      ],
      "name": "getText",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        }
      ],
      "name": "graceEndsAt",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "owner",
          "type": "address"
        },
        {
          "internalType": "address",
          "name": "operator",
          "type": "address"
        }
      ],
      "name": "isApprovedForAll",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        }
      ],
      "name": "isAvailable",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "name",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "node",
          "type": "bytes32"
        }
      ],
      "name": "name",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "nameOf",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "owner",
          "type": "address"
        }
      ],
      "name": "namesOf",
      "outputs": [
        {
          "internalType": "string[]",
          "name": "names",
          "type": "string[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "label",
          "type": "string"
        }
      ],
      "name": "nodeOf",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "ownerOf",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        },
        {
          "internalType": "uint256",
          "name": "years_",
          "type": "uint256"
        }
      ],
      "name": "register",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        },
        {
          "internalType": "uint256",
          "name": "years_",
          "type": "uint256"
        }
      ],
      "name": "renew",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        }
      ],
      "name": "resolve",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "user",
          "type": "address"
        }
      ],
      "name": "reverseNode",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "user",
          "type": "address"
        }
      ],
      "name": "reverseResolve",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "from",
          "type": "address"
        },
        {
          "internalType": "address",
          "name": "to",
          "type": "address"
        },
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "safeTransferFrom",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "from",
          "type": "address"
        },
        {
          "internalType": "address",
          "name": "to",
          "type": "address"
        },
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        },
        {
          "internalType": "bytes",
          "name": "data",
          "type": "bytes"
        }
      ],
      "name": "safeTransferFrom",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "operator",
          "type": "address"
        },
        {
          "internalType": "bool",
          "name": "approved",
          "type": "bool"
        }
      ],
      "name": "setApprovalForAll",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        }
      ],
      "name": "setPrimaryName",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        },
        {
          "internalType": "address",
          "name": "target",
          "type": "address"
        }
      ],
      "name": "setTarget",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "recordKey",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "value",
          "type": "string"
        }
      ],
      "name": "setText",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes4",
          "name": "interfaceId",
          "type": "bytes4"
        }
      ],
      "name": "supportsInterface",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "symbol",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        }
      ],
      "name": "targetOf",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "node",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "key",
          "type": "string"
        }
      ],
      "name": "text",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "rawName",
          "type": "string"
        }
      ],
      "name": "tokenIdOf",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "owner",
          "type": "address"
        },
        {
          "internalType": "uint256",
          "name": "index",
          "type": "uint256"
        }
      ],
      "name": "tokenOfOwnerByIndex",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "tokenURI",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "totalAQIBurned",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "totalRegistered",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "from",
          "type": "address"
        },
        {
          "internalType": "address",
          "name": "to",
          "type": "address"
        },
        {
          "internalType": "uint256",
          "name": "tokenId",
          "type": "uint256"
        }
      ],
      "name": "transferFrom",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    }
  ],
  "bytecode": "0x608060405234801561001057600080fd5b5061529c806100206000396000f3fe608060405234801561001057600080fd5b50600436106102bb5760003560e01c80638607498511610182578063b520faf2116100e9578063cbd12abb116100a2578063ea87152b1161007c578063ea87152b146106b1578063fbff18df146106c4578063fccc2813146106d7578063ff669b10146106e057600080fd5b8063cbd12abb1461065a578063d9cd74111461066d578063e985e9c51461067557600080fd5b8063b520faf2146105f3578063b88d4fde14610606578063bbd6dac414610619578063c11296fc1461062a578063c1a287e21461063d578063c87b56dd1461064757600080fd5b80639b9d32721161013b5780639b9d32721461058e578063a22cb46514610596578063a398d819146105a9578063ab66abd5146105bc578063ac63119d146105cf578063acf1a841146105e057600080fd5b8063860749851461052057806390b8ab6d14610528578063927416c01461053b57806395d89b4114610544578063965306aa146105685780639af8b7aa1461057b57600080fd5b80633b3b57de11610226578063691f3431116101df578063691f3431146104a957806370a08231146104bc5780637315937d146104cf57806380a6714a146104e257806383914540146104f557806384d2731c1461050057600080fd5b80633b3b57de1461044257806342842e0e14610455578063461a44781461046857806350cfeddd1461047b57806359d1d43c146104835780636352211e1461049657600080fd5b8063095ea7b311610278578063095ea7b31461038957806312185d131461039c57806323b872dd146103ee5780632f745c59146104015780633123fccc14610414578063353edb441461042f57600080fd5b806301ffc9a7146102c057806303d42653146102e8578063051a2664146102ff57806305378f4f1461031f57806306fdde0314610334578063081812fc1461035e575b600080fd5b6102d36102ce366004613cd0565b6106e8565b60405190151581526020015b60405180910390f35b6102f160005481565b6040519081526020016102df565b61031261030d366004613ced565b61078b565b6040516102df9190613d56565b61033261032d366004613db1565b610869565b005b60408051808201909152600e81526d4151494e616d655365727669636560901b6020820152610312565b61037161036c366004613ced565b6109db565b6040516001600160a01b0390911681526020016102df565b610332610397366004613e66565b610a2b565b6102f160408051600060208201527f9f0c9db95ae13e758d48e5fa6bb764e0a8435fe8efccd120616ba47c73cbac23918101919091526060016040516020818303038152906040528051906020012081565b6103326103fc366004613e90565b610aea565b6102f161040f366004613e66565b610b20565b610371734f9c985a762875f0a12c11eba850b2945aefd96481565b6102f161043d366004613ecc565b610bac565b610371610450366004613ced565b610c46565b610332610463366004613e90565b610caf565b610371610476366004613ecc565b610cca565b6102f1600381565b610312610491366004613f0d565b610d89565b6103716104a4366004613ced565b610e89565b6103126104b7366004613ced565b610ebe565b6102f16104ca366004613f58565b61108b565b6102f16104dd366004613f58565b6110ec565b6103126104f0366004613f73565b6111ca565b6102f16301e1338081565b61051361050e366004613f58565b611328565b6040516102df9190613fde565b6102f1602081565b6102f1610536366004613ecc565b611483565b6102f160015481565b610312604051806040016040528060058152602001644151494e5360d81b81525081565b6102d3610576366004613ecc565b6114f8565b610312610589366004613f58565b6115aa565b6102f1600181565b6103326105a4366004614050565b6116ca565b6102f16105b7366004613ecc565b61177e565b6103326105ca366004613ecc565b6117d0565b6102f169d3c21bcecceda100000081565b6103326105ee366004614087565b611917565b610371610601366004613ecc565b611b43565b6103326106143660046140e8565b611bc1565b6102f1692a5a058fc295ed00000081565b6103326106383660046141c3565b611c04565b6102f16224ea0081565b610312610655366004613ced565b611d14565b6102f1610668366004614087565b611e76565b6102f1600581565b6102d3610683366004614216565b6001600160a01b03918216600090815260056020908152604080832093909416825291909152205460ff1690565b6103326106bf366004614087565b611f20565b6102f16106d2366004613ecc565b612143565b61037161dead81565b61033261218c565b60006301ffc9a760e01b6001600160e01b03198316148061071957506380ac58cd60e01b6001600160e01b03198316145b806107345750635b5e139f60e01b6001600160e01b03198316145b8061074f5750631d9dabef60e11b6001600160e01b03198316145b8061076a5750631674750f60e21b6001600160e01b03198316145b80610785575063691f343160e01b6001600160e01b03198316145b92915050565b6000818152600260205260409020546060906001600160a01b03166107cb5760405162461bcd60e51b81526004016107c290614249565b60405180910390fd5b600082815260066020526040902080546107e490614270565b80601f016020809104026020016040519081016040528092919081815260200182805461081090614270565b801561085d5780601f106108325761010080835404028352916020019161085d565b820191906000526020600020905b81548152906001019060200180831161084057829003601f168201915b50505050509050919050565b60006108aa87878080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b805160208201209091506108bd816121e6565b6108d95760405162461bcd60e51b81526004016107c2906142aa565b6000818152600260205260409020546001600160a01b0316331461090f5760405162461bcd60e51b81526004016107c2906142cc565b6109198686612230565b61094b5760405162461bcd60e51b81526020600482015260036024820152626b657960e81b60448201526064016107c2565b6000818152600a60205260408082209051869286929161096e908b908b906142ef565b60405180910390208152602001908152602001600020918261099192919061434f565b507f28638272912bbb118aee7377769cb24de1d92437a5b2939e1775864137a6facf82878787876040516109c9959493929190614437565b60405180910390a15050505050505050565b6000818152600260205260408120546001600160a01b0316610a0f5760405162461bcd60e51b81526004016107c290614249565b506000908152600460205260409020546001600160a01b031690565b6000610a3682610e89565b9050336001600160a01b0382161480610a7257506001600160a01b038116600090815260056020908152604080832033845290915290205460ff165b610a8e5760405162461bcd60e51b81526004016107c29061447e565b60008281526004602052604080822080546001600160a01b0319166001600160a01b0387811691821790925591518593918516917f8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b92591a4505050565b610af433826122f3565b610b105760405162461bcd60e51b81526004016107c29061447e565b610b1b838383612372565b505050565b6001600160a01b0382166000908152600c60205260408120548210610b6f5760405162461bcd60e51b81526020600482015260056024820152640d2dcc8caf60db1b60448201526064016107c2565b6001600160a01b0383166000908152600c60205260409020805483908110610b9957610b996144a6565b9060005260206000200154905092915050565b600080610bee84848080601f0160208091040260200160405190810160405280939291908181526020018383808284376000920191909152506125f092505050565b90508051600003610c03576000915050610785565b805160208083019190912060009081526008909152604081205490819003610c3057600092505050610785565b610c3d6224ea00826144d2565b95945050505050565b6000818152600e6020526040812054610c5e816121e6565b610c6b5750600092915050565b6000818152600960205260409020546001600160a01b03168015610c90579392505050565b506000908152600260205260409020546001600160a01b031692915050565b610b1b83838360405180602001604052806000815250611bc1565b600080610d0c84848080601f0160208091040260200160405190810160405280939291908181526020018383808284376000920191909152506125f092505050565b90508051600003610d21576000915050610785565b80516020820120610d31816121e6565b610d4057600092505050610785565b6000818152600960205260409020546001600160a01b03168015610d68579250610785915050565b506000908152600260205260409020546001600160a01b0316949350505050565b6000838152600e6020526040902054606090610da4816121e6565b610dbe575050604080516020810190915260008152610e82565b6000818152600a60205260408082209051909190610ddf90879087906142ef565b604051809103902081526020019081526020016000208054610e0090614270565b80601f0160208091040260200160405190810160405280929190818152602001828054610e2c90614270565b8015610e795780601f10610e4e57610100808354040283529160200191610e79565b820191906000526020600020905b815481529060010190602001808311610e5c57829003601f168201915b50505050509150505b9392505050565b6000818152600260205260408120546001600160a01b0316806107855760405162461bcd60e51b81526004016107c290614249565b6000818152600e6020526040902054606090610ed9816121e6565b15610f14576000818152600660209081526040918290209151610efd929101614558565b604051602081830303815290604052915050919050565b6000838152600f60205260409020546001600160a01b031680610f4857505060408051602081019091526000815292915050565b6001600160a01b0381166000908152600b602052604081208054610f6b90614270565b80601f0160208091040260200160405190810160405280929190818152602001828054610f9790614270565b8015610fe45780601f10610fb957610100808354040283529160200191610fe4565b820191906000526020600020905b815481529060010190602001808311610fc757829003601f168201915b50505050509050805160000361100c5750506040805160208101909152600081529392505050565b8051602082012061101c816121e6565b158061104257506000818152600260205260409020546001600160a01b03848116911614155b15611060575050604080516020810190915260008152949350505050565b816040516020016110719190614594565b604051602081830303815290604052945050505050919050565b60006001600160a01b0382166110d05760405162461bcd60e51b815260206004820152600a6024820152693d32b9379037bbb732b960b11b60448201526064016107c2565b506001600160a01b031660009081526003602052604090205490565b60408051600060208083018290527fdec08c9dbbdd0890e300eb5062089b2d4b1c40e3673bbccb5423f7b37dcf9a9c83850152835180840385018152606084019094528351930192909220608082018190527fe5e14487b78f85faa6e1808e89246cf57dd34831548ff2e6097380d98db2504a60a083015290829060c0016040516020818303038152906040528051906020012090508061118c856128c1565b80516020918201206040516111ab939201918252602082015260400190565b6040516020818303038152906040528051906020012092505050919050565b6060600061120d86868080601f0160208091040260200160405190810160405280939291908181526020018383808284376000920191909152506125f092505050565b9050805160000361122e575050604080516020810190915260008152611320565b8051602082012061123e816121e6565b61125b576040518060200160405280600081525092505050611320565b6000818152600a6020526040808220905190919061127c90889088906142ef565b60405180910390208152602001908152602001600020805461129d90614270565b80601f01602080910402602001604051908101604052809291908181526020018280546112c990614270565b80156113165780601f106112eb57610100808354040283529160200191611316565b820191906000526020600020905b8154815290600101906020018083116112f957829003601f168201915b5050505050925050505b949350505050565b6001600160a01b0381166000908152600c602052604090208054606091906001600160401b0381111561135d5761135d6140d2565b60405190808252806020026020018201604052801561139057816020015b606081526020019060019003908161137b5790505b50915060005b815481101561147c57600660008383815481106113b5576113b56144a6565b9060005260206000200154815260200190815260200160002080546113d990614270565b80601f016020809104026020016040519081016040528092919081815260200182805461140590614270565b80156114525780601f1061142757610100808354040283529160200191611452565b820191906000526020600020905b81548152906001019060200180831161143557829003601f168201915b5050505050838281518110611469576114696144a6565b6020908102919091010152600101611396565b5050919050565b6000806114c584848080601f0160208091040260200160405190810160405280939291908181526020018383808284376000920191909152506125f092505050565b905080516000036114da576000915050610785565b80516020918201206000908152600890915260409020549392505050565b60008061153a84848080601f0160208091040260200160405190810160405280939291908181526020018383808284376000920191909152506125f092505050565b9050805160000361154f576000915050610785565b8051602080830191909120600081815260029092526040909120546001600160a01b031661158257600192505050610785565b60008181526008602052604090205461159f906224ea00906144d2565b421195945050505050565b6001600160a01b0381166000908152600b60205260408120805460609291906115d290614270565b80601f01602080910402602001604051908101604052809291908181526020018280546115fe90614270565b801561164b5780601f106116205761010080835404028352916020019161164b565b820191906000526020600020905b81548152906001019060200180831161162e57829003601f168201915b505050505090508051600003611671575050604080516020810190915260008152919050565b80516020820120611681816121e6565b15806116a757506000818152600260205260409020546001600160a01b03858116911614155b156116c357505060408051602081019091526000815292915050565b5092915050565b336001600160a01b038316036117125760405162461bcd60e51b815260206004820152600d60248201526c1cd95b1988185c1c1c9bdd985b609a1b60448201526064016107c2565b3360008181526005602090815260408083206001600160a01b03871680855290835292819020805460ff191686151590811790915590519081529192917f17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31910160405180910390a35050565b6000806117c084848080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b8051602090910120949350505050565b600061181183838080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b80516020820120909150611824816121e6565b6118405760405162461bcd60e51b81526004016107c2906142aa565b6000818152600260205260409020546001600160a01b031633146118765760405162461bcd60e51b81526004016107c2906142cc565b336000908152600b6020526040902061188f83826145bc565b5033600f600061189e336110ec565b815260200190815260200160002060006101000a8154816001600160a01b0302191690836001600160a01b03160217905550336001600160a01b03167f5858c56d3e1e5b2e28f490ff5c51d75cb82560fb94d10b9923ef1eeba9f8e4d7836040516119099190613d56565b60405180910390a250505050565b60018110158015611929575060058111155b6119455760405162461bcd60e51b81526004016107c29061467b565b600061198684848080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b805160208083019190912060008181526002909252604090912054919250906001600160a01b0316806119ea5760405162461bcd60e51b815260206004820152600c60248201526b1d5b9c9959da5cdd195c995960a21b60448201526064016107c2565b336001600160a01b03821614611a125760405162461bcd60e51b81526004016107c2906142cc565b600082815260086020526040902054611a2e6224ea00826144d2565b421115611a675760405162461bcd60e51b8152602060048201526007602482015266195e1c1a5c995960ca1b60448201526064016107c2565b6000611a776301e133808761469a565b611a8190836144d2565b9050611a926301e13380600561469a565b611a9c90426144d2565b811115611ad15760405162461bcd60e51b815260206004820152600360248201526206361760ec1b60448201526064016107c2565b6000611ade898989611e76565b9050611ae981612a25565b600085815260086020526040908190208390555133907f160e5f13d17e318cd2e5e756a9b92708bbe8f5790dbb5395854320187ac1c9ac90611b30908990869086906146b1565b60405180910390a2505050505050505050565b600080611b8584848080601f0160208091040260200160405190810160405280939291908181526020018383808284376000920191909152506125f092505050565b90508051600003611b9a576000915050610785565b80516020918201206000908152600990915260409020546001600160a01b03169392505050565b611bcb33836122f3565b611be75760405162461bcd60e51b81526004016107c29061447e565b611bf2848484612372565b611bfe84848484612b51565b50505050565b6000611c4584848080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b80516020820120909150611c58816121e6565b611c745760405162461bcd60e51b81526004016107c2906142aa565b6000818152600260205260409020546001600160a01b03163314611caa5760405162461bcd60e51b81526004016107c2906142cc565b6000818152600960205260409081902080546001600160a01b0319166001600160a01b03861690811790915590517f244d331e048306a45635a6c8b4acf461e24eb0623409ffdb03363c27fbc293f090611d05908590613d56565b60405180910390a25050505050565b6000818152600260205260409020546060906001600160a01b0316611d4b5760405162461bcd60e51b81526004016107c290614249565b60008281526006602052604081208054611d6490614270565b80601f0160208091040260200160405190810160405280929190818152602001828054611d9090614270565b8015611ddd5780601f10611db257610100808354040283529160200191611ddd565b820191906000526020600020905b815481529060010190602001808311611dc057829003601f168201915b5050506000868152600860205260408120549394509150611dff905082612c65565b90506000611e0e848388612e53565b9050600084611e1c83612e90565b8685604051602001611e3194939291906146d6565b6040516020818303038152906040529050611e4b81612e90565b604051602001611e5b9190614861565b60405160208183030381529060405295505050505050919050565b600060018210158015611e8a575060058211155b611ea65760405162461bcd60e51b81526004016107c29061467b565b6000611ee785858080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b8051909150692a5a058fc295ed00000090600303611f0c575069d3c21bcecceda10000005b611f16848261469a565b9695505050505050565b60018110158015611f32575060058111155b611f4e5760405162461bcd60e51b81526004016107c29061467b565b6000611f8f84848080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b80516020808301919091206000818152600883526040808220546002909452902054929350918291906001600160a01b03161580159061200c57611fd66224ea00836144d2565b421161200c5760405162461bcd60e51b81526020600482015260056024820152643a30b5b2b760d91b60448201526064016107c2565b6000612019898989611e76565b905061202481612a25565b60006120346301e133808961469a565b61203e90426144d2565b905082156120c5576000858152600260205260409020546001600160a01b0316612069888783613400565b336001600160a01b0316816001600160a01b03167f55b4575a1c5db27400d2fb41a05abf632c5a7150dea7d6f01fe3b2a8a4750c688a6040516120ac9190613d56565b60405180910390a36120bf813388612372565b506120e8565b6120d033868961356d565b60018060008282546120e291906144d2565b90915550505b600085815260086020526040908190208290555133907ff7ab1b84e0afb8ee4014a7fc4343c995a6eed5d4a096d59940f33ef56efc58519061212f908a90859087906146b1565b60405180910390a250505050505050505050565b6000610e8261218784848080601f01602080910402602001604051908101604052809392919081815260200183838082843760009201919091525061219792505050565b6136f1565b6121953361376f565b565b606060006121a4836125f0565b905080516000036107855760405162461bcd60e51b815260206004820152600c60248201526b696e76616c6964206e616d6560a01b60448201526064016107c2565b6000818152600260205260408120546001600160a01b031661220a57506000919050565b600082815260086020526040902054612227906224ea00906144d2565b42111592915050565b60008083836040516122439291906142ef565b604051809103902090507f7521d1cadbcfa91eec65aa16715b94ffc1c9654ba57ea2ef1a2127bca1127a8381148061229a57507fb25165d8d83d96960019512ded4c12a03b27696c5c911eb9ae92049d1c2bc5b881145b806122c457507fd1f86c93d831119ad98fe983e643a7431e4ac992e3ead6e3007f4dd1adf6634381145b8061132057507fb68b5f5089998f2978a1dcc681e8ef27962b90d5c26c4c0b9c1945814ffa5ef0149392505050565b6000806122ff83610e89565b9050806001600160a01b0316846001600160a01b0316148061233a57506000838152600460205260409020546001600160a01b038581169116145b8061132057506001600160a01b0380821660009081526005602090815260408083209388168352929052205460ff1691505092915050565b6001600160a01b0382166123b95760405162461bcd60e51b815260206004820152600e60248201526d1e995c9bc81c9958da5c1a595b9d60921b60448201526064016107c2565b6000818152600260205260409020546001600160a01b0384811691161461240f5760405162461bcd60e51b815260206004820152600a60248201526977726f6e672066726f6d60b01b60448201526064016107c2565b600081815260046020908152604080832080546001600160a01b03191690556001600160a01b0386168352600390915281208054600192906124529084906148a6565b90915550506001600160a01b03821660009081526003602052604081208054600192906124809084906144d2565b9091555050600081815260026020526040902080546001600160a01b0319166001600160a01b0384161790556124b68382613802565b6124c082826138db565b600081815260066020526040812080546124d990614270565b80601f016020809104026020016040519081016040528092919081815260200182805461250590614270565b80156125525780601f1061252757610100808354040283529160200191612552565b820191906000526020600020905b81548152906001019060200180831161253557829003601f168201915b505050505090508080519060200120600b6000866001600160a01b03166001600160a01b0316815260200190815260200160002060405161259391906148b9565b6040518091039020036125a9576125a98461376f565b81836001600160a01b0316856001600160a01b03167fddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef60405160405180910390a450505050565b80516060908290600481106126dd578161260b6004836148a6565b8151811061261b5761261b6144a6565b6020910101516001600160f81b031916601760f91b14801561267c575061266b826126476003846148a6565b81518110612657576126576144a6565b01602001516001600160f81b031916613919565b6001600160f81b031916606160f81b145b80156126a35750612692826126476002846148a6565b6001600160f81b031916607160f81b145b80156126ca57506126b9826126476001846148a6565b6001600160f81b031916606960f81b145b156126dd576126da6004826148a6565b90505b60038110806126ec5750602081115b1561270857505060408051602081019091526000815292915050565b6000816001600160401b03811115612722576127226140d2565b6040519080825280601f01601f19166020018201604052801561274c576020820181803683370190505b50905060005b82811015612841576000612771858381518110612657576126576144a6565b90506000606160f81b6001600160f81b03198316108015906127a15750603d60f91b6001600160f81b0319831611155b806127d35750600360fc1b6001600160f81b03198316108015906127d35750603960f81b6001600160f81b0319831611155b806127eb5750602d60f81b6001600160f81b03198316145b90508061280d5750506040805160208101909152600081529695505050505050565b81848481518110612820576128206144a6565b60200101906001600160f81b031916908160001a9053505050600101612752565b5080600081518110612855576128556144a6565b6020910101516001600160f81b031916602d60f81b14806128a457508061287d6001846148a6565b8151811061288d5761288d6144a6565b6020910101516001600160f81b031916602d60f81b145b156113205750506040805160208101909152600081529392505050565b604051606082811b6bffffffffffffffffffffffff19166020830152906f181899199a1a9b1b9c1cb0b131b232b360811b9060009060340160408051808303601f1901815260288084526060840190925292506000919060208201818036833701905050905060005b6014811015612a1c57836004848381518110612948576129486144a6565b01602001516001600160f81b031916901c60f81c6010811061296c5761296c6144a6565b1a60f81b8261297c83600261469a565b8151811061298c5761298c6144a6565b60200101906001600160f81b031916908160001a905350838382815181106129b6576129b66144a6565b60209101015160f81c600f16601081106129d2576129d26144a6565b1a60f81b826129e283600261469a565b6129ed9060016144d2565b815181106129fd576129fd6144a6565b60200101906001600160f81b031916908160001a90535060010161292a565b50949350505050565b6040805133602482015261dead6044820152606480820184905282518083039091018152608490910182526020810180516001600160e01b03166323b872dd60e01b17905290516000918291734f9c985a762875f0a12c11eba850b2945aefd96491612a90916148c5565b6000604051808303816000865af19150503d8060008114612acd576040519150601f19603f3d011682016040523d82523d6000602084013e612ad2565b606091505b5091509150818015612afc575080511580612afc575080806020019051810190612afc91906148e1565b612b365760405162461bcd60e51b815260206004820152600b60248201526a189d5c9b8819985a5b195960aa1b60448201526064016107c2565b82600080828254612b4791906144d2565b9091555050505050565b6001600160a01b0383163b15611bfe57604051630a85bd0160e11b81526001600160a01b0384169063150b7a0290612b939033908890879087906004016148fe565b6020604051808303816000875af1925050508015612bce575060408051601f3d908101601f19168201909252612bcb91810190614931565b60015b612c0c5760405162461bcd60e51b815260206004820152600f60248201526e3ab739b0b332903932b1b2b4bb32b960891b60448201526064016107c2565b6001600160e01b03198116630a85bd0160e11b14612c5e5760405162461bcd60e51b815260206004820152600f60248201526e3ab739b0b332903932b1b2b4bb32b960891b60448201526064016107c2565b5050505050565b60606000612c766201518084614964565b612c8390620afa6c6144d2565b90506000612c9462023ab183614964565b90506000612ca58262023ab161469a565b612caf90846148a6565b9050600061016d612cc362023ab084614964565b612ccf618eac85614964565b612cdb6105b486614964565b612ce590866148a6565b612cef91906144d2565b612cf991906148a6565b612d039190614964565b90506000612d138461019061469a565b612d1d90836144d2565b90506000612d2c606484614964565b612d37600485614964565b612d438561016d61469a565b612d4d91906144d2565b612d5791906148a6565b612d6190856148a6565b905060006099612d7283600561469a565b612d7d9060026144d2565b612d879190614964565b905060006005612d9883609961469a565b612da39060026144d2565b612dad9190614964565b612db790846148a6565b612dc29060016144d2565b90506000600a8310612dde57612dd96009846148a6565b612de9565b612de98360036144d2565b90506002811115612dfa5784612e05565b612e058560016144d2565b9450612e1085613968565b612e1982613ac3565b612e2284613ac3565b604051602001612e3493929190614978565b6040516020818303038152906040529950505050505050505050919050565b60606000612e6083613b62565b9050848482604051602001612e77939291906149d2565b6040516020818303038152906040529150509392505050565b60608151600003612eaf57505060408051602081019091526000815290565b60006040518060600160405280604081526020016152276040913990506000600384516002612ede91906144d2565b612ee89190614964565b612ef390600461469a565b90506000816001600160401b03811115612f0f57612f0f6140d2565b6040519080825280601f01601f191660200182016040528015612f39576020820181803683370190505b509050826000805b8751612f4e8360036144d2565b1161315557600088612f618460026144d2565b81518110612f7157612f716144a6565b016020015160f81c60088a612f878660016144d2565b81518110612f9757612f976144a6565b602001015160f81c60f81b60f81c60ff16901b60108b8681518110612fbe57612fbe6144a6565b602001015160f81c60f81b60f81c60ff16901b1717905083601282901c603f1681518110612fee57612fee6144a6565b01602001516001600160f81b0319168583613008816151ca565b94508151811061301a5761301a6144a6565b60200101906001600160f81b031916908160001a90535083600c82901c603f168151811061304a5761304a6144a6565b01602001516001600160f81b0319168583613064816151ca565b945081518110613076576130766144a6565b60200101906001600160f81b031916908160001a90535083600682901c603f16815181106130a6576130a66144a6565b01602001516001600160f81b03191685836130c0816151ca565b9450815181106130d2576130d26144a6565b60200101906001600160f81b031916908160001a9053508381603f16815181106130fe576130fe6144a6565b01602001516001600160f81b0319168583613118816151ca565b94508151811061312a5761312a6144a6565b60200101906001600160f81b031916908160001a90535061314e90506003836144d2565b9150612f41565b87518210156133f45760006010898481518110613174576131746144a6565b602001015160f81c60f81b60f81c60ff16901b905083601282901c603f16815181106131a2576131a26144a6565b01602001516001600160f81b03191685836131bc816151ca565b9450815181106131ce576131ce6144a6565b60200101906001600160f81b031916908160001a90535088516131f28460016144d2565b1015613323576008896132068560016144d2565b81518110613216576132166144a6565b602001015160f81c60f81b60f81c60ff16901b8117905083600c82901c603f1681518110613246576132466144a6565b01602001516001600160f81b0319168583613260816151ca565b945081518110613272576132726144a6565b60200101906001600160f81b031916908160001a90535083600682901c603f16815181106132a2576132a26144a6565b01602001516001600160f81b03191685836132bc816151ca565b9450815181106132ce576132ce6144a6565b60200101906001600160f81b031916908160001a905350603d60f81b85836132f5816151ca565b945081518110613307576133076144a6565b60200101906001600160f81b031916908160001a9053506133f2565b83600c82901c603f168151811061333c5761333c6144a6565b01602001516001600160f81b0319168583613356816151ca565b945081518110613368576133686144a6565b60200101906001600160f81b031916908160001a905350603d60f81b858361338f816151ca565b9450815181106133a1576133a16144a6565b60200101906001600160f81b031916908160001a905350603d60f81b85836133c8816151ca565b9450815181106133da576133da6144a6565b60200101906001600160f81b031916908160001a9053505b505b50919695505050505050565b600082815260096020908152604080832080546001600160a01b0319169055600a82528083207f7521d1cadbcfa91eec65aa16715b94ffc1c9654ba57ea2ef1a2127bca1127a838452909152812061345791613c68565b6000828152600a602090815260408083207fb25165d8d83d96960019512ded4c12a03b27696c5c911eb9ae92049d1c2bc5b88452909152812061349991613c68565b6000828152600a602090815260408083207fd1f86c93d831119ad98fe983e643a7431e4ac992e3ead6e3007f4dd1adf66343845290915281206134db91613c68565b6000828152600a602090815260408083207fb68b5f5089998f2978a1dcc681e8ef27962b90d5c26c4c0b9c1945814ffa5ef08452909152812061351d91613c68565b8280519060200120600b6000836001600160a01b03166001600160a01b0316815260200190815260200160002060405161355791906148b9565b604051809103902003610b1b57610b1b8161376f565b6001600160a01b0383166135b45760405162461bcd60e51b815260206004820152600e60248201526d1e995c9bc81c9958da5c1a595b9d60921b60448201526064016107c2565b6000828152600260205260409020546001600160a01b0316156136025760405162461bcd60e51b81526020600482015260066024820152651b5a5b9d195960d21b60448201526064016107c2565b6001600160a01b038316600090815260036020526040812080546001929061362b9084906144d2565b9091555050600082815260026020908152604080832080546001600160a01b0319166001600160a01b0388161790556006909152902061366b82826145bc565b508160076000838051906020012081526020019081526020016000208190555081600e6000613699846136f1565b81526020810191909152604001600020556136b483836138db565b60405182906001600160a01b038516906000907fddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef908290a4505050565b604080516000602082018190527f9f0c9db95ae13e758d48e5fa6bb764e0a8435fe8efccd120616ba47c73cbac239282019290925260600160408051601f1981840301815282825280516020918201208551868301209184015290820152606001604051602081830303815290604052805190602001209050919050565b6001600160a01b0381166000908152600b6020526040812061379091613c68565b600f600061379d836110ec565b81526020808201929092526040908101600090812080546001600160a01b03191690558151838152928301526001600160a01b038316917f5858c56d3e1e5b2e28f490ff5c51d75cb82560fb94d10b9923ef1eeba9f8e4d7910160405180910390a250565b6001600160a01b0382166000908152600c60209081526040808320848452600d90925282205481549192909161383a906001906148a6565b9050808214613897576000838281548110613857576138576144a6565b9060005260206000200154905080848481548110613877576138776144a6565b6000918252602080832090910192909255918252600d9052604090208290555b828054806138a7576138a76151e3565b60019003818190600052602060002001600090559055600d6000858152602001908152602001600020600090555050505050565b6001600160a01b039091166000908152600c602081815260408084208054868652600d84529185208290559282526001810183559183529091200155565b6000604160f81b6001600160f81b03198316108015906139475750602d60f91b6001600160f81b0319831611155b156139645761395b60f883901c60206151f9565b60f81b92915050565b5090565b60408051600480825281830190925260609160009190602082018180368337019050509050600a61399b6103e885614964565b6139a59190615212565b6139b09060306144d2565b60f81b816000815181106139c6576139c66144a6565b60200101906001600160f81b031916908160001a905350600a6139ea606485614964565b6139f49190615212565b6139ff9060306144d2565b60f81b81600181518110613a1557613a156144a6565b60200101906001600160f81b031916908160001a905350600a613a388185614964565b613a429190615212565b613a4d9060306144d2565b60f81b81600281518110613a6357613a636144a6565b60200101906001600160f81b031916908160001a905350613a85600a84615212565b613a909060306144d2565b60f81b81600381518110613aa657613aa66144a6565b60200101906001600160f81b031916908160001a90535092915050565b60408051600280825281830190925260609160009190602082018180368337019050509050600a613af48185614964565b613afe9190615212565b613b099060306144d2565b60f81b81600081518110613b1f57613b1f6144a6565b60200101906001600160f81b031916908160001a905350613b41600a84615212565b613b4c9060306144d2565b60f81b81600181518110613aa657613aa66144a6565b60408051600a8082528183019092526060916f181899199a1a9b1b9c1cb0b131b232b360811b91600091602082018180368337019050509050600360fc1b81600081518110613bb357613bb36144a6565b60200101906001600160f81b031916908160001a905350600f60fb1b81600181518110613be257613be26144a6565b60200101906001600160f81b031916908160001a90535060005b6008811015613c60578285600f1660108110613c1a57613c1a6144a6565b1a60f81b82613c2a8360096148a6565b81518110613c3a57613c3a6144a6565b60200101906001600160f81b031916908160001a90535060049490941c93600101613bfc565b509392505050565b508054613c7490614270565b6000825580601f10613c84575050565b601f016020900490600052602060002090810190613ca29190613ca5565b50565b5b808211156139645760008155600101613ca6565b6001600160e01b031981168114613ca257600080fd5b600060208284031215613ce257600080fd5b8135610e8281613cba565b600060208284031215613cff57600080fd5b5035919050565b60005b83811015613d21578181015183820152602001613d09565b50506000910152565b60008151808452613d42816020860160208601613d06565b601f01601f19169290920160200192915050565b602081526000610e826020830184613d2a565b60008083601f840112613d7b57600080fd5b5081356001600160401b03811115613d9257600080fd5b602083019150836020828501011115613daa57600080fd5b9250929050565b60008060008060008060608789031215613dca57600080fd5b86356001600160401b0380821115613de157600080fd5b613ded8a838b01613d69565b90985096506020890135915080821115613e0657600080fd5b613e128a838b01613d69565b90965094506040890135915080821115613e2b57600080fd5b50613e3889828a01613d69565b979a9699509497509295939492505050565b80356001600160a01b0381168114613e6157600080fd5b919050565b60008060408385031215613e7957600080fd5b613e8283613e4a565b946020939093013593505050565b600080600060608486031215613ea557600080fd5b613eae84613e4a565b9250613ebc60208501613e4a565b9150604084013590509250925092565b60008060208385031215613edf57600080fd5b82356001600160401b03811115613ef557600080fd5b613f0185828601613d69565b90969095509350505050565b600080600060408486031215613f2257600080fd5b8335925060208401356001600160401b03811115613f3f57600080fd5b613f4b86828701613d69565b9497909650939450505050565b600060208284031215613f6a57600080fd5b610e8282613e4a565b60008060008060408587031215613f8957600080fd5b84356001600160401b0380821115613fa057600080fd5b613fac88838901613d69565b90965094506020870135915080821115613fc557600080fd5b50613fd287828801613d69565b95989497509550505050565b600060208083016020845280855180835260408601915060408160051b87010192506020870160005b8281101561403557603f19888603018452614023858351613d2a565b94509285019290850190600101614007565b5092979650505050505050565b8015158114613ca257600080fd5b6000806040838503121561406357600080fd5b61406c83613e4a565b9150602083013561407c81614042565b809150509250929050565b60008060006040848603121561409c57600080fd5b83356001600160401b038111156140b257600080fd5b6140be86828701613d69565b909790965060209590950135949350505050565b634e487b7160e01b600052604160045260246000fd5b600080600080608085870312156140fe57600080fd5b61410785613e4a565b935061411560208601613e4a565b92506040850135915060608501356001600160401b038082111561413857600080fd5b818701915087601f83011261414c57600080fd5b81358181111561415e5761415e6140d2565b604051601f8201601f19908116603f01168101908382118183101715614186576141866140d2565b816040528281528a602084870101111561419f57600080fd5b82602086016020830137600060208483010152809550505050505092959194509250565b6000806000604084860312156141d857600080fd5b83356001600160401b038111156141ee57600080fd5b6141fa86828701613d69565b909450925061420d905060208501613e4a565b90509250925092565b6000806040838503121561422957600080fd5b61423283613e4a565b915061424060208401613e4a565b90509250929050565b6020808252600d908201526c36b4b9b9b4b733903a37b5b2b760991b604082015260600190565b600181811c9082168061428457607f821691505b6020821081036142a457634e487b7160e01b600052602260045260246000fd5b50919050565b602080825260089082015267696e61637469766560c01b604082015260600190565b6020808252600990820152683737ba1037bbb732b960b91b604082015260600190565b8183823760009101908152919050565b601f821115610b1b576000816000526020600020601f850160051c810160208610156143285750805b601f850160051c820191505b8181101561434757828155600101614334565b505050505050565b6001600160401b03831115614366576143666140d2565b61437a836143748354614270565b836142ff565b6000601f8411600181146143ae57600085156143965750838201355b600019600387901b1c1916600186901b178355612c5e565b600083815260209020601f19861690835b828110156143df57868501358255602094850194600190920191016143bf565b50868210156143fc5760001960f88860031b161c19848701351681555b505060018560011b0183555050505050565b81835281816020850137506000828201602090810191909152601f909101601f19169091010190565b60608152600061444a6060830188613d2a565b828103602084015261445d81878961440e565b9050828103604084015261447281858761440e565b98975050505050505050565b6020808252600e908201526d1b9bdd08185d5d1a1bdc9a5e995960921b604082015260600190565b634e487b7160e01b600052603260045260246000fd5b634e487b7160e01b600052601160045260246000fd5b80820180821115610785576107856144bc565b600081546144f281614270565b6001828116801561450a576001811461451f5761454e565b60ff198416875282151583028701945061454e565b8560005260208060002060005b858110156145455781548a82015290840190820161452c565b50505082870194505b5050505092915050565b600061456482846144e5565b632e61716960e01b81526004019392505050565b6000815161458a818560208601613d06565b9290920192915050565b600082516145a6818460208701613d06565b632e61716960e01b920191825250600401919050565b81516001600160401b038111156145d5576145d56140d2565b6145e9816145e38454614270565b846142ff565b602080601f83116001811461461e57600084156146065750858301515b600019600386901b1c1916600185901b178555614347565b600085815260208120601f198616915b8281101561464d5788860151825594840194600190910190840161462e565b508582101561466b5787850151600019600388901b60f8161c191681555b5050505050600190811b01905550565b602080825260059082015264796561727360d81b604082015260600190565b8082028115828204841417610785576107856144bc565b6060815260006146c46060830186613d2a565b60208301949094525060400152919050565b683d913730b6b2911d1160b91b815284516000906146fb816009850160208a01613d06565b7f2e617169222c226465736372697074696f6e223a22417175617269616e202e616009918401918201527f7169206e616d65206f6e2050756c7365436861696e2e2046756c6c79206f6e2d60298201527f636861696e20617274776f726b2e222c22696d616765223a22646174613a696d6049820152721859d94bdcdd99cade1b5b0ed8985cd94d8d0b606a1b606982015285516147a081607c840160208a01613d06565b7f222c2261747472696275746573223a5b7b2274726169745f74797065223a224e607c92909101918201526d30b6b29116113b30b63ab2911d1160911b609c82015284516147f58160aa840160208901613d06565b61484161483b60aa838501017f2e617169227d2c7b2274726169745f74797065223a2245787069726573222c228152673b30b63ab2911d1160c11b602082015260280190565b86614578565b9150506148548163227d5d7d60e01b9052565b6004019695505050505050565b7f646174613a6170706c69636174696f6e2f6a736f6e3b6261736536342c00000081526000825161489981601d850160208701613d06565b91909101601d0192915050565b81810381811115610785576107856144bc565b6000610e8282846144e5565b600082516148d7818460208701613d06565b9190910192915050565b6000602082840312156148f357600080fd5b8151610e8281614042565b6001600160a01b0385811682528416602082015260408101839052608060608201819052600090611f1690830184613d2a565b60006020828403121561494357600080fd5b8151610e8281613cba565b634e487b7160e01b600052601260045260246000fd5b6000826149735761497361494e565b500490565b6000845161498a818460208901613d06565b8083019050602d60f81b80825285516149aa816001850160208a01613d06565b600192019182015283516149c5816002840160208801613d06565b0160020195945050505050565b7f3c73766720786d6c6e733d22687474703a2f2f7777772e77332e6f72672f323081527f30302f737667222077696474683d2234323022206865696768743d223630302260208201527f2076696577426f783d223020302034323020363030223e0000000000000000006040820152651e3232b3399f60d11b60578201527f3c6c696e6561724772616469656e742069643d226267222078313d2230222079605d82015273189e911811103c191e911891103c991e9118911f60611b607d8201527f3c73746f70206f66667365743d223025222073746f702d636f6c6f723d2223306091820152671b1898193091179f60c11b60b18201527f3c73746f70206f66667365743d22353525222073746f702d636f6c6f723d222360b982015268183098b21a3211179f60b91b60d98201527f3c73746f70206f66667365743d2231303025222073746f702d636f6c6f723d2260e28201526911981a189a991b11179f60b11b610102820152600061010c8201701e17b634b732b0b923b930b234b2b73a1f60791b81527f3c6c696e6561724772616469656e742069643d22676c6f77222078313d223022601182015275103c989e911811103c191e911891103c991e9118111f60511b60318201527f3c73746f70206f66667365743d223025222073746f702d636f6c6f723d2223366047820152671bb319b33311179f60c11b60678201527f3c73746f70206f66667365743d2231303025222073746f702d636f6c6f723d22606f82015269119bb0b09bb33311179f60b11b608f82015260998101701e17b634b732b0b923b930b234b2b73a1f60791b8152661e17b232b3399f60c91b60118201527f3c726563742077696474683d2234323022206865696768743d2236303022207260188201527f783d223238222066696c6c3d2275726c2823626729222f3e000000000000000060388201527f3c7265637420783d2231362220793d223136222077696474683d22333838222060508201527f6865696768743d22353638222072783d223232222066696c6c3d226e6f6e652260708201527f207374726f6b653d2275726c2823676c6f772922207374726f6b652d77696474609082015266341e911911179f60c91b60b08201527f3c636972636c652063783d22323130222063793d223131382220723d2234362260b78201527f2066696c6c3d226e6f6e6522207374726f6b653d22233637663366662220737460d78201526f3937b5b296bbb4b23a341e911911179f60811b60f78201529050614fb9614fb3614f2f614e7e614df061010786017f3c636972636c652063783d22323130222063793d223131382220723d2232382281527f2066696c6c3d222330623261353522207374726f6b653d2223396265376666226020820152741039ba3937b5b296bbb4b23a341e9118971a91179f60591b604082015260550190565b7f3c7465787420783d223231302220793d223132362220746578742d616e63686f81527f723d226d6964646c652220666f6e742d66616d696c793d2247656f726769612c60208201527f2073657269662220666f6e742d73697a653d223232222066696c6c3d2223653860408201526f33313333111f20a8a49e17ba32bc3a1f60811b606082015260700190565b7f3c7465787420783d223231302220793d223139362220746578742d616e63686f81527f723d226d6964646c652220666f6e742d66616d696c793d2247656f726769612c60208201527f2073657269662220666f6e742d73697a653d223136222066696c6c3d2223363760408201527f6633666622206c65747465722d73706163696e673d2234223e4151554152494160608201526c27102720a6a29e17ba32bc3a1f60991b6080820152608d0190565b7f3c7465787420783d223231302220793d223236382220746578742d616e63686f81527f723d226d6964646c652220666f6e742d66616d696c793d2247656f726769612c60208201527f2073657269662220666f6e742d73697a653d223334222066696c6c3d2223666660408201526533333333111f60d11b606082015260660190565b87614578565b6a1730b8b49e17ba32bc3a1f60a91b815290507f3c7465787420783d223231302220793d223333302220746578742d616e63686f600b8201527f723d226d6964646c652220666f6e742d66616d696c793d2256657264616e612c602b8201527f2073616e732d73657269662220666f6e742d73697a653d223134222066696c6c604b8201527201e91119cb2b19a329c111f22bc3834b932b99606d1b606b820152615066607e820161483b565b661e17ba32bc3a1f60c91b81527f3c7465787420783d223231302220793d223532302220746578742d616e63686f60078201527f723d226d6964646c652220666f6e742d66616d696c793d2256657264616e612c60278201527f2073616e732d73657269662220666f6e742d73697a653d223132222066696c6c60478201527f3d2223363766336666223e50756c7365436861696e204151494e533c2f7465786067820152613a1f60f11b60878201527f3c7465787420783d223231302220793d223534382220746578742d616e63686f60898201527f723d226d6964646c652220666f6e742d66616d696c793d226d6f6e6f7370616360a98201527f652220666f6e742d73697a653d223131222066696c6c3d22233761613766662260c9820152601f60f91b60e982015290506151a160ea820185614578565b661e17ba32bc3a1f60c91b8152651e17b9bb339f60d11b6007820152600d019695505050505050565b6000600182016151dc576151dc6144bc565b5060010190565b634e487b7160e01b600052603160045260246000fd5b60ff8181168382160190811115610785576107856144bc565b6000826152215761522161494e565b50069056fe4142434445464748494a4b4c4d4e4f505152535455565758595a6162636465666768696a6b6c6d6e6f707172737475767778797a303132333435363738392b2fa264697066735822122049702a13295e11e4165d87ac7d9cd2db43f93367970d8c4b20f6a38b5898fdf064736f6c63430008180033",
  "selectors": {
    "AQI_NODE()": "0x12185d13",
    "AQI_TOKEN()": "0x3123fccc",
    "BURN_ADDRESS()": "0xfccc2813",
    "BURN_PER_YEAR()": "0xbbd6dac4",
    "GRACE_PERIOD()": "0xc1a287e2",
    "MAX_NAME_LENGTH()": "0x86074985",
    "MAX_YEARS()": "0xd9cd7411",
    "MIN_NAME_LENGTH()": "0x50cfeddd",
    "MIN_YEARS()": "0x9b9d3272",
    "THREE_CHAR_BURN_PER_YEAR()": "0xac63119d",
    "YEAR()": "0x83914540",
    "addr(bytes32)": "0x3b3b57de",
    "approve(address,uint256)": "0x095ea7b3",
    "balanceOf(address)": "0x70a08231",
    "burnCost(string,uint256)": "0xcbd12abb",
    "clearPrimaryName()": "0xff669b10",
    "expiresAt(string)": "0x90b8ab6d",
    "getApproved(uint256)": "0x081812fc",
    "getText(string,string)": "0x80a6714a",
    "graceEndsAt(string)": "0x353edb44",
    "isApprovedForAll(address,address)": "0xe985e9c5",
    "isAvailable(string)": "0x965306aa",
    "name()": "0x06fdde03",
    "name(bytes32)": "0x691f3431",
    "nameOf(uint256)": "0x051a2664",
    "namesOf(address)": "0x84d2731c",
    "nodeOf(string)": "0xfbff18df",
    "ownerOf(uint256)": "0x6352211e",
    "register(string,uint256)": "0xea87152b",
    "renew(string,uint256)": "0xacf1a841",
    "resolve(string)": "0x461a4478",
    "reverseNode(address)": "0x7315937d",
    "reverseResolve(address)": "0x9af8b7aa",
    "safeTransferFrom(address,address,uint256)": "0x42842e0e",
    "safeTransferFrom(address,address,uint256,bytes)": "0xb88d4fde",
    "setApprovalForAll(address,bool)": "0xa22cb465",
    "setPrimaryName(string)": "0xab66abd5",
    "setTarget(string,address)": "0xc11296fc",
    "setText(string,string,string)": "0x05378f4f",
    "supportsInterface(bytes4)": "0x01ffc9a7",
    "symbol()": "0x95d89b41",
    "targetOf(string)": "0xb520faf2",
    "text(bytes32,string)": "0x59d1d43c",
    "tokenIdOf(string)": "0xa398d819",
    "tokenOfOwnerByIndex(address,uint256)": "0x2f745c59",
    "tokenURI(uint256)": "0xc87b56dd",
    "totalAQIBurned()": "0x03d42653",
    "totalRegistered()": "0x927416c0",
    "transferFrom(address,address,uint256)": "0x23b872dd"
  }
};
