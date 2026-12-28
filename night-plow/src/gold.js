// Gold: a second, harder set of goals on every night, for drivers who already have the stamps.
// time: every street open within this many seconds. hill: metres at its tallest. clean: hard knocks allowed.
export const GOLD = {
  'maple-lane': { time: 30, hill: 2.6, clean: 1 }, 'bakers-corner': { time: 62, hill: 3, clean: 2 }, 'pond-street': { time: 78, hill: 3.4, clean: 2 }, 'lantern-point': { time: 84, hill: 3.5, clean: 2 },
  'the-415': { time: 98, hill: 3.6, clean: 3 }, 'cul-de-sac': { time: 100, hill: 3.6, clean: 3 }, 'clock-tower': { time: 105, hill: 4.4, clean: 3 }, 'the-big-one': { time: 150, hill: 4.6, clean: 4 },
};
export const goldOf = (id) => GOLD[id] || null;
export const GOLDS = ['time', 'hill', 'clean'];
export const goldCount = (save) => Object.values(save.gold || {}).reduce((n, g) => n + GOLDS.filter((k) => g?.[k]).length, 0);
