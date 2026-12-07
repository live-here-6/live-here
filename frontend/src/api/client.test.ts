import { ApiError, request } from './client.ts';
import {
  getAccessToken,
  getSessionStatus,
  onSessionExpired,
  clearSession,
  refreshAccessToken,
  resetSessionForTest,
  setAccessToken,
} from './session.ts';

// 실제 refresh 요청을 검사하려고 mock 모드를 끈다
vi.mock('./mock.ts', () => ({
  USE_MOCK: false,
  MOCK_HAS_CRITERIA_KEY: 'livehere:mock-has-criteria',
  mockDelay: <T>(value: T) => Promise.resolve(value),
}));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const expired = () =>
  json(401, { code: 'TOKEN_EXPIRED', message: '로그인이 만료됐어요.' });
const unauthorized = () =>
  json(401, { code: 'UNAUTHORIZED', message: '로그인이 필요해요.' });

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

function mockFetch(handler: Handler) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(handler(String(input), init ?? {})),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const authHeader = (init: RequestInit) =>
  (init.headers as Record<string, string> | undefined)?.Authorization;

const refreshCalls = (fetchMock: ReturnType<typeof mockFetch>) =>
  fetchMock.mock.calls.filter(([url]) =>
    String(url).endsWith('/api/auth/refresh'),
  ).length;

afterEach(() => {
  vi.unstubAllGlobals();
  resetSessionForTest();
});

describe('request', () => {
  it('JSON 응답은 감싸지 않은 데이터 그대로 돌려준다', async () => {
    mockFetch(() => json(200, { priceScore: 72 }));
    await expect(request('/api/x')).resolves.toEqual({ priceScore: 72 });
  });

  it('글자 응답은 그대로 돌려준다 (/api/health → ok)', async () => {
    mockFetch(
      () =>
        new Response('ok', {
          status: 200,
          headers: { 'Content-Type': 'text/plain' },
        }),
    );
    await expect(request('/api/health')).resolves.toBe('ok');
  });

  it('에러 응답을 code, message, errors가 담긴 ApiError로 바꾼다', async () => {
    mockFetch(() =>
      json(400, {
        code: 'INVALID_INPUT',
        message: '입력값을 확인해 주세요.',
        errors: [{ field: 'deposit', reason: '0 이상이어야 해요.' }],
      }),
    );
    const error = await request('/api/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'INVALID_INPUT',
      message: '입력값을 확인해 주세요.',
      errors: [{ field: 'deposit', reason: '0 이상이어야 해요.' }],
    });
  });
});

describe('request 인증 (API 명세 401 처리)', () => {
  it('로그인했으면 Authorization: Bearer 헤더를 붙인다', async () => {
    setAccessToken('token-1');
    const fetchMock = mockFetch(() => json(200, {}));
    await request('/api/me');
    expect(authHeader(fetchMock.mock.calls[0][1] as RequestInit)).toBe(
      'Bearer token-1',
    );
  });

  it('TOKEN_EXPIRED면 refresh 후 새 토큰으로 원래 요청을 다시 보낸다', async () => {
    setAccessToken('old');
    const fetchMock = mockFetch((url, init) => {
      if (url.endsWith('/api/auth/refresh'))
        return json(200, { accessToken: 'new', expiresIn: 1800 });
      return authHeader(init) === 'Bearer new'
        ? json(200, { nickname: '지은' })
        : expired();
    });

    await expect(request('/api/me')).resolves.toEqual({ nickname: '지은' });
    expect(refreshCalls(fetchMock)).toBe(1);
    expect(getAccessToken()).toBe('new');
  });

  it('여러 요청이 동시에 TOKEN_EXPIRED를 받아도 refresh는 한 번만 보낸다', async () => {
    setAccessToken('old');
    const fetchMock = mockFetch((url, init) => {
      if (url.endsWith('/api/auth/refresh'))
        return json(200, { accessToken: 'new', expiresIn: 1800 });
      return authHeader(init) === 'Bearer new'
        ? json(200, { ok: url })
        : expired();
    });

    const results = await Promise.all([
      request('/api/a'),
      request('/api/b'),
      request('/api/c'),
    ]);
    expect(results).toHaveLength(3);
    expect(refreshCalls(fetchMock)).toBe(1);
  });

  it('refresh도 실패하면 토큰을 지우고 시작 화면으로 보낸다', async () => {
    setAccessToken('old');
    const expiredHandler = vi.fn();
    onSessionExpired(expiredHandler);
    mockFetch((url) =>
      url.endsWith('/api/auth/refresh') ? unauthorized() : expired(),
    );

    await expect(request('/api/me')).rejects.toMatchObject({
      code: 'TOKEN_EXPIRED',
    });
    expect(expiredHandler).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(getSessionStatus()).toBe('anonymous');
  });

  it('다시 보낸 요청도 401이면 더 시도하지 않고 시작 화면으로 보낸다', async () => {
    setAccessToken('old');
    const expiredHandler = vi.fn();
    onSessionExpired(expiredHandler);
    const fetchMock = mockFetch((url) =>
      url.endsWith('/api/auth/refresh')
        ? json(200, { accessToken: 'new', expiresIn: 1800 })
        : expired(),
    );

    await expect(request('/api/me')).rejects.toBeInstanceOf(ApiError);
    expect(refreshCalls(fetchMock)).toBe(1);
    expect(expiredHandler).toHaveBeenCalledTimes(1);
  });

  it('UNAUTHORIZED면 refresh 없이 토큰을 지우고 시작 화면으로 보낸다', async () => {
    setAccessToken('broken');
    const expiredHandler = vi.fn();
    onSessionExpired(expiredHandler);
    const fetchMock = mockFetch(() => unauthorized());

    await expect(request('/api/me')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(refreshCalls(fetchMock)).toBe(0);
    expect(expiredHandler).toHaveBeenCalledTimes(1);
  });

  it('refresh 응답 전에 로그아웃하면 늦게 온 토큰으로 다시 로그인되지 않는다', async () => {
    let respond: (response: Response) => void = () => {};
    mockFetch(
      () =>
        new Promise<Response>((resolve) => {
          respond = resolve;
        }),
    );

    const pending = refreshAccessToken();
    clearSession();
    respond(json(200, { accessToken: 'late', expiresIn: 1800 }));

    await expect(pending).resolves.toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(getSessionStatus()).toBe('anonymous');
  });
});
