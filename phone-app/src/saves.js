import { File, Paths } from 'expo-file-system';

// One file per game. Two copies take turns, so a write cut short never loses the last good save.
const file = (id, n) => new File(Paths.document, `save-${id}-${n}.json`);
const read = (id, n) => { try { const f = file(id, n); if (!f.exists) return null; const s = JSON.parse(f.textSync()); return s && s.data ? s : null; } catch { return null; } };

export function openSave(id) {
  const a = read(id, 0), b = read(id, 1), last = !a ? b : !b ? a : a.turn > b.turn ? a : b;
  const data = last ? last.data : {}; let turn = last ? last.turn : 0, timer = null;
  const flush = () => {
    if (timer == null) return; clearTimeout(timer); timer = null; turn++;
    try { file(id, turn % 2).writeSync(JSON.stringify({ turn, data })); } catch (e) { console.warn('save failed', id, e?.message); }
  };
  return {
    data, flush,
    set(k, v) { if (v == null) delete data[k]; else data[k] = v; if (timer == null) timer = setTimeout(flush, 400); },
    clear() { for (const k of Object.keys(data)) delete data[k]; if (timer == null) timer = setTimeout(flush, 400); },
  };
}
