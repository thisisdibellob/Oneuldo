import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { Children, createContext, Fragment, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { c, f, shadow } from './theme';
import { useMotionAllowed, useRevealProgress } from './DashboardMotion';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 20, color = c.brandDeep }: { name: IconName; size?: number; color?: string }) { return <Ionicons name={name} size={size} color={color} />; }

type Tone = 'primary' | 'secondary' | 'neutral' | 'ghost' | 'danger' | 'dangerText';
const toneColors: Record<Tone, [string, string, string]> = {
  // [배경, 글자, 눌렀을 때 배경]
  primary: [c.brandDeep, '#FFFFFF', '#155A42'], secondary: [c.mint, c.brandInk, '#D5F0E1'],
  neutral: [c.canvas, c.ink, '#ECEEF0'], ghost: ['transparent', c.sub, c.canvas],
  danger: [c.redSoft, c.red, '#F6DFDA'], dangerText: ['transparent', c.red, c.redSoft],
};
// 누르면 살짝 작아졌다가 탄력 있게 돌아오는 버튼.
export function Button({ label, onPress, icon, tone = 'primary', disabled = false, busy = false, compact = false, title, grow = false }: {
  label: string; onPress: () => void; icon?: IconName; tone?: Tone; disabled?: boolean; busy?: boolean; compact?: boolean; title?: string; grow?: boolean;
}) {
  const [bg, fg, pressedBg] = toneColors[tone];
  const scale = useRef(new Animated.Value(1)).current, nudge = useRef(new Animated.Value(0)).current, [down, setDown] = useState(false);
  const arrow = icon === 'arrow-forward';
  const hoverTo = (v: number) => { if (arrow) Animated.timing(nudge, { toValue: v, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start(); };
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 50, bounciness: v === 1 ? 6 : 0 }).start();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy}
    onPress={onPress} onPressIn={() => { setDown(true); to(.96); hoverTo(1); }} onPressOut={() => { setDown(false); to(1); hoverTo(0); }} onHoverIn={() => hoverTo(1)} onHoverOut={() => hoverTo(0)} style={grow ? { flex: 1 } : undefined}>
    <Animated.View style={[u.button, compact && u.buttonCompact, { backgroundColor: down ? pressedBg : bg, transform: [{ scale }] }, (disabled || busy) && { opacity: .45 }]}>
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon ? <Animated.View style={{ transform: [{ translateX: nudge.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) }] }}><Icon name={icon} size={compact ? 16 : 18} color={fg} /></Animated.View> : null}
      <Text style={{ fontFamily: f.semibold, fontSize: compact ? 13 : 15, color: fg }}>{title ?? label}</Text>
    </Animated.View>
  </Pressable>;
}

export function IconButton({ icon, label, onPress, tone = 'plain' }: { icon: IconName; label: string; onPress: () => void; tone?: 'plain' | 'soft' }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [u.iconButton, tone === 'soft' && { backgroundColor: c.canvas }, pressed && { backgroundColor: c.lineSoft }]}>
    <Icon name={icon} size={20} color={c.sub} />
  </Pressable>;
}

export function Card({ children, style, testID, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string; tint?: string }) {
  // 모바일은 화면이 좁아 카드 안쪽 여백을 조금 줄인다.
  const narrow = useWindowDimensions().width < 1024;
  return <View testID={testID} style={[u.card, narrow && { padding: 18 }, tint ? { backgroundColor: tint, boxShadow: [] } : null, style]}>{children}</View>;
}

export function Pill({ children, tone = 'neutral', icon }: { children: ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'sky' | 'red' | 'onTint'; icon?: IconName }) {
  const map = { neutral: [c.lineSoft, c.sub], green: [c.mint, c.brandInk], amber: [c.amber, c.amberInk], sky: [c.sky, c.skyInk], red: [c.redSoft, c.red], onTint: ['rgba(255,255,255,0.8)', c.brandInk] } as const;
  const [bg, fg] = map[tone];
  return <View style={[u.pill, { backgroundColor: bg }]}>{icon && <Icon name={icon} size={13} color={fg} />}<Text style={{ fontFamily: f.semibold, fontSize: 14, color: fg }}>{children}</Text></View>;
}

// 기간·탭 전환용 분할 버튼. 각 항목은 버튼 역할과 선택 상태를 가진다.
// 회색 바탕 위에서 선택된 흰 칸이 옆으로 미끄러지는 선택 버튼 묶음.
// 흰 칸 위치는 앞 칸들의 너비를 더해 계산한다(옆 칸 너비가 바뀌어도 어긋나지 않게).
type SegApi = { report: (i: number, w: number) => void; select: (i: number) => void };
const SegContext = createContext<SegApi | null>(null), SegIndex = createContext(0);
const SEG_PAD = 4;
export function Segmented({ children }: { children: ReactNode }) {
  const motion = useMotionAllowed(), x = useRef(new Animated.Value(0)).current, w = useRef(new Animated.Value(0)).current, [ready, setReady] = useState(false);
  const widths = useRef<number[]>([]), sel = useRef(-1), shown = useRef(-1);
  const sync = () => {
    const i = sel.current, ws = widths.current; if (i < 0) return; for (let k = 0; k <= i; k++) if (typeof ws[k] !== 'number') return;
    const nx = SEG_PAD + ws.slice(0, i).reduce((a, b) => a + b, 0), nw = ws[i];
    if (shown.current < 0 || shown.current === i || !motion) { x.setValue(nx); w.setValue(nw); setReady(true); }
    else { const cfg = { speed: 22, bounciness: 2, useNativeDriver: false }; Animated.parallel([Animated.spring(x, { toValue: nx, ...cfg }), Animated.spring(w, { toValue: nw, ...cfg })]).start(); }
    shown.current = i;
  };
  const api = useRef<SegApi>({ report: () => {}, select: () => {} }).current;
  api.report = (i, v) => { widths.current[i] = v; sync(); };
  api.select = i => { sel.current = i; sync(); };
  return <View style={u.segmented}>
    <Animated.View pointerEvents="none" style={[u.segThumb, { opacity: ready ? 1 : 0, left: x, width: w }]} />
    <SegContext.Provider value={api}>{Children.toArray(children).map((child, i) => <SegIndex.Provider key={i} value={i}>{child}</SegIndex.Provider>)}</SegContext.Provider>
  </View>;
}
export function Choice({ label, selected, onPress, accessibilityLabel, icon }: { label: string; selected: boolean; onPress: () => void; accessibilityLabel?: string; icon?: IconName }) {
  const seg = useContext(SegContext), index = useContext(SegIndex), [minW, setMinW] = useState<number>();
  useEffect(() => { if (selected) seg?.select(index); }, [selected, seg, index]);
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ selected }} onPress={onPress}
    // 칸 너비를 정수 픽셀로 고정해 흰 칸과 칸 사이에 소수점 오차가 생기지 않게 한다
    onLayout={seg ? e => { const v = e.nativeEvent.layout.width; if (minW == null && v % 1 !== 0) { setMinW(Math.ceil(v)); return; } if (minW == null && Platform.OS === 'web') { setMinW(Math.round(v) + 1); return; } seg.report(index, v); } : undefined}
    style={[u.choice, minW != null && { width: minW }, selected && !seg && u.choiceOn]}>
    {icon && <Icon name={icon} size={16} color={selected ? c.ink : c.muted} />}
    {/* 굵은 글씨 폭을 미리 잡아 두어, 선택이 바뀌어도 칸 크기와 여백이 그대로다 */}
    <View style={{ alignItems: 'center' }}>
      <Text style={[u.choiceText, { fontFamily: selected ? f.semibold : f.medium, color: selected ? c.ink : c.muted }]}>{label}</Text>
      <Text aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[u.choiceText, { fontFamily: f.semibold, height: 0, opacity: 0, overflow: 'hidden' }]}>{label}</Text>
    </View>
  </Pressable>;
}
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
    style={[u.chip, selected && { backgroundColor: c.ink, borderColor: c.ink }]}>
    <Text style={{ fontSize: 13, fontFamily: f.semibold, color: selected ? '#FFFFFF' : c.sub }}>{label}</Text>
  </Pressable>;
}

export function SectionTitle({ title, subtitle, action, spacing = 18, info }: { title: string; subtitle?: string; action?: ReactNode; spacing?: number; info?: string }) {
  return <View style={[u.row, { marginBottom: spacing, justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', zIndex: 10 }]}>
    <View style={{ flexShrink: 1, gap: 4 }}>
      <View style={[u.row, { gap: 6 }]}><Text style={u.section}>{title}</Text>{info && <InfoTip text={info} />}</View>
      {subtitle && <Text style={u.small}>{subtitle}</Text>}
    </View>{action}
  </View>;
}

// 동그라미 i 아이콘. 마우스를 올리면(휴대폰은 누르면) 설명 말풍선이 부드럽게 나타난다.
export function InfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false), v = useRef(new Animated.Value(0)).current;
  const { width: screen } = useWindowDimensions(), anchor = useRef<View>(null);
  const [iconX, setIconX] = useState(0), [bubbleW, setBubbleW] = useState(0);
  useEffect(() => { Animated.timing(v, { toValue: open ? 1 : 0, duration: open ? 200 : 140, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start(); }, [open, v]);
  const show = (next: boolean) => { if (next) anchor.current?.measureInWindow(x => setIconX(x)); setOpen(next); };
  // 카드는 화면에서 16px 안쪽에 있으므로, 말풍선은 카드 가장자리보다 10px 더 안쪽(카드 안 여백 18px보다 작게)에 머문다.
  const gutter = 26, frameW = Math.min(360, screen - gutter * 2);
  const start = iconX - 6, overflow = start + bubbleW - (screen - gutter);
  const shift = Math.max(gutter - start, overflow > 0 ? -overflow : 0);
  return <View ref={anchor} collapsable={false} style={{ zIndex: 20 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={text} onHoverIn={() => show(true)} onHoverOut={() => show(false)} onPress={() => show(!open)} hitSlop={8}
      style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="information-circle-outline" size={19} color={open ? c.sub : c.faint} />
    </Pressable>
    {/* 넓은 투명 틀 안에서 말풍선이 글자 길이에 맞게 줄어든다 */}
    <View pointerEvents="none" style={[u.tipFrame, { width: frameW, left: -6 + shift }]}>
      <Animated.View onLayout={e => setBubbleW(e.nativeEvent.layout.width)} style={[u.tip, { maxWidth: frameW, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [.97, 1] }) }] }]}>
        <Text style={{ fontFamily: f.medium, fontSize: 14, lineHeight: 20, color: '#666666' }}>{text}</Text>
      </Animated.View>
    </View>
  </View>;
}

// 빈 화면: 아이콘이 톡 커지며 나타나고 글자가 뒤따라 떠오른다.
export function Empty({ title, body, action, icon = 'leaf-outline' }: { title: string; body: string; action?: ReactNode; icon?: IconName }) {
  const motion = useMotionAllowed(), pop = useRef(new Animated.Value(motion ? 0 : 1)).current, text = useRevealProgress(title, 480, 120);
  useEffect(() => { if (!motion) { pop.setValue(1); return; } pop.setValue(0); Animated.spring(pop, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 12, bounciness: 9 }).start(); }, [motion, pop, title]);
  return <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 16, gap: 10 }}>
    <Animated.View style={[u.emptyIcon, { opacity: pop.interpolate({ inputRange: [0, .4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [.6, 1] }) }] }]}><Icon name={icon} size={24} color={c.brand} /></Animated.View>
    <Animated.View style={{ alignItems: 'center', gap: 10, opacity: text, transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      <Text style={[u.section, { textAlign: 'center', fontSize: 17 }]}>{title}</Text>
      <Text style={[u.body, { textAlign: 'center', maxWidth: 360 }]}>{body}</Text>{action && <View style={{ marginTop: 6 }}>{action}</View>}
    </Animated.View>
  </View>;
}

export function AlertMessage({ message, tone = 'info' }: { message: string; tone?: 'info' | 'note' }) {
  return <View accessibilityRole="alert" style={[u.alert, tone === 'note' && { backgroundColor: c.canvas }]}>
    <Icon name="information-circle-outline" size={19} color={tone === 'note' ? c.muted : c.brandDeep} />
    <Text style={[u.body, { color: tone === 'note' ? c.muted : c.ink, flex: 1, fontSize: 14, lineHeight: 21 }]}>{message}</Text>
  </View>;
}

export function Avatar({ initials, color, size = 36 }: { initials: string; color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontFamily: f.brand, fontSize: size * .42, color: c.ink }}>{initials}</Text>
  </View>;
}

const native = Platform.OS !== 'web';
// 정보 사이 구분. 기본은 가운뎃점, bar를 주면 옅은 세로선(페이지 제목 아래에만 사용).
export function Meta({ parts, bar = false, barColor = '#D6D9DC' }: { parts: (string | false | null | undefined)[]; bar?: boolean; barColor?: string }) {
  return <>{parts.filter(Boolean).map((part, i) => <Fragment key={i}>{i > 0 && (bar ? <Text style={{ color: barColor }}>{'  |  '}</Text> : ' · ')}{part}</Fragment>)}</>;
}
// 텍스트 링크보다 분명한 작은 버튼. 마우스를 올리면 아주 살짝 떠오르고 화살표가 앞으로 움직인다.
export function LinkButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  const [hover, setHover] = useState(false), [down, setDown] = useState(false);
  const v = useRef(new Animated.Value(0)).current, press = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: hover ? 1 : 0, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start(); }, [hover, v]);
  useEffect(() => { Animated.timing(press, { toValue: down ? 1 : 0, duration: 110, useNativeDriver: native }).start(); }, [down, press]);
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}
    onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)}>
    <Animated.View style={[u.linkButton, hover && { backgroundColor: '#ECEEF0' }, { transform: [
      { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) },
      { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) },
    ] }]}>
      <Text style={{ fontFamily: f.semibold, fontSize: 15, color: c.ink }}>{label}</Text>
      <Animated.View style={{ transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) }] }}><MaterialIcons name="arrow-forward" size={18} color={c.ink} /></Animated.View>
    </Animated.View>
  </Pressable>;
}
// 새로고침: 누르면 아이콘이 한 바퀴 돈다.
export function RefreshButton({ label, onPress }: { label: string; onPress: () => void }) {
  const spin = useRef(new Animated.Value(0)).current, [hover, setHover] = useState(false);
  const run = () => { spin.setValue(0); Animated.timing(spin, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start(); onPress(); };
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
    style={({ pressed }) => [u.refresh, (hover || pressed) && { backgroundColor: '#E5E7E9' }]}>
    <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}><Icon name="refresh" size={19} color={c.sub} /></Animated.View>
  </Pressable>;
}

export const u = StyleSheet.create({
  tipFrame: { position: 'absolute', top: 28, alignItems: 'flex-start' },
  tip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#EFEFEF', boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.06), 0 6px 16px rgba(0, 0, 0, 0.08)' },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingLeft: 14, paddingRight: 12, borderRadius: 10, backgroundColor: c.canvas },
  refresh: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEEFF1' },
  row: { flexDirection: 'row', alignItems: 'center' },
  card: { backgroundColor: c.paper, borderRadius: 22, padding: 24, ...shadow },
  section: { fontFamily: f.bold, fontSize: 18, color: c.ink, lineHeight: 26, letterSpacing: -.4 },
  body: { fontFamily: f.regular, fontSize: 15, color: c.sub, lineHeight: 24 },
  small: { fontFamily: f.regular, fontSize: 13, color: c.muted, lineHeight: 19 },
  label: { fontFamily: f.semibold, fontSize: 14, color: c.muted },
  button: { minHeight: 48, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  buttonCompact: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  iconButton: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  segmented: { flexDirection: 'row', backgroundColor: '#EEEFF1', borderRadius: 11, padding: 4, alignSelf: 'flex-start' },
  choice: { minHeight: 36, paddingHorizontal: 17, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  segThumb: { position: 'absolute', top: 4, bottom: 4, borderRadius: 8, backgroundColor: c.paper },
  choiceText: { fontSize: 14, lineHeight: 20, ...(Platform.OS === 'web' ? { whiteSpace: 'nowrap' } as object : {}) },
  choiceOn: { backgroundColor: c.paper },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, justifyContent: 'center' },
  alert: { backgroundColor: c.mint, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { minHeight: 52, borderRadius: 14, paddingHorizontal: 16, backgroundColor: c.canvas, fontFamily: f.regular, color: c.ink, fontSize: 15 },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
