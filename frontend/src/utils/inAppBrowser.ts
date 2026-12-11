// 카카오톡, 네이버, 인스타그램 같은 앱 안의 브라우저(인앱 브라우저)로 열렸는지 가리고,
// 크롬이나 사파리 같은 기기 브라우저로 다시 여는 주소를 만든다.
// 인앱 브라우저에서는 구글 로그인이 막히고(구글이 앱 속 웹뷰를 거절한다) 홈 화면에 추가도 안 된다

export type InAppKind =
  'kakao' | 'line' | 'naver' | 'instagram' | 'facebook' | 'webview';

const STAY_KEY = 'inAppBrowser.stay';

// 기기 브라우저로 넘기지 않고 그대로 보여 줄 화면 (로그인 콜백, 정책 문서)
const EXEMPT_PATHS = ['/auth/callback', '/policies'];

export const IN_APP_NAMES: Record<InAppKind, string> = {
  kakao: '카카오톡',
  line: '라인',
  naver: '네이버 앱',
  instagram: '인스타그램',
  facebook: '페이스북',
  webview: '앱',
};

export function detectInApp(ua: string): InAppKind | null {
  if (/KAKAOTALK/i.test(ua)) return 'kakao';
  if (/\bLine\//i.test(ua)) return 'line';
  if (/NAVER\s*\(\s*(?:inapp|higgs)\b/i.test(ua)) return 'naver';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/FBAN|FBAV/i.test(ua)) return 'facebook';
  // 안드로이드 웹뷰는 "; wv)"가 붙는다
  if (/Android/i.test(ua) && /;\s*wv\)/i.test(ua)) return 'webview';
  // 아이폰 웹뷰: 사파리 표시가 없고 다른 브라우저(크롬, 파이어폭스 등)도 아니다
  if (
    /iPhone|iPad|iPod/i.test(ua) &&
    /AppleWebKit/i.test(ua) &&
    /Mobile/i.test(ua) &&
    !/Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)
  )
    return 'webview';
  return null;
}

const isIos = (ua: string) => /iPhone|iPad|iPod/i.test(ua);

// 기기 브라우저로 여는 주소. 아이폰의 카카오톡, 라인 말고는 앱이 막아 둬서 null (안내만 한다)
export function externalBrowserUrl(
  href: string,
  ua: string,
  kind: InAppKind,
): string | null {
  if (kind === 'kakao') {
    return `kakaotalk://web/openExternal?url=${encodeURIComponent(href)}`;
  }
  if (kind === 'line') {
    const url = new URL(href);
    url.searchParams.set('openExternalBrowser', '1');
    return url.toString();
  }
  if (isIos(ua)) return null;
  // 안드로이드: 크롬으로 연다. 크롬이 없으면 같은 주소를 그대로 연다 (#은 인텐트 표시와 겹쳐 뺀다)
  const url = new URL(href);
  const scheme = url.protocol.replace(':', '');
  return (
    `intent://${url.host}${url.pathname}${url.search}` +
    `#Intent;scheme=${scheme};package=com.android.chrome;` +
    `S.browser_fallback_url=${encodeURIComponent(href)};end`
  );
}

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// 지금 화면이 인앱 브라우저라 안내가 필요하면 그 종류, 아니면 null
export function currentInApp(): InAppKind | null {
  if (typeof window === 'undefined' || isStandalone()) return null;
  const path = window.location.pathname;
  if (EXEMPT_PATHS.some((p) => path === p || path.startsWith(`${p}/`)))
    return null;
  if (sessionStorage.getItem(STAY_KEY)) return null;
  return detectInApp(navigator.userAgent);
}

// 기기 브라우저로 다시 연다. 열 수 있는 주소가 없으면 false
export function openInExternalBrowser(kind: InAppKind) {
  const target = externalBrowserUrl(
    window.location.href,
    navigator.userAgent,
    kind,
  );
  if (!target) return false;
  window.location.href = target;
  return true;
}

// "여기서 계속 보기": 이 탭에서는 다시 묻지 않는다
export function stayInApp() {
  sessionStorage.setItem(STAY_KEY, '1');
}
