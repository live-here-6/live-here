// 로그인이 풀린 채 로그인이 필요한 화면(/saved 등)으로 오면 시작 화면으로 보내는데,
// 로그인을 마친 뒤 원래 가려던 화면으로 돌려보내려고 그 주소를 잠깐 적어 둔다
const RETURN_TO_KEY = 'livehere:return-to';

// 앱 안 주소만 받는다 (//로 시작하면 다른 사이트로 가는 주소라 막는다)
function isInAppPath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//') && path !== '/';
}

export function rememberReturnTo(path: string) {
  if (isInAppPath(path)) sessionStorage.setItem(RETURN_TO_KEY, path);
  else sessionStorage.removeItem(RETURN_TO_KEY);
}

export function peekReturnTo(): string | null {
  const path = sessionStorage.getItem(RETURN_TO_KEY);
  return path && isInAppPath(path) ? path : null;
}

export function clearReturnTo() {
  sessionStorage.removeItem(RETURN_TO_KEY);
}
