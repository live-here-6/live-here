import { request } from './client.ts';
import {
  MOCK_HAS_CRITERIA_KEY,
  MOCK_NICKNAME_KEY,
  MOCK_TERMS_AGREED_KEY,
  mockDelay,
  USE_MOCK,
} from './mock.ts';
import { clearSession, startMockSession } from './session.ts';

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

export type LoginProvider = 'KAKAO' | 'GOOGLE';

export const LOGIN_PROVIDER_LABEL: Record<LoginProvider, string> = {
  KAKAO: '카카오',
  GOOGLE: 'Google',
};

// 로그인 실패 안내(S0F)에 어느 서비스였는지 쓰려고, 누른 버튼을 기억해 둔다.
// 백엔드는 실패하면 /auth/callback?error=login_failed만 보내 준다
const LAST_PROVIDER_KEY = 'livehere:last-login-provider';

export function getLastLoginProvider(): LoginProvider | null {
  const value = sessionStorage.getItem(LAST_PROVIDER_KEY);
  return value === 'KAKAO' || value === 'GOOGLE' ? value : null;
}

// 소셜 로그인 시작: 백엔드 /oauth2/authorization/{provider}로 화면을 옮긴다.
// 끝나면 백엔드가 refresh 쿠키를 심고 /auth/callback으로 돌려보낸다
export function startLogin(
  provider: LoginProvider,
  go: (url: string) => void = (url) => window.location.assign(url),
) {
  sessionStorage.setItem(LAST_PROVIDER_KEY, provider);
  if (USE_MOCK) {
    startMockSession();
    go('/auth/callback');
    return;
  }
  go(`${BASE_URL}/oauth2/authorization/${provider.toLowerCase()}`);
}

export async function logout(): Promise<void> {
  try {
    if (!USE_MOCK) await request<void>('/api/auth/logout', { method: 'POST' });
  } finally {
    clearSession();
  }
}

// 내 정보 (API 명세 GET /api/me). hasCriteria로 홈 첫 방문과 기준 있음을 나눈다
export interface Me {
  id: number;
  nickname: string;
  provider: LoginProvider;
  hasCriteria: boolean;
  // 이용약관과 개인정보 처리방침에 동의했는지. false면 홈 대신 약관 동의 화면(/terms)으로 보낸다
  termsAgreed: boolean;
}

// 백엔드에 /api/me가 아직 없어서 mock 모드에서는 가짜 내 정보를 준다.
// 온보딩에서 기준을 저장하면(mock) hasCriteria가 true가 된다
export function getMe(): Promise<Me> {
  if (USE_MOCK) {
    return mockDelay({
      id: 1,
      nickname: sessionStorage.getItem(MOCK_NICKNAME_KEY) ?? '지은',
      provider: getLastLoginProvider() ?? 'KAKAO',
      hasCriteria: sessionStorage.getItem(MOCK_HAS_CRITERIA_KEY) === '1',
      termsAgreed: sessionStorage.getItem(MOCK_TERMS_AGREED_KEY) === '1',
    });
  }
  return request<Me>('/api/me');
}

// 닉네임 규칙: 앞뒤 공백을 지운 뒤 2~12자, 다른 사람과 같아도 된다 (서버도 같은 규칙으로 검사)
export const NICKNAME_LENGTH = { min: 2, max: 12 } as const;

// 닉네임 변경 (PATCH /api/me/nickname)
export async function changeNickname(nickname: string): Promise<void> {
  if (USE_MOCK) {
    await mockDelay(undefined);
    sessionStorage.setItem(MOCK_NICKNAME_KEY, nickname.trim());
    return;
  }
  await request<void>('/api/me/nickname', {
    method: 'PATCH',
    body: { nickname },
  });
}

// 이용약관, 개인정보 처리방침 동의 (POST /api/me/terms-agreement). 서버가 동의 시각을 기록한다
export async function agreeTerms(): Promise<void> {
  if (USE_MOCK) {
    await mockDelay(undefined);
    sessionStorage.setItem(MOCK_TERMS_AGREED_KEY, '1');
    return;
  }
  await request<void>('/api/me/terms-agreement', { method: 'POST' });
}

// 회원 탈퇴 (API 명세 DELETE /api/me). 나의 기준과 저장한 집을 바로 지우고 되돌릴 수 없다.
// 성공하면 로그인 상태를 지운다. 실패하면 로그인은 그대로 둔다
export async function withdraw(): Promise<void> {
  if (USE_MOCK) {
    await mockDelay(undefined);
    // mock 기준, 로그인 기록을 모두 지운다
    sessionStorage.clear();
  } else {
    await request<void>('/api/me', { method: 'DELETE' });
  }
  clearSession();
}
