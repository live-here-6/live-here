import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { locateWorkplace } from '../../api/address.ts';
import type { AddressSearchResult } from '../../api/criteria.ts';
import { searchPlaces } from '../../api/places.ts';
import { SearchIcon, SearchXIcon } from '../../components/icons.tsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.ts';
import styles from './Onboarding.module.css';
import { useOnboarding } from './onboardingState.ts';
import OnboardingScreen, { SaveExitButton } from './OnboardingScreen.tsx';
import WorkplaceMap from './WorkplaceMap.tsx';

// A1 회사 위치 (+ A1E 검색 결과 없음)
export default function WorkplacePage() {
  const navigate = useNavigate();
  const { draft, update, edit, paths } = useOnboarding();
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  // 가장 최근 선택의 번호. 다시 고르거나 화면을 떠나면 늘려서 늦게 온 이전 응답을 버린다
  const latestLocate = useRef(0);
  useEffect(
    () => () => {
      latestLocate.current += 1;
    },
    [],
  );
  const searchInput = useRef<HTMLInputElement>(null);
  const keyword = useDebouncedValue(query.trim());

  const {
    data: places = [],
    isFetching,
    isError,
  } = useQuery({
    queryKey: ['places', keyword],
    queryFn: () => searchPlaces(keyword),
    enabled: keyword.length > 0,
  });

  const current = draft.workplace;
  const selectedLabel = current && (current.buildingName ?? current.address);
  const noResults =
    keyword.length > 0 && !isFetching && !isError && places.length === 0;

  const goNext = () => navigate(paths.BUILDING_TYPE, { replace: true });

  // 목록에서 고르면 카카오로 위치를 찾을 수 있는지 먼저 본다. 못 찾는 주소(예: 지하철 승강장)를 저장하면
  // 모든 결과에서 출퇴근이 빠지므로 고르지 못하게 막는다. 찾으면 검색을 접고 지도로 보여 준 뒤 '다음'으로 넘어간다
  const choose = async (place: AddressSearchResult) => {
    const id = ++latestLocate.current;
    setLocateError(null);
    setLocating(true);
    try {
      const workplace = await locateWorkplace(place);
      if (id !== latestLocate.current) return;
      if (workplace) {
        update({ workplace });
        setQuery('');
      } else {
        setLocateError(
          '이 주소의 위치를 찾지 못했어요. 다른 주소로 찾아 주세요.',
        );
      }
    } catch {
      if (id !== latestLocate.current) return;
      setLocateError('위치를 확인하지 못했어요. 잠시 후 다시 골라 주세요.');
    } finally {
      if (id === latestLocate.current) setLocating(false);
    }
  };

  return (
    <OnboardingScreen
      step={1}
      gap={22}
      title="주로 어디로 출근하나요?"
      description="회사 건물명이나 도로명 주소로 검색해 주세요."
      footer={
        <>
          {/* 고른 곳이 있을 때만 넘어갈 버튼을 보인다 */}
          {/* 새로 고른 곳의 위치를 확인하는 동안에는 이전 선택으로 넘어가거나 저장하지 못하게 한다 */}
          {selectedLabel && (
            <button
              type="button"
              className={styles.primaryButton}
              disabled={locating}
              onClick={goNext}
            >
              다음
            </button>
          )}
          {edit && <SaveExitButton disabled={locating} />}
        </>
      }
    >
      <label className={styles.search}>
        <SearchIcon width={16} height={16} />
        <input
          ref={searchInput}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            // 위치를 찾는 중에 다시 검색하면 그 결과로 고르지 않는다
            latestLocate.current += 1;
            setLocating(false);
            setLocateError(null);
          }}
          placeholder="예: 강남파이낸스센터, 테헤란로 152"
          aria-label="회사 위치 검색"
        />
      </label>

      {locateError && (
        <p className={styles.error} role="alert">
          {locateError}
        </p>
      )}

      {isError && !isFetching ? (
        <div className={styles.empty} role="alert">
          <SearchXIcon width={28} height={28} />
          <p className={styles.emptyTitle}>검색하지 못했어요</p>
          <p className={styles.emptyText}>잠시 후 다시 시도해 주세요.</p>
        </div>
      ) : noResults ? (
        <div className={styles.empty}>
          <SearchXIcon width={28} height={28} />
          <p className={styles.emptyTitle}>
            &apos;{keyword}&apos; 검색 결과가 없어요
          </p>
          <p className={styles.emptyText}>
            회사 이름 대신
            <br />
            건물명이나 도로명 주소를 입력해 주세요.
          </p>
        </div>
      ) : keyword.length > 0 && isFetching && places.length === 0 ? (
        <p className={styles.emptyText} role="status">
          검색하는 중…
        </p>
      ) : (
        places.length > 0 && (
          <ul className={styles.results}>
            {places.map((place) => (
              <li key={place.bdMgtSn}>
                <button
                  type="button"
                  className={styles.result}
                  disabled={locating}
                  onClick={() => choose(place)}
                >
                  <span className={styles.resultTexts}>
                    <span className={styles.resultName}>
                      {place.buildingName ?? place.address}
                    </span>
                    {place.buildingName && (
                      <span className={styles.resultDetail}>
                        {place.address}
                      </span>
                    )}
                  </span>
                  <span className={styles.resultAction}>선택</span>
                </button>
              </li>
            ))}
          </ul>
        )
      )}

      {/* 검색하는 동안에는 결과 목록에 자리를 내준다 */}
      {current && query.trim() === '' && (
        <section className={styles.picked}>
          <WorkplaceMap key={current.bdMgtSn} address={current.address} />
          <div className={styles.pickedBody}>
            {/* 다른 곳을 찾으려면 위 검색창으로 간다 */}
            <button
              type="button"
              className={styles.pickedChange}
              onClick={() => searchInput.current?.focus()}
            >
              변경
            </button>
            <p className={styles.selectedHint}>
              <span>선택한 위치</span>
              <span>{selectedLabel}</span>
            </p>
            {current.buildingName && (
              <p className={styles.pickedAddress}>{current.address}</p>
            )}
          </div>
        </section>
      )}
    </OnboardingScreen>
  );
}
