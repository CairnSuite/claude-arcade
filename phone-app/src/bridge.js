// Runs inside the page before the game does. Gives it a lasting localStorage and real haptics.
const shim = `(function(){
  var S = __DATA__, post = function(o){ try { window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (e) {} };
  var api = {
    getItem: function(k){ k = String(k); return Object.prototype.hasOwnProperty.call(S, k) ? S[k] : null; },
    setItem: function(k, v){ k = String(k); v = String(v); if (S[k] === v) return; S[k] = v; post({ type: 'save', k: k, v: v }); },
    removeItem: function(k){ k = String(k); if (!(k in S)) return; delete S[k]; post({ type: 'save', k: k, v: null }); },
    clear: function(){ S = {}; post({ type: 'clear' }); },
    key: function(i){ var k = Object.keys(S); return i < k.length ? k[i] : null; }
  };
  Object.defineProperty(api, 'length', { get: function(){ return Object.keys(S).length; } });
  try { Object.defineProperty(window, 'localStorage', { configurable: true, value: api }); } catch (e) {}
  try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: function(p){ post({ type: 'buzz', p: p }); return true; } }); } catch (e) {}
  window.addEventListener('error', function(e){ post({ type: 'oops', m: String(e.message) + ' @' + e.lineno }); });
  window.addEventListener('unhandledrejection', function(e){ post({ type: 'oops', m: String(e.reason && e.reason.message || e.reason) }); });
  window.addEventListener('load', function(){ setTimeout(function(){ requestAnimationFrame(function(){ requestAnimationFrame(function(){ post({ type: 'ready' }); }); }); }, 250); });
})();`;

export function wire(html, data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const tag = '<script>' + shim.replace('__DATA__', () => json) + '</script>';
  const at = html.search(/<head[^>]*>/i);
  if (at < 0) return tag + html;
  const end = html.indexOf('>', at) + 1;
  return html.slice(0, end) + tag + html.slice(end);
}
