// dev 9b27c51 화면 구조를 옮긴 발표용 예시. 실제 API 응답이나 캡처가 아니다.
(() => {
  const home = '<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v11H3V10m6 11V13h6v8"/></svg>';
  const nav = title => `<div class="pv-nav"><span>‹</span>${title}<span>${home}</span></div>`;
  const money = '<div class="pv-two"><div><small>생각하는 보증금</small><div class="pv-field">1,000 <small>만원</small></div></div><div><small>생각하는 월세</small><div class="pv-field">100 <small>만원</small></div></div></div>';
  const screens = {
    home: `<div class="pv-nav"><b>⌂ 여기살각</b><span>♙</span></div><div class="pv-main"><h3>여기살각님,<br>오늘 볼 집이 있나요?</h3><div class="pv-banner"><small>내 기준으로 이 집의 입지 점수를 매겨요</small><b>집 확인하기 <span>→</span></b></div><div class="pv-between"><b>저장한 집 <i>3</i></b><small>전체 보기 ›</small></div>${['풍납동 빌라 24㎡','성내동 빌라 24㎡','잠실동 오피스텔 29.8㎡'].map((x,i)=>`<div class="pv-saved"><b>${x}</b><small>보증금 ${i ? '3,000' : '1,000'} / 월세 ${i ? '70' : '100'} / 2026.12.11</small></div>`).join('')}</div><div class="pv-install">⌂ 홈 화면에 추가하면 앱처럼 바로 쓸 수 있어요</div>`,
    input: `${nav('집 확인하기')}<div class="pv-main"><h3>마음에 든 집의<br>조건을 알려주세요</h3><small>주소나 건물명까지만 넣어 주세요. 동, 호수는 받지 않아요.<br>지금은 서울 집만 확인할 수 있어요.</small><small class="pv-label">위치 (주소나 건물명)</small><div class="pv-field">풍납동우체국</div><small class="pv-green">선택한 주소를 기준으로 확인해요</small><b class="pv-link">주소를 모르면 지도에서 찍기 ›</b><small class="pv-label">건물 종류</small><div class="pv-chips"><b>빌라, 원룸 건물</b><span>오피스텔</span><span>아파트</span></div>${money}<small class="pv-label">전용면적 (공급면적 말고 전용)</small><h3>24<small>㎡ ✎</small></h3><div class="pv-slider"><span></span></div><div class="pv-between"><small>10</small><small>35</small><small>60</small><small>85</small></div><div class="pv-chips"><span>6평</span><span>9평</span><span>12평</span><span>15평</span></div><small class="pv-green">ⓘ 전용 19~29㎡ 집과 비교해요</small><div class="pv-converted"><b>월세로 치면 103.8만원</b><small>100만원 + 1,000만원 × 4.6% ÷ 12</small></div></div><div class="pv-cta">내 기준으로 확인하기</div>`,
    neighborhoods: `${nav('더 나은 동네')}<div class="pv-main"><h3>조금만 옮기면,<br>더 잘 맞는 동네가 있어요</h3><small>현재 위치에서 3km 이내, 같은 기준으로 비교한 예상 점수 ⓘ</small><div class="pv-current">현재 <b>풍납동</b><strong>47점</strong></div>${[['성내동','97','78.2','29','96','50'],['천호동','95','80.1','32','95','48']].map((x,i)=>`<div class="pv-candidate"><div class="pv-between pv-green"><b>0${i+1}</b><b>+${x[5]}점</b></div><div class="pv-between"><h3>${x[0]} <small>강동구</small></h3><b>예상 ${x[1]}점</b></div><div class="pv-metrics"><div>보통 가격 (월세)<b>${x[2]}만원</b><small>주변 거래 기준</small></div><div>출퇴근 (예상)<b>${x[3]}분</b><small>지하철 기준</small></div><div>생활 시설 (예상)<b>${x[4]}점</b><small>동 중심 기준</small></div></div><small>전체 리포트 보기 →</small></div>`).join('')}<small>출퇴근은 동 중심에서 지하철로 가는 예상 시간이에요.</small></div>`
  };
  Object.entries(screens).forEach(([key, html]) => {
    document.querySelectorAll(`img[src^="img/${key}.jpg"]`).forEach(img => {
      const p = document.createElement('div');
      p.className = `pv pv-${key}`; p.setAttribute('role','img'); p.setAttribute('aria-label',`${key} 화면 예시`);
      p.innerHTML = `<div class="pv-screen">${html}</div>`;
      img.parentElement.querySelector('.preview-nickname')?.remove();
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
  window.lhReplayScreens?.();
})();
