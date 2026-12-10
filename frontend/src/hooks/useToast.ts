import { useCallback, useEffect, useRef, useState } from 'react';

// 토스트는 3초 보이고, 사라지기 직전 0.2초 동안 내려가며 옅어진다
export const TOAST_MS = 3000;
const LEAVE_MS = 200;

// 화면 안에 붙는 토스트(결과 저장, 공유 복사)의 보이기와 사라지기.
// leaving이 true인 동안 toastMotion(leaving)으로 내려가는 모션을 건다
export function useToast<K>() {
  const [state, setState] = useState<{ kind: K; leaving: boolean } | null>(
    null,
  );
  const timers = useRef<number[]>([]);
  const clear = () => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
  };
  useEffect(() => clear, []);
  const show = useCallback((kind: K) => {
    clear();
    setState({ kind, leaving: false });
    timers.current = [
      window.setTimeout(
        () => setState((prev) => prev && { ...prev, leaving: true }),
        TOAST_MS - LEAVE_MS,
      ),
      window.setTimeout(() => setState(null), TOAST_MS),
    ];
  }, []);
  return { toast: state?.kind ?? null, leaving: state?.leaving ?? false, show };
}

// 토스트에 붙이는 등장, 퇴장 모션 클래스 (index.css)
export function toastMotion(leaving: boolean): string {
  return leaving ? 'toast-motion toast-leaving' : 'toast-motion';
}

// 화면을 옮겨도 남는 토스트 (삭제, 나의 기준 수정, 닉네임과 별명 저장).
// 어디서든 showToast로 띄우고, App의 ToastHost(components/ToastHost.tsx) 하나가 그린다
export type Notice = { id: number; text: string; tone: 'done' | 'alert' };
let notice: Notice | null = null;
let leaving = false;
let nextId = 1;
let timers: number[] = [];
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};
let snapshot: { notice: Notice | null; leaving: boolean } = {
  notice,
  leaving,
};

function update(next: Notice | null, nextLeaving: boolean) {
  notice = next;
  leaving = nextLeaving;
  snapshot = { notice, leaving };
  emit();
}

// 띄운 토스트의 id를 돌려준다 (hideToast로 그 토스트만 내릴 때 쓴다)
export function showToast(text: string, tone: Notice['tone'] = 'done'): number {
  for (const timer of timers) window.clearTimeout(timer);
  const id = nextId++;
  update({ id, text, tone }, false);
  timers = [
    window.setTimeout(() => update(notice, true), TOAST_MS - LEAVE_MS),
    window.setTimeout(() => update(null, false), TOAST_MS),
  ];
  return id;
}

// id 토스트가 아직 떠 있으면 바로 내린다 (내려가는 모션 뒤 사라짐). 띄운 이유가 풀렸을 때 쓴다
export function hideToast(id: number) {
  if (!notice || notice.id !== id || leaving) return;
  for (const timer of timers) window.clearTimeout(timer);
  update(notice, true);
  timers = [window.setTimeout(() => update(null, false), LEAVE_MS)];
}

export function subscribeToast(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function toastSnapshot() {
  return snapshot;
}
