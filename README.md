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

## A note on zcashd deprecation

zcashd reached its final End-of-Support halt on July 18, 2026 and is no longer running anywhere on mainnet — every node has shut down. Hosted RPC providers (GetBlock, NOWNodes, etc.) now serve requests via Zebra-based backends instead. The JSON-RPC 1.0 interface used here is unchanged, but Zebra's hosted gateways don't expose a couple of zcashd-era methods that assume a single-tenant node — notably `getpeerinfo` and `getnetworkinfo` are not available on GetBlock's or NOWNodes' public endpoints (a multi-tenant gateway can't meaningfully expose its own peer topology as "your node's peers"). This build uses `getinfo` (which returns a `connections` field) as a supported substitute for peer count.

## RPC methods used

| Method | Used for |
|---|---|
| `getblockchaininfo` | block height, chain name, difficulty, sync status |
| `getbestblockhash` | latest block hash |
| `getmempoolinfo` | mempool size |
| `getinfo` | peer count (via its `connections` field) |
| `getnetworksolps` | network hashrate |
| `getblockcount` | available in the RPC Playground |
| `getdifficulty` | available in the RPC Playground |
| `getmininginfo` | available in the RPC Playground |

That's 8 distinct RPC methods wired up — 5 driving the live dashboard, all 8 available to trigger from the playground panel. Each dashboard stat is fetched independently, so if a particular method isn't supported on your provider, only that one card shows "unavailable" instead of breaking the whole page.

## How to run it

### 1. Get a Zcash RPC endpoint

You don't need to run your own full node. Sign up for a free tier with a hosted Zcash RPC provider, for example:

- [GetBlock](https://getblock.io/nodes/zec/) — see note below on their URL format
- [NOWNodes](https://nownodes.io/nodes/zcash-zec)

**If using GetBlock:** their current shared-node endpoints embed your access token directly in the URL path rather than sending it as a header, e.g.:

```
https://shared.eu-central-1.getblock.io/<your-access-token>/
```

Copy that full URL (with the trailing slash) exactly as shown on your GetBlock dashboard — no separate API key or header is needed with this format.

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
# edit .env: paste your RPC_URL (leave RPC_API_KEY blank if using GetBlock's token-in-URL format)
npm install
npm start
```

The backend runs on `http://localhost:4000` by default.

### 3. Open the frontend

Just open `frontend/index.html` in a browser (or serve it with any static server, e.g. `npx serve frontend`). It talks to the backend on `localhost:4000`.

## Notes

- If the connection dot in the top right turns red, check that your `.env` values are correct and that the backend terminal isn't showing an RPC error.
- The RPC Playground only allows a fixed, allow-listed set of read-only methods (see `ALLOWED_PLAYGROUND_METHODS` in `server.js`) — this keeps it safe to expose even though it accepts a method name from the frontend.