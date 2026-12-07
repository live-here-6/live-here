import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { agreeTerms, type Me } from '../../api/auth.ts';
import onboardingStyles from '../onboarding/Onboarding.module.css';
import styles from './Policy.module.css';
import { POLICY_PATH } from './policyPaths.ts';

const ITEMS = [
  { key: 'terms', label: '이용약관 동의', to: POLICY_PATH.TERMS },
  { key: 'privacy', label: '개인정보 처리방침 동의', to: POLICY_PATH.PRIVACY },
] as const;

type ItemKey = (typeof ITEMS)[number]['key'];

// 첫 소셜 로그인 뒤 약관 동의 (시안 없음, 온보딩 화면 틀을 따른다). 둘 다 필수라 동의해야 홈으로 간다
export default function TermsAgreementPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [checked, setChecked] = useState<Set<ItemKey>>(new Set());
  const allChecked = checked.size === ITEMS.length;

  const agree = useMutation({
    mutationFn: agreeTerms,
    onSuccess: () => {
      // 홈이 예전 내 정보를 보고 다시 이 화면으로 보내지 않게 바로 고친다
      queryClient.setQueryData<Me>(['me'], (me) =>
        me ? { ...me, termsAgreed: true } : me,
      );
      void queryClient.invalidateQueries({ queryKey: ['me'] });
      navigate('/', { replace: true });
    },
  });

  const toggle = (key: ItemKey) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className={onboardingStyles.screen}>
      <main className={onboardingStyles.body} style={{ gap: 28 }}>
        <div className={onboardingStyles.heading}>
          <h1 className={onboardingStyles.title}>약관에 동의해 주세요</h1>
          <p className={onboardingStyles.description}>
            여기살각을 쓰려면 아래 두 가지에 동의가 필요해요.
          </p>
        </div>

        <div className={styles.agreement}>
          <label className={styles.allRow}>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={allChecked}
              onChange={() =>
                setChecked(
                  allChecked ? new Set() : new Set(ITEMS.map((i) => i.key)),
                )
              }
            />
            모두 동의해요
          </label>
          <ul className={styles.items}>
            {ITEMS.map((item) => (
              <li key={item.key} className={styles.item}>
                <label className={styles.itemLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={checked.has(item.key)}
                    onChange={() => toggle(item.key)}
                  />
                  <span>
                    <span className={styles.required}>[필수]</span> {item.label}
                  </span>
                </label>
                <Link
                  to={item.to}
                  className={styles.view}
                  aria-label={`${item.label.replace(' 동의', '')} 보기`}
                >
                  보기
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>

      <footer className={onboardingStyles.footer}>
        {agree.isError && (
          <p className={onboardingStyles.error} role="alert">
            동의를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.
          </p>
        )}
        <button
          type="button"
          className={onboardingStyles.primaryButton}
          disabled={!allChecked || agree.isPending}
          onClick={() => agree.mutate()}
        >
          {agree.isPending ? '저장하는 중…' : '동의하고 시작하기'}
        </button>
      </footer>
    </div>
  );
}
