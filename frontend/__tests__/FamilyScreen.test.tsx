process.env.EXPO_PUBLIC_API_URL = 'http://test-server';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { FamilyScreen } from '../src/screens/FamilyScreen';
import { ProfileScreen } from '../src/screens/ProfileScreen';

jest.mock('expo-font', () => ({ isLoaded: () => true, loadAsync: () => Promise.resolve() }));
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: () => Promise.resolve() }));

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });
const json = (status: number, body?: unknown) => ({ ok: status < 400, status, json: async () => body });

it('가족 메뉴를 누르면 가족 화면을 연다', () => {
  const onOpenFamily = jest.fn();
  const screen = render(<ProfileScreen onOpenFamily={onOpenFamily} />);
  fireEvent.press(screen.getByRole('button', { name: '가족' }));
  expect(onOpenFamily).toHaveBeenCalledTimes(1);
});

it('동의한 뒤에만 연결 코드를 만들고, 연결된 보호자를 해제할 수 있다', async () => {
  const fetchMock = jest.fn()
    .mockResolvedValueOnce(json(200, [{ id: 'g1', name: '엄마', linkedAt: '2026-11-20T01:00:00Z' }]))
    .mockResolvedValueOnce(json(200, { code: 'ABCD2345', expiresAt: '2026-11-20T01:10:00Z' }))
    .mockResolvedValueOnce(json(204))
    .mockResolvedValueOnce(json(200, []));
  global.fetch = fetchMock;
  const screen = render(<FamilyScreen accessToken="token" onBack={jest.fn()} />);
  await waitFor(() => expect(screen.getByText('엄마')).toBeTruthy());

  fireEvent.press(screen.getByRole('button', { name: '연결 코드 만들기' }));
  expect(fetchMock).toHaveBeenCalledTimes(1); // consent comes first
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: '동의하고 코드 만들기' })); });
  expect(fetchMock.mock.calls[1][0]).toBe('http://test-server/api/guardian-links/codes');
  expect(fetchMock.mock.calls[1][1].method).toBe('POST');
  expect(screen.getByText('ABCD 2345')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: '엄마' }));
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: '연결 해제하기' })); });
  expect(fetchMock.mock.calls[2][0]).toBe('http://test-server/api/guardian-links/guardians/g1');
  expect(fetchMock.mock.calls[2][1].method).toBe('DELETE');
  await waitFor(() => expect(screen.getByText('아직 연결된 보호자가 없어요.')).toBeTruthy());
});

it('로그인하지 않으면 서버를 부르지 않는다', () => {
  global.fetch = jest.fn();
  const screen = render(<FamilyScreen accessToken={null} onBack={jest.fn()} />);
  expect(screen.getByText('로그인하면 보호자와 장보기 기록을 함께 볼 수 있어요.')).toBeTruthy();
  expect(global.fetch).not.toHaveBeenCalled();
});
