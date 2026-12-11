import { useEffect, useRef } from 'react';
import { fitToVisibleArea } from './keyboardInset.ts';
import { useBackGuard } from './useBackGuard.ts';

// 확인 창, 시트처럼 화면을 덮는 층에 ref로 단다.
// 열려 있는 동안 층 바깥(뒤 화면)을 inert로 막아 Tab으로도 못 가게 하고, 닫으면 풀고 포커스를 원래 자리로 돌려준다.
// 층 안의 어두운 배경은 그대로 눌린다 (층 자신은 막지 않는다).
// 열 때 포커스는 층 안의 data-autofocus 버튼(보통 취소)으로 옮긴다.
// 휴대폰 뒤로 가기는 화면을 떠나지 않고 onClose로 창부터 닫는다
export function useModal<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  useBackGuard(true, onClose);

  useEffect(() => {
    const layer = ref.current;
    if (!layer) return;
    const opener = document.activeElement;
    const blocked: Element[] = [];
    for (
      let node: Element = layer;
      node.parentElement && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node || sibling.hasAttribute('inert')) continue;
        sibling.setAttribute('inert', '');
        blocked.push(sibling);
      }
    }
    // 시트는 화면 아래에서 올라오는 중이라, 그냥 focus하면 브라우저가 버튼을 보이게 하려고
    // 페이지를 스크롤했다가 되돌아오며 화면이 흔들린다. 스크롤 없이 포커스만 옮긴다
    layer
      .querySelector<HTMLElement>('[data-autofocus]')
      ?.focus({ preventScroll: true });
    // 창이 열려 있는 동안 뒤 화면이 스크롤되지 않게 한다
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    // 입력칸이 있는 창에서 키보드가 올라오면 층을 키보드 위로 맞춘다
    const stopFitting = fitToVisibleArea(layer);
    return () => {
      stopFitting();
      root.style.overflow = overflow;
      for (const element of blocked) element.removeAttribute('inert');
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);

  return ref;
}

// 시트, 확인 창을 닫는 모션 시간. CSS의 sheet-down, dialog-out과 맞춘다
const CLOSE_MS = 180;

// 시트나 확인 창을 모션과 함께 닫는다. from이 든 층(data-layer)에 data-closing을 달아
// 내려가거나 옅어지는 모션을 건 뒤 done을 부른다. 모션을 줄이는 설정이면 바로 닫는다
export function closeLayer(from: Element | null, done: () => void) {
  const layer = from?.closest('[data-layer]');
  const reduced =
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!layer || reduced) {
    done();
    return;
  }
  if (layer.hasAttribute('data-closing')) return;
  layer.setAttribute('data-closing', '');
  window.setTimeout(() => {
    done();
    // 닫지 못하는 때(지우는 중 등)라 층이 남아 있으면 모션을 되돌린다
    window.setTimeout(() => {
      if (layer.isConnected) layer.removeAttribute('data-closing');
    }, 50);
  }, CLOSE_MS);
}
