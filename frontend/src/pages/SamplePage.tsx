import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { PRESET_WEIGHTS, type ItemScores } from '../constants/score.ts';
import CountUpScore from '../components/CountUpScore.tsx';
import { useBack } from '../hooks/useBack.ts';
import { InfoIcon } from '../components/icons.tsx';
import {
  amenityBasis,
  amenityTitle,
  priceBasis,
  priceTitle,
  reasonLine,
  transferText,
  usedWeights,
  weightsText,
} from '../utils/result.ts';
import { calculateScore } from '../utils/score.ts';
import NearbyPrices from './check/NearbyPrices.tsx';
import ResultNav from './check/ResultNav.tsx';
import { Card, VerdictWord } from './check/ResultReport.tsx';
import ResultSheets, {
  type SheetData,
  type SheetKind,
} from './check/ResultSheets.tsx';
import styles from './check/Result.module.css';
import {
  SAMPLE_AMENITIES,
  SAMPLE_CENTER,
  SAMPLE_COMMUTE,
  SAMPLE_PLACES,
  SAMPLE_PRICE,
  SAMPLE_WORKPLACE,
  sampleGeocode,
} from './sampleData.ts';

// 샘플은 API를 부르지 않는 가짜 예시값이다. 실제 거래나 카카오 결과를 넣지 않는다
// 가격 96점 = 보통 가격보다 8% 낮을 때 점수 기준표 값 (-10% 100점, 0% 80점 사이).
// 점수 안내(i)에서 기준과 맞아야 해서 출퇴근, 생활 시설도 예시 값에서 계산한 점수를 쓴다
const SCORES: ItemScores = {
  price: SAMPLE_PRICE.priceScore,
  commute: SAMPLE_COMMUTE.commuteScore,
  amenity: SAMPLE_AMENITIES.amenityScore,
};

// 점수 안내 시트에 넘기는 샘플 결과
const SHEET_DATA: SheetData = {
  check: { buildingType: 'VILLA' },
  criteria: { workplace: SAMPLE_WORKPLACE },
  price: SAMPLE_PRICE,
  commute: SAMPLE_COMMUTE,
  amenities: SAMPLE_AMENITIES,
  amenityFailed: false,
  scores: SCORES,
};
const WEIGHTS = PRESET_WEIGHTS.BALANCED;

// 로그인 전 샘플 결과 미리보기 (#154). 결과 화면 모양을 그대로 보여 주고 로그인으로 잇는다
export default function SamplePage() {
  const back = useBack('/start');
  // 결과 화면처럼 주변 거래 지도는 ?view=nearby로 열어 휴대폰 뒤로 가기로 닫힌다
  const closeNearby = useBack('/sample');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const nearby = searchParams.get('view') === 'nearby';
  const [weights, setWeights] = useState(WEIGHTS);
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const result = calculateScore(SCORES, weights)!;

  if (nearby) {
    return (
      <NearbyPrices
        check={{ ...SAMPLE_CENTER, buildingType: 'VILLA' }}
        price={SAMPLE_PRICE}
        places={SAMPLE_PLACES}
        commuteLine={`${SAMPLE_WORKPLACE.buildingName}, ${SAMPLE_COMMUTE.totalMinutes}분`}
        geocode={sampleGeocode}
        dealLabel="예시 거래"
        action={
          // 지도에서 ‹(back)는 샘플 결과로 돌아가므로 시작 화면으로 바로 보낸다
          <button
            type="button"
            className={styles.primary}
            onClick={() => navigate('/start')}
          >
            로그인하고 내 집 확인하기
          </button>
        }
        onBack={closeNearby}
      />
    );
  }

  return (
    <div className={styles.screen}>
      <ResultNav
        title="샘플 결과"
        onBack={back}
        backLabel="시작 화면으로 돌아가기"
      />
      <main className={styles.body}>
        <section className={styles.verdict} aria-label="판정">
          <h1 className={styles.place}>
            예시동 빌라 23㎡
            <span className={styles.cardBadge}>샘플</span>
          </h1>
          <p className={styles.basis}>
            {
              '실제 집이 아닌 예시 값이에요.\n로그인하면 내 집으로 확인할 수 있어요.'
            }
          </p>
          <div className={styles.scoreRow}>
            <VerdictWord verdict={result.verdict} />
            <strong className={styles.totalScore} data-verdict={result.verdict}>
              <CountUpScore value={result.displayScore} />점
            </strong>
          </div>
          <p className={styles.reason}>{reasonLine(SCORES)}</p>
          <div className={styles.weightsRow}>
            <span className={styles.weightsText}>
              {weightsText(usedWeights(SCORES, weights))}
              <button
                type="button"
                className={styles.infoButton}
                aria-label="판정 안내"
                onClick={() => setSheet('verdict')}
              >
                <InfoIcon width={12} height={12} />
              </button>
            </span>
            <button
              type="button"
              className={styles.weightsLink}
              onClick={() => setSheet('weights')}
            >
              중요도 바꿔 보기 ›
            </button>
          </div>
        </section>

        <div className={styles.cards}>
          <Card
            tag="가격"
            title={priceTitle(SAMPLE_PRICE.diffRate!)}
            lines={`월세로 치면 ${SAMPLE_PRICE.inputConvertedRent}만원, 보통 가격 ${SAMPLE_PRICE.medianConvertedRent}만원\n${priceBasis(SAMPLE_PRICE, 'VILLA')}`}
            score={SCORES.price}
            onInfo={() => setSheet('price')}
          />
          <Card
            tag="출퇴근"
            title={`회사까지 ${SAMPLE_COMMUTE.totalMinutes}분`}
            lines={`도보 ${SAMPLE_COMMUTE.walkMinutes}분, ${transferText(SAMPLE_COMMUTE.transferCount!)}, 대중교통 기준`}
            score={SCORES.commute}
            onInfo={() => setSheet('commute')}
          />
          <Card
            tag="생활 시설"
            title={amenityTitle(SAMPLE_AMENITIES.items)}
            lines={amenityBasis(SAMPLE_AMENITIES.items)}
            score={SCORES.amenity}
            onInfo={() => setSheet('amenity')}
          />
        </div>
      </main>

      <footer className={styles.footer}>
        <button type="button" className={styles.primary} onClick={back}>
          로그인하고 내 집 확인하기
        </button>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => setSearchParams({ view: 'nearby' })}
        >
          주변 거래 지도 보기
        </button>
      </footer>
      <ResultSheets
        kind={sheet}
        data={SHEET_DATA}
        weights={weights}
        onOpen={setSheet}
        onClose={() => setSheet(null)}
        onApplyWeights={(next) => {
          setWeights(next);
          setSheet(null);
        }}
      />
    </div>
  );
}
