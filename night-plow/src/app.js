// The phone app. When the game runs inside its app shell, pictures and the way out go through one small message bridge.
const bridge = () => { const b = window.ReactNativeWebView; return b && typeof b.postMessage === 'function' ? b : null; };
const post = (m) => { try { const b = bridge(); if (!b) return false; b.postMessage(JSON.stringify(m)); return true; } catch { return false; } };
export const inApp = () => !!bridge();
export const leaveApp = () => post({ type: 'exit' });
export const savePicture = (name, dataUrl) => post({ type: 'savePicture', name, dataUrl });
/** Start over after something broke. A page that was handed to the app as text has no address to reload, so there the way on is out. */
export const startOver = () => { if (!leaveApp()) location.reload(); };
