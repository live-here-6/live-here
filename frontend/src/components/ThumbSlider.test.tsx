import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import ThumbSlider from './ThumbSlider.tsx';

function Weight() {
  const [value, setValue] = useState(35);
  return (
    <>
      <label htmlFor="w">가격</label>
      <ThumbSlider
        id="w"
        min={0}
        max={100}
        step={5}
        value={value}
        onChange={setValue}
      />
    </>
  );
}

// 폭 222px 틀: 손잡이 가운데는 11px에서 211px까지 움직인다 (0에서 100)
const setup = () => {
  render(<Weight />);
  const slider = screen.getByLabelText('가격');
  const handle = slider.nextElementSibling as HTMLElement;
  (slider.parentElement as HTMLElement).getBoundingClientRect = () =>
    ({ left: 0, width: 222, top: 0, height: 22 }) as DOMRect;
  handle.setPointerCapture = () => {};
  return { slider, handle };
};

describe('ThumbSlider', () => {
  it('키보드와 화면 읽기용 슬라이더는 그대로 값이 바뀐다', () => {
    const { slider } = setup();
    fireEvent.change(slider, { target: { value: '50' } });
    expect(slider).toHaveValue('50');
  });

  it('손잡이를 누르기만 하면 값은 그대로고, 끌면 step 단위로 바뀐다', () => {
    const { slider, handle } = setup();
    fireEvent.pointerDown(handle, { clientX: 81 });
    expect(slider).toHaveValue('35');
    // 11 + 200 * 0.62 = 135 → 62 → 5 단위로 60
    fireEvent.pointerMove(handle, { clientX: 135 });
    expect(slider).toHaveValue('60');
    // 틀 밖으로 끌어도 끝값까지만
    fireEvent.pointerMove(handle, { clientX: 400 });
    expect(slider).toHaveValue('100');
    fireEvent.pointerUp(handle);
    fireEvent.pointerMove(handle, { clientX: 11 });
    expect(slider).toHaveValue('100');
  });

  it('누르지 않고 움직이기만 하면(스크롤) 값이 바뀌지 않는다', () => {
    const { slider, handle } = setup();
    fireEvent.pointerMove(handle, { clientX: 200 });
    expect(slider).toHaveValue('35');
  });
});
