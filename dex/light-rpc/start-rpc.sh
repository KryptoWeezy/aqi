#!/usr/bin/env bash
cd "$(dirname "$0")"
echo "Starting AQI Light RPC Gateway on http://127.0.0.1:8545 ..."
node aqi-light-rpc.mjs
