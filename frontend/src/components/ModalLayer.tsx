import type { ReactNode } from 'react';
import { useModal } from '../hooks/useModal.ts';

// 화면을 덮는 확인 창의 바깥 층. 열려 있는 동안 뒤 화면을 막는다 (useModal)
// onClose는 휴대폰 뒤로 가기로 닫을 때 부른다 (지우는 중처럼 못 닫을 때는 그냥 두면 된다)
// data-layer: 닫는 모션(closeLayer)이 이 층을 찾는다
export default function ModalLayer({
  className,
  onClose,
  children,
}: {
  className: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const layer = useModal<HTMLDivElement>(onClose);
  return (
    <div ref={layer} className={className} data-layer>
      {children}
    </div>
  );
}
