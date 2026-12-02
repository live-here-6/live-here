import { ApiError, request } from './client.ts';

function mockFetch(body: string, init: ResponseInit) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(body, init))),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('request', () => {
  it('JSON 응답은 감싸지 않은 데이터 그대로 돌려준다', async () => {
    mockFetch('{"priceScore":72}', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    await expect(request('/api/x')).resolves.toEqual({ priceScore: 72 });
  });

  it('글자 응답은 그대로 돌려준다 (/api/health → ok)', async () => {
    mockFetch('ok', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
    await expect(request('/api/health')).resolves.toBe('ok');
  });

  it('에러 응답을 code, message, errors가 담긴 ApiError로 바꾼다', async () => {
    mockFetch(
      JSON.stringify({
        code: 'INVALID_INPUT',
        message: '입력값을 확인해 주세요.',
        errors: [{ field: 'deposit', reason: '0 이상이어야 해요.' }],
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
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
