// The bridge to the phone app. In a plain browser every one of these does the ordinary web thing.
const host = () => (typeof window !== 'undefined' && window.ReactNativeWebView) || null;
export const inApp = () => !!host();
const post = (m) => { try { host().postMessage(JSON.stringify(m)); return true; } catch { return false; } };
export const exitApp = () => inApp() && post({ type: 'exit' });
export async function savePicture(name, dataUrl) {
  if (inApp()) return post({ type: 'savePicture', name, dataUrl }) ? 'app' : 'failed';   // the app does its own saving from here
  try {
    const blob = await (await fetch(dataUrl)).blob(), file = new File([blob], name, { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return 'shared'; }
  } catch (e) { if (e?.name === 'AbortError') return 'kept'; }
  try {
  const a = document.createElement('a'); a.href = dataUrl; a.download = name; document.body.append(a); a.click(); a.remove(); return 'saved';
  } catch { return 'failed'; }
}
