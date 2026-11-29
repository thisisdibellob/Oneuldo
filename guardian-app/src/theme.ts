// 보호자 앱 색·글꼴. 자녀 게임의 민트·숲 초록과 같은 계열을 쓰되,
// 보호자가 오래 읽어도 편하도록 차분한 바탕과 진한 본문색을 쓴다.
export const c = {
  bg: '#F9F9FA', paper: '#FFFFFF', canvas: '#F5F6F7',
  ink: '#181D1B', sub: '#4D5451', muted: '#80868A', faint: '#B4B9BC',
  line: '#E8EAEC', lineSoft: '#F0F1F3',
  brand: '#12A07A', brandDeep: '#1B6B4F', brandInk: '#145A42',
  mint: '#E4F6EC', mintStrong: '#C9EEDA', mintBar: '#8FD9B6',
  amber: '#FFF3DE', amberInk: '#9A5B0C',
  sky: '#E8F2FB', skyInk: '#2B6893',
  lilac: '#F0EEFB', lilacInk: '#5A4FA6',
  coral: '#FF6C64', red: '#B4483E', redSoft: '#FBECE9',
};
export const f = {
  regular: 'Pretendard', medium: 'Pretendard-Medium', semibold: 'Pretendard-SemiBold', bold: 'Pretendard-Bold',
  brand: 'Cafe24Ssurround',
};
// 카드 그림자: 테두리 대신 아주 옅은 두 겹 그림자로 면을 나눈다.
export const shadow = { boxShadow: '0 1px 2px rgba(20, 24, 22, 0.025), 0 4px 18px rgba(20, 24, 22, 0.04)' } as const;
export const shadowLift = { boxShadow: '0 2px 6px rgba(20, 24, 22, 0.04), 0 16px 40px rgba(20, 24, 22, 0.09)' } as const;
export const shadowHover = { boxShadow: '0 2px 4px rgba(20, 24, 22, 0.03), 0 10px 28px rgba(20, 24, 22, 0.07)' } as const;
export const gameTone = {
  market: { bg: c.mint, ink: c.brandInk, icon: 'basket' },
  bus: { bg: c.sky, ink: c.skyInk, icon: 'bus' },
  library: { bg: c.lilac, ink: c.lilacInk, icon: 'book' },
} as const;
