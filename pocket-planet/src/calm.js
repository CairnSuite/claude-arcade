// Does the player want calmer motion? Their own switch in the game wins; until it is set, the system setting decides.
const system = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const calm = () => { const own = globalThis.document?.documentElement?.dataset?.calm; return own === 'on' || (own !== 'off' && !!system?.matches); };
