import { USE_MOCK } from './mock.ts';

// 로그인 상태 (API 명세 인증 12/1, 401 처리 12/2)
// - accessToken은 메모리에만 둔다. 새로고침하면 사라지므로 refresh 쿠키로 다시 받는다
// - refresh 쿠키(httpOnly)는 브라우저가 들고 있고 프론트는 읽지 못한다
export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous';

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';
const MOCK_SESSION_KEY = 'livehere:mock-session';

let accessToken: string | null = null;
let status: SessionStatus = 'unknown';
const listeners = new Set<() => void>();
let expiredHandler: (() => void) | null = null;
let refreshing: Promise<string | null> | null = null;
// 로그아웃할 때마다 올린다. 그 전에 시작한 refresh 응답은 버린다
let generation = 0;

function notify() {
  for (const listener of listeners) listener();
}

export function getAccessToken() {
  return accessToken;
}

export function getSessionStatus() {
  return status;
}

export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setAccessToken(token: string) {
  accessToken = token;
  status = 'authenticated';
  notify();
}

export function clearSession() {
  accessToken = null;
  status = 'anonymous';
  generation += 1;
  refreshing = null;
  if (USE_MOCK) sessionStorage.removeItem(MOCK_SESSION_KEY);
  notify();
}

// 로그인이 끊겼을 때(refresh 실패, 다시 보낸 요청도 401) 시작 화면으로 보내는 처리를 앱이 등록한다
export function onSessionExpired(handler: (() => void) | null) {
  expiredHandler = handler;
}

export function expireSession() {
  clearSession();
  expiredHandler?.();
}

// mock 모드에서 로그인 버튼을 누르면 로그인한 것으로 친다
export function startMockSession() {
  sessionStorage.setItem(MOCK_SESSION_KEY, '1');
}

async function requestRefresh(): Promise<string | null> {
  if (USE_MOCK) {
    return sessionStorage.getItem(MOCK_SESSION_KEY)
      ? 'mock-access-token'
      : null;
  }
  try {
    const response = await fetch(`${BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { accessToken?: string };
    return data.accessToken ?? null;
  } catch {
    return null;
  }
}

// refresh는 동시에 여러 곳에서 불러도 한 번만 보내고 결과를 나눠 쓴다.
// 실패하면 로그인 안 한 상태(anonymous)가 된다.
// 응답 전에 로그아웃했으면 늦게 온 토큰으로 다시 로그인되지 않게 버린다
export function refreshAccessToken(): Promise<string | null> {
  if (refreshing) return refreshing;
  const started = generation;
  const current = requestRefresh()
    .then((token) => {
      if (started !== generation) return null;
      if (token) setAccessToken(token);
      else clearSession();
      return token;
    })
    .finally(() => {
      if (refreshing === current) refreshing = null;
    });
  refreshing = current;
  return current;
}

// 테스트에서 상태를 처음으로 돌린다
export function resetSessionForTest() {
  accessToken = null;
  status = 'unknown';
  refreshing = null;
  expiredHandler = null;
  listeners.clear();
}
