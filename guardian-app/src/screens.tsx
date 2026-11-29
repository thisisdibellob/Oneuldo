import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { dateLabel, gameLabel, time, type Child, type Report } from './domain';
import { AlertMessage, Avatar, Button, Card, Choice, Empty, Icon, IconButton, LinkButton, Meta, Pill, SectionTitle, Segmented, u } from './ui';
import { c, f, gameTone, shadowHover, shadowLift } from './theme';
import { DashboardReveal, Rise, easeOut, nativeDriver, useCountUp, useMotionAllowed, useRevealProgress } from './DashboardMotion';
import { RouteReview } from './RouteReview';

export function Brand({ small = false }: { small?: boolean }) {
  // 여백을 잘라낸 로고라 이전(여백 포함 30/38)과 같은 글자 크기가 되도록 높이를 맞춘다.
  const height = small ? 21 : 26;
  return <Image source={require('../assets/wordmark.png')} accessibilityRole="image" accessibilityLabel="오늘도 함께" resizeMode="contain" style={{ height, width: height * 235 / 52 }} />;
}

export function LoginScreen({ onLogin, onDemo, busy, error, wide }: { onLogin: (email: string, password: string) => void; onDemo: () => void; busy: boolean; error: string; wide: boolean }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [visible, setVisible] = useState(false);
  const submit = () => { if (!email.trim() || !password || busy) return; onLogin(email, password); setPassword(''); };
  const form = <View style={{ width: '100%', maxWidth: 380, alignSelf: 'center' }}>
    {!wide && <Rise changeKey="login" style={{ marginBottom: 44 }}><Brand /></Rise>}
    <Rise changeKey="login" index={1}>
      <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: f.bold, fontSize: 28, lineHeight: 38, letterSpacing: -.8 }}>보호자 로그인</Text>
      <Text style={[u.body, { marginTop: 6, marginBottom: 32 }]}>연결된 자녀의 연습 기록을 확인하세요.</Text>
    </Rise>
    <Rise changeKey="login" index={2}>
      <Text style={s.label}>이메일</Text>
      <TextInput accessibilityLabel="보호자 이메일" placeholder="name@example.com" placeholderTextColor={c.faint} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" value={email} onChangeText={setEmail} editable={!busy} style={[u.input, { marginBottom: 18 }]} />
      <Text style={s.label}>비밀번호</Text>
      <View style={{ position: 'relative', marginBottom: 24 }}>
        <TextInput accessibilityLabel="보호자 비밀번호" placeholder="비밀번호를 입력해 주세요" placeholderTextColor={c.faint} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" value={password} onChangeText={setPassword} editable={!busy} onSubmitEditing={submit} style={[u.input, { paddingRight: 52 }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={visible ? '비밀번호 숨기기' : '비밀번호 보기'} onPress={() => setVisible(v => !v)} style={s.eye}><Icon name={visible ? 'eye-off-outline' : 'eye-outline'} color={c.muted} /></Pressable>
      </View>
      {!!error && <View style={{ marginBottom: 16 }}><AlertMessage message={error} /></View>}
      <Button label="로그인" onPress={() => { onLogin(email, password); setPassword(''); }} busy={busy} disabled={!email.trim() || !password} />
    </Rise>
    <Rise changeKey="login" index={3}>
      <View style={[u.row, { marginVertical: 28, gap: 12 }]}><View style={s.rule} /><Text style={u.small}>또는</Text><View style={s.rule} /></View>
      <Button label="시연 기록 보기" tone="secondary" onPress={onDemo} disabled={busy} />
      <Text style={[u.small, { marginTop: 12, textAlign: 'center' }]}>가상의 자녀와 기록으로 모든 화면을 둘러볼 수 있어요.</Text>
    </Rise>
  </View>;
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.paper, flexDirection: 'row' }}>
    {wide && <View style={s.loginHero}>
      <Rise changeKey="login"><Brand /></Rise>
      <View style={{ gap: 44 }}>
        <View style={{ gap: 16, maxWidth: 460 }}>
          <Rise changeKey="login" index={1} distance={20}><Text style={{ fontFamily: f.brand, fontSize: 42, lineHeight: 56, color: c.brandInk, letterSpacing: -.6 }}>{'아이의 오늘을\n함께 바라봐요'}</Text></Rise>
          <Rise changeKey="login" index={2} distance={20}><Text style={[u.body, { fontSize: 17, lineHeight: 28 }]}>{'게임 속 연습을 한눈에 정리해 드려요.\n어디를 지나 무엇을 했는지, 어떻게 도우면 좋을지 함께 살펴봐요.'}</Text></Rise>
        </View>
        <LoginPreview />
      </View>
      <Rise changeKey="login" index={3}><Text style={[u.small, { color: '#6A8C7B' }]}>훈련 기록을 바탕으로 한 참고 정보이며, 의료적 진단이 아닙니다.</Text></Rise>
    </View>}
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: wide ? 64 : 24 }}>
      {form}
    </ScrollView>
  </KeyboardAvoidingView>;
}

// 로그인 왼쪽: 실제 화면 조각을 겹쳐 띄운 미리보기. 카드가 천천히 떠다닌다.
// 웹은 CSS 애니메이션으로 돌려 브라우저가 부드럽게 그리게 한다.
const floatKeys = [['f0', 6, 0], ['f1', 8, 900], ['f2', 5, 1700]] as const;
const webFloat = StyleSheet.create(Object.fromEntries(floatKeys.map(([k, d, delay]) => [k, {
  animationKeyframes: [{ '0%': { transform: 'translateY(0px)' }, '100%': { transform: `translateY(-${d}px)` } }],
  animationDuration: '3200ms', animationDelay: delay + 'ms', animationIterationCount: 'infinite',
  animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', backfaceVisibility: 'hidden',
}])) as unknown as Record<string, object>);
function useFloat(index: 0 | 1 | 2) {
  const [, distance, delay] = floatKeys[index];
  const motion = useMotionAllowed(), v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion || Platform.OS === 'web') { v.setValue(0); return; }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 3200, easing: ease, useNativeDriver: true, isInteraction: false }),
      Animated.timing(v, { toValue: 0, duration: 3200, easing: ease, useNativeDriver: true, isInteraction: false }),
    ]));
    const timer = setTimeout(() => loop.start(), delay);
    return () => { clearTimeout(timer); loop.stop(); };
  }, [motion, v, delay]);
  if (Platform.OS === 'web') return motion ? webFloat[floatKeys[index][0]] : null;
  return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -distance] }) }] };
}
const previewWeek = [0, 1, 0, 1, 1, 2, 1];
function PreviewBar({ count, index }: { count: number; index: number }) {
  const grow = useRevealProgress('login-bars', 700, 700 + index * 70), h = count ? 14 + count * 22 : 0;
  return <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
    <View style={{ width: '100%', maxWidth: 22, height: 64, justifyContent: 'flex-end', backgroundColor: c.canvas, borderRadius: 6 }}>
      <View style={{ height: h, overflow: 'hidden', borderRadius: 6 }}><Animated.View style={{ flex: 1, borderRadius: 6, backgroundColor: index === 6 ? c.brand : c.mintBar, transform: [{ translateY: grow.interpolate({ inputRange: [0, 1], outputRange: [h, 0] }) }] }} /></View>
    </View>
    <Text style={{ fontFamily: f.medium, fontSize: 13, color: index === 6 ? c.ink : c.muted }}>{['월', '화', '수', '목', '금', '토', '오늘'][index]}</Text>
  </View>;
}
function LoginPreview() {
  const a = useFloat(0), b = useFloat(1), d = useFloat(2);
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ height: 360, maxWidth: 560, width: '100%' }}>
    <Rise changeKey="login" index={3} distance={24} style={[s.pvMain, { position: 'absolute', left: 0, top: 54, width: '74%' }]}><Animated.View style={a}><View style={s.pvCard}>
      <View style={[u.row, { justifyContent: 'space-between' }]}>
        <View style={[u.row, { gap: 5 }]}><Icon name="basket-outline" size={15} color={c.brandDeep} /><Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.brandDeep }}>장보기</Text></View>
        <Text style={{ fontFamily: f.medium, fontSize: 13, color: c.muted }}>어제 오후 4:20</Text>
      </View>
      <Text style={{ fontFamily: f.bold, fontSize: 19, color: c.ink, letterSpacing: -.5, marginTop: 10 }}>부탁받은 물건을 찾아 장보기</Text>
      <Text numberOfLines={2} style={{ fontFamily: f.regular, fontSize: 13, lineHeight: 20, color: c.sub, marginTop: 6 }}>우유의 위치가 헷갈렸을 때 직원에게 물어보고 다시 찾아갔어요.</Text>
      <View style={[u.row, { gap: 16, marginTop: 16 }]}>
        {[['연습 시간', '2:28'], ['도움', '1회'], ['결과', '목표 수행']].map(([k, v], i) => <View key={k} style={[{ gap: 2 }, i > 0 && { paddingLeft: 16, borderLeftWidth: 1, borderColor: c.line }]}><Text style={{ fontFamily: f.regular, fontSize: 13, color: c.muted }}>{k}</Text><Text style={{ fontFamily: f.bold, fontSize: 15, color: c.ink }}>{v}</Text></View>)}
      </View>
    </View></Animated.View></Rise>
    <Rise changeKey="login" index={4} distance={24} style={{ position: 'absolute', right: 0, top: 196, width: '52%' }}><Animated.View style={b}><View style={s.pvCard}>
      <Text style={{ fontFamily: f.bold, fontSize: 14, color: c.ink }}>최근 7일 연습 횟수</Text>
      <View style={[u.row, { alignItems: 'flex-end', gap: 6, marginTop: 14 }]}>{previewWeek.map((n, i) => <PreviewBar key={i} count={n} index={i} />)}</View>
    </View></Animated.View></Rise>
    <Rise changeKey="login" index={5} distance={24} style={{ position: 'absolute', right: 18, top: 0, width: '46%' }}><Animated.View style={d}><View style={[s.pvCard, { backgroundColor: '#F4FBF7', padding: 14 }]}>
      <Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.brandDeep }}>이렇게 도와주세요</Text>
      <Text style={{ fontFamily: f.medium, fontSize: 13, lineHeight: 19, color: c.ink, marginTop: 4 }}>“누구에게 물어볼 수 있을까?” 하고 기다려 주세요.</Text>
    </View></Animated.View></Rise>
  </View>;
}

export function resultLabel(report: Report) {
  return report.status === 'stopped' ? '중단 기록' : report.analysisStatus === 'pending' ? '분석 중' : report.analysisStatus === 'failed' ? '분석 확인 필요'
    : report.result === 'achieved' ? '목표 수행' : report.result === 'partial' ? '부분 수행' : '판단 보류';
}
function resultTone(report: Report) {
  return report.status === 'stopped' || report.analysisStatus === 'failed' ? 'red' as const : report.analysisStatus === 'pending' ? 'sky' as const
    : report.result === 'achieved' ? 'green' as const : report.result === 'partial' ? 'amber' as const : 'neutral' as const;
}

export function GameBadge({ game, size = 40, onTint = false }: { game: Report['game']; size?: number; onTint?: boolean }) {
  const tone = gameTone[game];
  // 배경 상자 없이 아이콘만 둔다. 자리 폭은 유지해 글자 줄이 맞도록 한다.
  void onTint;
  return <View style={{ width: size * .7, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={(tone.icon + '-outline') as 'basket-outline'} size={size * .56} color={tone.ink} />
  </View>;
}

export function ReportRow({ report, onPress, wide = false }: { report: Report; onPress: () => void; wide?: boolean; last?: boolean }) {
  const [hover, setHover] = useState(false);
  const nudge = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(nudge, { toValue: hover ? 1 : 0, duration: 180, easing: easeOut, useNativeDriver: nativeDriver }).start(); }, [hover, nudge]);
  return <Pressable accessibilityRole="button" accessibilityLabel={`${dateLabel(report.completedAt)} ${report.title} 상세 보기`} onPress={onPress}
    onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)} onPressIn={() => setHover(true)} onPressOut={() => setHover(false)}
    style={s.reportRow}>
    <GameBadge game={report.game} />
    <View style={{ flex: 1, minWidth: 0, gap: wide ? 3 : 6 }}>
      <Text numberOfLines={1} style={{ color: hover ? c.brandDeep : c.ink, fontFamily: f.semibold, fontSize: 15, lineHeight: 22 }}>{report.title}</Text>
      {/* 모바일은 결과 배지를 날짜 줄로 내려 제목이 한 줄에 다 보이게 한다 */}
      <View style={[u.row, { gap: 8, flexWrap: 'wrap' }]}>
        <Text style={u.small}><Meta parts={[dateLabel(report.completedAt), gameLabel[report.game], !wide && time(report.durationSeconds)]} /></Text>
        {!wide && <Pill tone={resultTone(report)}>{resultLabel(report)}</Pill>}
      </View>
    </View>
    {wide && <View style={s.rowCell}><Text style={s.cellLabel}>연습 시간</Text><Text style={s.cellValue}>{time(report.durationSeconds)}</Text></View>}
    {wide && <View style={s.rowCell}><Text style={s.cellLabel}>도움</Text><Text style={s.cellValue}>{report.supportCount}회</Text></View>}
    {wide && <View><Pill tone={resultTone(report)}>{resultLabel(report)}</Pill></View>}
    <Animated.View style={{ transform: [{ translateX: nudge.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) }] }}><Icon name="chevron-forward" color={hover ? c.sub : c.faint} size={18} /></Animated.View>
  </Pressable>;
}

function StatCell({ label, value, unit, changeKey, index, wide, divider }: { label: string; value: number; unit: string; changeKey: string; index: number; wide: boolean; divider: boolean }) {
  const shown = useCountUp(value, changeKey, 900, 120 + index * 80);
  return <View style={[s.statCell, wide ? divider && s.statDividerV : s.statHalf, !wide && index >= 2 && s.statDividerH, !wide && index % 2 === 1 && s.statDividerV]}>
    <Text style={s.statLabel}>{label}</Text>
    <Text style={s.statValue}>{shown}<Text style={s.statUnit}> {unit}</Text></Text>
  </View>;
}

function DayBar({ count, max, area, today, label, changeKey, index }: { count: number; max: number; area: number; today: boolean; label: string; changeKey: string; index: number }) {
  const grow = useRevealProgress(changeKey, 700, 160 + index * 60);
  const h = count ? Math.max(12, count / max * (area - 6)) : 0;
  return <View style={{ flex: 1, alignItems: 'center', gap: 8 }}>
    <Animated.Text style={[s.barCount, today && { color: c.brandInk }, { opacity: grow }]}>{count || ''}</Animated.Text>
    <View style={[s.barTrack, { height: area }]}>
      <View style={{ height: h, width: '100%', overflow: 'hidden', borderRadius: 10 }}>
        <Animated.View style={{ flex: 1, borderRadius: 10, backgroundColor: today ? c.brand : c.mintBar,
          transform: [{ translateY: grow.interpolate({ inputRange: [0, 1], outputRange: [h, 0] }) }] }} />
      </View>
    </View>
    <Text style={[s.barLabel, today && { color: c.ink, fontFamily: f.bold }]}>{today ? '오늘' : label}</Text>
  </View>;
}

function MixRow({ game, count, max, changeKey, index }: { game: Report['game']; count: number; max: number; changeKey: string; index: number }) {
  const grow = useRevealProgress(changeKey, 800, 240 + index * 90);
  const ratio = count / max;
  return <View style={[u.row, { gap: 12 }]}>
    <GameBadge game={game} size={36} />
    <View style={{ flex: 1, gap: 8 }}>
      <View style={[u.row, { justifyContent: 'space-between' }]}><Text style={{ fontFamily: f.semibold, fontSize: 14, color: c.ink }}>{gameLabel[game]}</Text><Text style={{ fontFamily: f.semibold, fontSize: 14, color: count ? c.sub : c.faint, fontVariant: ['tabular-nums'] }}>{count}회</Text></View>
      <View style={s.mixTrack}>
        {!!count && <Animated.View style={{ width: `${ratio * 100}%`, height: '100%', borderRadius: 4, backgroundColor: gameTone[game].ink, opacity: .8,
          transformOrigin: 'left', transform: [{ scaleX: grow }] }} />}
      </View>
    </View>
  </View>;
}

export function Overview({ reports, latest, onReport, onRecords, wide, childName, period }: {
  reports: Report[]; latest?: Report; onReport: (report: Report) => void; onRecords: () => void; wide: boolean; childName: string; period: number;
}) {
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(); day.setDate(day.getDate() - 6 + i);
    return { label: ['일', '월', '화', '수', '목', '금', '토'][day.getDay()], day: day.getDate(),
      count: reports.filter(r => new Date(r.completedAt).toDateString() === day.toDateString()).length };
  });
  const max = Math.max(1, ...week.map(d => d.count)), barArea = wide ? 156 : 120;
  const key = childName + ':' + period + ':' + reports.length;
  const completed = reports.filter(r => r.status === 'completed').length;
  const minutes = Math.round(reports.reduce((sum, r) => sum + r.durationSeconds, 0) / 60);
  const achieved = reports.filter(r => r.result === 'achieved' && r.analysisStatus === 'ready').length;
  const helps = reports.reduce((sum, r) => sum + r.supportCount, 0);
  const mix = (['market', 'bus', 'library'] as const).map(g => ({ game: g, count: reports.filter(r => r.game === g).length }));
  const mixMax = Math.max(1, ...mix.map(m => m.count));
  const stats = [
    { label: '완료한 연습', value: completed, unit: '회' }, { label: '연습 시간', value: minutes, unit: '분' },
    { label: '목표를 수행한 연습', value: achieved, unit: '회' }, { label: '도움을 받은 횟수', value: helps, unit: '회' },
  ];

  return <View style={{ gap: wide ? 20 : 16 }}>
    <Rise changeKey={key}>{latest ? <Card style={wide ? { padding: 32 } : undefined}>
      <View style={[u.row, { justifyContent: 'space-between', gap: 12 }]}>
        <View style={[u.row, { gap: 6 }]}>
          <Icon name={(gameTone[latest.game].icon + '-outline') as 'basket-outline'} size={17} color={c.brandDeep} />
          <Text style={{ fontFamily: f.semibold, fontSize: 14, color: c.brandDeep }}>{gameLabel[latest.game]}</Text>
        </View>
        <Text style={{ fontFamily: f.medium, fontSize: 14, color: c.muted }}>{whenLabel(latest.completedAt)}</Text>
      </View>
      <Text accessibilityRole="header" style={{ fontFamily: f.bold, color: c.ink, fontSize: wide ? 30 : 24, lineHeight: wide ? 40 : 32, letterSpacing: -.9, marginTop: 14 }}>{latest.title}</Text>
      {!!latest.summary && <Text style={[u.body, { maxWidth: 680, marginTop: 10 }]}>{latest.summary}</Text>}
      <View style={[wide ? [u.row, { justifyContent: 'space-between', alignItems: 'flex-end' }] : { gap: 22 }, { marginTop: 26 }]}>
        <View style={[u.row, { gap: wide ? 28 : 20 }]}>
          <HeroFact label="연습 시간" value={time(latest.durationSeconds)} />
          <View style={s.heroFactRule} />
          <HeroFact label="도움" value={latest.supportCount + '회'} />
          <View style={s.heroFactRule} />
          <HeroFact label="결과" value={resultLabel(latest)} />
        </View>
        <View style={{ alignItems: wide ? 'flex-start' : 'stretch' }}><Button label="이 기록 자세히 보기" icon="arrow-forward" onPress={() => onReport(latest)} /></View>
      </View>
    </Card> : <Card><Empty title="아직 연습 기록이 없어요" body={`${childName}이(가) 게임에서 연습을 마치면 여기에 표시돼요.`} /></Card>}</Rise>

    <Rise changeKey={key} index={1}><Card style={{ padding: 0 }}>
      <View style={[u.row, { justifyContent: 'space-between', paddingHorizontal: wide ? 24 : 18, paddingTop: wide ? 20 : 18 }]}>
        <Text style={u.section}>연습 요약</Text><Text style={{ fontFamily: f.medium, fontSize: 14, color: c.muted }}>최근 {period}일 합계</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 12 }}>
        {stats.map((st, i) => <StatCell key={st.label} {...st} changeKey={key} index={i} wide={wide} divider={i > 0} />)}
      </View>
    </Card></Rise>

    <View style={wide ? { flexDirection: 'row', gap: 20 } : { gap: 16 }}>
      <Rise changeKey={key} index={2} style={wide ? { flex: 1.6 } : undefined}><Card style={{ flex: 1 }}>
        <SectionTitle title="최근 7일 연습 횟수" info="능력 점수가 아니라 하루에 마친 연습 수예요." />
        <View accessibilityLabel={week.map(d => `${d.day}일 ${d.count}회`).join(', ')} style={[u.row, { alignItems: 'flex-end', gap: wide ? 14 : 8 }]}>
          {week.map((day, i) => <DayBar key={i} count={day.count} max={max} area={barArea} today={i === 6} label={day.label} changeKey={key} index={i} />)}
        </View>
      </Card></Rise>
      <Rise changeKey={key} index={3} style={wide ? { flex: 1 } : undefined}><Card style={{ flex: 1 }}>
        <SectionTitle title="훈련 종류" />
        <View style={{ gap: 20 }}>{mix.map((m, i) => <MixRow key={m.game} game={m.game} count={m.count} max={mixMax} changeKey={key} index={i} />)}</View>
      </Card></Rise>
    </View>

    <Rise changeKey={key} index={4}><Card style={{ paddingBottom: 14 }}>
      <SectionTitle title="연습 기록" spacing={8} action={<LinkButton label="전체 보기" accessibilityLabel="모든 기록 보기" onPress={onRecords} />} />
      {reports.length ? reports.slice(0, 4).map((r, i) => <Rise key={r.id} changeKey={key} index={5 + i} distance={8}><ReportRow report={r} wide={wide} onPress={() => onReport(r)} /></Rise>) :
        <Empty title="이 기간에는 기록이 없어요" body="기간을 바꾸면 이전 연습을 볼 수 있어요." icon="calendar-clear-outline" />}
    </Card></Rise>
  </View>;
}
function HeroFact({ label, value }: { label: string; value: string }) {
  return <View style={{ gap: 2 }}><Text style={{ fontFamily: f.medium, fontSize: 14, color: c.muted }}>{label}</Text><Text numberOfLines={1} style={{ fontFamily: f.bold, fontSize: 18, lineHeight: 26, color: c.ink, fontVariant: ['tabular-nums'], letterSpacing: -.3 }}>{value}</Text></View>;
}
// 오늘·어제·N일 전처럼 가까운 날은 상대 날짜로, 그 외엔 날짜로 보여 준다.
function whenLabel(iso: string, now = new Date()) {
  const d = new Date(iso), day = new Date(d), today = new Date(now);
  day.setHours(0, 0, 0, 0); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - day.getTime()) / 86400000);
  const h = d.getHours(), clock = `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  const date = diff === 0 ? '오늘' : diff === 1 ? '어제' : diff < 7 ? `${diff}일 전` : dateLabel(iso);
  return `${date} ${clock}`;
}

export function Insights({ reports, onReport, wide }: { reports: Report[]; onReport: (r: Report) => void; wide: boolean }) {
  const latest = reports.find(r => r.analysisStatus === 'ready');
  const key = latest?.id ?? 'none';
  return <View style={{ gap: wide ? 20 : 16 }}>
    <Rise changeKey={key}><Card style={wide ? { padding: 32 } : undefined}>
      <Text style={[u.label, { color: c.brandDeep }]}>최근 연습 분석</Text>
      {latest ? <>
        <Text style={{ fontFamily: f.bold, fontSize: wide ? 24 : 20, lineHeight: wide ? 36 : 30, color: c.ink, letterSpacing: -.6, marginTop: 12, maxWidth: 760 }}>{latest.summary}</Text>
        <View style={[u.row, { marginTop: 20, gap: 12, flexWrap: 'wrap', justifyContent: 'space-between' }]}>
          <View style={[u.row, { gap: 10 }]}><GameBadge game={latest.game} size={34} /><Text style={[u.small, { fontFamily: f.medium, fontSize: 14 }]}><Meta parts={[latest.title, dateLabel(latest.completedAt)]} /></Text></View>
          <Button compact label="분석 근거 보기" icon="arrow-forward" onPress={() => onReport(latest)} />
        </View>
      </> : <Empty title="완료된 분석을 기다리고 있어요" body="분석 준비 중인 기록은 훈련 기록에서 확인할 수 있어요." icon="hourglass-outline" />}
    </Card></Rise>
    {!!latest?.findings.length && <View style={wide ? { flexDirection: 'row', gap: 20, alignItems: 'stretch' } : { gap: 16 }}>
      {latest.findings.map((finding, i) => <Rise key={finding.id} changeKey={key} index={i + 1} style={wide ? { flex: 1 } : undefined}><Card style={{ flex: 1 }}>
        <Text style={u.label}>관찰 {i + 1}</Text>
        <Text style={[u.section, { marginTop: 8 }]}>{finding.observation}</Text>
        <Text style={[u.body, { marginTop: 8 }]}>{finding.interpretation}</Text>
        <Evidence text={finding.evidence} />
        <Support text={finding.suggestedSupport} />
      </Card></Rise>)}
    </View>}
    <Rise changeKey={key} index={3}><AlertMessage tone="note" message="게임 안에서 관찰된 행동에 대한 분석으로, 의료적 진단이나 장애 정도를 판단하는 결과가 아닙니다." /></Rise>
  </View>;
}
function Evidence({ text }: { text: string }) {
  return <View style={s.evidence}><Text style={u.label}>근거</Text><Text style={[u.body, { fontSize: 14, lineHeight: 22 }]}>{text}</Text></View>;
}
function Support({ text }: { text: string }) {
  return <View style={s.support}><Text style={[u.label, { color: c.brandDeep }]}>이렇게 도와주세요</Text><Text style={[u.body, { fontSize: 14, lineHeight: 22, color: c.ink }]}>{text}</Text></View>;
}

export function ReportDetail({ report, onClose }: { report: Report; onClose: () => void }) {
  const [tab, setTab] = useState<'summary' | 'route'>('summary');
  const { width } = useWindowDimensions(), wide = width >= 900, motion = useMotionAllowed();
  const enter = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => { if (!motion) { enter.setValue(1); return; } Animated.spring(enter, { toValue: 1, useNativeDriver: nativeDriver, speed: 14, bounciness: 2 }).start(); }, [enter, motion]);
  const status = report.analysisStatus === 'ready' ? '분석 완료' : report.analysisStatus === 'pending' ? '분석 준비 중' : '분석 확인 필요';
  const sheetMotion = wide
    ? { opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [56, 0] }) }] }
    : { transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }] };
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={[s.backdrop, wide ? { alignItems: 'flex-end', padding: 16 } : { justifyContent: 'flex-end', padding: 0 }]}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
      <Animated.View accessibilityViewIsModal style={[s.sheet, wide ? s.drawer : s.bottomSheet, sheetMotion]}>
        {!wide && <View style={s.grabber} />}
        <View style={[u.row, { paddingHorizontal: 24, paddingTop: wide ? 24 : 12, paddingBottom: 16, gap: 14 }]}>
          <GameBadge game={report.game} size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={u.small}><Meta bar parts={[dateLabel(report.completedAt, true), gameLabel[report.game]]} /></Text>
            <Text accessibilityRole="header" style={[u.section, { fontSize: 19 }]}>{report.title}</Text>
          </View>
          <IconButton icon="close" label="상세 닫기" tone="soft" onPress={onClose} />
        </View>
        <View style={{ paddingHorizontal: 24, paddingBottom: 14, gap: 12 }}>
          {report.source === 'demo' && <Pill tone="amber"><Meta bar barColor="rgba(154, 91, 12, 0.3)" parts={['가상 시연 기록', '실제 이용자 분석 아님']} /></Pill>}
          <Segmented>{(['summary', 'route'] as const).map(t => <Choice key={t} label={t === 'summary' ? '수행 요약' : '이동 경로'} selected={tab === t} onPress={() => setTab(t)} />)}</Segmented>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 32, paddingTop: 6, gap: 22 }} keyboardShouldPersistTaps="handled">
          <DashboardReveal changeKey={tab} style={{ gap: 22 }}>
            {tab === 'route' ? report.route ? <Rise changeKey="route"><RouteReview route={report.route} /></Rise> : <Empty title="이 기록에는 이동 경로가 없어요" body="경로가 저장된 장보기 기록에서 이동과 행동 위치를 볼 수 있어요." icon="map-outline" /> : <>
              <Rise changeKey={tab}><View style={[u.row, { gap: 10 }]}>
                <MiniStat label="연습 시간" value={time(report.durationSeconds)} />
                <MiniStat label="도움 사용" value={report.supportCount + '회'} />
                <MiniStat label="분석" value={status} />
              </View></Rise>
              <Rise changeKey={tab} index={1}><View style={s.quote}><Text style={{ fontFamily: f.semibold, fontSize: 17, lineHeight: 27, color: c.ink, letterSpacing: -.3 }}>{report.summary || '아직 분석 요약이 준비되지 않았어요.'}</Text></View></Rise>
              <Rise changeKey={tab} index={2} style={{ gap: 10 }}>
                <Text style={u.label}>연습 조건</Text>
                <View style={[u.row, { gap: 6, flexWrap: 'wrap' }]}>{report.conditions.split(' · ').map(v => <Pill key={v}>{v}</Pill>)}</View>
              </Rise>
              <Rise changeKey={tab} index={3} style={{ gap: 8 }}>
                <Text style={[u.label, { marginBottom: 2 }]}>연습 목표</Text>
                {report.objectives.map((o, i) => <View key={i} style={[u.row, s.objective]}>
                  <Icon name={o.achieved ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={o.achieved ? c.brand : c.faint} />
                  <Text style={[u.body, { flex: 1, color: c.ink, fontFamily: f.semibold }]}>{o.label} {o.quantity}{o.unit}</Text>
                  <Text style={{ fontFamily: f.semibold, fontSize: 15, color: o.achieved ? c.brandDeep : c.muted }}>{o.achieved ? '수행' : '미수행'}</Text>
                </View>)}
              </Rise>
              {report.findings.map((finding, i) => <Rise key={finding.id} changeKey={tab} index={4 + i}><View style={s.finding}>
                <Text style={u.label}>관찰 {i + 1}</Text>
                <Text style={u.section}>{finding.observation}</Text>
                <Text style={u.body}>{finding.interpretation}</Text>
                <Evidence text={finding.evidence} />
                <Support text={finding.suggestedSupport} />
                {finding.alternativeExplanations.map((explanation, j) => <Text key={j} style={[u.small, { marginTop: 4 }]}><Meta parts={['함께 고려할 점', explanation]} /></Text>)}
              </View></Rise>)}
              {!!report.nextPractice && <Rise changeKey={tab} index={6}><View style={s.practice}>
                <Text style={[u.label, { color: c.skyInk }]}>다음 연습 제안</Text>
                <Text style={[u.body, { color: c.ink }]}>{report.nextPractice}</Text>
              </View></Rise>}
              {!!report.uncertainties.length && <View style={{ gap: 6 }}><Text style={u.label}>분석을 읽을 때 참고해 주세요.</Text>{report.uncertainties.map((v, i) => <Text key={i} style={u.small}>· {v}</Text>)}</View>}
              {report.analysisCreatedAt && <Text style={u.small}><Meta bar parts={['분석 시각', dateLabel(report.analysisCreatedAt, true)]} /></Text>}
            </>}
          </DashboardReveal>
        </ScrollView>
      </Animated.View>
    </View>
  </Modal>;
}
function MiniStat({ label, value }: { label: string; value: string }) {
  return <View style={s.miniStat}><Text style={{ fontFamily: f.regular, fontSize: 14, color: '#8B9195' }}>{label}</Text><Text numberOfLines={1} style={{ fontFamily: f.bold, fontSize: 20, lineHeight: 28, color: c.ink, letterSpacing: -.5, fontVariant: ['tabular-nums'] }}>{value}</Text></View>;
}

export function ChildPicker({ children, selectedId, onSelect, onClose }: { children: Child[]; selectedId: string; onSelect: (id: string) => void; onClose: () => void }) {
  const motion = useMotionAllowed(), enter = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => { if (motion) Animated.spring(enter, { toValue: 1, useNativeDriver: nativeDriver, speed: 16, bounciness: 4 }).start(); }, [enter, motion]);
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}><View style={s.backdrop}>
    <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
    <Animated.View accessibilityViewIsModal style={[s.sheet, s.dialog, { opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]}>
      <Text accessibilityRole="header" style={[u.section, { fontSize: 20 }]}>자녀 선택</Text>
      <Text style={[u.small, { marginTop: 4, marginBottom: 16 }]}>기록을 볼 자녀를 골라 주세요.</Text>
      <ScrollView contentContainerStyle={{ gap: 8 }}>{children.map(child => <Pressable key={child.id} accessibilityRole="button" accessibilityLabel={`${child.name} 기록 선택`} accessibilityState={{ selected: child.id === selectedId }} onPress={() => onSelect(child.id)}
        style={({ pressed }) => [u.row, s.pickRow, child.id === selectedId && { backgroundColor: c.mint }, pressed && { transform: [{ scale: .985 }] }]}>
        <Avatar initials={child.initials} color={child.color} size={40} />
        <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, fontSize: 16, color: c.ink }}>{child.name}</Text><Text style={u.small}>{dateLabel(child.linkedAt)} 연결</Text></View>
        {child.id === selectedId && <Icon name="checkmark-circle" color={c.brand} />}
      </Pressable>)}</ScrollView>
      <View style={{ marginTop: 16 }}><Button label="선택 창 닫기" title="닫기" tone="ghost" onPress={onClose} /></View>
    </Animated.View>
  </View></Modal>;
}

export function PageHeader({ title, subtitle, action, changeKey }: { title: string; subtitle?: ReactNode; action?: ReactNode; changeKey: string }) {
  return <Rise changeKey={changeKey} distance={8} style={[u.row, { justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, paddingLeft: 8 }]}>
    <View style={{ gap: 4, flexShrink: 1 }}>
      <Text accessibilityRole="header" style={{ fontFamily: f.bold, color: c.ink, fontSize: 26, lineHeight: 34, letterSpacing: -.8 }}>{title}</Text>
      {subtitle && <Text style={u.body}>{subtitle}</Text>}
    </View>{action}
  </Rise>;
}

const s = StyleSheet.create({
  label: { fontFamily: f.semibold, fontSize: 13, color: c.ink, marginBottom: 8 },
  eye: { position: 'absolute', right: 4, top: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  rule: { flex: 1, height: 1, backgroundColor: c.line },
  pvMain: {},
  pvCard: { backgroundColor: c.paper, borderRadius: 18, padding: 18, boxShadow: '0 2px 6px rgba(20, 60, 40, 0.05), 0 18px 40px rgba(20, 60, 40, 0.10)' },
  loginHero: { flex: 1.05, backgroundColor: c.mint, padding: 56, justifyContent: 'space-between', gap: 40 },
  reportRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 12, marginHorizontal: -12, borderRadius: 14 },
  rowCell: { width: 76, gap: 2 },
  cellLabel: { fontFamily: f.regular, fontSize: 14, color: c.muted },
  cellValue: { fontFamily: f.semibold, fontSize: 14, color: c.ink, fontVariant: ['tabular-nums'] },
  heroFactRule: { width: 1, height: 36, backgroundColor: c.line },
  statCell: { flex: 1, minWidth: 0, paddingHorizontal: 24, paddingVertical: 16, gap: 6 },
  statHalf: { flexBasis: '50%', flexGrow: 0, flexShrink: 0 },
  statDividerV: { borderLeftWidth: 1, borderColor: c.lineSoft },
  statDividerH: { borderTopWidth: 1, borderColor: c.lineSoft },
  statLabel: { fontFamily: f.medium, fontSize: 14, color: c.muted },
  statValue: { fontFamily: f.bold, fontSize: 30, lineHeight: 38, color: c.ink, letterSpacing: -.8, fontVariant: ['tabular-nums'] },
  statUnit: { fontFamily: f.semibold, fontSize: 15, color: c.muted, letterSpacing: 0 },
  barTrack: { width: '100%', maxWidth: 44, justifyContent: 'flex-end', backgroundColor: c.canvas, borderRadius: 10 },
  barCount: { fontFamily: f.semibold, fontSize: 14, color: c.muted, minHeight: 18, fontVariant: ['tabular-nums'] },
  barLabel: { fontFamily: f.medium, fontSize: 14, color: c.muted },
  mixTrack: { height: 8, borderRadius: 4, backgroundColor: c.canvas, overflow: 'hidden' },
  evidence: { marginTop: 16, backgroundColor: c.canvas, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, gap: 4 },
  support: { marginTop: 8, backgroundColor: c.mint, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, gap: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(18, 22, 20, 0.36)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: c.paper, overflow: 'hidden', ...shadowLift },
  drawer: { width: '100%', maxWidth: 600, height: '100%', borderRadius: 24 },
  bottomSheet: { width: '100%', height: '92%', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, marginTop: 10 },
  dialog: { width: '100%', maxWidth: 420, maxHeight: '85%', borderRadius: 24, padding: 24 },
  quote: { borderLeftWidth: 3, borderColor: c.brand, paddingLeft: 16, paddingVertical: 2 },
  objective: { gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: c.canvas, borderRadius: 14 },
  finding: { padding: 20, borderRadius: 18, backgroundColor: c.paper, gap: 8, ...shadowHover },
  practice: { padding: 18, borderRadius: 18, backgroundColor: c.sky, gap: 6 },
  miniStat: { flex: 1, minWidth: 0, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, backgroundColor: c.canvas, gap: 4 },
  pickRow: { gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.canvas },
});
