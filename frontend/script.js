// ZecPulse frontend
// Polls the Express backend (not the RPC node directly) and renders live
// stats, plus drives an RPC playground panel.

const API_BASE = 'https://zecpulse.onrender.com';
const POLL_INTERVAL_MS = 15000;

// --- DOM refs ---
const blockHeightEl = document.getElementById('blockHeight');
const bestBlockHashEl = document.getElementById('bestBlockHash');
const difficultyEl = document.getElementById('difficulty');
const mempoolSizeEl = document.getElementById('mempoolSize');
const peerCountEl = document.getElementById('peerCount');
const hashrateEl = document.getElementById('hashrate');
const syncStatusEl = document.getElementById('syncStatus');
const connDot = document.getElementById('connDot');
const connLabel = document.getElementById('connLabel');
const playgroundControls = document.getElementById('playgroundControls');
const outputPre = document.getElementById('outputPre');
const outputLabel = document.getElementById('outputLabel');

// --- Formatting helpers ---
function formatNumber(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString('en-US');
}

function formatHashrate(solps) {
  if (!solps && solps !== 0) return '—';
  const units = ['Sol/s', 'kSol/s', 'MSol/s', 'GSol/s', 'TSol/s'];
  let value = solps;
  let unitIndex = 0;
  while (value >= 1000 && unitIndex < units.length - 1) {
    value /= 1000;
    unitIndex += 1;
  }
  return `${value.toFixed(2)} ${units[unitIndex]}`;
}

function truncateHash(hash) {
  if (!hash) return '—';
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}

// --- Connection status ---
function setConnStatus(state) {
  connDot.classList.remove('live', 'error');
  if (state === 'live') {
    connDot.classList.add('live');
    connLabel.textContent = 'Live';
  } else if (state === 'error') {
    connDot.classList.add('error');
    connLabel.textContent = 'Connection error';
  } else {
    connLabel.textContent = 'Connecting…';
  }
}

// --- Pulse canvas: spikes once per successful poll ---
const canvas = document.getElementById('pulseCanvas');
const ctx = canvas.getContext('2d');
let pulseTrigger = 0;

function resizeCanvas() {
  canvas.width = canvas.clientWidth * window.devicePixelRatio;
  canvas.height = canvas.clientHeight * window.devicePixelRatio;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function drawPulse(timestamp) {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const midY = h / 2;
  const speed = 0.06;
  const baseAmplitude = h * 0.03;
  const spikeAmplitude = h * 0.22;

  ctx.beginPath();
  ctx.lineWidth = 2 * window.devicePixelRatio;
  ctx.strokeStyle = '#35D0BA';
  ctx.shadowColor = 'rgba(53, 208, 186, 0.5)';
  ctx.shadowBlur = 8;

  const timeSincePulse = timestamp - pulseTrigger;
  const spikeWindow = 900; // ms the spike is visible for

  for (let x = 0; x <= w; x += 4) {
    const t = x * speed + timestamp * 0.002;
    let y = midY + Math.sin(t) * baseAmplitude;

    // Overlay a decaying spike near the center when a poll just landed
    if (timeSincePulse >= 0 && timeSincePulse < spikeWindow) {
      const decay = 1 - timeSincePulse / spikeWindow;
      const distFromCenter = Math.abs(x - w / 2);
      const spike = Math.exp(-distFromCenter / (w * 0.03)) * spikeAmplitude * decay;
      y -= spike;
    }

    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.stroke();
  requestAnimationFrame(drawPulse);
}
requestAnimationFrame(drawPulse);

function triggerPulse() {
  pulseTrigger = performance.now();
}

// --- Fetch helpers ---
async function getJSON(path) {
  const res = await fetch(`${API_BASE}${path}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Unknown backend error');
  return data.result;
}

// --- Main poll cycle ---
// Each stat is fetched independently so one unsupported/failing RPC method
// (e.g. a gateway that doesn't expose a given call) degrades that single
// card to "unavailable" instead of blanking the whole dashboard.
async function pollDashboard() {
  const [chainInfoR, bestHashR, mempoolInfoR, nodeInfoR, hashrateR] = await Promise.allSettled([
    getJSON('/api/blockchain-info'),
    getJSON('/api/best-block-hash'),
    getJSON('/api/mempool-info'),
    getJSON('/api/node-info'),
    getJSON('/api/network-hashrate'),
  ]);

  let anySucceeded = false;

  if (chainInfoR.status === 'fulfilled') {
    const chainInfo = chainInfoR.value;
    blockHeightEl.textContent = formatNumber(chainInfo.blocks);
    difficultyEl.textContent = formatNumber(Math.round(chainInfo.difficulty));
    const synced = chainInfo.blocks === chainInfo.headers;
    syncStatusEl.textContent = `${chainInfo.chain} · ${synced ? 'synced' : 'syncing'}`;
    anySucceeded = true;
  } else {
    console.warn('[zecpulse] getblockchaininfo failed:', chainInfoR.reason);
  }

  if (bestHashR.status === 'fulfilled') {
    bestBlockHashEl.textContent = truncateHash(bestHashR.value);
    anySucceeded = true;
  } else {
    bestBlockHashEl.textContent = 'unavailable';
    console.warn('[zecpulse] getbestblockhash failed:', bestHashR.reason);
  }

  if (mempoolInfoR.status === 'fulfilled') {
    mempoolSizeEl.textContent = `${formatNumber(mempoolInfoR.value.size)} tx`;
    anySucceeded = true;
  } else {
    mempoolSizeEl.textContent = 'unavailable';
    console.warn('[zecpulse] getmempoolinfo failed:', mempoolInfoR.reason);
  }

  if (nodeInfoR.status === 'fulfilled') {
    // `connections` comes from getinfo — most hosted gateways (GetBlock,
    // NOWNodes) don't expose getpeerinfo/getnetworkinfo directly.
    peerCountEl.textContent = formatNumber(nodeInfoR.value.connections);
    anySucceeded = true;
  } else {
    peerCountEl.textContent = 'unavailable';
    console.warn('[zecpulse] getinfo failed:', nodeInfoR.reason);
  }

  if (hashrateR.status === 'fulfilled') {
    hashrateEl.textContent = formatHashrate(hashrateR.value);
    anySucceeded = true;
  } else {
    hashrateEl.textContent = 'unavailable';
    console.warn('[zecpulse] getnetworksolps failed:', hashrateR.reason);
  }

  if (anySucceeded) {
    setConnStatus('live');
    triggerPulse();
  } else {
    setConnStatus('error');
  }
}

pollDashboard();
setInterval(pollDashboard, POLL_INTERVAL_MS);

// --- RPC Playground ---
const PLAYGROUND_METHODS = [
  { method: 'getblockchaininfo', label: 'getblockchaininfo' },
  { method: 'getbestblockhash', label: 'getbestblockhash' },
  { method: 'getblockcount', label: 'getblockcount' },
  { method: 'getmempoolinfo', label: 'getmempoolinfo' },
  { method: 'getinfo', label: 'getinfo' },
  { method: 'getnetworksolps', label: 'getnetworksolps' },
  { method: 'getdifficulty', label: 'getdifficulty' },
  { method: 'getmininginfo', label: 'getmininginfo' },
];

function renderPlaygroundButtons() {
  PLAYGROUND_METHODS.forEach(({ method, label }) => {
    const btn = document.createElement('button');
    btn.className = 'rpc-btn';
    btn.textContent = label;
    btn.addEventListener('click', () => runPlaygroundMethod(method, btn));
    playgroundControls.appendChild(btn);
  });
}

async function runPlaygroundMethod(method, btnEl) {
  btnEl.classList.add('loading');
  outputLabel.textContent = `// running ${method}…`;
  outputPre.textContent = 'Waiting for response…';

  try {
    const res = await fetch(`${API_BASE}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, params: [] }),
    });
    const data = await res.json();

    if (!data.ok) throw new Error(data.error || 'Unknown error');

    outputLabel.textContent = `// ${method} → 200 OK`;
    outputPre.textContent = JSON.stringify(data.result, null, 2);
  } catch (err) {
    outputLabel.textContent = `// ${method} → error`;
    outputPre.textContent = String(err.message || err);
  } finally {
    btnEl.classList.remove('loading');
  }
}

renderPlaygroundButtons();