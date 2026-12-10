import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { PRESET_WEIGHTS, type ItemScores } from '../constants/score.ts';
import CountUpScore from '../components/CountUpScore.tsx';
import { useBack } from '../hooks/useBack.ts';
import { reasonLine, usedWeights, weightsText } from '../utils/result.ts';
import { calculateScore } from '../utils/score.ts';
import NearbyPrices from './check/NearbyPrices.tsx';
import ResultNav from './check/ResultNav.tsx';
import { Card, VerdictWord } from './check/ResultReport.tsx';
import { WeightsSheet } from './check/ResultSheets.tsx';
import styles from './check/Result.module.css';
import {
  SAMPLE_CENTER,
  SAMPLE_PLACES,
  SAMPLE_PRICE,
  sampleGeocode,
} from './sampleData.ts';

// 샘플은 API를 부르지 않는 가짜 예시값이다. 실제 거래나 카카오 결과를 넣지 않는다
// 가격 96점 = 보통 가격보다 8% 낮을 때 점수 기준표 값 (-10% 100점, 0% 80점 사이)
const SCORES: ItemScores = { price: 96, commute: 70, amenity: 90 };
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
  const [sheet, setSheet] = useState(false);
  const result = calculateScore(SCORES, weights)!;

  if (nearby) {
    return (
      <NearbyPrices
        check={{ ...SAMPLE_CENTER, buildingType: 'VILLA' }}
        price={SAMPLE_PRICE}
        places={SAMPLE_PLACES}
        commuteLine="회사 예시역, 38분"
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
            </span>
            <button
              type="button"
              className={styles.weightsLink}
              onClick={() => setSheet(true)}
            >
              중요도 바꿔 보기 ›
            </button>
          </div>
        </section>

        <div className={styles.cards}>
          <Card
            tag="가격"
            title="주변보다 8% 낮아요"
            lines={
              '월세로 치면 65만원, 보통 가격 71만원\n최근 1년, 반경 500m, 전용 19~29㎡ 빌라 12건'
            }
            score={SCORES.price}
          />
          <Card
            tag="출퇴근"
            title="회사까지 38분"
            lines="도보 9분, 환승 1회, 대중교통 기준"
            score={SCORES.commute}
          />
          <Card
            tag="생활 시설"
            title="고른 시설이 모두 가까워요"
            lines="역 4분, 편의점 2분, 마트 7분"
            score={SCORES.amenity}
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
      {sheet && (
        <WeightsSheet
          // 샘플은 시설 목록이 없다. amenityFailed로 생활 시설 중요도만 켠다
          data={{ amenities: null, amenityFailed: true, scores: SCORES }}
          weights={weights}
          onClose={() => setSheet(false)}
          onApply={(next) => {
            setWeights(next);
            setSheet(false);
          }}
        />
      )}
    </div>
  );
}
