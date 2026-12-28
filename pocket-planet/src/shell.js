// The coat the game wears: a browser tab, or a native WebView. Nothing here ever throws.
const W = window;
const post = (msg) => {
  try { W.ReactNativeWebView.postMessage(JSON.stringify(msg)); return true; } catch { return false; }
};

// localStorage can be missing or throw (null origin, private mode, full): then the session lives in memory.
const mem = new Map();
const store = {
  /** false when there is no storage at all here, as opposed to storage that is full */
  get works() { try { W.localStorage.getItem('pp'); return true; } catch { return false; } },
  get(k) {
    if (mem.has(k)) return mem.get(k);
    try { return W.localStorage.getItem(k); } catch { return null; }
  },
  /** true when the value will survive a reload */
  set(k, v) {
    v = String(v);
    try { W.localStorage.setItem(k, v); mem.delete(k); return true; } catch { mem.set(k, v); return false; }
  },
  remove(k) {
    mem.delete(k);
    try { W.localStorage.removeItem(k); } catch { /* nothing kept, nothing to drop */ }
  },
};

function toFile(name, dataUrl) {
  const [head, body] = dataUrl.split(',');
  const type = (/^data:([^;,]+)/.exec(head) || [])[1] || 'image/png';
  const bin = atob(body), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type });
}

// The host app takes a real PNG, and a message that is not too heavy: redraw as PNG, a little smaller each time until it fits.
const HEAVY = 3e6;
async function toPng(dataUrl) {
  if (dataUrl.startsWith('data:image/png') && dataUrl.length <= HEAVY) return dataUrl;
  const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = dataUrl; });
  const c = document.createElement('canvas'), g = c.getContext('2d'); let k = 1, out = '';
  for (let i = 0; i < 6; i++) {
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); out = c.toDataURL('image/png');
    if (out.length <= HEAVY) break; k *= Math.min(0.92, Math.sqrt(HEAVY / out.length) * 0.97);
  }
  c.width = c.height = 0; return out;
}

async function savePicture(name, dataUrl) {
  if (shell.native) {
    try { const png = await toPng(dataUrl); return /^data:image\/png;base64,./.test(png) && post({ type: 'savePicture', name: String(name || 'planet').replace(/\.\w{2,4}$/, '') + '.png', dataUrl: png }); } catch { return false; }
  }
  try {
    const file = toFile(name, dataUrl);
    if (navigator.canShare && matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
    return true;
  } catch { return false; }
}

const BUZZ = { tick: 6, soft: 12, thump: 22, big: [30, 40, 45], joy: [14, 50, 14, 50, 30] };
const RANK = { tick: 0, soft: 1, thump: 2, big: 3, joy: 4 };
let still = null, lastAt = -1e9, lastRank = 0;
function buzz(kind) {
  try {
    if (!navigator.vibrate || !(kind in BUZZ) || navigator.userActivation?.hasBeenActive === false) return;
    if (!still) still = matchMedia('(prefers-reduced-motion: reduce)');
    if (still.matches || document.hidden) return;
    const now = performance.now(), rank = RANK[kind], gap = now - lastAt;
    if (gap < 60 || (gap < 220 && rank <= lastRank)) return; // a bigger feeling may cut in, a chatter may not
    lastAt = now; lastRank = rank;
    navigator.vibrate(BUZZ[kind]);
  } catch { /* no motor */ }
}

export const shell = {
  get native() { return !!W.ReactNativeWebView; },
  store,
  savePicture,
  exit() { return shell.native ? post({ type: 'exit' }) : false; },
  buzz,
};
