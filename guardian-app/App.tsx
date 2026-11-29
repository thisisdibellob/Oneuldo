import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Platform, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { ApiError, createGuardianApi } from './src/api';
import { createDemoData } from './src/demo';
import { dateLabel, gameLabel, reportsFor, type AuthSession, type GuardianData, type Report } from './src/domain';
import { Brand, ChildPicker, Insights, LoginScreen, Overview, PageHeader, ReportDetail, ReportRow } from './src/screens';
import { AlertMessage, Avatar, Button, Card, Chip, Choice, Empty, Icon, IconButton, Meta, RefreshButton, SectionTitle, Segmented, u } from './src/ui';
import { DashboardMotionProvider, DashboardReveal, Rise, nativeDriver, useMotionAllowed } from './src/DashboardMotion';
import { c, f, shadowLift } from './src/theme';

const tabs = [
  { id: 'home', label: '대시보드', icon: 'grid-outline', on: 'grid' },
  { id: 'records', label: '훈련 기록', icon: 'calendar-clear-outline', on: 'calendar-clear' },
  { id: 'insights', label: '분석 보기', icon: 'analytics-outline', on: 'analytics' },
  { id: 'settings', label: '가족 · 설정', icon: 'people-outline', on: 'people' },
] as const;
type Tab = typeof tabs[number]['id'];
const blank: GuardianData = { children: [], reports: [], updatedAt: '' };
// iOS 26 이상에서만 메뉴 바에 리퀴드 글래스를 쓴다. 그 밖에는 반투명 흰 바.
const glass = Platform.OS === 'ios' && (() => { try { return isLiquidGlassAvailable(); } catch { return false; } })();

export default function App() {
  const [loaded, error] = useFonts({
    Pretendard: require('./assets/fonts/Pretendard-Regular.otf'),
    'Pretendard-Medium': require('./assets/fonts/Pretendard-Medium.otf'),
    'Pretendard-SemiBold': require('./assets/fonts/Pretendard-SemiBold.otf'),
    'Pretendard-Bold': require('./assets/fonts/Pretendard-Bold.otf'),
    Cafe24Ssurround: require('./assets/fonts/Cafe24Ssurround.otf'),
  });
  return <SafeAreaProvider><StatusBar style="dark" />{loaded || error ? <DashboardMotionProvider><GuardianApp /></DashboardMotionProvider> : <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', alignItems: 'center', gap: 16 }}><ActivityIndicator color={c.brand} /></View>}</SafeAreaProvider>;
}

export function GuardianApp() {
  const { width } = useWindowDimensions(), wide = width >= 1024, inset = useSafeAreaInsets();
  const api = useMemo(() => createGuardianApi(process.env.EXPO_PUBLIC_GUARDIAN_API_URL ?? ''), []);
  const [mode, setMode] = useState<'demo' | 'live' | null>(null), [auth, setAuth] = useState<AuthSession | null>(null), [data, setData] = useState<GuardianData | null>(null);
  const [tab, setTab] = useState<Tab>('home'), [childId, setChildId] = useState(''), [period, setPeriod] = useState(7), [game, setGame] = useState('all');
  const [report, setReport] = useState<Report | null>(null), [picker, setPicker] = useState(false), [privacy, setPrivacy] = useState(false), [unlinkId, setUnlinkId] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false), [navWidth, setNavWidth] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [code, setCode] = useState('');
  const requestVersion = useRef(0), scrollRef = useRef<ScrollView>(null), authRef = useRef(auth); authRef.current = auth;
  const resetViews = () => { setReport(null); setPicker(false); setPrivacy(false); setUnlinkId(null); setCode(''); setNotice(''); setGame('all'); };
  const store = (next: GuardianData) => { setData(next); setChildId(old => next.children.some(c => c.id === old) ? old : next.children[0]?.id ?? ''); };
  const logout = () => {
    const previous = authRef.current; requestVersion.current++; setAuth(null); setMode(null); setData(null); setBusy(false); setError(''); setTab('home'); setChildId(''); resetViews();
    if (previous) void api.logout(previous.accessToken).catch(() => { /* Local credentials have already been discarded. */ });
  };
  useEffect(() => { if (!auth) return; const expiry = setTimeout(logout, Math.max(0, auth.expiresAt - Date.now())); return () => clearTimeout(expiry); }, [auth]);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (report) { setReport(null); return true; } if (picker) { setPicker(false); return true; } if (tab !== 'home') { setTab('home'); return true; } return false; }); return () => sub.remove(); }, [report, picker, tab]);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [tab, childId]);

  const load = async (session: AuthSession) => {
    const version = ++requestVersion.current; setBusy(true); setError(''); setData(null); setReport(null);
    try { const next = await api.load(session.accessToken); if (requestVersion.current === version) store(next); }
    catch (e) { if (requestVersion.current !== version) return; if (e instanceof ApiError && e.status === 401) { logout(); setError(e.message); } else setError(e instanceof Error ? e.message : '기록을 가져오지 못했어요.'); }
    finally { if (requestVersion.current === version) setBusy(false); }
  };
  const login = async (email: string, password: string) => {
    if (busy) return; const version = ++requestVersion.current; setBusy(true); setError('');
    try { const session = await api.login(email, password); if (version !== requestVersion.current) return; setAuth(session); setMode('live'); setBusy(false); await load(session); }
    catch (e) { if (version === requestVersion.current) { setError(e instanceof Error ? e.message : '로그인하지 못했어요.'); setBusy(false); } }
  };
  const demo = () => { requestVersion.current++; setMode('demo'); setAuth(null); store(createDemoData()); setTab('home'); setError(''); resetViews(); };
  const refresh = () => { if (mode === 'demo') { setData(d => d ? { ...d, updatedAt: new Date().toISOString() } : d); setNotice('시연 기록을 확인했어요. 실제 서버에 요청하지 않았어요.'); } else if (auth) void load(auth); };
  const link = async () => {
    const normalized = code.trim().toUpperCase(); if (!/^[A-Z0-9]{8}$/.test(normalized)) { setError('영문과 숫자로 된 8자리 연결 코드를 입력해 주세요.'); return; }
    setBusy(true); setError(''); setNotice(''); const version = ++requestVersion.current;
    try {
      if (mode === 'demo') {
        if (normalized !== 'DEMO2026') throw new ApiError('시연에서는 DEMO2026 코드를 사용해 주세요.');
        if (data?.children.some(c => c.id === 'demo-seojun')) throw new ApiError('시연 자녀가 이미 연결되어 있어요.');
        setData(d => d && { ...d, children: [...d.children, { id: 'demo-seojun', name: '서준', initials: '서', color: '#E3EBF0', linkedAt: new Date().toISOString() }] });
      } else if (auth) { await api.link(auth.accessToken, normalized); const next = await api.load(auth.accessToken); if (version !== requestVersion.current) return; store(next); }
      if (version === requestVersion.current) { setCode(''); setNotice(mode === 'demo' ? '가상의 시연 자녀를 연결했어요. 실제 계정은 변경하지 않았어요.' : '자녀가 연결됐어요.'); }
    } catch (e) { if (version === requestVersion.current) { if (e instanceof ApiError && e.status === 401) { logout(); } setError(e instanceof Error ? e.message : '연결하지 못했어요.'); } }
    finally { if (version === requestVersion.current) setBusy(false); }
  };
  const unlink = async () => {
    if (!unlinkId) return; setBusy(true); setError(''); const id = unlinkId, version = ++requestVersion.current;
    try { if (mode === 'live' && auth) await api.unlink(auth.accessToken, id); if (version !== requestVersion.current) return; const next = { ...(data ?? blank), children: (data?.children ?? []).filter(c => c.id !== id), reports: (data?.reports ?? []).filter(r => r.childId !== id) }; store(next); setReport(null); setUnlinkId(null); setNotice('보호자 연결을 해제했어요. 게임의 원본 기록은 삭제하지 않았어요.'); }
    catch (e) { if (version === requestVersion.current) { if (e instanceof ApiError && e.status === 401) logout(); setError(e instanceof Error ? e.message : '연결을 해제하지 못했어요.'); } }
    finally { if (version === requestVersion.current) setBusy(false); }
  };
  if (!mode) return <LoginScreen onLogin={login} onDemo={demo} busy={busy} error={error} wide={wide} />;

  const currentData = data ?? blank, child = currentData.children.find(c => c.id === childId), all = reportsFor(currentData, childId, period), shown = game === 'all' ? all : all.filter(r => r.game === game);
  const navigate = (next: Tab) => { setTab(next); setNotice(''); setError(''); };
  const accountName = mode === 'demo' ? '시연용 보호자' : auth?.name ?? '보호자';
  const periodControl = <Segmented>{[7, 30].map(days =>
    <Choice key={days} label={days + '일'} accessibilityLabel={'최근 ' + days + '일'} selected={period === days} onPress={() => setPeriod(days)} />
  )}</Segmented>;
  const headerAction = tab === 'settings' ? undefined : <View style={[u.row, { gap: 8 }]}>{periodControl}{wide && <RefreshButton label="기록 새로고침" onPress={refresh} />}</View>;
  const today = new Date(), todayLabel = `${today.getMonth() + 1}월 ${today.getDate()}일 ${['일', '월', '화', '수', '목', '금', '토'][today.getDay()]}요일`;
  const page = tab === 'home'
    ? { title: child ? `${child.name}의 연습` : '대시보드', subtitle: <Meta bar parts={[todayLabel, `최근 ${period}일`]} /> }
    : tab === 'records' ? { title: '훈련 기록', subtitle: <Meta bar parts={[`최근 ${period}일`, `${shown.length}개`]} /> }
    : tab === 'insights' ? { title: '분석 보기', subtitle: `최근 ${period}일 중 가장 최근 분석` }
    : { title: '가족 · 설정', subtitle: undefined };

  const settings = <View style={wide ? { flexDirection: 'row', gap: 20, alignItems: 'flex-start' } : { gap: 16 }}>
    <View style={{ flex: wide ? 1.4 : undefined, gap: wide ? 20 : 16 }}>
      <Rise changeKey="settings"><Card>
        <SectionTitle title="연결된 가족" />
        {currentData.children.length ? currentData.children.map((item, i) => <View key={item.id} style={[u.row, s.familyRow, i > 0 && { borderTopWidth: 1, borderColor: c.lineSoft }]}>
          <Avatar initials={item.initials} color={item.color} size={42} />
          <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, fontSize: 16, color: c.ink }}>{item.name}</Text><Text style={u.small}>{dateLabel(item.linkedAt)} 연결</Text></View>
          <Button compact label={`${item.name} 연결 해제`} title="연결 해제" tone="ghost" onPress={() => setUnlinkId(item.id)} />
        </View>) : <Text style={u.body}>아직 연결된 자녀가 없어요.</Text>}
      </Card></Rise>
      <Rise changeKey="settings" index={1}><Card>
        <SectionTitle title="자녀 연결하기" subtitle="자녀 앱에서 발급한 8자리 코드를 입력해 주세요." />
        <View style={wide ? { flexDirection: 'row', gap: 10 } : { gap: 10 }}>
          <TextInput accessibilityLabel="자녀 연결 코드" value={code} onChangeText={v => { setCode(v.toUpperCase()); setError(''); }} placeholder="8자리 연결 코드" placeholderTextColor={c.faint} autoCapitalize="characters" autoCorrect={false} maxLength={8} style={[u.input, { flex: wide ? 1 : undefined, fontFamily: code ? f.semibold : f.regular }]} />
          <Button label="자녀 연결하기" icon="link-outline" onPress={() => void link()} busy={busy} disabled={code.trim().length !== 8} />
        </View>
        {mode === 'demo' && <Text style={[u.small, { marginTop: 10 }]}>시연 연결 코드: DEMO2026</Text>}
      </Card></Rise>
    </View>
    <Rise changeKey="settings" index={2} style={wide ? { flex: 1 } : undefined}><Card>
      <SectionTitle title="계정과 데이터" />
      <View style={[u.row, { gap: 12, marginBottom: 18 }]}><Avatar initials="보" color={c.mint} size={42} /><View><Text style={{ fontFamily: f.semibold, fontSize: 16, color: c.ink }}>{accountName}</Text><Text style={u.small}>{mode === 'demo' ? '가상 데이터로 둘러보는 중' : '보호자 계정'}</Text></View></View>
      <View style={{ gap: 8 }}>
        <Button label="데이터 안내" tone="neutral" icon="shield-checkmark-outline" onPress={() => setPrivacy(true)} />
        <Button label="기록 새로고침" tone="neutral" icon="refresh" onPress={refresh} busy={busy} />
        <Button label="로그아웃" tone="dangerText" icon="log-out-outline" onPress={logout} />
      </View>
    </Card></Rise>
  </View>;

  const recordKey = 'records:' + game + period;
  const records = <Rise changeKey={'records:' + childId}><Card style={{ paddingBottom: 14 }}>
    <View style={[u.row, { flexWrap: 'wrap', gap: 8, marginBottom: 14 }]}>{['all', 'market', 'bus', 'library'].map(k => <Chip key={k} label={k === 'all' ? '전체' : gameLabel[k as keyof typeof gameLabel]} selected={game === k} onPress={() => setGame(k)} />)}</View>
    {shown.length ? shown.map((r, i) => <Rise key={r.id} changeKey={recordKey} index={i + 1} distance={8}><ReportRow report={r} wide={wide} onPress={() => setReport(r)} /></Rise>) : <Empty title="이 기간에는 기록이 없어요" body="다른 기간이나 훈련 종류를 선택해 보세요." icon="calendar-clear-outline" />}
  </Card></Rise>;

  const body = busy && !data ? <Card style={{ alignItems: 'center', paddingVertical: 48 }}><ActivityIndicator color={c.brand} /><Text style={[u.body, { textAlign: 'center', marginTop: 12 }]}>가족의 기록을 불러오고 있어요.</Text></Card>
    : !data ? <Card><Empty title="기록을 불러오지 못했어요" body={error || '서버 연결 상태를 확인해 주세요.'} icon="cloud-offline-outline" action={<Button label="다시 불러오기" onPress={refresh} />} /><Button label="로그아웃" tone="ghost" onPress={logout} /></Card>
    : tab === 'settings' ? settings
    : !child ? <Card><Empty title="첫 자녀를 연결해 주세요" body="가족 · 설정에서 연결 코드를 입력하면 자녀의 훈련 기록을 확인할 수 있어요." icon="person-add-outline" action={<Button label="가족 연결로 이동" onPress={() => navigate('settings')} />} /></Card>
    : tab === 'home' ? <Overview latest={reportsFor(currentData, childId)[0]} reports={all} wide={wide} childName={child.name} period={period} onReport={setReport} onRecords={() => navigate('records')} />
    : tab === 'insights' ? <Insights reports={all} wide={wide} onReport={setReport} />
    : records;

  const childButton = child && <Pressable accessibilityRole="button" accessibilityLabel="자녀 선택" onPress={() => setPicker(true)}
    style={({ pressed }) => [wide ? s.sideChild : s.headerChild, pressed && { opacity: .8 }]}>
    <Avatar initials={child.initials} color={child.color} size={wide ? 40 : 30} />
    {wide ? <View style={{ flex: 1 }}><Text style={u.small}>보고 있는 자녀</Text><Text style={{ fontFamily: f.bold, fontSize: 16, color: c.ink }}>{child.name}</Text></View>
      : <Text style={{ fontFamily: f.semibold, fontSize: 15, color: c.ink }}>{child.name}</Text>}
    <Icon name="chevron-down" size={wide ? 18 : 14} color={c.muted} />
  </Pressable>;

  return <View style={{ flex: 1, backgroundColor: c.bg, flexDirection: 'row', paddingTop: wide ? 0 : inset.top }}>
    {wide && <View style={[s.sidebar, { paddingTop: 28 + inset.top }]}>
      <View style={{ paddingHorizontal: 8 }}><Brand small /></View>
      <View style={{ marginTop: 28 }}>{childButton}</View>
      <Text style={[u.label, { marginTop: 28, marginBottom: 8, paddingHorizontal: 12 }]}>메뉴</Text>
      <View style={{ gap: 2 }}><SideIndicator index={tabs.findIndex(t => t.id === tab)} />{tabs.map(item => { const on = tab === item.id; return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: on }}
        onPress={() => navigate(item.id)} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [s.sideTab, !on && hovered ? { backgroundColor: c.canvas } : null]}>
        <Icon name={on ? item.on : item.icon} color={on ? c.brandDeep : c.muted} size={19} />
        <Text style={{ fontFamily: on ? f.semibold : f.medium, fontSize: 15, color: on ? c.brandInk : c.sub }}>{item.label}</Text>
      </Pressable>; })}</View>
      <View style={{ flex: 1 }} />
      {mode === 'demo' && <View style={[u.row, s.demoCard]}>
        <View style={s.demoDot} /><Text style={{ flex: 1, fontFamily: f.semibold, fontSize: 13, color: c.amberInk }}>가상 시연 기록</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="시연 종료" onPress={logout} hitSlop={8}><Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.amberInk, textDecorationLine: 'underline' }}>종료</Text></Pressable>
      </View>}
      <View style={[u.row, s.account]}>
        <Avatar initials="보" color={c.mint} size={34} />
        <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, fontSize: 14, color: c.ink }}>{accountName}</Text><Text style={u.small}>보호자 계정</Text></View>
        {mode === 'live' && <IconButton icon="log-out-outline" label="로그아웃" onPress={logout} />}
      </View>
    </View>}
    <View style={{ flex: 1, minWidth: 0 }}>
      {!wide && <View style={[s.header, { zIndex: 30 }]}>
        <Brand small />
        <View style={[u.row, { gap: 8 }]}>
          {mode === 'demo' && <Pressable accessibilityRole="button" accessibilityLabel="시연 정보" accessibilityState={{ expanded: demoOpen }} onPress={() => setDemoOpen(o => !o)} style={({ pressed }) => [s.demoBadge, pressed && { opacity: .8 }]}>
            <Text style={{ fontFamily: f.bold, fontSize: 13, color: c.amberInk }}>시연</Text>
          </Pressable>}
          {childButton}
        </View>
        <DemoPopover open={mode === 'demo' && demoOpen} onClose={() => setDemoOpen(false)} onExit={() => { setDemoOpen(false); logout(); }} />
      </View>}
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{
        paddingHorizontal: wide ? 40 : 16, paddingTop: wide ? 36 + inset.top : 20, paddingBottom: wide ? 48 : 120 + inset.bottom,
        maxWidth: 1200, width: '100%', alignSelf: 'center' }}>
        <DashboardReveal changeKey={tab + ':' + childId} style={{ gap: wide ? 24 : 18 }}>
          <PageHeader changeKey={tab + ':' + childId} title={page.title} subtitle={page.subtitle} action={headerAction} />
          {!!error && <AlertMessage message={error} />}{!!notice && <AlertMessage message={notice} />}
          {body}
          {data && <View style={{ gap: 4, paddingHorizontal: 8 }}>
            <Text style={u.small}><Meta bar parts={['마지막 확인', dateLabel(data.updatedAt, true)]} /></Text>
            <Text style={u.small}>훈련 기록을 바탕으로 한 참고 정보이며, 의료적 진단 결과가 아닙니다.</Text>
          </View>}
        </DashboardReveal>
      </ScrollView>
      {!wide && <View pointerEvents="box-none" style={[s.navWrap, { paddingBottom: Math.max(12, inset.bottom) }]}>
        <View style={[s.bottomNav, glass && s.bottomNavGlass]} onLayout={e => setNavWidth(e.nativeEvent.layout.width)}>{glass && <GlassView pointerEvents="none" glassEffectStyle="regular" tintColor="rgba(255, 255, 255, 0.55)" style={[StyleSheet.absoluteFill, { borderRadius: 999 }]} />}{navWidth > 0 && <NavIndicator index={tabs.findIndex(t => t.id === tab)} width={navWidth} />}{tabs.map(item => { const on = tab === item.id; return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: on }} onPress={() => navigate(item.id)} style={s.navItem}>
          <View style={s.navIcon}><Icon name={on ? item.on : item.icon} size={22} color={on ? c.brandDeep : c.muted} /></View>
          <Text style={{ fontFamily: on ? f.semibold : f.medium, color: on ? c.brandInk : c.muted, fontSize: 13 }}>{item.label}</Text>
        </Pressable>; })}</View>
      </View>}
    </View>
    {picker && <ChildPicker children={currentData.children} selectedId={childId} onSelect={id => { setChildId(id); setPicker(false); setReport(null); setNotice(''); }} onClose={() => setPicker(false)} />}
    {report && <ReportDetail key={report.id} report={report} onClose={() => setReport(null)} />}
    {(privacy || unlinkId) && <Modal transparent visible animationType="fade" onRequestClose={() => { if (!busy) { setPrivacy(false); setUnlinkId(null); } }}><View style={s.backdrop}>
      <View style={s.dialog}><ScrollView contentContainerStyle={{ gap: 14 }}>
        <View style={[s.dialogIcon, !privacy && { backgroundColor: c.redSoft }]}><Icon name={privacy ? 'shield-checkmark-outline' : 'unlink-outline'} size={22} color={privacy ? c.brandDeep : c.red} /></View>
        <Text accessibilityRole="header" style={[u.section, { fontSize: 20 }]}>{privacy ? '데이터 안내' : '자녀 연결을 해제할까요?'}</Text>
        <Text style={u.body}>{privacy ? '연결된 자녀의 훈련 기록만 조회해요. 로그인 정보는 앱을 사용하는 동안 메모리에만 보관하며, 비밀번호는 저장하지 않아요. 앱을 완전히 닫으면 다시 로그인해야 해요. 연결 해제는 보호자의 조회 연결을 끊으며 게임의 원본 기록을 삭제하지 않아요.' : '이 보호자 앱에서 해당 자녀의 기록을 더 이상 조회할 수 없어요. 다시 보려면 새 연결 절차가 필요해요. 게임의 원본 기록은 삭제되지 않아요.'}</Text>
        <View style={{ gap: 8, marginTop: 6 }}>{privacy ? <Button label="안내 닫기" title="확인" onPress={() => setPrivacy(false)} /> : <><Button label="연결 해제 확인" title="연결 해제" tone="danger" busy={busy} onPress={() => void unlink()} /><Button label="취소" tone="ghost" disabled={busy} onPress={() => setUnlinkId(null)} /></>}</View>
      </ScrollView></View>
    </View></Modal>}
  </View>;
}
// 모바일 시연 표시: 자녀 버튼 옆 작은 원. 누르면 무슨 뜻인지와 시연 종료가 펼쳐진다(헤더 오른쪽 끝에 맞춰 뜬다).
function DemoPopover({ open, onClose, onExit }: { open: boolean; onClose: () => void; onExit: () => void }) {
  const motion = useMotionAllowed(), v = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (!motion) { v.setValue(open ? 1 : 0); return; } Animated.timing(v, { toValue: open ? 1 : 0, duration: open ? 200 : 140, useNativeDriver: nativeDriver }).start(); }, [open, motion, v]);
  if (!open) return null;
  return <Animated.View style={[s.demoPop, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }]}>
    <View style={[u.row, { gap: 6 }]}><View style={s.demoDot} /><Text style={{ fontFamily: f.bold, fontSize: 14, color: c.amberInk }}>가상 시연 기록</Text></View>
    <Text style={[u.small, { fontSize: 14, lineHeight: 20, color: c.sub }]}>가상의 자녀와 기록으로 둘러보는 중이에요. 실제 서버와 통신하지 않아요.</Text>
    <View style={[u.row, { justifyContent: 'flex-end', gap: 4, marginTop: 4 }]}>
      <Button compact tone="ghost" label="닫기" onPress={onClose} />
      <Button compact tone="danger" label="시연 종료" onPress={onExit} />
    </View>
  </Animated.View>;
}

const SIDE_ITEM = 46;
// 선택한 메뉴 배경: 미끄러지지 않고 그 자리에서 부드럽게 나타난다.
function SideIndicator({ index }: { index: number }) {
  const motion = useMotionAllowed(), fade = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (!motion) { fade.setValue(1); return; } fade.setValue(0); Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: nativeDriver }).start(); }, [index, motion, fade]);
  return <Animated.View pointerEvents="none" style={[s.sideIndicator, { top: index * (SIDE_ITEM + 2), opacity: fade }]} />;
}
function NavIndicator({ index, width }: { index: number; width: number }) {
  const motion = useMotionAllowed(), item = (width - 12) / 4, to = 6 + index * item;
  const x = useRef(new Animated.Value(to)).current;
  useEffect(() => { if (!motion) { x.setValue(to); return; } Animated.spring(x, { toValue: to, useNativeDriver: nativeDriver, speed: 18, bounciness: 4 }).start(); }, [to, motion, x]);
  return <Animated.View pointerEvents="none" style={[s.navIndicator, { width: item, transform: [{ translateX: x }] }]} />;
}
const s = StyleSheet.create({
  sideIndicator: { position: 'absolute', top: 0, left: 0, right: 0, height: SIDE_ITEM, borderRadius: 12, backgroundColor: c.mint },
  bottomNavGlass: { backgroundColor: 'transparent', boxShadow: '0 8px 24px rgba(20, 24, 22, 0.10)' },
  navIndicator: { position: 'absolute', top: 5, bottom: 5, left: 0, borderRadius: 999, backgroundColor: c.mint },
  demoDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#E2A23B' },
  sidebar: { width: 268, backgroundColor: c.paper, paddingHorizontal: 16, paddingBottom: 20, borderRightWidth: 1, borderColor: c.lineSoft },
  sideChild: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.canvas },
  sideTab: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, height: SIDE_ITEM, borderRadius: 12 },
  demoCard: { backgroundColor: c.amber, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, gap: 8, marginBottom: 12 },
  account: { gap: 10, paddingTop: 14, paddingHorizontal: 4, borderTopWidth: 1, borderColor: c.lineSoft },
  header: { minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, backgroundColor: c.bg },
  headerChild: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: c.paper, boxShadow: '0 0 0 1px rgba(20, 24, 22, 0.07)' },
  demoBadge: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.amber, alignItems: 'center', justifyContent: 'center' },
  demoPop: { position: 'absolute', top: 56, right: 16, width: 280, padding: 16, gap: 8, borderRadius: 18, backgroundColor: c.paper, ...shadowLift },
  navWrap: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 28, alignItems: 'center' },
  bottomNav: { flexDirection: 'row', width: '100%', maxWidth: 480, backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 6, ...shadowLift },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 60, gap: 3 },
  navIcon: { height: 24, alignItems: 'center', justifyContent: 'center' },
  familyRow: { gap: 12, paddingVertical: 14 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20, 34, 27, 0.42)', padding: 20 },
  dialog: { width: '100%', maxWidth: 440, maxHeight: '85%', padding: 26, borderRadius: 24, backgroundColor: c.paper, ...shadowLift },
  dialogIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center' },
});
