
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAppFonts } from './src/useAppFonts';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { getQuestDetail, getQuests, getRecommendedQuests, QuestSummary } from './src/api/quest';
import { warmFullQuest } from './src/ai/questGenerationStore';
import { useAiVariationSettings } from './src/ai/useAiVariationSettings';
import {
  releaseNativeModel,
} from './src/ai/nativeRuntime';
import { AppShell } from './src/screens/AppShell';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { MarketSimulationScreen } from './src/screens/MarketSimulationScreen';
import { MarketAgentHost } from './src/agent/MarketAgentHost';
import { GamePrototypeScreen } from './src/screens/GamePrototypeScreen';
import { colors, fonts } from './src/theme';

export default function App() {
  const [marketLabVisit, setMarketLabVisit] = useState(0);
  const marketLab = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('marketLab') === '1';
  const marketAgentEnabled = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined'
    && (process.env.EXPO_PUBLIC_MARKET_AGENT_ENABLED === 'true'
      || new URLSearchParams(window.location.search).get('marketAgent') === '1');
  const libraryPreview = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('libraryPreview') === '1';
  const busPreview = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('busPreview') === '1';
  const phishingPreview = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('phishingPreview') === '1';
  const cafePreview = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cafePreview') === '1';
  const laundryPreview = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('laundryPreview') === '1';
  const [activityPreviewOpen, setActivityPreviewOpen] = useState(true);
  const [entered, setEntered] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const aiVariation = useAiVariationSettings();

  // 퀘스트 정보 받아오기
  const [quests, setQuests] = useState<QuestSummary[]>([]);
  const [questsLoading, setQuestsLoading] = useState(true);
  const [questsError, setQuestsError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        // 백그라운드에서는 진행 중 생성을 취소하고 모델 메모리를 비운다.
        void releaseNativeModel().catch((releaseError: unknown) => {
          console.warn('[OneuldoMnnRuntime] Background release failed.', releaseError);
        });
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    // 로그인 뒤에는 사용자별 권장 난이도에 맞춘 순서로 목록을 한 번 교체한다.
    void getRecommendedQuests(accessToken)
      .then(setQuests)
      .catch((error: unknown) => {
        console.warn('[QuestDifficulty] 추천 목록을 불러오지 못했습니다.', error);
      });
  }, [accessToken]);

  useEffect(() => {
    if (!aiVariation.enabled || !accessToken || quests.length === 0) return;
    let active = true;
    // 모델 준비가 끝나는 즉시 상세 퀘스트를 읽고 화면 진입 전에 전체 단계를 만든다.
    void Promise.allSettled(quests.map((quest) => getQuestDetail(quest.id)))
      .then((results) => results
        .filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof getQuestDetail>>> => result.status === 'fulfilled')
        .map((result) => result.value)
        .find((quest) => quest.categoryCode === 'PUBLIC_TRANSPORT'))
      .then((quest) => {
        if (active && quest) void warmFullQuest(quest, accessToken);
      });
    return () => {
      active = false;
    };
  }, [accessToken, aiVariation.enabled, quests]);

  useEffect(() => {
    if (marketLab || libraryPreview || busPreview || phishingPreview || cafePreview || laundryPreview) { setQuestsLoading(false); return; }
    const loadQuests = async () => {
      try {
        const data = await getQuests();
        setQuests(data);
      } catch (error) {
        setQuestsError(error instanceof Error ? error.message : '퀘스트를 불러오지 못했습니다.');
      } finally {
        setQuestsLoading(false);
      }
    };

    void loadQuests();
  }, []);

  const [showOnboarding, setShowOnboarding] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const entryProgress = useRef(new Animated.Value(0)).current;
  const entering = useRef(false);
  const { startupReady, allReady, error, retry } = useAppFonts();


  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
  }, []);

  const enterApp = (token?: string, name?: string) => {
    if (entering.current) return;
    entering.current = true;
    setAccessToken(token ?? null);
    setUserName(token && name?.trim() ? name.trim() : null);
    setEntered(true);
    if (reduceMotion) {
      entryProgress.setValue(1);
      setShowOnboarding(false);
      return;
    }
    entryProgress.setValue(0);
    Animated.timing(entryProgress, {
      duration: 620,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      toValue: 1,
      useNativeDriver: true,
    }).start(() => setShowOnboarding(false));
  };

  // 설정 > 내 계정 > 로그아웃: 계정 정보를 지우고 처음 화면으로 돌아간다.
  const logout = () => {
    entering.current = false;
    setAccessToken(null);
    setUserName(null);
    setQuests([]);
    setEntered(false);
    setShowOnboarding(true);
    entryProgress.setValue(0);
  };

  const fontsReady = entered || marketLab || libraryPreview || busPreview || phishingPreview || cafePreview || laundryPreview ? allReady : startupReady;
  if (!fontsReady) {
    return (
      <View style={styles.loading}>
        {!error && <ActivityIndicator color={colors.mint} size="large" />}
        <Text accessibilityRole={error ? 'alert' : undefined} style={styles.loadingText}>
          {error ? '글꼴을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.'
            : entered || marketLab || libraryPreview || busPreview || phishingPreview || cafePreview || laundryPreview ? '화면을 준비하고 있어요'
            : '오늘도를 준비하고 있어요'}
        </Text>
        {error && (
          <Pressable accessibilityRole="button" onPress={retry} style={styles.retryButton}>
            <Text style={styles.retryText}>다시 시도</Text>
          </Pressable>
        )}
      </View>
    );
  }

  // Agent mode must never reuse the guest AppShell as if it were an authenticated session.
  // This also handles switching the current SPA tab to ?marketAgent=1 after guest entry.
  const requiresMarketAgentLogin = marketAgentEnabled && !accessToken;
  const appContent = entered && !requiresMarketAgentLogin ? <AppShell
    accessToken={accessToken}
    userName={userName}
    aiVariation={aiVariation}
    onLogout={logout}
    onRefreshQuests={() => {
      if (!accessToken) return;
      void getRecommendedQuests(accessToken).then(setQuests).catch((refreshError: unknown) => {
        console.warn('[QuestDifficulty] 다음 견본을 불러오지 못했습니다.', refreshError);
      });
    }}
    quests={quests}
    questsError={questsError}
    questsLoading={questsLoading}
  /> : <OnboardingScreen initialStep={marketAgentEnabled ? 'credentials' : 'welcome'} onEnter={enterApp} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {marketLab
        ? <MarketSimulationScreen key={marketLabVisit} onExit={() => setMarketLabVisit(visit => visit + 1)} />
        : (libraryPreview || busPreview || phishingPreview || cafePreview || laundryPreview) && activityPreviewOpen
          ? <GamePrototypeScreen
            initialActivity={laundryPreview ? 'laundry' : cafePreview ? 'cafe' : phishingPreview ? 'phishing' : undefined}
            previewLocation={busPreview ? 'village-stop' : libraryPreview ? 'library' : undefined}
            onExit={() => { setActivityPreviewOpen(false); setEntered(true); }} />
          : marketAgentEnabled
            ? <MarketAgentHost accessToken={accessToken} fallback={appContent} />
            : appContent}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  app: { backgroundColor: colors.white, flex: 1 },
  layer: { ...StyleSheet.absoluteFill },
  loading: { alignItems: 'center', backgroundColor: colors.white, flex: 1, justifyContent: 'center' },
  loadingText: { color: colors.sage, fontFamily: fonts.bold, fontSize: 13, marginTop: 14, paddingHorizontal: 24, textAlign: 'center' },
  retryButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 100, marginTop: 14, borderRadius: 14, backgroundColor: colors.mint, paddingHorizontal: 20 },
  retryText: { color: colors.white, fontFamily: fonts.bold, fontSize: 14 },
});
