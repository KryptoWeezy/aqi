// ZODIAC indicator configuration. ZODIAC is not deployed yet.
// After deployment, set zodiacAddress to either ZodiacSystem or the ZODIAC token.
window.ZODIAC_CONFIG = {
  zodiacAddress: "",
  // Optional ZODIAC market pool (PulseX V2 or LibertySwap V3).
  marketPairAddress: "",

  chainId: 369,
  defaultRpcs: [
    "https://rpc.pulsechain.com",
    "https://rpc-pulsechain.g4mm4.io",
    "https://pulsechain-rpc.publicnode.com"
  ],
  pulsexV2Factory: "0x29eA7545DEf87022BAdc76323F373EA1e707C523",
  libertyFactory: "0x796fcbDC956b85797EFe21145Aa97599B7FB36a6",
  v3Fees: [100, 500, 3000, 10000],
  multicall: "0xcA11bde05977b3631167028862bE2a173976CA11",
  refreshMs: 60000,

  maxSupply: 2222,
  cycleCount: 22,
  perCycle: 101,
  startCost: 11111,
  endCost: 44444,
  redeemDelayDays: 30,

  // "auto" tries currentCycle(), getCurrentCycle(), and cycle().
  // Some contracts number cycles from 0; others from 1.
  cycleView: "auto",
  cycleViewIndexBase: "auto", // "auto", 0, or 1

  tokens: {
    AQI:    { address: "0x4F9c985a762875f0A12C11eBA850b2945aEFD964", decimals: 18 },
    MINTER: { address: "0x50E40a777ba7dd8B57f12BB8531dD999BDeb5bA1", decimals: 18 },
    CV:     { address: "0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa", decimals: 18 },
    FUSEr:  { address: "0x2E4F88000eEbc128A2747064fE8b082e992d91fb", decimals: 18 },
    pDAI:   { address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18 },
    DAI:    { address: "0xefD766cCb38EaF1dfd701853BFCe31359239F305", decimals: 18 },
    WPLS:   { address: "0xA1077a294dDE1B09bB078844df40758a5D0f9a27", decimals: 18 }
  },
  payout: { MINTER: 222, CV: 369, FUSEr: 9 },

  // Also compare deeper pools between the four ZODIAC-related tokens.
  // Route depth is limited by the shallowest pool along the route.
  includeCrossPools: true
};
