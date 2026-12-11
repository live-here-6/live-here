import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// 새 화면으로 옮기면 맨 위부터 보이게 한다. 뒤로, 앞으로 가기(POP)는 브라우저가 위치를 되살리게 둔다
export default function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();

  useEffect(() => {
    if (type !== 'POP') window.scrollTo?.({ top: 0 });
  }, [pathname, type]);

  return null;
}
