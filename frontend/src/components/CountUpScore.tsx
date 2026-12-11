import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 600;

// 모션을 줄이라는 설정이거나 matchMedia가 없으면(테스트 환경) 바로 최종값을 보인다
function canAnimate(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

// 결과 화면의 큰 점수. 처음엔 0부터, 값이 바뀌면 이전 값부터 세어 올라간다.
// fromZero가 false면 처음엔 그 값을 바로 보이고, 바뀔 때만 센다 (중요도 시트 미리보기).
// 움직이는 동안 숫자는 스크린리더에서 숨기고 최종값만 읽힌다.
export default function CountUpScore({
  value,
  fromZero = true,
  format = String,
}: {
  value: number;
  fromZero?: boolean;
  // 보일 글자로 바꾼다 (월세로 치면은 0.1만원 단위라 10배 값을 받아 나눈다)
  format?: (value: number) => string;
}) {
  const [shown, setShown] = useState(fromZero ? 0 : value);
  // 값이 바뀌면 지금 보이는 숫자부터 다시 움직인다
  const shownRef = useRef(fromZero ? 0 : value);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value || !canAnimate()) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      // rAF 시간이 시작 시각보다 조금 이를 수 있어 0 아래로 내려가지 않게 막는다
      const t = Math.min(Math.max((now - start) / DURATION_MS, 0), 1);
      const eased = 1 - (1 - t) ** 3; // 끝에서 천천히 멈춘다 (ease-out)
      shownRef.current = Math.round(from + (value - from) * eased);
      setShown(shownRef.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  if (shown === value || !canAnimate()) return <>{format(value)}</>;
  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
