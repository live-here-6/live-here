import { getLastLoginProvider, logout, startLogin } from './auth.ts';
import {
  getSessionStatus,
  resetSessionForTest,
  setAccessToken,
} from './session.ts';

vi.mock('./mock.ts', () => ({
  USE_MOCK: false,
  MOCK_HAS_CRITERIA_KEY: 'livehere:mock-has-criteria',
  mockDelay: <T>(value: T) => Promise.resolve(value),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  resetSessionForTest();
  sessionStorage.clear();
});

describe('startLogin', () => {
  it('백엔드 소셜 로그인 주소로 보내고, 누른 서비스를 기억한다', () => {
    const go = vi.fn();
    startLogin('KAKAO', go);
    expect(go).toHaveBeenCalledWith('/oauth2/authorization/kakao');
    expect(getLastLoginProvider()).toBe('KAKAO');

    startLogin('GOOGLE', go);
    expect(go).toHaveBeenLastCalledWith('/oauth2/authorization/google');
    expect(getLastLoginProvider()).toBe('GOOGLE');
  });
});

describe('logout', () => {
  it('POST /api/auth/logout 후 로그인 상태를 지운다', async () => {
    setAccessToken('token');
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal('fetch', fetchMock);

    await logout();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(getSessionStatus()).toBe('anonymous');
  });

  it('서버 요청이 실패해도 로그인 상태는 지운다', async () => {
    setAccessToken('token');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('network'))),
    );

    await expect(logout()).rejects.toThrow('network');
    expect(getSessionStatus()).toBe('anonymous');
  });
});
