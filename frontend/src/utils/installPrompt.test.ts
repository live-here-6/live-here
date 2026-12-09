import {
  dismissInstallBanner,
  markResultSeen,
  shouldShowInstallBanner,
} from './installPrompt.ts';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

describe('홈 화면에 추가 배너', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('결과를 한 번 본 뒤에만 띄운다', () => {
    expect(shouldShowInstallBanner()).toBe(false);
    markResultSeen();
    expect(shouldShowInstallBanner()).toBe(true);
  });

  it('X로 닫으면 7일 동안 다시 띄우지 않는다', () => {
    markResultSeen();
    dismissInstallBanner();
    const day = 24 * 60 * 60 * 1000;
    expect(shouldShowInstallBanner(Date.now() + 6 * day)).toBe(false);
    expect(shouldShowInstallBanner(Date.now() + 8 * day)).toBe(true);
  });

  it('홈 화면에서 열었으면 띄우지 않는다', () => {
    markResultSeen();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(shouldShowInstallBanner()).toBe(false);
  });

  it('컴퓨터는 설치 창이 없으면 띄우지 않는다', () => {
    markResultSeen();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0',
    );
    expect(shouldShowInstallBanner()).toBe(false);
  });
});
