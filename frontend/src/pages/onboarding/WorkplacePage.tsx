import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Workplace } from '../../api/criteria.ts';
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
  // 카카오가 위치를 못 찾은 주소. 저장하면 출퇴근이 빠지니 넘어가지 못하게 한다 (지도 SDK 오류는 막지 않는다)
  const [notFoundAddress, setNotFoundAddress] = useState<string | null>(null);
  const notFound = current !== null && current.address === notFoundAddress;
  const selectedLabel = current && (current.buildingName ?? current.address);
  const noResults =
    keyword.length > 0 && !isFetching && !isError && places.length === 0;

  const goNext = () => navigate(paths.BUILDING_TYPE, { replace: true });

  // 목록에서 고르면 검색을 접고, 고른 곳을 지도로 보여 준 뒤 '다음'으로 넘어간다
  const choose = (place: Workplace) => {
    update({ workplace: place });
    setQuery('');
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
          {notFound ? (
            <p className={styles.error} role="alert">
              이 주소의 위치를 찾지 못했어요.
              <br />
              다른 주소로 찾아 주세요.
            </p>
          ) : (
            selectedLabel && (
              <button
                type="button"
                className={styles.primaryButton}
                onClick={goNext}
              >
                다음
              </button>
            )
          )}
          {edit && !notFound && <SaveExitButton />}
        </>
      }
    >
      <label className={styles.search}>
        <SearchIcon width={16} height={16} />
        <input
          ref={searchInput}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="예: 강남파이낸스센터, 테헤란로 152"
          aria-label="회사 위치 검색"
        />
      </label>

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
          <WorkplaceMap
            key={current.bdMgtSn}
            address={current.address}
            onNotFound={setNotFoundAddress}
          />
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
