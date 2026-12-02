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

  const data = await readBody(response);

  if (!response.ok) {
    const error =
      typeof data === 'object' ? (data as Partial<ErrorResponse> | null) : null;
    throw new ApiError(
      response.status,
      error?.code,
      error?.message ?? response.statusText,
      error?.errors,
    );
  }
  return data as T;
}
