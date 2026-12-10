import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  changeNickname,
  getMe,
  LOGIN_PROVIDER_LABEL,
  logout,
  NICKNAME_LENGTH,
  withdraw,
} from '../../api/auth.ts';
import { PencilIcon } from '../../components/icons.tsx';
import {
  getCriteria,
  workplaceName,
  type Criteria,
} from '../../api/criteria.ts';
import { BUILDING_TYPE_LABEL } from '../../constants/building.ts';
import { PRESET_LABEL, SCORE_ITEMS } from '../../constants/score.ts';
import {
  AmenityRankChips,
  WeightSegments,
} from '../../components/CriteriaParts.tsx';
import { activeItems } from '../../utils/weights.ts';
import { CRITERIA_EDIT_PATH } from '../onboarding/onboardingState.ts';
import { CONTACT_FORM_URL, POLICY_PATH } from '../policy/policyPaths.ts';
import { useSavedList } from '../saved/savedList.ts';
import { SavedNav } from '../saved/SavedRows.tsx';
import type { StartNotice } from '../StartPage.tsx';
import styles from './MyPage.module.css';
import { closeLayer, useModal } from '../../hooks/useModal.ts';
import { showToast } from '../../hooks/useToast.ts';
import { useBack } from '../../hooks/useBack.ts';

// M1 마이페이지 (+ M1N 기준 없음, D1 로그아웃 확인, D2 회원 탈퇴 확인)
export default function MyPage() {
  const back = useBack('/');
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: getMe });
  const criteria = useQuery({ queryKey: ['criteria'], queryFn: getCriteria });
  const [dialog, setDialog] = useState<
    'nickname' | 'logout' | 'withdraw' | null
  >(null);

  const signOut = useMutation({
    // 서버 호출이 실패해도 이 기기의 로그인은 지운다 (logout이 finally로 지움)
    mutationFn: () => logout().catch(() => undefined),
    onSuccess: () => queryClient.clear(),
  });

  return (
    <div className={styles.screen}>
      <SavedNav title="마이페이지" backLabel="뒤로 가기" onBack={back} />

      <main className={styles.body}>
        {me.data && (
          <section className={styles.profile}>
            <div className={styles.nicknameRow}>
              <p className={styles.nickname}>{me.data.nickname}님</p>
              <button
                type="button"
                className={styles.editNickname}
                aria-label="닉네임 수정"
                onClick={() => setDialog('nickname')}
              >
                <PencilIcon width={14} height={14} />
              </button>
            </div>
            <p className={styles.provider}>
              {LOGIN_PROVIDER_LABEL[me.data.provider]}로 로그인했어요
            </p>
          </section>
        )}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>나의 기준</h2>
          {criteria.isPending ? (
            <p className={styles.muted} role="status">
              불러오는 중이에요
            </p>
          ) : criteria.isError ? (
            <div className={styles.card}>
              <p role="alert">나의 기준을 불러오지 못했어요.</p>
              <button
                type="button"
                className={styles.cardLink}
                onClick={() => void criteria.refetch()}
              >
                다시 시도
              </button>
            </div>
          ) : criteria.data ? (
            <CriteriaCard criteria={criteria.data} />
          ) : (
            <div className={styles.card}>
              <p className={styles.emptyTitle}>아직 나의 기준이 없어요</p>
              <p className={styles.muted}>
                회사 위치, 집 종류, 시설, 중요도를 정하면 집을 확인할 수 있어요.
              </p>
              <Link to="/onboarding" className={styles.primaryLink}>
                나의 기준 만들기
              </Link>
            </div>
          )}
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>안내</h2>
          <Link to={POLICY_PATH.PRIVACY} className={styles.row}>
            개인정보 처리방침
          </Link>
          <Link to={POLICY_PATH.TERMS} className={styles.row}>
            이용약관
          </Link>
          <Link to={POLICY_PATH.DATA_SOURCES} className={styles.row}>
            데이터 출처
          </Link>
          <a
            href={CONTACT_FORM_URL}
            target="_blank"
            rel="noreferrer"
            className={styles.row}
          >
            문의하기
          </a>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>계정</h2>
          <button
            type="button"
            className={styles.row}
            onClick={() => setDialog('logout')}
          >
            로그아웃
          </button>
          <button
            type="button"
            className={styles.row}
            onClick={() => setDialog('withdraw')}
          >
            회원 탈퇴
          </button>
          <p className={styles.note}>
            탈퇴하면 내 기준과 저장한 집이 바로 모두 지워져요.
          </p>
        </section>
      </main>

      {dialog === 'nickname' && me.data && (
        <NicknameDialog
          current={me.data.nickname}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'logout' && (
        <ConfirmDialog
          title="로그아웃할까요?"
          confirmLabel="로그아웃"
          pendingLabel="로그아웃하는 중…"
          pending={signOut.isPending}
          onConfirm={() => signOut.mutate()}
          onCancel={() => setDialog(null)}
        >
          다시 로그인하면 내 기준과 저장한 집을{'\n'}그대로 볼 수 있어요.
        </ConfirmDialog>
      )}
      {dialog === 'withdraw' && (
        <WithdrawDialog onCancel={() => setDialog(null)} />
      )}
    </div>
  );
}

// 나의 기준. 저장한 집 상세의 나의 기준과 같은 모양 (이름 왼쪽, 값 오른쪽)
function CriteriaCard({ criteria }: { criteria: Criteria }) {
  const items = activeItems(criteria.amenities.length > 0);
  const weights = { ...criteria.weights };
  for (const item of SCORE_ITEMS) if (!items.includes(item)) weights[item] = 0;
  return (
    <div className={styles.card}>
      <dl className={styles.criteria}>
        <div>
          <dt>회사</dt>
          <dd>{workplaceName(criteria.workplace)}</dd>
        </div>
        <div>
          <dt>찾는 집</dt>
          {/* 저장한 집 상세의 집 종류 칩과 같은 회색 배지 */}
          <dd>
            <span className={styles.typeChip}>
              {BUILDING_TYPE_LABEL[criteria.buildingType]}
            </span>
          </dd>
        </div>
        <div>
          <dt>시설</dt>
          <dd>
            {criteria.amenities.length > 0 ? (
              <AmenityRankChips
                amenities={criteria.amenities}
                className={styles.amenities}
              />
            ) : (
              '고르지 않았어요'
            )}
          </dd>
        </div>
        <div>
          <dt>중요도</dt>
          <dd className={styles.weights}>
            <span className={styles.preset}>
              {PRESET_LABEL[criteria.preset]}
            </span>
            <WeightSegments weights={weights} />
          </dd>
        </div>
      </dl>
      <Link to={CRITERIA_EDIT_PATH.WORKPLACE} className={styles.cardLink}>
        나의 기준 수정
      </Link>
    </div>
  );
}

// 닉네임 수정 창. 앞뒤 공백을 지운 뒤 2~12자면 저장할 수 있다
function NicknameDialog({
  current,
  onClose,
}: {
  current: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(current);
  const nickname = value.trim();
  const valid =
    nickname.length >= NICKNAME_LENGTH.min &&
    nickname.length <= NICKNAME_LENGTH.max;
  const save = useMutation({
    mutationFn: () => changeNickname(nickname),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      showToast('닉네임을 바꿨어요.');
      onClose();
    },
  });
  const close = () => {
    if (!save.isPending) onClose();
  };
  const layer = useModal<HTMLDivElement>(close);
  // 취소, 배경 누르기는 창이 옅어지는 모션 뒤에 닫는다
  const closeWithMotion = () => {
    if (!save.isPending) closeLayer(layer.current, onClose);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || save.isPending) return;
    if (nickname === current) onClose();
    else save.mutate();
  };

  return (
    <div ref={layer} className={styles.layer} data-layer>
      <div
        className={styles.dim}
        onClick={closeWithMotion}
        aria-hidden="true"
      />
      <form
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nickname-title"
        onSubmit={submit}
      >
        <h2 id="nickname-title" className={styles.dialogTitle}>
          닉네임 수정
        </h2>
        <div className={styles.nicknameField}>
          <input
            className={styles.nicknameInput}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-label="새 닉네임"
            aria-describedby="nickname-hint"
            autoComplete="off"
            data-autofocus
          />
          <span className={styles.counter} aria-hidden="true">
            {nickname.length}/{NICKNAME_LENGTH.max}
          </span>
        </div>
        <p
          id="nickname-hint"
          className={valid || !value ? styles.dialogText : styles.error}
        >
          {NICKNAME_LENGTH.min}~{NICKNAME_LENGTH.max}자로 정해 주세요.
        </p>
        {save.isError && (
          <p className={styles.error} role="alert">
            닉네임을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.
          </p>
        )}
        <div className={styles.dialogButtons}>
          <button
            type="button"
            className={styles.cancel}
            onClick={closeWithMotion}
            disabled={save.isPending}
          >
            취소
          </button>
          <button
            type="submit"
            className={styles.save}
            disabled={!valid || save.isPending}
          >
            {save.isPending ? '저장하는 중…' : '저장'}
          </button>
        </div>
      </form>
    </div>
  );
}

// D2: 지워질 저장한 집 개수를 보여 주고, 되돌릴 수 없다고 알린다
function WithdrawDialog({ onCancel }: { onCancel: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { query, total } = useSavedList();
  const remove = useMutation({
    mutationFn: withdraw,
    onSuccess: () => {
      queryClient.clear();
      // withdraw가 로그인 상태를 지웠으니 시작 화면이 바로 보인다
      navigate('/start', {
        replace: true,
        state: { notice: 'withdrawn' } satisfies StartNotice,
      });
    },
  });

  return (
    <ConfirmDialog
      title="정말 탈퇴할까요?"
      confirmLabel="탈퇴하기"
      pendingLabel="탈퇴하는 중…"
      pending={remove.isPending}
      error={
        remove.isError ? '탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.' : null
      }
      onConfirm={() => remove.mutate()}
      onCancel={onCancel}
    >
      {query.isSuccess && total > 0
        ? `내 기준과 저장한 집 ${total}개가 바로 모두 지워져요.`
        : '내 기준과 저장한 집이 바로 모두 지워져요.'}
      {'\n'}지운 뒤에는 되돌릴 수 없어요.
    </ConfirmDialog>
  );
}

function ConfirmDialog({
  title,
  confirmLabel,
  pendingLabel,
  pending,
  error = null,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  confirmLabel: string;
  // 누른 뒤 서버 응답을 기다리는 동안 확인 버튼 글자
  pendingLabel: string;
  pending: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  // 로그아웃, 탈퇴 처리 중에는 어떤 방법으로도 닫지 않는다 (닫아도 처리는 계속되므로)
  const close = () => {
    if (!pending) onCancel();
  };
  const layer = useModal<HTMLDivElement>(close);
  const closeWithMotion = () => {
    if (!pending) closeLayer(layer.current, onCancel);
  };
  return (
    <div ref={layer} className={styles.layer} data-layer>
      <div
        className={styles.dim}
        onClick={closeWithMotion}
        aria-hidden="true"
      />
      <div
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <h2 id="confirm-title" className={styles.dialogTitle}>
          {title}
        </h2>
        <p className={styles.dialogText}>{children}</p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogButtons}>
          <button
            type="button"
            className={styles.cancel}
            onClick={closeWithMotion}
            disabled={pending}
            data-autofocus
          >
            취소
          </button>
          <button
            type="button"
            className={styles.confirm}
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
