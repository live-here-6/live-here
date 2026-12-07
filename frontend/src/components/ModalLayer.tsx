import type { ReactNode } from 'react';
import { useModal } from '../hooks/useModal.ts';

// 화면을 덮는 확인 창의 바깥 층. 열려 있는 동안 뒤 화면을 막는다 (useModal)
export default function ModalLayer({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const layer = useModal<HTMLDivElement>();
  return (
    <div ref={layer} className={className}>
      {children}
    </div>
  );
}
