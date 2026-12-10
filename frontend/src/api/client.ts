import {
  expireSession,
  getAccessToken,
  refreshAccessToken,
} from './session.ts';

// 백엔드 호출은 이 파일의 함수로만 한다 (코드 컨벤션 9번).
const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

// 에러 응답 형식 (코드 컨벤션 8.5). 성공 응답은 감싸지 않은 데이터 그대로 온다.
// errors는 400 INVALID_INPUT일 때만 온다.
export interface FieldError {
  field: string;
  reason: string;
}

export interface ErrorResponse {
  code: string;
  message: string;
  errors?: FieldError[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly errors: FieldError[];

  constructor(
    status: number,
    code: string | undefined,
    message: string,
    errors: FieldError[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  const isJson = response.headers.get('Content-Type')?.includes('json');
  return isJson ? JSON.parse(text) : text;
}

async function send(
  path: string,
  { method = 'GET', body, headers }: RequestOptions,
): Promise<{ response: Response; data: unknown }> {
  const token = getAccessToken();
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { response, data: await readBody(response) };
}

function toApiError(response: Response, data: unknown): ApiError {
  const error =
    typeof data === 'object' ? (data as Partial<ErrorResponse> | null) : null;
  return new ApiError(
    response.status,
    error?.code,
    error?.message ?? response.statusText,
    error?.errors,
  );
}

// 401 처리 (API 명세 12/2 확정)
// - TOKEN_EXPIRED: refresh를 한 번만 부르고 원래 요청을 다시 보낸다
// - UNAUTHORIZED, refresh 실패, 다시 보낸 요청도 401: 토큰을 지우고 시작 화면(S0)으로
export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  let { response, data } = await send(path, options);

  if (response.status === 401) {
    const error = toApiError(response, data);
    const hadToken = getAccessToken() !== null;

    if (error.code === 'TOKEN_EXPIRED' && (await refreshAccessToken())) {
      ({ response, data } = await send(path, options));
      if (response.status === 401) expireSession();
    } else if (hadToken) {
      expireSession();
    }
  }

  if (!response.ok) throw toApiError(response, data);
  return data as T;
}

// 사람별 카카오 호출 한도 (429). daily: 오늘 집 확인 횟수를 다 씀, minute: 1분 동안 너무 많이 부름
export type QuotaLimit = 'daily' | 'minute' | null;

export function quotaLimit(error: unknown): QuotaLimit {
  if (!(error instanceof ApiError) || error.status !== 429) return null;
  return error.code === 'DAILY_CHECK_LIMIT_EXCEEDED' ? 'daily' : 'minute';
}
