// 백엔드가 준비되기 전에는 mock으로 화면을 먼저 만든다 (코드 컨벤션 9번).
// 개발 서버에서는 기본으로 켜지고, VITE_USE_MOCK=false면 실제 API를 부른다. 배포 빌드에서는 항상 꺼진다
export const USE_MOCK =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false';

// mock 모드에서 기준을 저장했는지 (GET /api/me의 hasCriteria 흉내)
export const MOCK_HAS_CRITERIA_KEY = 'livehere:mock-has-criteria';

// mock 모드에서 약관에 동의했는지 (GET /api/me의 termsAgreed 흉내)
export const MOCK_TERMS_AGREED_KEY = 'livehere:mock-terms-agreed';

// mock 모드에서 바꾼 닉네임 (PATCH /api/me/nickname 흉내)
export const MOCK_NICKNAME_KEY = 'livehere:mock-nickname';

export function mockDelay<T>(value: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}
