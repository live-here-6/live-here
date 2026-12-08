import { useRef, type CSSProperties, type InputHTMLAttributes } from 'react';
import styles from './ThumbSlider.module.css';

type RangeProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'min' | 'max' | 'step' | 'onChange' | 'className' | 'style'
>;

interface ThumbSliderProps extends RangeProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  // 바깥 틀(위치, 너비)과 슬라이더 모양(.range의 막대, 손잡이)
  className?: string;
  inputClassName?: string;
  // 손잡이 지름(px). 손잡이 가운데가 움직이는 범위를 맞추는 데 쓴다
  thumbSize?: number;
}

// 폰에서 막대를 치거나 슬라이더 위에서 스크롤하면 값이 튀어서 (#203, 면적 슬라이더),
// 슬라이더 자체는 손가락을 받지 않고 손잡이 위 44px 영역으로만 끈다.
// 가로로 끌면 값이 바뀌고 세로로 밀면 화면이 스크롤된다. 누르기만 하면 값은 그대로다.
// 키보드와 화면 읽기는 그대로 슬라이더(input range)가 받는다
export default function ThumbSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  className,
  inputClassName,
  thumbSize = 22,
  ...rest
}: ThumbSliderProps) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);
  const ratio = (value - min) / (max - min);
  const inset = thumbSize / 2;

  const dragTo = (clientX: number) => {
    const box = boxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const r = Math.min(
      1,
      Math.max(0, (clientX - rect.left - inset) / (rect.width - inset * 2)),
    );
    const next = min + Math.round((r * (max - min)) / step) * step;
    if (next !== value) onChange(next);
  };

  return (
    <span
      ref={boxRef}
      className={`${styles.box} ${className ?? ''}`}
      style={{ '--inset': `${inset}px` } as CSSProperties}
    >
      <input
        {...rest}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        className={`${styles.range} ${inputClassName ?? ''}`}
        style={{ '--fill': `${ratio * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span
        className={styles.handle}
        style={{ '--pos': ratio } as CSSProperties}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          dragging.current = true;
        }}
        onPointerMove={(e) => {
          if (dragging.current) dragTo(e.clientX);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      />
    </span>
  );
}
