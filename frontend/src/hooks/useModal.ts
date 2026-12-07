import { useEffect, useRef } from 'react';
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
    layer.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    // 창이 열려 있는 동안 뒤 화면이 스크롤되지 않게 한다
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = overflow;
      for (const element of blocked) element.removeAttribute('inert');
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return ref;
}
