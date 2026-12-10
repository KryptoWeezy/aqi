# Aquarian Innovation (AQI)

Token site for Aquarian Innovation (AQI) on PulseChain, with machine-readable facts for wallets and agents.

Published site: https://kryptoweezy.github.io/aqi/

## Facts

- Name: Aquarian Innovation
- Symbol: AQI
- Chain: PulseChain (chain ID 369)
- Contract: `0x4F9c985a762875f0A12C11eBA850b2945aEFD964`
- Decimals: 18
- Total supply: 1,000,000,000
- Primary pair: AQI / Commitment Value (CV) on PulseX v2, `0x0DceF9771E7111D0fb1d040c2Bd17E8192e1d15b` (LP burned to the dead address)
- Secondary pair: AQI / pMINT on PulseX v2, `0xA4910e47803374CA4f13031EB44c198dAFF92470`
- Commitment Value (CV): `0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa`

## Machine-readable

- [aqi.json](https://kryptoweezy.github.io/aqi/aqi.json) — canonical facts
- [tokenlist.json](https://kryptoweezy.github.io/aqi/tokenlist.json) — Uniswap token-list format

The site is static HTML, CSS, and a small copy-button script. No build step. Open `index.html` or serve this directory.

## GitHub Pages

Pushes to `main` run `.github/workflows/pages.yml`, which deploys with GitHub Actions. If the first deploy does not publish, set the source once:

1. Repository **Settings**
2. **Pages**
3. Build and deployment, **Source: GitHub Actions**

Research, not financial advice.
