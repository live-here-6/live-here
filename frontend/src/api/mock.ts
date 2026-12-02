// 백엔드가 준비되기 전에는 mock으로 화면을 먼저 만든다 (코드 컨벤션 9번).
// 개발 서버에서는 기본으로 켜지고, VITE_USE_MOCK=false면 실제 API를 부른다. 배포 빌드에서는 항상 꺼진다
export const USE_MOCK =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false';

export function mockDelay<T>(value: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}
