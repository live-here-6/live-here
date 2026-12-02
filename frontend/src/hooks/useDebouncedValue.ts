import { useEffect, useState } from 'react';

// 입력이 멈춘 뒤 delay(ms)가 지나야 값이 바뀐다. 검색창에서 글자마다 요청하지 않으려고 쓴다
export function useDebouncedValue<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
