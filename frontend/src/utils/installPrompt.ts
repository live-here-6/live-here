// "홈 화면에 추가" 배너가 쓰는 상태. 안드로이드 크롬의 설치 창(beforeinstallprompt)은
// 페이지를 연 직후에 한 번 오므로, 앱이 뜨기 전에(main.tsx에서 불러올 때) 받아 둔다

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const RESULT_SEEN_KEY = 'installBanner.resultSeen';
const DISMISSED_AT_KEY = 'installBanner.dismissedAt';
// X로 닫으면 이 기간 동안 다시 띄우지 않는다
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // 크롬 기본 미니 안내 대신 우리 배너에서 띄운다
    deferred = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    notify();
  });
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// useSyncExternalStore용 스냅샷: 바로 설치 창을 띄울 수 있는지
export const canPromptInstall = () => deferred !== null;

export type InstallPlatform = 'ios' | 'android' | 'other';

export function installPlatform(): InstallPlatform {
  const ua = navigator.userAgent;
  // iPadOS는 맥처럼 보이므로 터치 지점 수로 가른다
  if (
    /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  )
    return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'other';
}

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// 결과를 한 번 본 뒤에만 띄운다 (가치를 느낀 다음)
export function markResultSeen() {
  localStorage.setItem(RESULT_SEEN_KEY, '1');
}

export function dismissInstallBanner() {
  localStorage.setItem(DISMISSED_AT_KEY, String(Date.now()));
}

export function shouldShowInstallBanner(now = Date.now()) {
  if (installed || isStandalone()) return false;
  if (localStorage.getItem(RESULT_SEEN_KEY) !== '1') return false;
  const dismissedAt = Number(localStorage.getItem(DISMISSED_AT_KEY));
  if (dismissedAt && now - dismissedAt < DISMISS_MS) return false;
  // 컴퓨터는 설치 창이 올 때만. 휴대폰은 창이 없어도 방법을 안내한다
  return deferred !== null || installPlatform() !== 'other';
}

// 설치 창을 띄운다. 설치하면 true
export async function promptInstall() {
  const event = deferred;
  if (!event) return false;
  deferred = null; // 한 번 쓴 창은 다시 못 띄운다
  notify();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === 'accepted';
}
