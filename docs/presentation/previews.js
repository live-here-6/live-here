// dev 9b27c51 화면 구조를 옮긴 발표용 예시. 실제 API 응답이나 캡처가 아니다.
(() => {
  const home = '<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v11H3V10m6 11V13h6v8"/></svg>';
  const nav = title => `<div class="pv-nav"><span>‹</span>${title}<span>${home}</span></div>`;
  const money = '<div class="pv-two"><div><small>생각하는 보증금</small><div class="pv-field">1,000 <small>만원</small></div></div><div><small>생각하는 월세</small><div class="pv-field">100 <small>만원</small></div></div></div>';
  const screens = {
    home: `<div class="pv-nav"><b class="pv-brand"><svg viewBox="0 -3.5 60 60"><use href="#logo"/></svg>여기살각</b><span><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg></span></div><div class="pv-main"><h3>여기살각님,<br>오늘 볼 집이 있나요?</h3><div class="pv-banner"><small>내 기준으로 이 집의 입지 점수를 매겨요</small><b>집 확인하기 <span>→</span></b></div><b class="pv-saved-title">저장한 집</b><div class="pv-empty"><img src="img/empty-house.png" alt=""><b>아직 저장한 집이 없어요</b><small>집을 확인하고 결과를 저장하면<br>여기서 다시 볼 수 있어요.</small></div></div>`,
    input: `${nav('집 확인하기')}<div class="pv-main"><h3>마음에 든 집의<br>조건을 알려주세요</h3><small>주소나 건물명까지만 넣어 주세요. 동, 호수는 받지 않아요.<br>지금은 서울 집만 확인할 수 있어요.</small><small class="pv-label">위치 (주소나 건물명)</small><div class="pv-field"><span data-type="풍납동우체국" data-at="0.6" data-step="0.13"></span></div><small class="pv-green" data-show="1.6">선택한 주소를 기준으로 확인해요</small><b class="pv-link">주소를 모르면 지도에서 찍기 ›</b><small class="pv-label">건물 종류</small><div class="pv-chips"><span data-pick="2.2">빌라, 원룸 건물</span><span>오피스텔</span><span>아파트</span></div><div class="pv-two"><div><small>생각하는 보증금</small><div class="pv-field"><span data-type="1,000" data-at="2.8" data-step="0.15"></span> <small>만원</small></div></div><div><small>생각하는 월세</small><div class="pv-field"><span data-type="100" data-at="3.8" data-step="0.18"></span> <small>만원</small></div></div></div><small class="pv-label">전용면적 (공급면적 말고 전용)</small><h3><span data-count="24" data-from="10" data-at="4.6">24</span><small>㎡ ✎</small></h3><div class="pv-slider"><span data-bar="4.6"></span></div><div class="pv-between"><small>10</small><small>35</small><small>60</small><small>85</small></div><div class="pv-chips"><span>6평</span><span>9평</span><span>12평</span><span>15평</span></div><small class="pv-green" data-show="5.4">ⓘ 전용 19~29㎡ 집과 비교해요</small><div class="pv-converted" data-show="5.7"><b>월세로 치면 103.8만원</b><small>100만원 + 1,000만원 × 4.6% ÷ 12</small></div></div><div class="pv-cta" data-ready="5.9">내 기준으로 확인하기</div>`,
    neighborhoods: `${nav('더 나은 동네')}<div class="pv-main"><h3>조금만 옮기면,<br>더 잘 맞는 동네가 있어요</h3><small>현재 위치에서 3km 이내, 같은 기준으로 비교한 예상 점수 ⓘ</small><div class="pv-current">현재 <b>풍납동</b><strong>47점</strong></div>${[['성내동','97','78.2','29','96','50'],['천호동','95','80.1','32','95','48']].map((x,i)=>`<div class="pv-candidate"><div class="pv-between pv-green"><b>0${i+1}</b><b>+${x[5]}점</b></div><div class="pv-between"><h3>${x[0]} <small>강동구</small></h3><b>예상 ${x[1]}점</b></div><div class="pv-metrics"><div>보통 가격 (월세)<b>${x[2]}만원</b><small>주변 거래 기준</small></div><div>출퇴근 (예상)<b>${x[3]}분</b><small>지하철 기준</small></div><div>생활 시설 (예상)<b>${x[4]}점</b><small>동 중심 기준</small></div></div><small>전체 리포트 보기 →</small></div>`).join('')}<small>출퇴근은 동 중심에서 지하철로 가는 예상 시간이에요.</small></div>`
  };
  Object.entries(screens).forEach(([key, html]) => {
    document.querySelectorAll(`img[src^="img/${key}.jpg"]`).forEach(img => {
      const p = document.createElement('div');
      p.className = `pv pv-${key}`; p.setAttribute('role','img'); p.setAttribute('aria-label',`${key} 화면 예시`);
      p.innerHTML = `<div class="pv-screen">${html}</div>`;
      img.parentElement.querySelector('.preview-nickname')?.remove();
      img.parentElement.classList.remove('home-preview');
      img.replaceWith(p);
    });
  });
  const makePass = () => {
    const p = document.createElement('div'); p.className = 'result-preview';
    p.append(document.getElementById('result-preview-template').content.cloneNode(true));
    p.querySelector('.rp-place').textContent = '풍납동 빌라 24㎡';
    p.querySelector('.rp-basis').textContent = '풍납동우체국 기준';
    p.querySelector('.rp-score').innerHTML = '<span>● 패스각</span><strong>47점</strong>';
    p.querySelector('.rp-score').style.color = 'var(--negative)';
    p.querySelector('.rp-reason').textContent = '생활은 편리하지만 가격은 고민돼요';
    p.querySelector('.rp-weights span').textContent = '가격 50%, 출퇴근 30%, 생활 20% ⓘ';
    const cards = p.querySelectorAll('.rp-card');
    cards[0].querySelector('.rp-title').textContent = '주변보다 86% 높아요';
    cards[0].querySelector('.rp-detail').innerHTML = '월세로 치면 103.8만원, 보통 가격 55.7만원<br>최근 1년, 반경 500m, 전용 19~29㎡ 빌라 122건';
    cards[0].querySelector('strong').textContent = '0';
    cards[1].querySelector('.rp-title').textContent = '강남역까지 28분';
    cards[1].querySelector('strong').textContent = '92';
    cards[2].querySelector('.rp-detail').textContent = '편의점 2분, 마트 4분, 헬스장 2분';
    cards[2].querySelector('strong').textContent = '99';
    p.querySelector('.rp-footer').innerHTML = '<div class="pv-two"><div class="rp-button">결과 저장</div><div class="rp-button">주변 거래 지도 보기</div></div><div class="rp-button primary">더 나은 동네 보기</div>';
    return p;
  };
  document.querySelector('.screen-flow .result-preview')?.replaceWith(makePass());
  document.querySelectorAll('img[src^="img/result-pass.jpg"],img[src^="img/sample.jpg"]').forEach(img => img.replaceWith(makePass()));

  // 7쪽: 휴대폰을 누를 때마다 살각, 고민각, 패스각 예시가 바뀜. 점수는 ScoreCalculator 규칙(중요도 60/25/15)으로 계산한 값
  const verdicts = [
    null,
    { place: '길동 빌라 24㎡', basis: '찍은 위치 기준 (길동 일대)', label: '● 고민각', total: '70점', color: 'var(--caution)', reason: '생활은 편리하지만 가격은 고민돼요',
      cards: [['주변보다 5% 높아요', '월세로 치면 78.4만원, 보통 가격 74.7만원<br>최근 1년, 반경 500m, 전용 19~29㎡ 빌라 41건', '65'],
              ['강남역까지 41분', '도보 9분, 환승 1회, 대중교통 기준', '75'],
              ['역과 마트가 가까워요', '역 4분, 마트 9분. 서점은 13분이라 조금 멀어요', '81']] },
    { place: '둔촌동 빌라 24㎡', basis: '찍은 위치 기준 (둔촌동 일대)', label: '● 패스각', total: '35점', color: 'var(--negative)', reason: '전반적으로 고민되는 조건이에요',
      cards: [['주변보다 18% 높아요', '월세로 치면 88.5만원, 보통 가격 75.0만원<br>최근 1년, 반경 500m, 전용 19~29㎡ 빌라 27건', '26'],
              ['강남역까지 58분', '도보 14분, 환승 2회, 대중교통 기준', '44'],
              ['역이 가까워요', '역 9분. 마트는 15분이라 조금 멀어요. 서점은 20분이라 멀어요', '53']] },
  ];
  const tone = p => p.querySelectorAll('.rp-points').forEach(el => { const n = +el.querySelector('strong').textContent; el.dataset.tone = n >= 80 ? 'high' : n >= 60 ? 'mid' : 'low'; });
  const fill = (p, v) => {
    p.querySelector('.rp-place').textContent = v.place;
    p.querySelector('.rp-basis').textContent = v.basis;
    p.querySelector('.rp-score').innerHTML = `<span>${v.label}</span><strong>${v.total}</strong>`;
    p.querySelector('.rp-score').style.color = v.color;
    p.querySelector('.rp-reason').textContent = v.reason;
    p.querySelectorAll('.rp-card').forEach((card, i) => {
      card.querySelector('.rp-title').textContent = v.cards[i][0];
      card.querySelector('.rp-detail').innerHTML = v.cards[i][1];
      const strong = card.querySelector('strong'); strong.textContent = v.cards[i][2]; delete strong.dataset.full;
    });
    delete p.querySelector('.rp-score strong').dataset.full;
    tone(p);
  };
  document.querySelectorAll('[data-verdict-toggle]').forEach(phone => {
    const p = phone.querySelector('.result-preview'); if (!p) return;
    const good = p.cloneNode(true);
    verdicts[0] = { el: good };
    phone.dataset.verdict = 0;
    tone(p);
  });
  window.lhNextVerdict = phone => {
    const next = (+phone.dataset.verdict + 1) % 3;
    phone.dataset.verdict = next;
    const old = phone.querySelector('.result-preview');
    let p;
    if (next === 0) { p = verdicts[0].el.cloneNode(true); tone(p); }
    else { p = old.cloneNode(true); fill(p, verdicts[next]); }
    old.replaceWith(p);
    phone.parentElement.querySelectorAll('.vt-dots i').forEach((dot, i) => dot.classList.toggle('on', i === next));
    window.lhPlayScreen?.(p.querySelector('.rp-screen'), 0);
  };
  document.querySelectorAll('.result-preview').forEach(tone);

  // 5쪽 집 입력: 칸을 하나씩 채우는 모습을 9초마다 반복하고, 다른 앱 화면 모션도 같은 주기로 다시 재생 (장표가 보일 때만, 모션 줄이기면 다 채운 화면)
  const PERIOD = 9, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.pv-input').forEach(screen => {
    const slide = screen.closest('.slide');
    let t = 0, last = performance.now();
    const render = () => {
      screen.querySelectorAll('[data-type]').forEach(el => {
        const full = el.dataset.type, n = Math.max(0, Math.min(full.length, Math.floor((t - el.dataset.at) / el.dataset.step) + 1));
        el.textContent = full.slice(0, n);
        const typing = t >= +el.dataset.at && t < +el.dataset.at + full.length * el.dataset.step + 0.5;
        el.classList.toggle('pv-caret', typing);
        el.parentElement.classList.toggle('pv-focus', typing);
      });
      screen.querySelectorAll('[data-show]').forEach(el => el.classList.toggle('pv-hide', t < +el.dataset.show));
      screen.querySelectorAll('[data-pick]').forEach(el => el.classList.toggle('pv-sel', t >= +el.dataset.pick));
      screen.querySelectorAll('[data-ready]').forEach(el => el.classList.toggle('pv-off', t < +el.dataset.ready));
      const k = Math.max(0, Math.min(1, (t - 4.6) / 0.8)), e = 1 - Math.pow(1 - k, 3);
      screen.querySelectorAll('[data-bar]').forEach(el => { el.style.width = `${21 * e}%`; el.parentElement.style.setProperty('--w', `${21 * e}%`); });
      screen.querySelectorAll('[data-count]').forEach(el => { el.textContent = Math.round(+el.dataset.from + (el.dataset.count - el.dataset.from) * e); });
    };
    // 주변 가격 화면: 10쪽의 네 화면(건수 원 → 가격표 → 거래 목록 → 생활시설)을 같은 주기 안에서 차례로 넘김
    const stacks = [...(slide?.querySelectorAll('[data-auto-stack]') || [])].map(el => ({ imgs: [...el.querySelectorAll('img')], cur: 0 }));
    const flip = (st, next) => {
      if (next === st.cur) return;
      const old = st.imgs[st.cur];
      old.classList.remove('on'); old.classList.add('out'); st.imgs[next].classList.add('on'); st.cur = next;
      setTimeout(() => { old.classList.add('reset'); old.classList.remove('out'); old.offsetWidth; old.classList.remove('reset'); }, 480);
    };
    const tick = now => {
      const dt = (now - last) / 1000; last = now;
      if (still) t = 6;
      else if (slide?.classList.contains('active')) {
        t += dt;
        // 한 바퀴가 끝나면 집 입력을 처음부터 다시 하고, 같은 장표의 다른 앱 화면 모션도 함께 다시 보여줌
        if (t >= PERIOD) {
          t %= PERIOD;
          slide.querySelectorAll('.pv-screen, .rp-screen').forEach((other, k) => { if (other !== screen) window.lhPlayScreen?.(other, 0.2 + k * 0.3); });
        }
      }
      else t = 0;
      render();
      stacks.forEach(st => flip(st, Math.min(st.imgs.length - 1, Math.floor(t / (PERIOD / st.imgs.length)))));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  window.lhReplayScreens?.();
})();
