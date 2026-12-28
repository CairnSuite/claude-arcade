// The phone app bridge. Everything about running inside the app's web view lives here; in a browser these are quiet no-ops.
//   isApp()            true when window.ReactNativeWebView is there
//   post(obj)          -> bool   sends JSON to the app
//   savePicture(blob, name)      posts {type:'savePicture', name, dataUrl}; name always matches the picture's real type
//   exit()             posts {type:'exit'}
//   canVibrate(), vibrate(ms|pattern)      never throws, never logs before the first touch
//   onHide(fn)         fn() once each time the page goes away, whichever of visibilitychange, pagehide, freeze or blur arrives first
export const isApp = () => { try { return typeof window.ReactNativeWebView?.postMessage === 'function'; } catch { return false; } };
export function post(obj) { try { if (!isApp()) return false; window.ReactNativeWebView.postMessage(JSON.stringify(obj)); return true; } catch { return false; } }
export const exit = () => post({ type: 'exit' });
export const toDataURL = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
export async function savePicture(blob, name) {
  try { const dataUrl = await toDataURL(blob), ext = /^data:image\/png/.test(dataUrl) ? 'png' : 'jpg'; return post({ type: 'savePicture', name: `${String(name).replace(/\.(png|jpe?g)$/i, '')}.${ext}`, dataUrl }); } catch { return false; }
}
export const canVibrate = () => { try { return typeof navigator.vibrate === 'function'; } catch { return false; } };
export function vibrate(p) { try { if (canVibrate() && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(p); } catch { /* not allowed right now */ } }
export function onHide(fn) {
  let away = false; const hide = () => { if (!away) { away = true; fn(); } }, back = () => { away = document.hidden; };
  document.addEventListener('visibilitychange', () => document.hidden ? hide() : back());
  for (const e of ['pagehide', 'blur']) addEventListener(e, hide); document.addEventListener('freeze', hide);
  for (const e of ['pageshow', 'focus', 'pointerdown', 'keydown']) addEventListener(e, back, true);
}
