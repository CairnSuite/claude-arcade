const map = new Map();
export const bus = {
  on(name, fn) { (map.get(name) || map.set(name, []).get(name)).push(fn); return () => { const l = map.get(name); const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; },
  emit(name, data) { const l = map.get(name); if (l) for (let i = 0; i < l.length; i++) l[i](data); },
};
