import { useEffect, useState } from 'react';

// 마지막 안내 등장(1초) 뒤에도 읽을 시간을 남긴다. API 요청과 동시에 흐른다.
export const ANALYSIS_GUIDE_MS = 2000;

export function useAnalysisGuide(
  key: string,
  hasResult: boolean,
  failed: boolean,
) {
  const [guide, setGuide] = useState({ key, holding: !hasResult });
  if (guide.key !== key) setGuide({ key, holding: !hasResult });

  useEffect(() => {
    if (guide.key !== key || !guide.holding || failed) return;
    const timer = window.setTimeout(
      () => setGuide({ key, holding: false }),
      ANALYSIS_GUIDE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [key, guide.key, guide.holding, failed]);

  return !failed && guide.holding;
}
