import { useState } from 'react';
import {
  Image,
  ImageSourcePropType,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { icons, images } from '../assets';
import { QuestSummary } from '../api/quest';
import { Ionicons } from '@expo/vector-icons';
import { PressScale } from '../components/PressScale';
import { StickyBrandHeader } from '../components/ui';
import { colors, fonts } from '../theme';
import { useUserProgress } from '../progress/userProgress';

const todoItems = ['떡볶이 먹기', '레몬즙 구매', '청년미래적금 넣기', '신나게 춤추기', '4시에 친구 만나기', '삼겹살 구매하기'];
const questItems = ['혼자 버스 타기', '마트에서 장보기', '카페에서 주문하기', '도움 요청 연습', '용돈 계획 세우기', '오늘의 대화 연습'];
const practiceDesign: Record<string, { background: string; icon: ImageSourcePropType }> = {
  PUBLIC_TRANSPORT: { background: '#E8F7FF', icon: icons.bus },
  DAILY_LIFE: { background: '#FFF3DC', icon: icons.mart },
  ECONOMIC_LIFE: { background: '#EAFBEF', icon: icons.money },
  SAFETY: { background: '#FFEAF0', icon: icons.sos },
};
const defaultPracticeDesign = { background: '#F2F2F2', icon: icons.quest };
const news = [
  { image: images.newsCity, title: '하늘이 보고 싶어\n도심 전경 모음집', source: 'Picstudio' },
  { image: images.newsClassroom, title: '외국어가 배우고 싶은\n당신을 위해', source: '서울교육지원청' },
  { image: images.newsSupport, title: '부담가지지 말고\n지원 신청하자!', source: '발달장애인지원센터' },
  { image: images.newsSeed, title: '한그루의 씨앗 심기\n왜 중요할까요?', source: '라떼는 말이야' },
];

type HomeScreenProps = {
  /** Signed-in name; guests see a neutral greeting. */
  userName?: string | null;
  practices: QuestSummary[];
  loading: boolean;
  error: string | null;
  onQuest: (uuid: string) => void;
};

export function HomeScreen({ userName, practices, loading, error, onQuest }: HomeScreenProps) {
  const progress = useUserProgress();
  const [listType, setListType] = useState<'todo' | 'quest'>('todo');
  const [todoChecked, setTodoChecked] = useState<boolean[]>(Array(6).fill(false));
  const [questChecked, setQuestChecked] = useState<boolean[]>(Array(6).fill(false));
  const items = listType === 'todo' ? todoItems : questItems;
  const checked = listType === 'todo' ? todoChecked : questChecked;

  const toggle = (index: number) => {
    const update = (current: boolean[]) => current.map((value, i) => (i === index ? !value : value));
    if (listType === 'todo') setTodoChecked(update);
    else setQuestChecked(update);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} stickyHeaderIndices={[0]}>
      <StickyBrandHeader horizontalPadding={20} />
      <Text style={styles.streak}>
        Lv.{progress.level} · {progress.streak > 0 ? `연속 학습 ${progress.streak}일!` : '오늘 활동하면 연속 학습이 시작돼요'}
      </Text>
      <View style={styles.greetingRow}>
        <Text style={styles.greeting}>{userName ? `${userName}님,` : '반가워요,'}{'\n'}오늘도 함께 해 볼까요?</Text>
        {/* 퀘스트 탭과 같은 연속 학습 불꽃 표시 */}
        <View accessibilityLabel={`연속 학습 ${progress.streak}일`} style={styles.streakBadge} testID="home-streak">
          <Ionicons color={progress.streak > 0 ? '#FF6C64' : '#CCCCCC'} name="flame" size={20} />
          <Text style={styles.streakBadgeText}>{progress.streak}</Text>
        </View>
      </View>

      <View style={styles.listArea}>
        <View style={styles.listCard}>
          <View style={styles.checkGrid}>
            {items.map((item, index) => (
              <PressScale
                accessibilityRole="checkbox"
                accessibilityState={{ checked: checked[index] }}
                key={item}
                onPress={() => toggle(index)}
                style={styles.checkItem}
              >
                <View style={[styles.checkCircle, checked[index] && styles.checkCircleDone]} />
                <Text numberOfLines={1} style={[styles.checkText, checked[index] && styles.checkTextDone]}>{item}</Text>
              </PressScale>
            ))}
          </View>
        </View>
        <View style={styles.segment}>
          <PressScale onPress={() => setListType('todo')} style={[styles.segmentButton, listType === 'todo' && styles.segmentSelected]}>
            <Text style={[styles.segmentText, listType === 'todo' && styles.segmentSelectedText]}>할 일</Text>
          </PressScale>
          <PressScale onPress={() => setListType('quest')} style={[styles.segmentButton, listType === 'quest' && styles.segmentSelected]}>
            <Text style={[styles.segmentText, listType === 'quest' && styles.segmentSelectedText]}>퀘스트</Text>
          </PressScale>
        </View>
      </View>

      <Text style={styles.sectionTitle}>오늘의 연습</Text>
      {loading ? <Text style={styles.practiceStatus}>연습을 불러오는 중이에요.</Text> : null}
      {!loading && error ? (
        <ScrollView contentContainerStyle={styles.horizontalContent} horizontal showsHorizontalScrollIndicator={false} style={styles.edgeScroll}>
          <View accessible accessibilityLabel="연습을 불러올 수 없어요" style={styles.unavailableCard} testID="practice-unavailable">
            <Ionicons color="#8A8A8A" name="alert-circle-outline" size={30} />
            <Text style={styles.unavailableText}>불러올 수 없어요.</Text>
          </View>
        </ScrollView>
      ) : null}
      {!loading && !error ? (
        <ScrollView contentContainerStyle={styles.horizontalContent} horizontal showsHorizontalScrollIndicator={false} style={styles.edgeScroll}>
          {practices.map((quest) => <PracticeCard key={quest.id} onPress={onQuest} quest={quest} />)}
        </ScrollView>
      ) : null}

      <Text style={styles.sectionTitle}>새로운 소식</Text>
      <ScrollView contentContainerStyle={styles.horizontalContent} horizontal showsHorizontalScrollIndicator={false} style={styles.edgeScroll}>
        {news.map((item) => (
          <View key={item.title} style={styles.newsCard}>
            <Image resizeMode="cover" source={item.image} style={styles.newsImage} />
            <Text style={styles.newsTitle}>{item.title}</Text>
            <Text style={styles.newsSource}>{item.source}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.bottomSpace} />
    </ScrollView>
  );
}

function PracticeCard({
  quest,
  onPress,
}: {
  quest: QuestSummary;
  onPress: (uuid: string) => void;
}) {
  const design = practiceDesign[quest.categoryCode] ?? defaultPracticeDesign;

  return (
    <PressScale onPress={() => onPress(quest.id)} style={[styles.practiceCard, { backgroundColor: design.background }]}>
      <Image resizeMode="contain" source={design.icon} style={styles.practiceIcon} />
      <Text style={styles.practiceCategory}>{quest.categoryName}</Text>
      <Text style={styles.practiceTitle}>{quest.title}</Text>
      <Text style={styles.practiceXp}>{quest.rewardPoints}XP</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  content: { alignSelf: 'center', maxWidth: 720, paddingHorizontal: 20, width: '100%' },
  streak: { color: colors.mint, fontFamily: fonts.semibold, fontSize: 12, marginTop: 12 },
  greetingRow: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between' },
  greeting: { color: colors.ink, flex: 1, fontFamily: fonts.laundryBold, fontSize: 24, letterSpacing: -0.8, lineHeight: 32, marginTop: 4 },
  // 퀘스트 탭 연속 학습 표시(QuestScreen streak/streakText)와 같은 모양
  streakBadge: { alignItems: 'center', flexDirection: 'row', gap: 3, marginLeft: 12, marginTop: 6 },
  streakBadgeText: { color: colors.ink, fontFamily: fonts.laundry, fontSize: 20 },
  listArea: { marginTop: 27, paddingTop: 20, position: 'relative' },
  listCard: { backgroundColor: colors.white, borderColor: '#EEEEEE', borderRadius: 20, borderWidth: 1.5, minHeight: 166, paddingBottom: 13, paddingHorizontal: 20, paddingTop: 47, shadowColor: '#000', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2 },
  segment: { alignSelf: 'center', backgroundColor: colors.white, borderColor: '#EEEEEE', borderRadius: 100, borderWidth: 2, flexDirection: 'row', height: 48, overflow: 'hidden', padding: 4, position: 'absolute', top: 0, width: 245, zIndex: 3 },
  segmentButton: { alignItems: 'center', borderRadius: 100, flex: 1, justifyContent: 'center' },
  segmentSelected: { backgroundColor: '#34BFFF' },
  segmentText: { color: '#AAAAAA', fontFamily: fonts.laundry, fontSize: 16 },
  segmentSelectedText: { color: colors.white },
  checkGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  checkItem: { alignItems: 'center', flexBasis: '50%', flexDirection: 'row', height: 22 },
  checkCircle: { backgroundColor: '#EEEEEE', borderRadius: 10, height: 20, marginRight: 8, width: 20 },
  checkCircleDone: { backgroundColor: '#34BFFF' },
  checkText: { color: '#555555', flex: 1, fontFamily: fonts.handwriting, fontSize: 16, lineHeight: 21 },
  checkTextDone: { color: '#AAAAAA', textDecorationLine: 'line-through' },
  sectionTitle: { color: colors.ink, fontFamily: fonts.bold, fontSize: 18, letterSpacing: -0.45, marginBottom: 8, marginTop: 24 },
  edgeScroll: { marginHorizontal: -20 },
  horizontalContent: { gap: 9, paddingHorizontal: 20 },
  practiceCard: { borderRadius: 20, height: 180, overflow: 'hidden', paddingBottom: 17, paddingHorizontal: 13, paddingTop: 2, width: 140 },
  practiceIcon: { alignSelf: 'center', height: 100, width: 108 },
  practiceCategory: { color: '#77A785', fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  practiceTitle: { color: '#222222', fontFamily: fonts.bold, fontSize: 16, letterSpacing: -0.4, lineHeight: 20, marginTop: 4 },
  practiceXp: { color: '#555555', fontFamily: fonts.handwriting, fontSize: 13, lineHeight: 16, marginTop: 3 },
  practiceStatus: { color: '#777777', fontFamily: fonts.regular, fontSize: 14, paddingVertical: 24 },
  practiceError: { color: '#D24A4A', fontFamily: fonts.medium, fontSize: 14, paddingVertical: 24 },
  unavailableCard: { alignItems: 'center', backgroundColor: '#F2F2F2', borderRadius: 20, gap: 8, height: 180, justifyContent: 'center', paddingTop: 16, width: 140 },
  unavailableText: { color: '#8A8A8A', fontFamily: fonts.semibold, fontSize: 14 },
  newsCard: { height: 224, width: 140 },
  newsImage: { borderRadius: 20, height: 144, width: 140 },
  newsTitle: { color: '#222222', fontFamily: fonts.bold, fontSize: 16, letterSpacing: -0.4, lineHeight: 20, marginLeft: 4, marginTop: 10 },
  newsSource: { color: '#222222', fontFamily: fonts.handwriting, fontSize: 12, marginLeft: 6, marginTop: 4 },
  bottomSpace: { height: 112 },
});
