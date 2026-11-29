/** One-time sharing code. Shown once; the server stores only its hash. */
export type GuardianLinkCode = { code: string; expiresAt: string };
export type LinkedGuardian = { id: string; name: string; linkedAt: string };

async function request(accessToken: string, path: string, method: 'GET' | 'POST' | 'DELETE') {
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base) throw new Error('서버 주소가 설정되지 않았어요.');
  const response = await fetch(`${base}/api/guardian-links${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 401) throw new Error('로그인이 끝났어요. 다시 로그인해 주세요.');
  if (!response.ok) throw new Error('지금은 연결 정보를 불러올 수 없어요. 잠시 뒤 다시 해 주세요.');
  return response.status === 204 ? null : response.json();
}

export async function createGuardianLinkCode(accessToken: string): Promise<GuardianLinkCode> {
  const value = await request(accessToken, '/codes', 'POST');
  if (!value || typeof value.code !== 'string' || typeof value.expiresAt !== 'string') throw new Error('코드를 만들지 못했어요.');
  return value;
}

export async function fetchLinkedGuardians(accessToken: string): Promise<LinkedGuardian[]> {
  const value = await request(accessToken, '/guardians', 'GET');
  if (!Array.isArray(value)) throw new Error('연결된 보호자를 불러오지 못했어요.');
  return value.filter((g): g is LinkedGuardian => g && typeof g.id === 'string' && typeof g.name === 'string' && typeof g.linkedAt === 'string');
}

export async function revokeGuardian(accessToken: string, guardianId: string): Promise<void> {
  await request(accessToken, `/guardians/${encodeURIComponent(guardianId)}`, 'DELETE');
}
