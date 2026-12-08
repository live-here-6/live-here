import { PRESET_WEIGHTS, type ItemScores } from '../constants/score.ts';
import CountUpScore from '../components/CountUpScore.tsx';
import { useBack } from '../hooks/useBack.ts';
import {
  reasonLine,
  scoreTone,
  usedWeights,
  weightsText,
} from '../utils/result.ts';
import { calculateScore } from '../utils/score.ts';
import ResultNav from './check/ResultNav.tsx';
import { Card, VerdictWord } from './check/ResultReport.tsx';
import styles from './check/Result.module.css';

// 샘플은 API를 부르지 않는 가짜 예시값이다. 실제 거래나 카카오 결과를 넣지 않는다
const SCORES: ItemScores = { price: 85, commute: 70, amenity: 90 };
const WEIGHTS = PRESET_WEIGHTS.BALANCED;

// 로그인 전 샘플 결과 미리보기 (#154). 결과 화면 모양을 그대로 보여 주고 로그인으로 잇는다
export default function SamplePage() {
  const back = useBack('/start');
  const result = calculateScore(SCORES, WEIGHTS)!;

  return (
    <div className={styles.screen}>
      <ResultNav
        title="샘플 결과"
        onBack={back}
        backLabel="시작 화면으로 돌아가기"
      />
      <main className={styles.body}>
        <div className={styles.banner}>
          <strong className={styles.bannerTitle}>샘플 예시예요</strong>
          <p className={styles.bannerText}>
            실제 집이 아닌 예시 값으로 만든 화면이에요. 로그인하면 내 집 조건과
            나의 기준으로 확인할 수 있어요.
          </p>
        </div>

        <section className={styles.verdict} aria-label="판정">
          <h1 className={styles.place}>예시동 원룸 23㎡</h1>
          <p className={styles.basis}>예시 주소 기준</p>
          <div className={styles.scoreRow}>
            <VerdictWord verdict={result.verdict} />
            <strong
              className={styles.totalScore}
              data-tone={scoreTone(result.displayScore)}
            >
              <CountUpScore value={result.displayScore} />점
            </strong>
          </div>
          <p className={styles.reason}>{reasonLine(SCORES)}</p>
          <span className={styles.weightsText}>
            {weightsText(usedWeights(SCORES, WEIGHTS))}
          </span>
        </section>

        <div className={styles.cards}>
          <Card
            tag="가격"
            title="주변보다 8% 낮아요"
            lines={
              '월세로 치면 65만원, 보통 가격 71만원\n최근 1년, 반경 500m, 전용 19~29㎡ 원룸 12건'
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
      </footer>
    </div>
  );
}
