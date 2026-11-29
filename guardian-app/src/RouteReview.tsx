import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { actionLabel, clippedRoute, routePointAt, time, type RouteSnapshot } from './domain';
import { Button, Icon, Meta, u } from './ui';
import { c, f } from './theme';

const fixtureStyle = {
  shelf: { bg: '#E6EEE8', fg: '#3D5246' },
  checkout: { bg: c.amber, fg: c.amberInk },
  entrance: { bg: c.brandDeep, fg: '#FFFFFF' },
  exit: { bg: '#5E6E66', fg: '#FFFFFF' },
} as const;

export function RouteReview({ route }: { route: RouteSnapshot }) {
  const [width, setWidth] = useState(300), [seconds, setSeconds] = useState(route.durationSeconds), [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(2), [selected, setSelected] = useState<string | null>(null);
  const reduced = useRef(false), current = useRef(seconds); current.current = seconds;
  useEffect(() => { let alive = true; void AccessibilityInfo.isReduceMotionEnabled().then(v => { if (alive) reduced.current = v; }); const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', v => { reduced.current = v; if (v) setPlaying(false); }); return () => { alive = false; sub.remove(); }; }, []);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') setPlaying(false); }); return () => sub.remove(); }, []);
  useEffect(() => {
    if (!playing) return;
    let frame = 0, started: number | null = null, last = 0; const from = current.current;
    const tick = (stamp: number) => { if (started === null) started = stamp; const next = Math.min(route.durationSeconds, from + (stamp - started) / 1000 * speed); if (stamp - last >= (reduced.current ? 200 : 33) || next === route.durationSeconds) { setSeconds(next); last = stamp; } if (next < route.durationSeconds) frame = requestAnimationFrame(tick); else setPlaying(false); };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [playing, speed, route.durationSeconds]);
  const scale = width / route.width, points = clippedRoute(route.points, seconds), position = route.actions.find(a => a.id === selected) ?? routePointAt(route.points, seconds);
  const choose = (id: string, elapsedSeconds: number) => { setPlaying(false); setSelected(id); setSeconds(elapsedSeconds); };
  const progress = route.durationSeconds ? seconds / route.durationSeconds : 0;
  return <View testID="route-review" style={{ gap: 16 }}>
    <View testID="route-map" onLayout={e => setWidth(Math.max(1, e.nativeEvent.layout.width))} style={[s.map, { aspectRatio: route.width / route.height }]}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height: route.height * scale }}>
        {route.fixtures.map(rect => { const tone = fixtureStyle[rect.kind]; return <View key={rect.id} style={{ position: 'absolute', left: rect.x * scale, top: rect.y * scale, width: rect.width * scale, height: rect.height * scale, borderRadius: 10 * Math.min(1, scale * 1.6), backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: f.semibold, fontSize: Math.max(10, Math.min(13, 20 * scale)), color: tone.fg, textAlign: 'center' }}>{rect.label}</Text></View>; })}
        {points.slice(1).map((b, i) => { const a = points[i]; if (a.segment !== b.segment) return null; const length = Math.hypot(b.x - a.x, b.y - a.y) * scale; if (length < .1) return null; return <View key={i} style={{ position: 'absolute', left: (a.x + b.x) / 2 * scale - length / 2 - 2.5, top: (a.y + b.y) / 2 * scale - 2.5, width: length + 5, height: 5, borderRadius: 3, backgroundColor: c.brand, opacity: .85, transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }] }} />; })}
        {position && <View testID="route-position" style={[s.positionDot, { left: position.x * scale - 9, top: position.y * scale - 9 }]} />}
      </View>
      {route.actions.filter(a => a.elapsedSeconds <= seconds).map((a, i) => <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={`${i + 1}. ${a.label} ${time(a.elapsedSeconds)}`} onPress={() => choose(a.id, a.elapsedSeconds)}
        style={[s.marker, { left: a.x * scale - 11 + (i % 3 - 1) * 14, top: a.y * scale - 26 - Math.floor(i % 3 / 2) * 8 }, selected === a.id && { backgroundColor: c.ink, transform: [{ scale: 1.15 }] }]}>
        <Text style={{ color: '#fff', fontFamily: f.bold, fontSize: 11 }}>{i + 1}</Text>
      </Pressable>)}
    </View>

    <View style={{ gap: 8 }}>
      <View style={s.progressTrack}><View style={[s.progressFill, { width: `${progress * 100}%` }]} /></View>
      <View style={[u.row, { justifyContent: 'space-between' }]}>
        <Text style={u.small}>이동 경로 재생</Text>
        <Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.ink, fontVariant: ['tabular-nums'] }}>{time(seconds)} / {time(route.durationSeconds)}</Text>
      </View>
    </View>
    <View style={[u.row, { gap: 8, flexWrap: 'wrap' }]}>
      <Button compact label={playing ? '경로 일시정지' : '경로 재생'} title={playing ? '일시정지' : '재생'} icon={playing ? 'pause' : 'play'} onPress={() => { setSelected(null); if (!playing && seconds >= route.durationSeconds) setSeconds(0); setPlaying(v => !v); }} disabled={!route.points.length} />
      <Button compact label="처음" icon="play-skip-back-outline" tone="secondary" onPress={() => { setPlaying(false); setSeconds(0); setSelected(null); }} />
      <Button compact label="전체" icon="scan-outline" tone="secondary" onPress={() => { setPlaying(false); setSeconds(route.durationSeconds); setSelected(null); }} />
      <Button compact label={`${speed}배속`} icon="speedometer-outline" tone="ghost" onPress={() => setSpeed(v => v === 2 ? 1 : 2)} />
    </View>
    <Text style={u.small}>선은 이동 경로, 번호는 행동 위치예요. 재생하면 이동 순서대로 이어져요.</Text>

    <View style={{ gap: 2, marginTop: 4 }}>
      <Text style={[u.label, { marginBottom: 8 }]}>행동 순서</Text>
      {route.actions.map((a, i) => { const on = selected === a.id, reached = a.elapsedSeconds <= seconds; return <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={`${a.label} 위치 보기`} onPress={() => choose(a.id, a.elapsedSeconds)}
        style={({ pressed }) => [s.event, (on || pressed) && { backgroundColor: c.canvas }]}>
        <View style={s.rail}>
          <View style={[s.number, reached ? { backgroundColor: on ? c.ink : c.brand } : { backgroundColor: c.lineSoft }]}><Text style={{ fontFamily: f.bold, color: reached ? '#fff' : c.muted, fontSize: 11 }}>{i + 1}</Text></View>
          {i < route.actions.length - 1 && <View style={s.railLine} />}
        </View>
        <View style={{ flex: 1, gap: 2, paddingVertical: 10 }}>
          <Text style={{ fontFamily: f.medium, fontSize: 14, color: c.ink, lineHeight: 20 }}>{a.label}</Text>
          <Text style={u.small}><Meta parts={[actionLabel[a.kind], a.positionSource === 'last-known' && '마지막 확인 위치']} /></Text>
        </View>
        <Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.muted, fontVariant: ['tabular-nums'] }}>{time(a.elapsedSeconds)}</Text>
        <Icon name="locate-outline" size={16} color={on ? c.brandDeep : c.faint} />
      </Pressable>; })}
      {!route.actions.length && <Text style={u.body}>이 기록에는 행동 위치 표시가 없어요.</Text>}
    </View>
  </View>;
}
const s = StyleSheet.create({
  map: { width: '100%', maxWidth: 540, alignSelf: 'center', borderRadius: 20, backgroundColor: c.canvas, overflow: 'hidden', borderWidth: 1, borderColor: c.lineSoft },
  positionDot: { position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: c.brandDeep, borderWidth: 3, borderColor: '#fff', boxShadow: '0 0 0 6px rgba(18, 160, 122, 0.22)' },
  marker: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: c.brandDeep, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: c.lineSoft, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: c.brand },
  event: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, borderRadius: 12 },
  rail: { width: 24, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  railLine: { position: 'absolute', top: '50%', marginTop: 12, bottom: -12, width: 2, backgroundColor: c.lineSoft },
  number: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
});
