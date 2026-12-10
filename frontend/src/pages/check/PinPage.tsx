import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { useBack } from '../../hooks/useBack.ts';
import {
  isPinned,
  isSeoulAddress,
  type HouseLocation,
} from '../../api/address.ts';
import { SearchIcon } from '../../components/icons.tsx';
import {
  loadKakaoMaps,
  type KakaoMap,
  type KakaoMaps,
} from '../../api/kakaoMap.ts';
import { DEFAULT_CENTER, locatePin, searchMapTarget } from '../../utils/pin.ts';
import { CHECK_PATH, useCheck } from './checkState.ts';
import styles from './Pin.module.css';
import ResultNav from './ResultNav.tsx';

// B1에서 넘겨주는 값: 위치 칸에 적어 둔 검색어
export interface PinPageState {
  query?: string;
}

// 가격을 비교하는 기본 반경 (API 명세 rent-comparisons)
const COMPARE_RADIUS_METERS = 500;
// 반경 500m 원이 화면 가운데에 다 보이는 정도
const MAP_LEVEL = 5;

type MapStatus = 'loading' | 'ready' | 'error';
type SearchHint = 'region' | 'notFound' | 'failed' | null;

// B1P 위치 찍기: 지도를 움직여 가운데 핀을 매물 위치에 맞춘다.
// 핀 좌표가 가격, 출퇴근, 생활 시설 계산의 기준점이 된다 (FR-IN-11)
export default function PinPage() {
  const routerLocation = useLocation();
  // B1에서 열었으면 B1로 돌아가고, 주소로 바로 들어왔으면 B1을 연다
  const backToInput = useBack(CHECK_PATH.INPUT);
  const { draft, update } = useCheck();
  const initialQuery =
    (routerLocation.state as PinPageState | null)?.query?.trim() ?? '';

  const mapElement = useRef<HTMLDivElement>(null);
  const mapsRef = useRef<KakaoMaps | null>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  // 지도를 계속 움직이면 마지막 위치의 결과만 쓴다
  const locateCount = useRef(0);

  const [status, setStatus] = useState<MapStatus>('loading');
  const [retryKey, setRetryKey] = useState(0);
  // 전에 찍은 핀이면 검색창에는 동 이름만 보여 준다
  const [query, setQuery] = useState(
    draft.location && isPinned(draft.location)
      ? draft.location.dongName
      : initialQuery,
  );
  const [hint, setHint] = useState<SearchHint>(null);
  const [pin, setPin] = useState<HouseLocation | null>(null);
  const [locating, setLocating] = useState(false);
  // 지도를 움직이는 동안 핀을 살짝 들어 올린다
  const [moving, setMoving] = useState(false);
  // 핀 위치를 찾다가 통신 오류가 났는지. 동이 없는 곳(null)과 구분해 다시 시도를 보여 준다
  const [pinFailed, setPinFailed] = useState(false);
  // 장소를 찾는 동안에는 지금 핀으로 정하지 못하게 하고, 마지막 검색 결과만 지도에 쓴다
  const [searchingPlace, setSearchingPlace] = useState(false);
  const searchCount = useRef(0);

  const moveTo = async (maps: KakaoMaps, keyword: string) => {
    const count = ++searchCount.current;
    setSearchingPlace(true);
    const target = await searchMapTarget(maps, keyword).catch(
      () => 'failed' as const,
    );
    if (count !== searchCount.current) return;
    setSearchingPlace(false);
    if (target === 'failed') {
      setHint('failed');
      return;
    }
    if (!target) {
      setHint('notFound');
      return;
    }
    setHint(target.isRegion ? 'region' : null);
    mapRef.current?.setCenter(new maps.LatLng(target.lat, target.lng));
  };

  // 지도 가운데의 동을 찾는다. 지도가 다시 움직이면 늦게 온 결과는 버린다
  const locate = (maps: KakaoMaps, map: KakaoMap) => {
    const center = map.getCenter();
    const count = ++locateCount.current;
    setLocating(true);
    locatePin(maps, center.getLat(), center.getLng()).then(
      (location) => finishLocate(count, location, false),
      () => finishLocate(count, null, true),
    );
  };
  const finishLocate = (
    count: number,
    location: HouseLocation | null,
    failed: boolean,
  ) => {
    if (count !== locateCount.current) return;
    setPin(location);
    setPinFailed(failed);
    setLocating(false);
  };
  const retryLocate = () => {
    if (mapsRef.current && mapRef.current) {
      locate(mapsRef.current, mapRef.current);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const element = mapElement.current;

    loadKakaoMaps()
      .then((maps) => {
        if (cancelled || !element) return;
        // B1에서 고른 위치(전에 찍은 핀 포함)가 있으면 거기서 시작한다
        const start = draft.location ?? draft.neighborhood ?? DEFAULT_CENTER;
        const map = new maps.Map(element, {
          center: new maps.LatLng(start.lat, start.lng),
          level: MAP_LEVEL,
        });
        const circle = new maps.Circle({
          center: map.getCenter(),
          radius: COMPARE_RADIUS_METERS,
          strokeWeight: 1.5,
          strokeColor: '#00C89D',
          strokeOpacity: 1,
          strokeStyle: 'dash',
          fillColor: '#00C89D',
          fillOpacity: 0.1,
        });
        circle.setMap(map);
        // 움직이는 동안에는 전에 찾은 위치로 정하지 못하게 한다. 멈추면(idle) 다시 찾는다
        maps.event.addListener(map, 'center_changed', () => {
          circle.setPosition(map.getCenter());
          locateCount.current += 1;
          setLocating(true);
          setMoving(true);
        });
        maps.event.addListener(map, 'idle', () => {
          setMoving(false);
          locate(maps, map);
        });

        mapsRef.current = maps;
        mapRef.current = map;
        setStatus('ready');
        locate(maps, map);
        if (initialQuery && !draft.location) {
          void moveTo(maps, initialQuery);
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
      // 지도를 다시 만들면 이전 지도에서 찾던 결과는 버린다
      locateCount.current += 1;
      mapRef.current = null;
      mapsRef.current = null;
      element?.replaceChildren();
    };
    // 지도는 처음과 "다시 시도"에만 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey]);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    const maps = mapsRef.current;
    if (maps && query.trim()) void moveTo(maps, query);
  };

  // 집은 서울만 확인한다 (실거래가와 건물 좌표가 서울만 있다)
  const outsideSeoul = pin !== null && !isSeoulAddress(pin.address);
  // 서울 밖에서 정하기를 누를 때마다 늘려서 안내를 다시 흔든다
  const [outsideTaps, setOutsideTaps] = useState(0);

  const handleConfirm = () => {
    if (!pin || locating || searchingPlace) return;
    if (outsideSeoul) {
      setOutsideTaps((count) => count + 1);
      return;
    }
    update({ location: pin, neighborhood: null });
    backToInput();
  };

  const notice = (() => {
    if (status === 'error') return null;
    if (searchingPlace) return '장소를 찾고 있어요';
    if (locating || status === 'loading') return '핀 위치를 확인하고 있어요';
    if (pinFailed) return null;
    if (!pin) return '이 위치는 동을 찾지 못했어요. 핀을 옮겨 주세요.';
    if (outsideSeoul)
      return '지금은 서울 집만 확인할 수 있어요.\n핀을 서울 안으로 옮겨 주세요.';
    return null;
  })();

  return (
    <div className={styles.screen}>
      <ResultNav title="위치 찍기" onBack={backToInput} />

      <div className={styles.mapArea}>
        <div ref={mapElement} className={styles.map} />

        {status === 'ready' && (
          <>
            <form
              className={styles.search}
              role="search"
              onSubmit={handleSearch}
            >
              <SearchIcon width={16} height={16} aria-hidden="true" />
              <input
                className={styles.searchInput}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setHint(null);
                }}
                placeholder="동, 역, 건물 이름"
                aria-label="지도에서 찾을 곳"
                enterKeyHint="search"
              />
              {hint && (
                <span key={hint} className={styles.searchHint}>
                  {hint === 'region'
                    ? '동은 넓어서 핀이 필요해요'
                    : hint === 'failed'
                      ? '검색하지 못했어요. 다시 검색해 주세요'
                      : '찾는 곳이 없어요'}
                </span>
              )}
            </form>
            <PinMark lifted={moving} />
          </>
        )}

        {status === 'loading' && (
          <p className={styles.mapMessage}>지도를 불러오고 있어요</p>
        )}
        {status === 'error' && (
          <div className={styles.mapMessage} role="alert">
            <p>지도를 불러오지 못했어요.</p>
            <button
              type="button"
              className={styles.retry}
              onClick={() => {
                setStatus('loading');
                setRetryKey((key) => key + 1);
              }}
            >
              다시 시도
            </button>
          </div>
        )}
      </div>

      <section className={styles.sheet} aria-labelledby="pin-title">
        <h1 id="pin-title" className={styles.title}>
          매물이 있는 곳에 핀을 놓아 주세요
        </h1>
        <p className={styles.body}>
          매물 앱 지도에 나온 대략적인 위치를 보고 맞추면 돼요.
        </p>
        <p className={styles.basis}>
          이 핀이 가격, 출퇴근, 생활 시설 계산의 기준점이에요.
        </p>
        <button
          type="button"
          className={styles.primary}
          disabled={!pin || locating || searchingPlace || status !== 'ready'}
          // 서울 밖이면 꺼진 모양이지만 누르면 안내가 흔들린다
          aria-disabled={outsideSeoul || undefined}
          onClick={handleConfirm}
        >
          이 위치로 정하기
        </button>
        {notice === null && pinFailed && !locating && status === 'ready' ? (
          <div className={styles.notice} role="alert">
            핀 위치를 확인하지 못했어요.{' '}
            <button
              type="button"
              className={styles.noticeRetry}
              onClick={retryLocate}
            >
              다시 시도
            </button>
          </div>
        ) : (
          <p
            key={outsideSeoul ? `outside-${outsideTaps}` : 'notice'}
            className={styles.notice}
            aria-live="polite"
            data-outside={outsideSeoul && notice !== null ? '' : undefined}
          >
            {notice}
          </p>
        )}
      </section>
    </div>
  );
}

// 지도 가운데에 고정한 핀. 핀 끝이 지도 중심을 가리킨다. 회사 위치 미리보기(A1)도 쓴다
export function PinMark({
  lifted = false,
  className = styles.pin,
}: {
  lifted?: boolean;
  className?: string;
}) {
  return (
    <svg
      className={className}
      data-lifted={lifted || undefined}
      width="32"
      height="44"
      viewBox="0 0 32 44"
      aria-hidden="true"
    >
      <ellipse cx="16" cy="40.5" rx="7" ry="2.5" fill="#1F2933" opacity="0.2" />
      <path
        d="M16 1C7.7 1 1 7.6 1 15.8 1 26.6 16 39 16 39s15-12.4 15-23.2C31 7.6 24.3 1 16 1Z"
        fill="#00C89D"
        stroke="#fff"
        strokeWidth="2"
      />
      <circle cx="16" cy="16" r="6" fill="#fff" />
    </svg>
  );
}
