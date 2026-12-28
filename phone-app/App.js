import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, Easing, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { GAMES } from './src/games';
import { openSave } from './src/saves';
import { wire } from './src/bridge';

const OPEN = Easing.bezier(0.2, 0.9, 0.25, 1);
const quiet = p => { p?.catch?.(() => {}); };
let lastBuzz = 0;

function buzz(p) {
  const list = (Array.isArray(p) ? p : [p]).map(Number).filter(n => n > 0), now = Date.now();
  if (!list.length || now - lastBuzz < 45) return;
  lastBuzz = now;
  const ms = Math.max(...list.filter((_, i) => i % 2 === 0));
  if (list.length >= 5) return quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  if (ms < 9) return quiet(Haptics.selectionAsync());
  const { Light, Medium, Heavy } = Haptics.ImpactFeedbackStyle;
  quiet(Haptics.impactAsync(ms < 20 ? Light : ms < 40 ? Medium : Heavy));
}

async function sharePicture({ dataUrl, name }) {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/s.exec(dataUrl || '');
  if (!m) return;
  const type = m[1] === 'jpg' ? 'jpeg' : m[1], stem = String(name || 'picture').replace(/\.[a-z]+$/i, '').replace(/[^\w-]+/g, '-').slice(0, 60) || 'picture';
  const f = new File(Paths.cache, `${stem}-${Date.now()}.${type === 'jpeg' ? 'jpg' : type}`);
  await f.write(m[2], { encoding: 'base64' });
  await Sharing.shareAsync(f.uri, { mimeType: `image/${type}`, dialogTitle: 'Save picture' });
}

function Tile({ game, style, hidden, onOpen }) {
  const ref = useRef(null), press = useRef(new Animated.Value(0)).current;
  const to = v => Animated.spring(press, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v ? 0 : 8 }).start();
  return (
    <Animated.View style={[style, { opacity: hidden ? 0 : 1, transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) }] }]}>
      <Pressable ref={ref} accessibilityRole="button" accessibilityLabel={`Play ${game.name}`} style={[styles.tile, { backgroundColor: game.color }]}
        onPressIn={() => to(1)} onPressOut={() => to(0)}
        onPress={() => { quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)); ref.current?.measureInWindow((x, y, w, h) => onOpen(game, { x, y, w, h })); }}>
        <Image source={game.poster} style={styles.fill} resizeMode="cover" fadeDuration={0} />
      </Pressable>
    </Animated.View>
  );
}

function Player({ game, from, onGone }) {
  const win = useWindowDimensions(), inset = useSafeAreaInsets();
  const grow = useRef(new Animated.Value(0)).current, cover = useRef(new Animated.Value(1)).current;
  const [html, setHtml] = useState(null), [run, setRun] = useState(0), [stuck, setStuck] = useState(false);
  const save = useRef(null), ready = useRef(false), leaving = useRef(false);

  const load = useCallback(async () => {
    setStuck(false); ready.current = false; cover.setValue(1);
    save.current?.flush(); save.current = openSave(game.id);
    try {
      const a = Asset.fromModule(game.page); await a.downloadAsync();
      const text = await new File(a.localUri).text();
      if (!leaving.current) { setHtml(wire(text, save.current.data)); setRun(n => n + 1); }
    } catch (e) { console.warn('load failed', game.id, e?.message); setStuck(true); }
  }, [game, cover]);

  useEffect(() => {
    Animated.timing(grow, { toValue: 1, duration: 420, easing: OPEN, useNativeDriver: false }).start(load);
    const st = AppState.addEventListener('change', s => { if (s !== 'active') save.current?.flush(); });
    return () => { st.remove(); save.current?.flush(); };
  }, [grow, load]);

  useEffect(() => { if (!html) return; const t = setTimeout(() => { if (!ready.current) setStuck(true); }, 15000); return () => clearTimeout(t); }, [html, run]);

  const leave = useCallback(() => {
    if (leaving.current) return; leaving.current = true; save.current?.flush(); setStuck(false);
    Animated.timing(cover, { toValue: 1, duration: 180, useNativeDriver: true }).start(() => {
      setHtml(null);
      Animated.timing(grow, { toValue: 0, duration: 340, easing: OPEN, useNativeDriver: false }).start(onGone);
    });
  }, [cover, grow, onGone]);

  useEffect(() => { const b = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; }); return () => b.remove(); }, [leave]);

  const onMessage = e => {
    let m; try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === 'save') save.current?.set(m.k, m.v);
    else if (m.type === 'clear') save.current?.clear();
    else if (m.type === 'buzz') buzz(m.p);
    else if (m.type === 'exit') leave();
    else if (m.type === 'savePicture') sharePicture(m).catch(err => console.warn('picture', err?.message));
    else if (m.type === 'oops') console.warn(game.id, m.m);
    else if (m.type === 'ready' && !ready.current && !leaving.current) { ready.current = true; setStuck(false); console.log('ready', game.id); Animated.timing(cover, { toValue: 0, duration: 320, useNativeDriver: true }).start(); }
  };

  const mix = (a, b) => grow.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  return (
    <Animated.View style={[styles.player, { backgroundColor: game.color, left: mix(from.x, 0), top: mix(from.y, 0), width: mix(from.w, win.width), height: mix(from.h, win.height), borderRadius: mix(26, 0) }]}>
      {html && (
        <WebView key={run} style={[styles.fill, { backgroundColor: game.color }]} containerStyle={{ backgroundColor: game.color }}
          source={{ html, baseUrl: `https://${game.id}.arcade.local/` }} originWhitelist={['*']}
          onShouldStartLoadWithRequest={r => r.url === 'about:blank' || r.url.startsWith(`https://${game.id}.arcade.local`)}
          onMessage={onMessage} onError={() => setStuck(true)} onContentProcessDidTerminate={load} onRenderProcessGone={load}
          allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} scrollEnabled={false} bounces={false} overScrollMode="never"
          contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} allowsLinkPreview={false} hideKeyboardAccessoryView
          keyboardDisplayRequiresUserAction={false} setSupportMultipleWindows={false} webviewDebuggingEnabled={__DEV__} />
      )}
      <Animated.View pointerEvents="none" style={[styles.fill, { opacity: cover, backgroundColor: game.color }]}>
        <Image source={game.poster} style={styles.fill} resizeMode="cover" fadeDuration={0} />
      </Animated.View>
      {stuck && (
        <View style={[styles.stuck, { paddingBottom: inset.bottom + 28 }]}>
          <Text style={styles.stuckText}>{game.name} didn’t open.</Text>
          <Pressable accessibilityRole="button" style={styles.go} onPress={load}><Text style={styles.goText}>Try again</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.back} onPress={leave}><Text style={styles.backText}>All games</Text></Pressable>
        </View>
      )}
    </Animated.View>
  );
}

function Shelf() {
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), [open, setOpen] = useState(null), gone = useCallback(() => setOpen(null), []);
  const wide = width > height, pad = 12, gap = 12, cols = wide ? 4 : 2, rows = wide ? 1 : 2;
  const top = Math.max(inset.top, pad) + (wide ? 0 : 4), bottom = Math.max(inset.bottom, pad), left = Math.max(inset.left, pad), right = Math.max(inset.right, pad);
  const w = Math.floor((width - left - right - gap * (cols - 1)) / cols), h = Math.floor((height - top - bottom - gap * (rows - 1)) / rows);
  return (
    <View style={styles.room}>
      <StatusBar style="light" hidden={!!open} animated />
      {GAMES.map((g, i) => (
        <Tile key={g.id} game={g} hidden={open?.game.id === g.id} onOpen={(game, from) => setOpen(o => o || { game, from })}
          style={{ position: 'absolute', width: w, height: h, left: left + (i % cols) * (w + gap), top: top + Math.floor(i / cols) * (h + gap) }} />
      ))}
      {open && <Player key={open.game.id} game={open.game} from={open.from} onGone={gone} />}
    </View>
  );
}

export default function App() { return <SafeAreaProvider><Shelf /></SafeAreaProvider>; }

const styles = StyleSheet.create({
  room: { flex: 1, backgroundColor: '#07080c' },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
  tile: { flex: 1, borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden' },
  player: { position: 'absolute', overflow: 'hidden', borderCurve: 'continuous' },
  stuck: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 28, paddingHorizontal: 24, alignItems: 'center', gap: 12, backgroundColor: 'rgba(7,8,12,0.92)' },
  stuckText: { color: '#fff', fontSize: 18, fontWeight: '600', marginBottom: 4 },
  go: { alignSelf: 'stretch', maxWidth: 420, height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  goText: { color: '#07080c', fontSize: 17, fontWeight: '700' },
  back: { height: 48, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  backText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
