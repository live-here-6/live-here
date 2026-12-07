import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { onLocationChange } from '../hooks/useBackGuard.ts';

// 휴대폰 뒤로 가기 가드(useBackGuard)가 위치 변화를 알 수 있게 라우터 안에 한 번 둔다 (App)
export default function BackGuardRoot() {
  const navigate = useNavigate();
  const location = useLocation();
  const type = useNavigationType();
  const previous = useRef(location);

  useLayoutEffect(() => {
    onLocationChange(navigate, location, previous.current, type);
    previous.current = location;
  }, [location, navigate, type]);

  return null;
}
