import { useLocation, useNavigate } from 'react-router';
import { isGuard, skipGuard } from './useBackGuard.ts';

// 화면 왼쪽 위 ‹. 앱 안에서 넘어왔으면 한 페이지 뒤로 간다 (휴대폰 뒤로 가기와 같다).
// 새 페이지를 쌓으면 ‹와 뒤로 가기가 두 화면 사이를 오간다.
// 휴대폰 뒤로 가기를 받으려고 쌓아 둔 가드(BackGuard)가 맨 위면 그것까지 넘는다.
// 주소로 바로 들어왔으면(뒤가 없으면) parent로 바꿔 연다
export function useBack(parent: string) {
  const navigate = useNavigate();
  const location = useLocation();
  return () => {
    if (location.key === 'default') {
      navigate(parent, { replace: true });
    } else if (isGuard(location)) {
      skipGuard();
      navigate(-2);
    } else {
      navigate(-1);
    }
  };
}
