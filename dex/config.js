// Aquarian Innovation (AQI) — Single Config File
// Update routerAddress and vaultV2Address here after deploying from /deploy/
window.AQI_CONFIG = {
  chainId: 369,
  chainHex: "0x171",
  chainName: "PulseChain",
  explorer: "https://scan.pulsechain.com",
  defaultRpcs: [
    "https://rpc.pulsechain.com",
    "https://rpc-pulsechain.g4mm4.io",
    "https://pulsechain-rpc.publicnode.com"
  ],

  // Core AQI & Ecosystem Contracts
  aqi: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964",
  wpls: "0xA1077a294dDE1B09bB078844df40758a5D0f9a27",
  aqins: "0x7be9e392e91a30b1d034125ddbf08f64724c3c41",
  vaultV1Address: "0x4f54261DA7EDbB1A3DA06746aF9602bF129d5f95",

  // Live router and marketplace (January 2, 2027). Phase 2 vault is being rebuilt for V2.
  routerAddress: "0x6a209C3dBCF789551104722903de90c8882fBB05",
  vaultV2Address: "",
  marketplaceAddress: "0x7D920E3aF9f8cD347A36ecAb90B5b386bC2C2cDa",
  // Community Donation & Protocol Config
  donationWallet: "0x8aad046364b13aDBfCfa1D6C0011393Bb1450fC8",
  dexFeeBps: 30, // Fixed 0.30% immutable DEX fee

  // DEX Infrastructure (PulseChain)
  libertyNpm: "0x19b1347900840e7a299F339868881750918FAD91",
  libertyFactory: "0x796fcbDC956b85797EFe21145Aa97599B7FB36a6",

  // IPFS CID (updated automatically during build)
  ipfsCid: "bafybeicvmj4tkarf3eryjdz2sdwkcrmn55mmrlauvw53hapuzkfqidxbjy",

  // Burn Addresses for Live Burned AQI Stat
  burnAddresses: [
    "0x000000000000000000000000000000000000dEaD",
    "0x0000000000000000000000000000000000000000",
    "0x0000000000000000000000000000000000000369"
  ],

  // DEX pairs: LibertySwap V3 pools with LP locked in sealed Vault V1.
  tokens: [
    { symbol: "pDAI", name: "DAI from Ethereum (pDAI)", address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18, v3Pool: "0xE91b5130BCD4CaF2Aa852198Cc5EcF74908A1a67", v3FeeTier: 10000 },
    { symbol: "pMINT", name: "pMINT", address: "0xFf640cBd35A618Df1348D861B5e47f7eaB05b422", decimals: 18, v3Pool: "0x0CEC5C5Db2ecf572F0380bB9F7f524dfbA2e5D31", v3FeeTier: 10000 },
    { symbol: "PLS", name: "Pulse / Wrapped PLS", address: "0xA1077a294dDE1B09bB078844df40758a5D0f9a27", decimals: 18, isNative: true, v3Pool: "0xc8F8cbbB3C65991559aD613AfC21ee1211AfCff8", v3FeeTier: 10000 },
    { symbol: "pHEX", name: "HEX (PulseChain)", address: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39", decimals: 8, isNew: true, v3Pool: "0x859959d9Eda8588DbC57Aa235B93675FC396cB31", v3FeeTier: 10000 },
    { symbol: "CV", name: "Commitment Value", address: "0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa", decimals: 18, v3Pool: "0xE95bDc695266DF6c8cc0Ef0D4C0B1fF42CD866f1", v3FeeTier: 10000 },
    { symbol: "PLSX", name: "PulseX", address: "0x95B303987A60C71504D99Aa1b13B4DA07b0790ab", decimals: 18, v3Pool: "0x688fDeD4E33912E433137c12BF7b4D780f128B1d", v3FeeTier: 10000 },
    { symbol: "PRVX", name: "ProveX", address: "0xF6f8Db0aBa00007681F8fAF16A0FDa1c9B030b11", decimals: 18, v3Pool: "0xc5222bA04EF34152491DdacCF606860554510EA8", v3FeeTier: 10000 },
    { symbol: "PCOCK", name: "Peacock", address: "0xc10A4Ed9b4042222d69ff0B374eddd47ed90fC1F", decimals: 18, v3Pool: "0x16A517b95A91f43a5dc6eD23D061983A27B15550", v3FeeTier: 10000 },
  ],

  // Initial router deployment: only pairs with liquidity in LP Vault V1 (verified on-chain).
  // The V1 router is permanently sealed to these pairs at deployment.
  routerInitialTokens: [
    { symbol: "pDAI",  address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", v3Pool: "0xE91b5130BCD4CaF2Aa852198Cc5EcF74908A1a67" },
    { symbol: "WPLS",  address: "0xA1077a294dDE1B09bB078844df40758a5D0f9a27", v3Pool: "0xc8F8cbbB3C65991559aD613AfC21ee1211AfCff8" },
    { symbol: "pMINT", address: "0xFf640cBd35A618Df1348D861B5e47f7eaB05b422", v3Pool: "0x0CEC5C5Db2ecf572F0380bB9F7f524dfbA2e5D31" },
    { symbol: "CV",    address: "0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa", v3Pool: "0xE95bDc695266DF6c8cc0Ef0D4C0B1fF42CD866f1" },
    { symbol: "PLSX",  address: "0x95B303987A60C71504D99Aa1b13B4DA07b0790ab", v3Pool: "0x688fDeD4E33912E433137c12BF7b4D780f128B1d" },
    { symbol: "PRVX",  address: "0xF6f8Db0aBa00007681F8fAF16A0FDa1c9B030b11", v3Pool: "0xc5222bA04EF34152491DdacCF606860554510EA8" },
    { symbol: "pHEX",  address: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39", v3Pool: "0x859959d9Eda8588DbC57Aa235B93675FC396cB31" },
    { symbol: "PCOCK", address: "0xc10A4Ed9b4042222d69ff0B374eddd47ed90fC1F", v3Pool: "0x16A517b95A91f43a5dc6eD23D061983A27B15550" }
  ],

  // AQI DEX Phase 2 (Feb 14) — still V3-only. Token-level listing only.
  v2Tokens: [
    { symbol: "eHEX", name: "HEX from Ethereum (eHEX)", address: "0x57fde0a71132198BBeC939B98976993d8D89D225", decimals: 8, v3Pool: "", v3FeeTier: 10000 },
    { symbol: "CLOVER", name: "Clover", address: "0xAAca7cAEbab5a3593D83B1f461D7f4f4f2795D9d", decimals: 18, v3Pool: "", v3FeeTier: 10000 },
    { symbol: "MINTCOIN", name: "Mint Coin (MC)", address: "0x2ba46688cA3D83cBfe7a5e1572Fc55EE724651f2", decimals: 18, v3Pool: "", v3FeeTier: 10000 },
    { symbol: "WINTER", name: "WINTER", address: "0x1Ac4691e8b308a7E01C1ed9611D198590bf3e18f", decimals: 18, v3Pool: "", v3FeeTier: 10000 }
  ],

  // Sealed Vault V1 Locked Positions (on-chain order) (0x4f54261DA7EDbB1A3DA06746aF9602bF129d5f95)
  vaultV1Positions: [
    { tokenId: 6077, pair: "AQI / pDAI", pool: "0xE91b5130BCD4CaF2Aa852198Cc5EcF74908A1a67", token0: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", token1: "0x6B175474E89094C44Da98b954EedeAC495271d0F", sym0: "AQI", sym1: "pDAI", dec0: 18, dec1: 18, feeTier: "1%" },
    { tokenId: 6076, pair: "AQI / WPLS", pool: "0xc8F8cbbB3C65991559aD613AfC21ee1211AfCff8", token0: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", token1: "0xA1077a294dDE1B09bB078844df40758a5D0f9a27", sym0: "AQI", sym1: "WPLS", dec0: 18, dec1: 18, feeTier: "1%" },
    { tokenId: 6136, pair: "AQI / pMINT", pool: "0x0CEC5C5Db2ecf572F0380bB9F7f524dfbA2e5D31", token0: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", token1: "0xFf640cBd35A618Df1348D861B5e47f7eaB05b422", sym0: "AQI", sym1: "pMINT", dec0: 18, dec1: 18, feeTier: "1%" },
    { tokenId: 6137, pair: "AQI / CV", pool: "0xE95bDc695266DF6c8cc0Ef0D4C0B1fF42CD866f1", token0: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", token1: "0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa", sym0: "AQI", sym1: "CV", dec0: 18, dec1: 18, feeTier: "1%" },
    { tokenId: 6139, pair: "AQI / PLSX", pool: "0x688fDeD4E33912E433137c12BF7b4D780f128B1d", token0: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", token1: "0x95B303987A60C71504D99Aa1b13B4DA07b0790ab", sym0: "AQI", sym1: "PLSX", dec0: 18, dec1: 18, feeTier: "1%" },
    { tokenId: 6140, pair: "AQI / PRVX", pool: "0xc5222bA04EF34152491DdacCF606860554510EA8", token0: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", token1: "0xF6f8Db0aBa00007681F8fAF16A0FDa1c9B030b11", sym0: "AQI", sym1: "PRVX", dec0: 18, dec1: 18, feeTier: "1%" },
    { tokenId: 6142, pair: "pHEX / AQI", pool: "0x859959d9Eda8588DbC57Aa235B93675FC396cB31", token0: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39", token1: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", sym0: "pHEX", sym1: "AQI", dec0: 8, dec1: 18, feeTier: "1%" },
    { tokenId: 6143, pair: "AQI / PCOCK", pool: "0x16A517b95A91f43a5dc6eD23D061983A27B15550", token0: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", token1: "0xc10A4Ed9b4042222d69ff0B374eddd47ed90fC1F", sym0: "AQI", sym1: "PCOCK", dec0: 18, dec1: 18, feeTier: "1%" }
  ],

  // Open AQI Trading Pools for Live Circulating Supply
  allAqiPools: [
    "0x0DceF9771E7111D0fb1d040c2Bd17E8192e1d15b",
    "0xA4910e47803374CA4f13031EB44c198dAFF92470",
    "0x1525E48AE562cFE710E9c4bb5ec4A252D1a83995",
    "0x28F19618D7E63833595fc59EF50f48F2af421f0E",
    "0x45288EB1C40E952B0c08410D29140411Db06885B",
    "0xA4821D1D3bc001De3d3Df72EdB7BCF90472589b8",
    "0x0CEC5C5Db2ecf572F0380bB9F7f524dfbA2e5D31",
    "0x688fDeD4E33912E433137c12BF7b4D780f128B1d",
    "0xc5222bA04EF34152491DdacCF606860554510EA8",
    "0xE95bDc695266DF6c8cc0Ef0D4C0B1fF42CD866f1",
    "0xB157A4a769bF47C32993f0085F15E6810Ed6bEDc",
    "0x859959d9Eda8588DbC57Aa235B93675FC396cB31",
    "0x16A517b95A91f43a5dc6eD23D061983A27B15550",
    "0xE91b5130BCD4CaF2Aa852198Cc5EcF74908A1a67",
    "0xc8F8cbbB3C65991559aD613AfC21ee1211AfCff8",
    "0x481113B9CA611fC7dF8A558cBBcef7a0fE16E0B1",
    "0x6eCC5AD0020314Bb2342f6860EA943AC2Be81433",
    "0xeD56dff45E813199164071d42Cb1E881933F55f4",
    "0xa351D0D9B769EC964CE124500B7636EBEc9EDF0c",
    "0x3ee6C79ca97D9Bf877817ce948AeC617159a230A",
    "0xc352Bb07AB29396663462A5038746d88A0F55fa2",
    "0x894B973005FD6b8f5046Ff634Efb160C7df97dDA",
    "0x65bAaaFEDc89a86Ed3C29175eED3327dcf192138",
    "0x88dC214f1663215B0d178f060f109acC6A2d2E7F",
    "0x9210ee37d958C21Ca2657A320D861F980Fd08132",
    "0xeb053D4541B57c9fBcAc83f131B275E2C906c23a",
    "0x5b91ae036742c9eFC4aa94Bf63A9E7c23aA695EF",
  ]
};
