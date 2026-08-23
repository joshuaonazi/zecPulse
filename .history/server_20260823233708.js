// ZecPulse backend
// A thin Express proxy sitting between the browser and a hosted Zcash RPC node.
// Browsers can't call the RPC node directly: the endpoint needs an API key or
// basic-auth credentials that must never be exposed client-side, and most
// nodes don't send CORS headers anyway. This server hides the credentials
// and forwards clean JSON to the frontend.

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
app.use(cors());
app.use(express.json());

const {
  RPC_URL,
  RPC_API_KEY_HEADER,
  RPC_API_KEY,
  RPC_USER,
  RPC_PASS,
  PORT = 4000,
} = process.env;

if (!RPC_URL) {
  console.warn('[zecpulse] Warning: RPC_URL is not set. Copy .env.example to .env and fill it in.');
}

// Builds the headers/auth needed to call the configured RPC provider.
function buildRequestOptions(body) {
  const headers = { 'Content-Type': 'application/json' };
  let auth;

  if (RPC_API_KEY) {
    headers[RPC_API_KEY_HEADER || 'api-key'] = RPC_API_KEY;
  } else if (RPC_USER && RPC_PASS) {
    auth = Buffer.from(`${RPC_USER}:${RPC_PASS}`).toString('base64');
    headers.Authorization = `Basic ${auth}`;
  }

  return {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  };
}

// Sends a single JSON-RPC 1.0 call to the Zcash node.
async function callRpc(method, params = []) {
  const rpcBody = {
    jsonrpc: '1.0',
    id: 'zecpulse',
    method,
    params,
  };

  const response = await fetch(RPC_URL, buildRequestOptions(rpcBody));

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`RPC HTTP ${response.status}: ${text || response.statusText}`);
  }

  const json = await response.json();

  if (json.error) {
    throw new Error(`RPC error: ${json.error.message || JSON.stringify(json.error)}`);
  }

  return json.result;
}

// --- Dashboard endpoints: one route per stat the frontend polls ---

app.get('/api/blockchain-info', async (req, res) => {
  try {
    const result = await callRpc('getblockchaininfo');
    res.json({ ok: true, result });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

app.get('/api/best-block-hash', async (req, res) => {
  try {
    const result = await callRpc('getbestblockhash');
    res.json({ ok: true, result });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

app.get('/api/mempool-info', async (req, res) => {
  try {
    const result = await callRpc('getmempoolinfo');
    res.json({ ok: true, result });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

// Note: `getpeerinfo` and `getnetworkinfo` are NOT exposed on most hosted
// Zcash RPC gateways (GetBlock, NOWNodes) now that the network has migrated
// to Zebra-based backends post zcashd deprecation (July 2026) — these
// gateways are multi-tenant and don't expose their own peer/network topology.
// `getinfo` is supported and includes a `connections` field, so we use that
// instead to derive a peer count.
app.get('/api/node-info', async (req, res) => {
  try {
    const result = await callRpc('getinfo');
    res.json({ ok: true, result });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

app.get('/api/network-hashrate', async (req, res) => {
  try {
    const result = await callRpc('getnetworksolps');
    res.json({ ok: true, result });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

// --- RPC Playground endpoint ---
// Lets the frontend trigger any allow-listed method by name, for the
// "press a button, see raw JSON" playground panel.
const ALLOWED_PLAYGROUND_METHODS = new Set([
  'getblockchaininfo',
  'getbestblockhash',
  'getblockcount',
  'getmempoolinfo',
  'getinfo',
  'getnetworksolps',
  'getdifficulty',
  'getmininginfo',
]);

app.post('/api/rpc', async (req, res) => {
  const { method, params = [] } = req.body || {};

  if (!ALLOWED_PLAYGROUND_METHODS.has(method)) {
    return res.status(400).json({
      ok: false,
      error: `Method "${method}" is not allow-listed for the playground.`,
    });
  }

  try {
    const result = await callRpc(method, params);
    res.json({ ok: true, method, result });
  } catch (err) {
    res.status(502).json({ ok: false, method, error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`[zecpulse] backend listening on http://localhost:${PORT}`);
});