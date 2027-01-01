AQI All-in-One App + Light RPC Kit (PulseChain Chain 369)
==========================================================

1. RUN THE APP LOCALLY (NO SERVER NEEDED)
   Open app/index.html in any browser (or serve it via IPFS).

2. START YOUR OWN LIGHT RPC (ONE COMMAND)
   Requires Node.js 18+ (https://nodejs.org).
   - Windows: Double-click light-rpc\start-rpc.bat
   - Mac/Linux: ./light-rpc/start-rpc.sh
   - Or directly: node light-rpc/aqi-light-rpc.mjs

   It listens on http://127.0.0.1:8545 with automatic failover across
   public PulseChain RPCs and fast local caching (<30 MB RAM, safe to
   run alongside StreamYard, X, and YouTube).

   Then paste http://127.0.0.1:8545 into the RPC box at the top of the AQI App.
