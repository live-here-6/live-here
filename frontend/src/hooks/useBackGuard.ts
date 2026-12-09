import { useLayoutEffect, useRef } from 'react';
import type { Location, NavigateFunction, NavigationType } from 'react-router';

// 휴대폰 뒤로 가기를 먼저 받아 처리한다 (열린 창 닫기, 저장 안 한 결과에서 나가기 확인).
// 받을 곳이 있는 동안 같은 주소에 "가드" 기록을 하나 쌓아 둔다. 뒤로 가기는 가드만 지우고 화면은 그대로라,
// 그때 맨 위(가장 나중에 연 것)의 onBack을 부른다. 받을 곳이 남아 있으면 가드를 다시 쌓는다.
// 가드 기록은 항상 하나만 둔다
const KEY = 'backGuard';
// 가드를 쌓은 바로 아래 기록의 key. 주소로 바로 들어온 화면(key 'default') 위의 가드인지 알 때 쓴다
const BASE_KEY = 'backGuardBase';

interface Handler {
  onBack: () => void;
}

const handlers: Handler[] = [];
let navigateRef: NavigateFunction | null = null;
let locationRef: Location | null = null;
// 가드를 걷으려고 직접 뒤로 간 것은 사용자의 뒤로 가기로 치지 않는다
let ignoreNextPop = false;
let timer: ReturnType<typeof setTimeout> | undefined;
// 가드를 쌓거나 걷으려고 건 이동. 방문 기록은 이미 바뀌었는데 라우터가 새 위치를 아직 안 그렸을 수 있다.
// 그동안은 옛 위치 대신 이것으로 가드 위인지 판단한다 (안 그러면 가드를 두 번 쌓거나, ‹가 가드만 걷는다).
// from: 이동을 건 기록의 key, guard: 이동 뒤 가드 위인지, base: 이동 뒤 baseKey. 위치가 바뀌면 비운다
let pending: { from: string; guard: boolean; base: string } | null = null;

function pendingFor(location: Location) {
  return pending?.from === location.key ? pending : null;
}

function stateGuard(location: Location) {
  const state = location.state as Record<string, unknown> | null;
  return state?.[KEY] === true;
}

// 지금 방문 기록 맨 위가 가드인지. 걸어 둔 가드 이동이 있으면 그 결과로 답한다
export function isGuard(location: Location) {
  return pendingFor(location)?.guard ?? stateGuard(location);
}

// 가드면 그 아래 기록의 key, 아니면 이 기록의 key
export function baseKey(location: Location) {
  const moving = pendingFor(location);
  if (moving) return moving.base;
  const state = location.state as Record<string, unknown> | null;
  return stateGuard(location) ? String(state?.[BASE_KEY]) : location.key;
}

// 가드를 걷으려고 건 뒤로 가기가 아직 끝나지 않았는지 (기록 칸 번호가 아직 가드 칸일 수 있다)
export function removingGuard(location: Location) {
  return pendingFor(location)?.guard === false;
}

// 앱의 ‹처럼 가드를 넘어 한 화면 뒤로 갈 때 쓴다 (useBack)
export function skipGuard() {
  ignoreNextPop = true;
}

// 가드 위에서 다른 화면으로 떠날 때 쓴다 (결과에서 나가기). 기다리던 가드 걷기(뒤로 가기)를 취소하고,
// 가드 기록을 떠날 화면으로 바꾸도록(replace) 알려 준다. 안 그러면 늦게 걷힌 가드가 떠난 화면에서 한 칸 뒤로 가 버린다
export function leaveGuard(location: Location) {
  clearTimeout(timer);
  return { replace: isGuard(location) };
}

// 창이 열리고 닫히는 일이 한 번에 여러 개 일어나도 마지막 상태로 한 번만 맞춘다
function sync() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const navigate = navigateRef;
    const location = locationRef;
    if (!navigate || !location || pendingFor(location)) return;
    const onGuard = stateGuard(location);
    if (handlers.length > 0 && !onGuard) {
      const state = (location.state ?? {}) as Record<string, unknown>;
      pending = { from: location.key, guard: true, base: location.key };
      navigate(location, {
        state: { ...state, [KEY]: true, [BASE_KEY]: location.key },
      });
    } else if (handlers.length === 0 && onGuard) {
      ignoreNextPop = true;
      pending = { from: location.key, guard: false, base: baseKey(location) };
      navigate(-1);
    }
  }, 0);
}

// 위치가 바뀔 때마다 BackGuardRoot가 부른다
export function onLocationChange(
  navigate: NavigateFunction,
  location: Location,
  was: Location,
  type: NavigationType,
) {
  navigateRef = navigate;
  if (location.key !== locationRef?.key) pending = null;
  locationRef = location;
  if (type === 'POP') {
    if (ignoreNextPop) ignoreNextPop = false;
    else if (stateGuard(was) && !stateGuard(location))
      handlers.at(-1)?.onBack();
  }
  sync();
}

// active인 동안 휴대폰 뒤로 가기를 onBack으로 받는다. 화면을 떠나지 않는다
export function useBackGuard(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useLayoutEffect(() => {
    latest.current = onBack;
  });

  useLayoutEffect(() => {
    if (!active) return;
    const handler = { onBack: () => latest.current() };
    handlers.push(handler);
    sync();
    return () => {
      handlers.splice(handlers.indexOf(handler), 1);
      sync();
    };
  }, [active]);
}
