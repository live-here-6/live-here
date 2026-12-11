import CheckHomeButton from './CheckHomeButton.tsx';
import HouseLocationPreview from './HouseLocationPreview.tsx';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import CountUpScore from '../../components/CountUpScore.tsx';
import {
  houseName,
  locateHouse,
  searchHouseAddresses,
  type HouseAddress,
} from '../../api/address.ts';
import { getCriteria } from '../../api/criteria.ts';
import {
  ChevronLeftIcon,
  InfoIcon,
  PencilIcon,
} from '../../components/icons.tsx';
import ThumbSlider from '../../components/ThumbSlider.tsx';
import {
  BUILDING_TYPE_LABEL,
  BUILDING_TYPES,
} from '../../constants/building.ts';
import { useBack } from '../../hooks/useBack.ts';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.ts';
import {
  AREA_MAX,
  AREA_MIN,
  compareRange,
  CONVERSION_RATE,
  convertedRent,
  formatConvertedRent,
  formatNumber,
  isAreaInRange,
  limitAreaText,
  looksLikePyeong,
  toPyeong,
  toSqm,
  validateManwon,
} from '../../utils/house.ts';
import {
  CHECK_PATH,
  draftToRequest,
  FROM_SAVED_STATE,
  invalidFields,
  isAutoCheck,
  isRentMissing,
  isAreaValid,
  missingFields,
  moneyResult,
  moneyValue,
  useCheck,
  type MoneyField,
} from './checkState.ts';
import styles from './House.module.css';
import type { PinPageState } from './PinPage.tsx';

// 10에서 85㎡를 같은 간격으로 나눈 눈금
const TICKS = [10, 35, 60, 85];

// 바로 고르는 크기 (#153). 서울 빌라, 오피스텔 실거래(2025-12~2026-12) 기준:
// 월세 하위 25% 20.6㎡(6평), 가장 흔한 29㎡대(9평), 상위 25% 39.5㎡(12평), 전세 상위 25% 49.9㎡(15평)
const PYEONG_PRESETS = [6, 9, 12, 15];

// 슬라이더 위치(%): 10㎡이 0%, 85㎡이 100%
const sliderPercent = (sqm: number) =>
  ((sqm - AREA_MIN) / (AREA_MAX - AREA_MIN)) * 100;

// B1 집 확인하기 (+ B1S 크기 구간 선택, E1 입력 확인)
export default function HouseInputPage() {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const back = useBack('/');
  const { draft, update } = useCheck();
  const { data: criteria } = useQuery({
    queryKey: ['criteria'],
    queryFn: getCriteria,
  });

  // 건물 종류는 나의 기준 값으로 미리 고른다
  const buildingType = draft.buildingType ?? criteria?.buildingType ?? null;

  const [query, setQuery] = useState(
    draft.location
      ? houseName(draft.location)
      : (draft.neighborhood?.name ?? ''),
  );
  const keyword = useDebouncedValue(query.trim());
  const addressInput = useRef<HTMLInputElement>(null);
  // 디바운스 대기 중에는 이전 검색어의 후보와 오류를 표시하지 않는다.
  const waitingForKeyword = query.trim() !== keyword;
  const searching =
    draft.location === null && keyword.length > 0 && !waitingForKeyword;
  const {
    data: suggestions = [],
    isFetching,
    isError: searchFailed,
  } = useQuery({
    queryKey: ['house-addresses', keyword],
    queryFn: () => searchHouseAddresses(keyword),
    enabled: searching,
  });
  const noResults =
    searching && !isFetching && !searchFailed && suggestions.length === 0;

  // 고른 주소를 좌표로 바꾸는 중이거나 실패했을 때의 안내
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  // 가장 최근 선택의 번호. 입력이 바뀌거나 다시 고르면 늘려서, 늦게 온 이전 응답을 버린다
  const latestLocate = useRef(0);
  // 좌표를 찾는 중에 지도에서 찍기 등으로 화면을 떠나면 늦게 온 결과로 새 위치를 덮지 않는다
  useEffect(
    () => () => {
      latestLocate.current += 1;
    },
    [],
  );
  const choose = async (house: HouseAddress) => {
    const id = ++latestLocate.current;
    setQuery(houseName(house));
    setLocateError(null);
    setLocating(true);
    try {
      const location = await locateHouse(house);
      if (id !== latestLocate.current) return;
      if (location) update({ location, neighborhood: null });
      else
        setLocateError(
          '이 주소의 위치를 찾지 못했어요. 다른 주소로 찾아 주세요.',
        );
    } catch {
      if (id !== latestLocate.current) return;
      setLocateError('위치를 확인하지 못했어요. 잠시 후 다시 골라 주세요.');
    }
    setLocating(false);
  };

  const [touched, setTouched] = useState({
    location: false,
    deposit: false,
    monthlyRent: false,
  });
  const touch = (field: keyof typeof touched) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  const missing = missingFields(draft);
  const addressUnselected = draft.location === null && query.trim().length > 0;
  const missingCount = missing.length + (buildingType ? 0 : 1);
  const invalid = invalidFields(draft);
  const showError = (field: 'location' | 'deposit' | 'monthlyRent') =>
    touched[field] && missing.includes(field);

  // 금액 칸 안내: 형식이 잘못됐으면 바로, 비었으면 손댄 뒤에
  const moneyError = (field: MoneyField, emptyMessage: string) => {
    const result = moneyResult(draft, field);
    if (result.status === 'invalid') return result.message;
    return showError(field) ? emptyMessage : null;
  };

  // 검사를 통과한 금액으로만 계산한다
  const deposit = moneyValue(draft, 'deposit');
  const monthlyRent = moneyValue(draft, 'monthlyRent');
  const converted =
    deposit !== null && monthlyRent !== null && buildingType !== null
      ? convertedRent(deposit, monthlyRent, buildingType)
      : null;

  const areaValid = isAreaValid(draft);
  const rentMissing = isRentMissing(draft);
  const canSubmit =
    missingCount === 0 && invalid.length === 0 && areaValid && !rentMissing;

  // 저장한 집 "현재 기준으로 보기": 채운 입력으로 바로 결과를 연다.
  // 이 칸의 표시를 먼저 지워서 결과에서 ‹로 돌아오면 채운 B1에 머문다 (StrictMode에서 두 번 돌지 않게 ref로 막는다)
  const autoChecked = useRef(false);
  useLayoutEffect(() => {
    if (autoChecked.current || !isAutoCheck(routerLocation.state)) return;
    autoChecked.current = true;
    navigate(CHECK_PATH.INPUT, { replace: true, state: FROM_SAVED_STATE });
    if (draftToRequest(draft)) navigate(CHECK_PATH.RESULT);
  }, [draft, navigate, routerLocation.state]);

  const handleSubmit = () => {
    if (!canSubmit || !buildingType) return;
    update({ buildingType, weights: null });
    navigate(CHECK_PATH.RESULT);
  };

  return (
    <div className={styles.screen}>
      <header className={styles.nav}>
        <button
          type="button"
          className={styles.back}
          onClick={back}
          aria-label="뒤로 가기"
        >
          <ChevronLeftIcon width={22} height={22} />
        </button>
        <span className={styles.navTitle}>집 확인하기</span>
        <CheckHomeButton hasLocalInput={query.trim().length > 0} />
      </header>

      <main className={styles.body}>
        {(routerLocation.state as { inputExpired?: boolean } | null)
          ?.inputExpired && (
          <p className={styles.note} role="status">
            {draft.depositText || draft.monthlyRentText
              ? '새로고침하면 집 위치는 사라져요. 금액과 면적은 그대로 두었으니 주소를 다시 선택해 주세요.'
              : '이전 입력을 불러올 수 없어요. 저장하지 않은 입력은 새로고침하면 사라져요. 집 조건을 다시 입력해 주세요.'}
          </p>
        )}
        <div className={styles.heading}>
          <h1 className={styles.title}>
            마음에 든 집의{'\n'}조건을 알려주세요
          </h1>
          <p className={styles.subtitle}>
            주소나 건물명까지 넣어 주세요. 동, 호수는 받지 않아요. <br />
            지금은 서울 집만 확인할 수 있어요.
          </p>
        </div>

        {/* 위치 */}
        <div className={styles.location}>
          {draft.neighborhood && (
            <p className={styles.note}>
              {draft.neighborhood.name}에서 집을 찾고 있어요. 실제 집 주소를
              선택해 주세요.
            </p>
          )}
          <label className={styles.field}>
            <span className={styles.label}>위치 (주소나 건물명)</span>
            <span
              className={styles.inputRow}
              data-error={showError('location') || undefined}
            >
              <input
                ref={addressInput}
                className={styles.input}
                value={query}
                placeholder="주소나 건물명"
                onChange={(e) => {
                  setQuery(e.target.value);
                  latestLocate.current += 1;
                  setLocating(false);
                  setLocateError(null);
                  if (draft.location) update({ location: null });
                }}
                onBlur={() => touch('location')}
              />
            </span>
          </label>
          {searching && !locating && suggestions.length > 0 && (
            <ul className={styles.suggestions} aria-label="위치 검색 결과">
              {suggestions.map((house) => (
                <li key={house.bdMgtSn}>
                  <button
                    type="button"
                    className={styles.suggestion}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => void choose(house)}
                  >
                    <span className={styles.suggestionName}>
                      {houseName(house)}
                    </span>
                    {house.buildingName && (
                      <span className={styles.suggestionDetail}>
                        {house.address}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(waitingForKeyword ||
            (searching && isFetching && suggestions.length === 0)) &&
            query.trim().length > 0 &&
            !draft.location &&
            !locating && (
              <p className={styles.note} role="status">
                검색하는 중…
              </p>
            )}
          {locating && <p className={styles.note}>위치를 확인하고 있어요</p>}
          {draft.location && (
            <HouseLocationPreview
              key={`${draft.location.lat},${draft.location.lng}`}
              location={draft.location}
              onChange={() => {
                latestLocate.current += 1;
                setLocating(false);
                setLocateError(null);
                update({ location: null });
                addressInput.current?.focus();
                addressInput.current?.select();
              }}
            />
          )}
          {locateError && (
            <p className={styles.error} role="alert">
              {locateError}
            </p>
          )}
          {searching && searchFailed && !isFetching && (
            <p className={styles.error} role="alert">
              검색하지 못했어요. 잠시 후 다시 시도해 주세요.
            </p>
          )}
          {noResults && (
            <p className={`${styles.note} ${styles.noResults}`}>
              검색 결과가 서울에 없어요. <br />
              서울 안의 건물명이나 도로명 주소로 찾아 주세요.
            </p>
          )}
          {showError('location') && !locateError && (
            <p className={styles.error}>
              {addressUnselected
                ? '검색 결과에서 주소를 선택해 주세요'
                : '주소나 건물명을 넣어 주세요'}
            </p>
          )}
          <button
            type="button"
            className={styles.link}
            onClick={() =>
              navigate(CHECK_PATH.PIN, {
                state: { query: query.trim() } satisfies PinPageState,
              })
            }
          >
            주소를 모르면 지도에서 찍기 ›
          </button>
        </div>

        {/* 건물 종류 */}
        <div className={styles.group}>
          <span className={styles.label} id="building-type-label">
            건물 종류
          </span>
          <div
            className={styles.chips}
            role="radiogroup"
            aria-labelledby="building-type-label"
          >
            {BUILDING_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={buildingType === type}
                className={styles.chip}
                onClick={() => update({ buildingType: type })}
              >
                {BUILDING_TYPE_LABEL[type]}
              </button>
            ))}
          </div>
        </div>

        {/* 보증금, 월세 */}
        <div className={styles.money}>
          <MoneyInput
            label="생각하는 보증금"
            text={draft.depositText}
            placeholder="없으면 0"

            error={moneyError('deposit', '보증금을 넣어 주세요. 없으면 0')}
            onChange={(depositText) => update({ depositText })}
            onBlur={() => touch('deposit')}
          />
          <MoneyInput
            label="생각하는 월세"
            text={draft.monthlyRentText}
            placeholder="전세면 0"

            error={moneyError('monthlyRent', '월세를 넣어 주세요. 없으면 0')}
            onChange={(monthlyRentText) => update({ monthlyRentText })}
            onBlur={() => touch('monthlyRent')}
          />
        </div>
        {rentMissing && (
          <p className={styles.error} role="alert">
            보증금이나 월세 중 하나는 넣어 주세요
          </p>
        )}

        {/* 전용면적 */}
        <AreaExact />

        {/* 월세로 치면 */}
        {converted !== null && (
          <section className={styles.converted} aria-live="polite">
            <h2 className={styles.convertedTitle}>
              월세로 치면{' '}
              <CountUpScore
                value={Math.round(converted * 10)}
                fromZero={false}
                format={(tenths) => formatConvertedRent(tenths / 10)}
              />
              만원
            </h2>
            <p className={styles.convertedBody}>
              {formatNumber(monthlyRent)}만원 + {formatNumber(deposit)}만원 ×{' '}
              {buildingType && CONVERSION_RATE[buildingType]}% ÷ 12
              {'\n'}
              보증금을 월세로 바꿔 더한 값, 관리비 제외
            </p>
          </section>
        )}
      </main>

      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.primaryButton}
          disabled={!canSubmit}
          onClick={handleSubmit}
        >
          {addressUnselected
            ? '검색 결과에서 주소를 선택해 주세요'
            : missingCount > 0
              ? `빈 칸 ${missingCount}개를 채워 주세요`
              : invalid.length > 0 || rentMissing
                ? '금액을 다시 확인해 주세요'
                : !areaValid
                  ? '면적을 다시 확인해 주세요'
                  : '내 기준으로 확인하기'}
        </button>
      </footer>
    </div>
  );
}

interface MoneyInputProps {
  label: string;
  text: string;
  placeholder: string;
  error: string | null;
  onChange: (text: string) => void;
  onBlur: () => void;
}

// 만원 단위 금액 칸. 입력한 글자는 그대로 두고(붙여넣기 포함), 칸을 벗어날 때
// 올바른 금액이면 1,000처럼 쉼표를 붙여 보여 준다. 잘못된 입력은 바꾸지 않고 오류로 알린다
function MoneyInput({
  label,
  text,
  placeholder,
  error,
  onChange,
  onBlur,
}: MoneyInputProps) {
  const id = useId();
  const errorId = useId();
  return (
    <div className={styles.moneyField}>
      <div className={styles.field}>
        <label className={styles.label} htmlFor={id}>
          {label}
        </label>
        <span className={styles.inputRow} data-error={error ? true : undefined}>
          <input
            id={id}
            className={styles.input}
            inputMode="numeric"
            value={text}
            placeholder={placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              const result = validateManwon(text);
              if (result.status === 'valid')
                onChange(formatNumber(result.value));
              onBlur();
            }}
          />
          <span className={styles.unit}>만원</span>
        </span>
      </div>
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

// 전용면적 직접 입력 (슬라이더 10에서 85㎡, ㎡/평 전환, 숫자 눌러 입력)
function AreaExact() {
  const { draft, update } = useCheck();
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState('');
  // ㎡로 10보다 작게 넣어서 평으로 바꿀지 묻는 중인 값 (평으로 바꿔도 범위 안일 때만)
  const [pyeongCandidate, setPyeongCandidate] = useState<number | null>(null);

  const sqm = draft.exclusiveArea;
  const isPyeong = draft.unit === 'PYEONG';
  const shown = isPyeong ? toPyeong(sqm) : sqm;
  // 오류가 있으면 실제 입력값을 보여줘 정상값처럼 보이는 상태로 막히지 않게 한다.
  const displayed = draft.areaError && typed ? typed : shown;
  const startEditing = () => {
    setTyped(String(displayed));
    setEditing(true);
  };
  const unitLabel = isPyeong ? '평' : '㎡';
  const [low, high] = compareRange(sqm);

  const rangeMessage = `전용면적은 ${AREA_MIN}에서 ${AREA_MAX}㎡ 사이로 넣어 주세요.`;

  // 확정은 항상 범위 검사를 거친다. 벗어나면 값을 바꾸지 않고(10㎡로 보정하거나
  // 이전 값으로 넘어가지 않고) 안내를 남겨 다음 단계를 막는다
  const confirmArea = (nextSqm: number, unit = draft.unit) => {
    setPyeongCandidate(null);
    if (!isAreaInRange(nextSqm)) {
      update({ areaError: rangeMessage });
      return;
    }
    update({
      exclusiveArea: Math.round(nextSqm * 10) / 10,
      unit,
      areaError: null,
    });
  };

  const commit = () => {
    setEditing(false);
    const value = Number(typed);
    // 비우면 이전 값 그대로. 점만 넣는 등 숫자가 아니면 조용히 되돌리지 않고 안내를 남겨 다음 단계를 막는다
    if (!typed) {
      setPyeongCandidate(null);
      update({ areaError: null });
      return;
    }
    if (Number.isNaN(value)) {
      setPyeongCandidate(null);
      update({ areaError: '면적은 숫자로 넣어 주세요. (예: 24.5)' });
      return;
    }

    if (looksLikePyeong(value, draft.unit)) {
      // 평으로 바꿔도 범위 밖이면(예: 1평 = 3.3㎡) 바꾸기를 권하지 않고 범위 안내만
      if (isAreaInRange(toSqm(value))) {
        setPyeongCandidate(value);
        update({
          areaError: `${value}㎡는 너무 작아요. 평으로 입력하신 건가요?`,
        });
      } else {
        setPyeongCandidate(null);
        update({ areaError: `${value}㎡는 너무 작아요. ${rangeMessage}` });
      }
      return;
    }
    confirmArea(isPyeong ? toSqm(value) : value);
  };

  return (
    <div className={styles.area}>
      <div className={styles.areaHeader}>
        <span className={styles.label} id="area-label">
          전용면적 (공급면적 말고 전용)
        </span>
        <div
          className={styles.unitToggle}
          role="radiogroup"
          aria-label="면적 단위"
          data-unit={draft.unit}
        >
          {(['SQM', 'PYEONG'] as const).map((unit) => (
            <button
              key={unit}
              type="button"
              role="radio"
              aria-checked={draft.unit === unit}
              className={styles.unitOption}
              onClick={() => {
                setPyeongCandidate(null);
                update({ unit, areaError: null });
              }}
            >
              {unit === 'SQM' ? '㎡' : '평'}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.areaSlider}>
        <div className={styles.valueRow}>
          {editing ? (
            <span className={styles.valueEdit}>
              <input
                // 숫자를 누르면 바로 입력할 수 있게 한다
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                className={styles.valueInput}
                inputMode="decimal"
                maxLength={5}
                aria-label={`전용면적 (${unitLabel})`}
                value={typed}
                onChange={(e) => setTyped(limitAreaText(e.target.value))}
                onBlur={commit}
                onKeyDown={(e) => e.key === 'Enter' && commit()}
              />
              <span className={styles.valueUnit}>{unitLabel}</span>
            </span>
          ) : (
            // 숫자와 연필을 한 버튼으로 두어 숫자를 누르면 바로 입력이 열린다
            <button
              type="button"
              className={styles.value}
              aria-label={`전용면적 ${displayed}${unitLabel}, 눌러서 직접 입력`}
              onClick={startEditing}
            >
              <span className={styles.valueNumber}>{displayed}</span>
              <span className={styles.valueUnit}>{unitLabel}</span>
              <PencilIcon
                className={styles.valuePencil}
                width={16}
                height={16}
              />
            </button>
          )}
        </div>

        {/* 막대를 치거나 슬라이더 위에서 스크롤해도 면적이 튀지 않게 손잡이로만 끈다 (#203) */}
        <div className={styles.trackArea}>
          <ThumbSlider
            className={styles.rangeBox}
            inputClassName={styles.range}
            min={AREA_MIN}
            max={AREA_MAX}
            value={sqm}
            aria-labelledby="area-label"
            aria-valuetext={`${shown}${unitLabel}`}
            onChange={confirmArea}
          />
          <div className={styles.ticks} aria-hidden="true">
            {TICKS.map((tick) => (
              <span
                key={tick}
                className={styles.tick}
                style={{ left: `${sliderPercent(tick)}%` }}
              >
                {isPyeong ? Math.round(toPyeong(tick)) : tick}
              </span>
            ))}
          </div>
        </div>

        <div
          className={`${styles.chips} ${styles.presets}`}
          role="radiogroup"
          aria-label="자주 찾는 크기"
        >
          {PYEONG_PRESETS.map((pyeong) => (
            <button
              key={pyeong}
              type="button"
              role="radio"
              aria-checked={sqm === toSqm(pyeong)}
              className={styles.chip}
              onClick={() => confirmArea(toSqm(pyeong))}
            >
              {pyeong}평
            </button>
          ))}
        </div>
      </div>

      {draft.areaError && (
        <p className={styles.warning} role="alert">
          {draft.areaError}
          {pyeongCandidate !== null && (
            <>
              {' '}
              <button
                type="button"
                className={styles.inlineLink}
                // 바꾼 값도 confirmArea에서 다시 범위를 검사한다
                onClick={() => confirmArea(toSqm(pyeongCandidate), 'PYEONG')}
              >
                {pyeongCandidate}평({toSqm(pyeongCandidate)}㎡)으로 바꾸기
              </button>
            </>
          )}
        </p>
      )}

      <div className={styles.hintRow}>
        <span className={styles.compareHint}>
          <InfoIcon width={12} height={12} />
          전용 {low}~{high}㎡ 집과 비교해요
        </span>
      </div>
    </div>
  );
}
