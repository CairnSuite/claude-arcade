// Loads dist/app.html from a string in WKWebView (Safari's engine), the way an Expo app's WebView does, and runs a script of steps.
//   swiftc -O tools/webkit-check.swift -o /tmp/wk && /tmp/wk dist/app.html outDir steps.json [width height]
// steps.json: [{"js":"async body, may return a value"}, {"shot":"name.png"}, {"wait":1.5}, {"until":"expression","max":20},
//   {"reload":true}]   reload = the app is killed and reopened: a brand new page, with the lasting storage the app would supply
import AppKit
import WebKit
let a = CommandLine.arguments, html = try! String(contentsOfFile: a[1], encoding: .utf8), out = a[2]
let steps = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[3]))) as! [[String: Any]]
let W = a.count > 4 ? Double(a[4])! : 390, H = a.count > 5 ? Double(a[5])! : 844
setvbuf(stdout, nil, _IOLBF, 0)
final class D: NSObject, WKScriptMessageHandler, WKNavigationDelegate, NSApplicationDelegate {
  var win: NSWindow!, web: WKWebView!, store = "{}", started = false, loaded: CheckedContinuation<Void, Never>?
  func applicationDidFinishLaunching(_ n: Notification) {
    let c = WKWebViewConfiguration(), u = c.userContentController; u.add(self, name: "rn"); u.add(self, name: "log")
    c.mediaTypesRequiringUserActionForPlayback = []
    prime(u)
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: W, height: H), configuration: c); web.navigationDelegate = self
    let s = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:"); if web.responds(to: s) { typealias F = @convention(c) (AnyObject, Selector, Bool) -> Void; unsafeBitCast(web.method(for: s), to: F.self)(web, s, false) }
    win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: W, height: H), styleMask: .borderless, backing: .buffered, defer: false); win.contentView = web; win.orderBack(nil)
    web.loadHTMLString(html, baseURL: nil)
  }
  func prime(_ u: WKUserContentController) {
    u.removeAllUserScripts()
    u.addUserScript(WKUserScript(source: """
      (()=>{const m=new Map(Object.entries(\(store))),o={getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>{m.set(String(k),String(v))},removeItem:k=>{m.delete(String(k))},clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}};
        Object.defineProperty(window,'localStorage',{value:o,configurable:true});window.__dump=()=>JSON.stringify(Object.fromEntries(m))})();
      window.ReactNativeWebView={postMessage:m=>webkit.messageHandlers.rn.postMessage(String(m))};
      for(const k of ['error','warn'])console[k]=(...x)=>webkit.messageHandlers.log.postMessage(k+': '+x.join(' '));
      addEventListener('error',e=>webkit.messageHandlers.log.postMessage('uncaught: '+e.message+' line '+e.lineno));
      addEventListener('unhandledrejection',e=>webkit.messageHandlers.log.postMessage('rejection: '+(e.reason&&e.reason.stack||e.reason)));
      """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
  }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { let s = "\(m.body)"; print(m.name == "rn" ? "APP <- " + s.prefix(110) + (s.count > 110 ? "... (\(s.count) chars)" : "") : "PAGE " + s) }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { if started { loaded?.resume(); loaded = nil; return }; started = true; Task { @MainActor in await run(); exit(0) } }
  func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { print("LOAD FAILED \(e)"); exit(1) }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { print("PAGE PROCESS DIED"); exit(1) }
  func js(_ s: String) async -> Any? { do { return try await web.callAsyncJavaScript(s, arguments: [:], in: nil, contentWorld: .page) } catch { print("JS ERROR \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error)"); return nil } }
  @MainActor func run() async {
    for s in steps {
      if let x = s["js"] as? String { if let r = await js(x) { print("-> \(r)") } }
      if let t = s["wait"] as? Double { try? await Task.sleep(nanoseconds: UInt64(t * 1e9)) }
      if let x = s["until"] as? String { let t = Date(); var ok = false; while !ok && Date().timeIntervalSince(t) < (s["max"] as? Double ?? 20) { ok = (await js("try{return !!(\(x))}catch(e){return false}") as? Bool) ?? false; if !ok { try? await Task.sleep(nanoseconds: 80_000_000) } }; if !ok { print("TIMEOUT \(x)") } }
      if s["reload"] != nil { store = (await js("return __dump()") as? String) ?? "{}"; print("reopened with \(store.count) chars saved"); prime(web.configuration.userContentController); await withCheckedContinuation { c in loaded = c; web.loadHTMLString(html, baseURL: nil) } }
      if let n = s["shot"] as? String { if let i = try? await web.takeSnapshot(configuration: nil), let t = i.tiffRepresentation, let b = NSBitmapImageRep(data: t) { try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: out + "/" + n)) } }
    }
  }
}
let app = NSApplication.shared, d = D(); app.delegate = d; app.setActivationPolicy(.accessory)
DispatchQueue.main.asyncAfter(deadline: .now() + 100) { print("GAVE UP after 100s"); exit(2) }
app.run()
