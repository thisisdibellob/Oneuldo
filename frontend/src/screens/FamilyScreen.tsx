import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { createGuardianLinkCode, fetchLinkedGuardians, revokeGuardian, type GuardianLinkCode, type LinkedGuardian } from '../api/guardianLinks';
import { colors, fonts } from '../theme';
import { Page, Row, Section } from './SettingsScreen';

/**
 * 사용자 탭의 '가족'. 코드를 만드는 것이 기록 공유에 대한 동의다. 보호자가 '오늘도 함께' 앱에 코드를 넣어야 연결된다.
 * 코드는 10분 동안 한 번만 쓸 수 있고, 새 코드를 만들면 이전 코드는 쓸 수 없다.
 */
export function FamilyScreen({ accessToken, onBack }: { accessToken: string | null; onBack: () => void }) {
  const [guardians, setGuardians] = useState<LinkedGuardian[] | null>(null);
  const [code, setCode] = useState<GuardianLinkCode | null>(null);
  const [consenting, setConsenting] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try { setGuardians(await fetchLinkedGuardians(accessToken)); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : '연결 정보를 불러오지 못했어요.'); }
  }, [accessToken]);
  useEffect(() => { void load(); }, [load]);

  if (!accessToken) {
    return <Page title="가족" onBack={onBack}>
      <Text style={styles.note}>로그인하면 보호자와 장보기 기록을 함께 볼 수 있어요.</Text>
    </Page>;
  }

  const issue = async () => {
    setBusy(true);
    try { setCode(await createGuardianLinkCode(accessToken)); setConsenting(false); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : '코드를 만들지 못했어요.'); }
    finally { setBusy(false); }
  };
  const revoke = async (id: string) => {
    setBusy(true);
    try { await revokeGuardian(accessToken, id); setConfirmRevoke(null); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : '연결을 해제하지 못했어요.'); }
    finally { setBusy(false); }
  };
  const until = code ? new Date(code.expiresAt) : null;

  return <Page title="가족" onBack={onBack}>
    <Text style={styles.note}>
      코드를 만들어 보호자에게 알려 주면, 보호자가 '오늘도 함께' 앱에서 내 장보기 기록을 볼 수 있어요.
    </Text>
    <Section title="연결 코드">
      {code && until ? <View accessible accessibilityLabel={`연결 코드 ${code.code.split('').join(' ')}`} style={styles.codeBox}>
        <Text style={styles.code}>{code.code.slice(0, 4)} {code.code.slice(4)}</Text>
        <Text style={styles.codeHint}>
          {String(until.getHours()).padStart(2, '0')}:{String(until.getMinutes()).padStart(2, '0')}까지 한 번만 쓸 수 있어요.
        </Text>
      </View> : null}
      {consenting
        ? <>
          <Text style={styles.note}>보호자가 내 장보기 기록과 분석을 보게 돼요. 언제든 아래에서 연결을 해제할 수 있어요.</Text>
          <Row icon="checkmark-circle-outline" label={busy ? '만드는 중…' : '동의하고 코드 만들기'} onPress={busy ? undefined : issue} chevron />
          <Row icon="close-circle-outline" label="취소" onPress={() => setConsenting(false)} />
        </>
        : <Row icon="key-outline" label={code ? '새 코드 만들기' : '연결 코드 만들기'} sublabel="새 코드를 만들면 이전 코드는 쓸 수 없어요."
          onPress={() => setConsenting(true)} chevron />}
    </Section>
    <Section title="연결된 보호자">
      {guardians === null ? <Row label="불러오는 중…" /> : null}
      {guardians?.length === 0 ? <Row label="아직 연결된 보호자가 없어요." /> : null}
      {guardians?.map(g => confirmRevoke === g.id
        ? <View key={g.id}>
          <Row icon="alert-circle-outline" label={`${g.name}님과 연결을 해제할까요?`} sublabel="내 장보기 기록은 지워지지 않아요." />
          <Row label={busy ? '해제하는 중…' : '연결 해제하기'} onPress={busy ? undefined : () => void revoke(g.id)} chevron />
          <Row label="취소" onPress={() => setConfirmRevoke(null)} />
        </View>
        : <Row key={g.id} icon="person-outline" label={g.name} sublabel={`${new Date(g.linkedAt).getMonth() + 1}월 ${new Date(g.linkedAt).getDate()}일 연결`}
          onPress={() => setConfirmRevoke(g.id)} value="해제" />)}
    </Section>
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
  </Page>;
}

const styles = StyleSheet.create({
  note: { color: '#5B606A', fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, paddingHorizontal: 20, paddingVertical: 8 },
  codeBox: { alignItems: 'center', backgroundColor: '#F4F7F2', borderRadius: 16, marginHorizontal: 20, marginVertical: 8, paddingVertical: 18 },
  code: { color: colors.ink, fontFamily: fonts.bold, fontSize: 34, letterSpacing: 4 },
  codeHint: { color: '#5B606A', fontFamily: fonts.regular, fontSize: 13, marginTop: 6 },
  error: { color: '#B23B3B', fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: 20, paddingTop: 16 },
});
