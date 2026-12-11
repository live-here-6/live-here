import { useEffect, useRef, useState } from 'react';
import { isPinned, type HouseLocation } from '../../api/address.ts';
import { loadKakaoMaps } from '../../api/kakaoMap.ts';
import { PinMark } from './PinPage.tsx';
import styles from './HouseLocationPreview.module.css';

// 확정된 좌표를 사용한다. 주소 재검색이나 좌표 저장은 하지 않는다.
export default function HouseLocationPreview({
  location,
  onChange,
}: {
  location: HouseLocation;
  onChange: () => void;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  );
  const [attempt, setAttempt] = useState(0);
  const { lat, lng } = location;
  useEffect(() => {
    let cancelled = false;
    const element = canvas.current;
    loadKakaoMaps()
      .then((maps) => {
        if (cancelled || !element) return;
        new maps.Map(element, { center: new maps.LatLng(lat, lng), level: 4 });
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });
    return () => {
      cancelled = true;
      element?.replaceChildren();
    };
  }, [lat, lng, attempt]);
  return (
    <section className={styles.card} aria-label="선택한 집 위치">
      <div className={styles.map}>
        <div ref={canvas} className={styles.canvas} aria-hidden="true" />
        {status === 'ready' && <PinMark className={styles.pin} />}
        {status === 'loading' && (
          <p className={styles.message} role="status">
            지도를 불러오는 중이에요.
          </p>
        )}
        {status === 'failed' && (
          <div className={styles.message}>
            <p role="status">
              지도를 불러오지 못했어요.
              <br />
              선택한 위치는 유지돼요.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatus('loading');
                setAttempt((value) => value + 1);
              }}
            >
              다시 시도
            </button>
          </div>
        )}
      </div>
      <div className={styles.body}>
        <div className={styles.heading}>
          <span>선택한 위치</span>
          <button type="button" onClick={onChange} aria-label="집 위치 변경">
            변경
          </button>
        </div>
        {isPinned(location) ? (
          <strong>찍은 위치 ({location.dongName} 일대)</strong>
        ) : (
          <>
            {location.buildingName && <strong>{location.buildingName}</strong>}
            <p>{location.address}</p>
          </>
        )}
      </div>
    </section>
  );
}
