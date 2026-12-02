// 백엔드 호출은 이 파일의 함수로만 한다 (코드 컨벤션 9번).
const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

// 에러 응답 형식: { code, message } (코드 컨벤션 8.5)
export interface ErrorResponse {
  code: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function request<T>(
  path: string,
  { method = 'GET', body, headers }: RequestOptions = {},
): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  const data: unknown = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const error = data as Partial<ErrorResponse> | null;
    throw new ApiError(
      response.status,
      error?.code,
      error?.message ?? response.statusText,
    );
  }
  return data as T;
}
