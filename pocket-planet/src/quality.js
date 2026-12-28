// Render scale. Long frames are only answered with a lower scale if that really makes them shorter: a capped display (30 Hz low power mode) or a busy CPU does not care about pixels.
export function createPace(set) {
  let q = 1, ceil = 1, cool = 2, sum = 0, n = 0, slow = 0, good = 0, probe = null, done = false; const go = (v) => { q = v; cool = 0.35; sum = n = 0; set(v); };
  return {
    get quality() { return q; }, get settled() { return done; },
    step(dt) {
      if (done || dt > 0.2) return; if (cool > 0) { cool -= dt; return; } sum += dt; if (++n < 40) return; const avg = sum / n; sum = n = 0;
      if (probe) {
        if (avg < probe.avg * 0.87) { ceil = Math.min(ceil, probe.from - 0.06); probe = null; slow = good = 0; } // it helped: stay here
        else if (q > 0.5) go(0.5); else { done = true; go(probe.from); probe = null; } // no help at all: put it back and leave it
      } else if (avg > 1 / 48) { good = 0; if (++slow >= 2) { slow = 0; if (q > 0.5) { probe = { from: q, avg }; go(q > 0.75 ? 0.75 : 0.5); } } }
      else { slow = 0; good = avg < 1 / 57 ? good + 1 : 0; if (good > 40 && q < ceil) { good = -80; go(Math.min(ceil, q + 0.12)); } }
    },
  };
}
