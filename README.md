# ZecPulse

A live Zcash network dashboard and RPC playground. Built for the Mini Build Challenge.

## What it does

ZecPulse is a landing page that connects to a Zcash RPC node and displays live network data:

- Current block height (hero, with a live "pulse" animation that spikes on every successful poll)
- Best block hash
- Network difficulty
- Mempool size
- Peer count
- Network hashrate (Sol/s)
- Chain name and sync status

It also includes an **RPC Playground**: a panel of buttons that let you trigger raw RPC calls on demand and see the exact JSON response from the node.

The dashboard polls the backend every 15 seconds so the numbers stay live while the page is open.

## Architecture

```
Browser (index.html / script.js)
        │  fetch()
        ▼
Express backend (server.js)  ← hides API key / credentials
        │  JSON-RPC over HTTPS
        ▼
Hosted Zcash RPC node (e.g. NOWNodes, GetBlock)
```

A backend proxy is necessary because Zcash RPC endpoints require an API key or basic-auth credentials that can't be safely exposed in browser JS, and most RPC nodes don't send CORS headers for direct browser calls.

## RPC methods used

| Method | Used for |
|---|---|
| `getblockchaininfo` | block height, chain name, difficulty, sync status |
| `getbestblockhash` | latest block hash |
| `getmempoolinfo` | mempool size |
| `getpeerinfo` | peer count |
| `getnetworksolps` | network hashrate |
| `getblockcount` | available in the RPC Playground |
| `getdifficulty` | available in the RPC Playground |
| `getnetworkinfo` | available in the RPC Playground |

That's 8 distinct RPC methods wired up — 5 driving the live dashboard, all 8 available to trigger from the playground panel.

## How to run it

### 1. Get a Zcash RPC endpoint

You don't need to run your own full node. Sign up for a free tier with a hosted Zcash RPC provider, for example:

- [NOWNodes](https://nownodes.io/nodes/zcash-zec)
- [GetBlock](https://getblock.io/nodes/zec/)

Grab your RPC URL and API key.

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
# edit .env: paste your RPC_URL and RPC_API_KEY
npm install
npm start
```

The backend runs on `http://localhost:4000` by default.

### 3. Open the frontend

Just open `frontend/index.html` in a browser (or serve it with any static server, e.g. `npx serve frontend`). It talks to the backend on `localhost:4000`.

## Notes

- If the connection dot in the top right turns red, check that your `.env` values are correct and that the backend terminal isn't showing an RPC error.
- The RPC Playground only allows a fixed, allow-listed set of read-only methods (see `ALLOWED_PLAYGROUND_METHODS` in `server.js`) — this keeps it safe to expose even though it accepts a method name from the frontend.
