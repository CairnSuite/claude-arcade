// A night in progress, kept so a reload or a phone call never costs it. The town rebuilds from its seed;
// only the snow that differs from the first fall is stored, as short runs of one byte per cell.
const KEY = 'nightplow.trip', TOP = 9;
const pack = (h) => Math.min(255, Math.round(Math.sqrt(Math.max(0, h) / TOP) * 255)), open = (b) => (b / 255) ** 2 * TOP;

/** Differences from h0: [skip varint][run varint][bytes...] repeated. */
export function squeeze(h, h0) {
  const n = h.length, out = new Uint8Array(n * 2 + 64); let o = 0, i = 0;
  const num = (v) => { while (v > 127) { out[o++] = (v & 127) | 128; v >>= 7; } out[o++] = v; }, same = (k) => Math.abs(h[k] - h0[k]) < 0.012;
  while (i < n) {
    let a = i; while (a < n && same(a)) a++; if (a === n) break;
    let e = a, calm = 0; while (e < n && calm < 4) { calm = same(e) ? calm + 1 : 0; e++; } e -= calm;
    num(a - i); num(e - a); let k = a; while (k < e) { const b = pack(h[k]); let r = 1; while (k + r < e && r < 255 && pack(h[k + r]) === b) r++; out[o++] = b; out[o++] = r; k += r; }
    i = e;
  }
  let s = ''; for (let k = 0; k < o; k += 8190) s += btoa(String.fromCharCode.apply(null, out.subarray(k, Math.min(o, k + 8190)))); return s; // 8190 divides by 3, so the pieces join cleanly
}
export function unsqueeze(text, h, broken, skin) {
  const s = atob(text), n = h.length; let o = 0, i = 0;
  const num = () => { let v = 0, k = 0, b; do { b = s.charCodeAt(o++); v |= (b & 127) << k; k += 7; } while (b & 128); return v; };
  while (o < s.length) {
    i += num(); let left = num(); if (!(left > 0) || i + left > n) throw new Error('trip damaged');
    while (left > 0) { const v = open(s.charCodeAt(o++)); let r = s.charCodeAt(o++); if (!(r > 0) || r > left) throw new Error('trip damaged'); left -= r; for (; r--; i++) { if (v > h[i] + 0.05) { broken[i] = 1; skin[i] = 0.8; } else skin[i] = v > 0.05 ? 0.5 : 0; h[i] = v; } }
  }
}
export function keepTrip(t) { try { localStorage.setItem(KEY, JSON.stringify(t)); return true; } catch { return false; } }
export function dropTrip() { try { localStorage.removeItem(KEY); } catch { /* blocked */ } }
export function readTrip() { try { const t = JSON.parse(localStorage.getItem(KEY)); return t && t.v === 1 && typeof t.snow === 'string' && typeof t.id === 'string' ? t : null; } catch { return null; } }
