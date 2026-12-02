// v46 (2026-11-28): A 오류(정산할 돈 방향 · 마무리 · 보험 통장 · 달력 일정 · 일정 보기 · 검색) → B 바꿀 것(알림 · 서로 날짜 · 통장 · 카드 · 설정 · 맞춤 선 · 잔액 미리 보기 · 음력 · 카드 이용 기간)
// 저장 자료 모양 그대로(새 칸은 모두 선택 칸). 장부끼리 섞지 않음. 친구회 화면은 그대로.
'use strict';

/* ═════════ A1. 정산할 돈 방향: 줄 돈 탭에서 넣으면 줄 돈 ═════════ */
try { if (!FL_GIVE.some((g) => g[0] === '가족이 냄')) FL_GIVE.splice(3, 0, ['가족이 냄', 'house']); } catch (e) { /* 그대로 */ }
const RV_PAY_KINDS = ['빌림', '가족이 냄', '미리 받음'];
const rvDirOf = (kind) => (RV_PAY_KINDS.includes(kind) ? 'pay' : 'get');
FL_STEP.give = (function (orig) {
  return function (F, f) {
    const o = orig(F, f), D = F.rvDir; if (!D) return o;
    const L = D === 'pay' ? [['빌림', 'arrow-down', '빌린 돈'], ['가족이 냄', 'house', '가족이 대신 낸 우리 집 돈'], ['갚음', 'banknote', '줄 돈 갚기']] : [['대신 냄', 'receipt', '회사 · 부모님 것'], ['빌려줌', 'hand-coins', '빌려준 돈'], ['돌려받음', 'rotate-ccw', '받을 돈 받기']];
    return { ...o, q: D === 'pay' ? '어떤 줄 돈인가요?' : '어떤 받을 돈인가요?', sub: D === 'pay' ? '정산할 돈 · 줄 돈' : '정산할 돈 · 받을 돈', body: flGrid(1, L.map(([n, i, s]) => flTile(n, n, i, { s })), '', 'wide') };
  };
})(FL_STEP.give);
flPeers = (function (orig) { return function (F) { if (F && F.k === 'give' && F.gk === '가족이 냄') return familyAll().filter((p) => p.id !== 'me').map((p) => p.name); return orig(F); }; })(flPeers);
FL_STEP.peer = (function (orig) { return function (F, f) { const o = orig(F, f); if (F.k === 'give' && F.gk === '가족이 냄') { o.q = '누가 냈나요?'; o.sub = '가족이 자기 돈으로 낸 우리 집 돈 · 나중에 돌려줄 돈'; } else if (F.k === 'give' && F.gk === '빌림') o.q = '누구에게 빌렸나요?'; else if (F.k === 'give' && F.gk === '빌려줌') o.q = '누구에게 빌려줬나요?'; return o; }; })(FL_STEP.peer);
// 저장: 종류로 방향(받을 돈 · 줄 돈)을 정하고, 가족이면 가족 번호(pid)도
flSaveRecv = (function (orig) {
  return async function (again) {
    const F = flF(); if (!F) return orig(again);
    const gk = F.gk, before = new Set(Store.all('recv').map((r) => r.id)); let cap = null; const o = toast; toast = (m, u) => { cap = [m, u]; };
    try { await orig(again); } finally { toast = o; }
    const r = Store.all('recv').find((x) => !before.has(x.id));
    if (r) {
      const dir = rvDirOf(r.kind), fam = familyAll(true).find((p) => p.name === r.who), patch = {};
      if ((r.dir || 'get') !== dir) patch.dir = dir;
      if (fam && !r.pid) patch.pid = fam.id;
      if (Object.keys(patch).length) await Store.put('recv', { ...r, ...patch });
      const nr = Store.get('recv', r.id);
      if (cap) { cap[0] = `${(nr.dir || 'get') === 'pay' ? '줄 돈' : '받을 돈'}에 넣었어요 · ${nr.who} ${won(nr.amount)}원 (내 수입·지출 아님)`; }
      if (S.rv && !S.f) S.rv.dir = nr.dir === 'pay' ? 'pay' : 'get';
    }
    if (cap) toast(cap[0], cap[1]);
    if (!S.f) render();
  };
})(flSaveRecv);

/* ═════════ A2. 마무리: [못 받음 · 안 받기로 → 내 지출로] · [안 갚기로 → 정리] ═════════ */
FL_STEP.got = (function (orig) {
  return function (F, f) {
    const o = orig(F, f), pay = flPayDir(F), claim = flRv(F).some((r) => r.kind === '보험 청구'), fam = flRv(F).some((r) => r.kind === '가족이 냄');
    const tiles = [flTile('bank', FW(F).bank, 'landmark'), flTile('cash', '현금', 'banknote'), flTile('later', '아직', 'clock'), pay ? flTile('none', fam ? '안 돌려주기로' : '안 갚기로', 'check', { s: '정리만 · 끝' }) : flTile('none', claim ? '못 받음 · 본인부담' : '못 받음 · 안 받기로', 'wallet', { s: '내 지출로' })];
    o.body = o.body.replace(/<div class="fl-grid[^"]*">[\s\S]*?<\/div>/, flGrid(2, tiles, '', 'h96'));
    return o;
  };
})(FL_STEP.got);
flPickApply = (function (orig) {
  return function (v) {
    const F = flF(), f = S.f;
    if (F && f && F.t === 'got' && v === 'none') { f.amount = 0; F.none = true; F.how = 'none'; if (flPayDir(F)) { F.short = 'forgive'; flRecvSave(); return; } F.short = 'myExp'; flGo('leftCat'); return; }
    if (F && f && F.t === 'rvBank') { if (v === 'cash') { F.how = 'cash'; F.rvBank = ''; } else { F.how = 'bank'; F.rvBank = v; } f.amount = flRvSum(F); flGo('amt'); return; }
    return orig(v);
  };
})(flPickApply);

/* ═════════ A3. 받은 돈 · 갚은 돈이 어느 통장으로 오갔나요? (이미 올라온 입금이면 연결 · 없으면 통장 고르기) ═════════ */
FL_STEP.rvBank = (F) => ({ q: flPayDir(F) ? '어느 통장에서 갚았나요?' : '어느 통장으로 받았나요?', sub: `${flRvWho(F)} · ${won(flRvSum(F))}원 · ${flPayDir(F) ? '지출 아님' : '수입 아님'} · 통장 잔액만 바뀌어요`, body: flGrid(2, [...(feat('banks') ? banksOpen('home') : []).map((b) => flTile(b.id, b.name, 'landmark', { s: `${won(bankBalance(b.id))}원` })), flTile('cash', '현금', 'banknote', { s: '통장 아님' })], '', 'h96') });
const V46A_ACT = {
  flDepNone: () => { const F = flF(); F.dep = ''; if (feat('banks') && banksOpen('home').length) { flGo('rvBank'); return; } F.how = 'etc'; S.f.amount = flRvSum(F); flGo('amt'); }
};
flRecvSave = (function (orig) {
  return async function () {
    const f = S.f, F = flF(); if (!F || S.busy) return orig();
    const rs = flRv(F), who = flRvWho(F), pay = flPayDir(F), sum0 = flRvSum(F); let made = null;
    if (F.how === 'bank' && !F.dep && F.rvBank && f.amount > 0) {
      const acc = await flAcc(GIVE_ACC, pay ? 'out' : 'in', 'hand-coins', true);
      made = await Store.put('tx', { kind: pay ? 'out' : 'in', date: todayStr(), amount: f.amount, merchant: `${who} ${pay ? '갚은 돈' : '받은 돈'}`, memo: `${pay ? '줄 돈' : '받을 돈'} · ${rs.map((r) => r.what || r.kind).join(', ')}`.slice(0, 200), accountId: acc.id, payMethodId: typeof bankPayId === 'function' ? bankPayId() : null, bankId: F.rvBank, status: '확인', source: '직접', deleted: false });
      F.dep = made.id;
    }
    let cap = null; const o = toast; toast = (m, u) => { cap = [m, u]; };
    try { await orig(); } finally { toast = o; }
    if (cap) {
      if (made && cap[1] && cap[1].items) cap[1].items.unshift({ col: 'tx', id: made.id, before: null });
      if (F.none) cap[0] = pay ? `${who} 줄 돈 ${won(sum0)}원 · 안 갚기로 정리했어요` : `${who} 못 받은 ${won(sum0)}원을 내 지출로 정리했어요`;
      else if (made) cap[0] += ` · ${bankName(F.rvBank)}에 ${pay ? '출금' : '입금'}으로 적었어요`;
      if (!F.none) {
        const ex = (f.amount || 0) - sum0;
        if (F.short === 'forgive' && ex < 0) cap[0] += ` · 나머지 ${won(-ex)}원은 ${pay ? '안 갚기로' : '안 받기로'} 정리`;
        if (F.short === 'keep' && ex < 0) cap[0] += ` · 나머지 ${won(-ex)}원은 계속 ${pay ? '줄 돈' : '받을 돈'}`;
        if (ex > 0 && F.over === 'inc') cap[0] += pay ? ` · 더 갚은 ${won(ex)}원은 내 지출로` : ` · 더 받은 ${won(ex)}원은 수입으로`;
        if (ex > 0 && F.over === 'next') cap[0] += ` · 더 ${pay ? '갚은' : '받은'} ${won(ex)}원은 다음에서 빼요`;
      }
      if (v46On() && rs.some(isProxy)) cap[0] = cap[0].replace(' · 출금 연결(지출 아님)', ' · 갚은 돈은 지출로');
      if (v46On() && rs.some(isClaim)) cap[0] = cap[0].replace(' · 입금 연결(수입 아님)', ' · 보험금 수입').replace('나머지', '본인부담');
      if (v46On() && rs.some((r) => r.netOff)) cap[0] = cap[0].replace(' · 입금 연결(수입 아님)', ' · 낸 돈 · 받은 돈 모두 기록만');
      if (v46On() && !pay && F.short === 'v46keep') { const ex = sum0 - (f.amount || 0); if (ex > 0) cap[0] += ` · 나머지 ${won(ex)}원은 내 지출로 남김`; }
      if (rs.some((r) => r.kind === '가족이 냄')) cap[0] = cap[0].replace('갚음 처리', '돌려줌 처리').replace('안 갚기로', '안 돌려주기로').replace('더 갚은', '더 돌려준');
      toast(cap[0], cap[1]);
    }
  };
})(flRecvSave);
// 예전에 통장 없이 「금액만」 받은 기록: 정산할 돈 화면 위에서 통장 고르기
function rvNoBank() {
  const out = [];
  Store.all('recv').filter((r) => !r.deleted).forEach((r) => (r.receipts || []).forEach((p) => { if (p.amt > 0 && !p.txId && (p.how === 'etc' || p.how === 'bank')) out.push({ r, p }); }));
  return out.sort((a, b) => (a.p.date < b.p.date ? 1 : -1));
}
async function rvNoBankFix(rid, pid, bankId) {
  const r = Store.get('recv', rid); if (!r) return null; const p = (r.receipts || []).find((x) => x.id === pid); if (!p) return null;
  const pay = r.dir === 'pay', items = [{ col: 'recv', id: r.id, before: { ...r } }];
  if (bankId === 'cash') { await Store.put('recv', { ...r, receipts: r.receipts.map((x) => (x.id === pid ? { ...x, how: 'cash' } : x)) }); return items; }
  const acc = await flAcc(GIVE_ACC, pay ? 'out' : 'in', 'hand-coins', true);
  const t = await Store.put('tx', { kind: pay ? 'out' : 'in', date: p.date, amount: p.amt, merchant: `${r.who} ${pay ? '갚은 돈' : '받은 돈'}`, memo: `${pay ? '줄 돈' : '받을 돈'} · ${r.what || r.kind}`, accountId: acc.id, payMethodId: typeof bankPayId === 'function' ? bankPayId() : null, bankId, status: '확인', source: '직접', deleted: false, ...(pay ? { recvId: r.id, recvAmt: p.amt } : { recvPay: r.id, recvPaySum: p.amt }) });
  items.push({ col: 'tx', id: t.id, before: null });
  await Store.put('recv', { ...r, receipts: r.receipts.map((x) => (x.id === pid ? { ...x, how: 'bank', txId: t.id } : x)) });
  return items;
}
viewRecv = (function (orig) {
  return function (L) {
    let h = orig(L); if (!f10Home()) return h;
    const nb = rvNoBank(); if (!nb.length || !(feat('banks') && banksOpen('home').length)) return h;
    const B = banksOpen('home');
    const card = `<section class="card card-pad v46nb"><b>통장에 안 들어간 받은 · 갚은 돈 ${nb.length}건</b><span class="sub small">예전에 「금액만」으로 처리해서 통장 잔액에 없어요. 어느 통장인지 골라 주세요(수입 · 지출은 아니에요).</span>
      ${nb.slice(0, 20).map(({ r, p }) => `<div class="v44crow"><span>${p.date.slice(2).replace(/-/g, '.')} ${esc(r.who)} · ${esc(r.what || r.kind)}</span><b>${r.dir === 'pay' ? '−' : '+'}${won(p.amt)}원</b><select class="input" data-v46="nb" data-r="${r.id}" data-p="${p.id}"><option value="">통장 고르기</option>${B.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}<option value="cash">현금이었어요</option></select></div>`).join('')}</section>`;
    return card + h;
  };
})(viewRecv);
V46A_ACT.v44GiveIn = () => { const f = flNewForm(); f.flow.k = 'give'; f.flow.hist = ['what']; f.flow.t = 'give'; f.flow.rvDir = (S.rv || {}).dir === 'pay' ? 'pay' : 'get'; S.f = f; render(); };

/* ═════════ A4 · A5. 달력 일정: 짧은 이름 두 줄(좁으면 색 점) · 날짜를 누르면 그날 일정 → 자세히 ═════════ */
viewCal = (function (orig) {
  return function (L) {
    let h = orig(L); if (!f10Home()) return h;
    const phone = L === 'phone', ym = `${S.calY}-${pad2(S.calM + 1)}`, by = {};
    notesAll().forEach((n) => noteOccs(n, ym + '-01', ym + '-31').forEach((o) => { (by[+o.slice(8)] = by[+o.slice(8)] || []).push(n); }));
    // v41 알약(한 줄 · 「저…」) → 짧은 이름 두 줄 · 휴대폰은 한 개 + 나머지는 색 점
    h = h.replace(/(<span class="v41np"[^>]*>[^<]*<\/span>)+/g, (m) => {
      const ps = [...m.matchAll(/<span class="v41np" style="background:([^"]*)">([^<]*)<\/span>/g)].map((x) => ({ c: x[1], t: x[2] }));
      const show = phone ? ps.slice(0, 1) : ps.slice(0, 2), rest = ps.slice(show.length);
      return show.map((p) => `<span class="v46np" style="background:${p.c}">${p.t}</span>`).join('') + (rest.length ? `<span class="v46dots">${rest.map((p) => `<i style="background:${p.c}"></i>`).join('')}</span>` : '');
    });
    // 고른 날의 일정 목록 (달력 아래)
    const sel = S.calSel, ns = sel && by[sel] ? by[sel] : [];
    if (sel) {
      const ds = `${ym}-${pad2(sel)}`;
      const box = `<section class="card card-pad v46day"><div class="secrow"><b>${+ym.slice(5)}월 ${sel}일 일정 ${ns.length}개</b><button class="btn" data-act="v46NoteNew" data-date="${ds}">${ic('plus', 16)}일정 넣기</button></div>${ns.map((n) => `<button class="v46nrow" data-act="v46NoteOpen" data-id="${n.id}" data-o="${ds}"><i style="background:${n.color || 'var(--accent, #77767A)'}"></i><span><b>${esc(n.title)}</b><span class="sub small">${[n.time || '', noteRepTxt(n), n.lunar ? `음 ${lunarTxt(n)}` : '', n.memo || ''].filter(Boolean).map(esc).join(' · ')}</span></span>${n.done && n.done[ds] ? '<span class="rtag">끝냄</span>' : ''}${ic('chevron-right', 16, 'var(--sub)')}</button>`).join('') || '<span class="sub small">이날 일정이 없어요.</span>'}</section>`;
      h = h.replace(/(<div class="calgrid|<div class="cal-grid|<div class="cal )/, (m) => m) + '';
      h += box;
    }
    return h;
  };
})(viewCal);
const noteRepTxt = (n) => { const R = typeof noteRep === 'function' ? noteRep(n) : null; return R ? (R.t === 'year' ? '매년' : (typeof REP_TXT !== 'undefined' && REP_TXT[R.t]) || '반복') : ''; };
function viewNoteDlg(D) {
  const n = Store.get('notes', D.id); if (!n) return '';
  const o = D.o || nextOcc(n), done = n.done && n.done[o];
  const rows = [['날짜', `${o.replace(/-/g, '.')} (${ddTxt(o)})${n.lunar ? ` · 음력 ${lunarTxt(n)}` : ''}`], ['시간', n.time || ''], ['반복', noteRepTxt(n) || '한 번'], ['종류', n.type === 'anniv' ? '기념일' : '일정'], ['메모', n.memo || '']].filter(([, v]) => v);
  return `<div class="dlg" style="max-width:460px"><h2 class="dlg-title"><i class="v46cdot" style="background:${n.color || 'var(--accent, #77767A)'}"></i>${esc(n.title)}</h2>
    ${rows.map(([k, v]) => `<div class="drow"><span class="sub">${k}</span><b style="text-align:right">${esc(v)}</b></div>`).join('')}
    ${done ? `<span class="sub small">끝냄 · ${new Date(done).toLocaleDateString('ko-KR')}</span>` : ''}
    <div class="dlg-btns" style="flex-wrap:wrap"><button class="btn" data-act="v46NoteDel" data-id="${n.id}">지우기</button><button class="btn" data-act="noteEdit" data-id="${n.id}">고치기</button><button class="btn ink" data-act="noteDone" data-id="${n.id}" data-o="${o}">${done ? '끝냄 취소' : '끝냄'}</button></div></div>`;
}

/* ═════════ A6. 검색: 내용 · 가맹점 · 메모 · 통장 메모 · 계정 · 큰 분류 · 가족 · 카드 · 통장 · 금액 ═════════ */
function v46Hit(x, t) {
  const fam = [...(x.forWhom || []).map((v) => v.pid), ...(x.parts || []).map((p) => p.pid), x.famPaid].filter(Boolean).map((id) => famName(id));
  const accs = [x.accountId, ...(x.parts || []).map((p) => p.accId)].filter(Boolean);
  const F = [x.merchant, x.memo, x.bankMemo, x.rcText, ...accs.map((a) => (accOf(a) || {}).name), ...(typeof grpOf === 'function' ? accs.map((a) => { const g = grpOf(a); return g && g !== '?' ? grpName(g) : ''; }) : []), ...fam,
    (payOf(x.payMethodId) || {}).name, (payOf(x.cardId) || {}).name, x.bankId ? bankName(x.bankId) : '', x.fromId ? bankName(x.fromId) : '', x.toId ? bankName(x.toId) : '', (Store.get('trips', x.tripId) || {}).name, x.recordOnly ? '기록만' : x.internal ? '장부에만' : ''];
  return F.some((s) => textHit(s, t)) || (/^\d+$/.test(t) && String(x.amount).includes(t));
}
searchRun = (function (orig) {
  return function () {
    const R0 = orig(); if (!R0 || !R0.P || !R0.P.terms.length || !f10Home()) return R0;
    const q0 = S.q; let q1 = String(q0 || ''); R0.P.terms.forEach((t) => { q1 = q1.replace(t, ' '); });
    S.q = q1; let R1; try { R1 = orig(); } finally { S.q = q0; }
    const ids = new Set(R0.tx.map((x) => x.id)), extra = R1.tx.filter((x) => !ids.has(x.id) && R0.P.terms.every((t) => v46Hit(x, t)));
    return extra.length ? { ...R0, tx: [...R0.tx, ...extra].sort(sortTx) } : R0;
  };
})(searchRun);
const V46A2_ACT = {
  v46NoteOpen: (el) => { S.dialog = { type: 'v46Note', id: el.dataset.id, o: el.dataset.o || '' }; render(); },
  v46NoteNew: (el) => { HOME2_ACT.noteNew(); if (S.dialog && S.dialog.d) S.dialog.d.date = el.dataset.date; render(); },
  v46NoteDel: async (el) => { const n = Store.get('notes', el.dataset.id); if (!n) return; const before = { ...n }; await Store.put('notes', { ...n, deleted: true, deletedAt: Date.now() }); S.dialog = null; render(); toast('일정을 지웠어요', { items: [{ col: 'notes', id: n.id, before }] }); }
};
// 홈 일정 줄을 누르면 고치기 창 대신 자세히
h3Todos = (function (orig) { return function (a) { const T = orig(a); try { T.forEach((x) => { if (x.act === 'noteEdit' && x.id) { x.act = 'v46NoteOpen'; } }); } catch (e) { /* 그대로 */ } return T; }; })(h3Todos);

/* ═════════ B14. 음력 (한국 · 2025~2050 · 앱 안 표, 인터넷 없이) ═════════ */
// 해마다 '설날 양력 · 윤달(0=없음) · 달 길이(1=30일 0=29일, 윤달 포함 순서)' · 한국 시간 합삭 기준 (앱 공휴일 표 설 · 추석 · 부처님오신날 33일과 같음)
const LUNAR_KR = { 2025:'20250129,6,1010010101110', 2026:'20260217,0,101001010111', 2027:'20270207,0,010100100111', 2028:'20280127,5,0110100100110', 2029:'20290213,0,110110010011', 2030:'20300203,0,010110101010', 2031:'20310123,3,1010101101010', 2032:'20320211,0,100101101101', 2033:'20330131,11,0100101011101', 2034:'20340219,0,010010101110', 2035:'20350208,0,101001001101', 2036:'20360128,6,1101001001101', 2037:'20370215,0,110100100101', 2038:'20380204,0,110101010010', 2039:'20390124,5,1101101010100', 2040:'20400212,0,101101101010', 2041:'20410201,0,100101101101', 2042:'20420122,2,0100101011011', 2043:'20430210,0,010010011011', 2044:'20440130,7,1010010010111', 2045:'20450217,0,101001001011', 2046:'20460206,0,101100100101', 2047:'20470126,5,1011010100101', 2048:'20480214,0,011011010100', 2049:'20490202,0,101011011010', 2050:'20500123,3,1001010110110' };
function lunarMonths(y) { // [{m, leap, start(Date 문자열), days}]
  const r = LUNAR_KR[y]; if (!r) return null; const [s, lp, lens] = r.split(','); const L = +lp; let t = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)); const out = []; let i = 0;
  for (let m = 1; m <= 12; m++) { const d = lens[i++] === '1' ? 30 : 29; out.push({ m, leap: false, start: t, days: d }); t += d * 864e5; if (L === m) { const d2 = lens[i++] === '1' ? 30 : 29; out.push({ m, leap: true, start: t, days: d2 }); t += d2 * 864e5; } }
  return out;
}
const isoUTC = (t) => new Date(t).toISOString().slice(0, 10);
// 음력 → 양력. 없는 날(30일 · 윤달 없음)은 맞춰서 { date, fixed }
function lunarToSolar(y, m, d, leap) {
  const L = lunarMonths(y); if (!L) return null;
  let mo = L.find((v) => v.m === m && v.leap === !!leap), fixed = '';
  if (!mo && leap) { mo = L.find((v) => v.m === m && !v.leap); fixed = '그해 윤달이 없어 평달로'; }
  if (!mo) return null;
  let dd = d; if (dd > mo.days) { dd = mo.days; fixed = (fixed ? fixed + ' · ' : '') + `${m}월이 ${mo.days}일까지라 ${mo.days}일로`; }
  return { date: isoUTC(mo.start + (dd - 1) * 864e5), fixed };
}
function solarToLunar(ds) {
  const t = Date.UTC(+ds.slice(0, 4), +ds.slice(5, 7) - 1, +ds.slice(8, 10));
  for (const y of [+ds.slice(0, 4) - 1, +ds.slice(0, 4)]) { const L = lunarMonths(y); if (!L) continue; for (const v of L) if (t >= v.start && t < v.start + v.days * 864e5) return { y, m: v.m, d: Math.round((t - v.start) / 864e5) + 1, leap: v.leap }; }
  return null;
}
const lunarTxt = (n) => (n && n.lunar ? `${n.lunar.leap ? '윤' : ''}${n.lunar.m}.${n.lunar.d}` : '');
// 음력 일정: 해마다 양력으로 바꿔 달력 · 알림에
noteOccs = (function (orig) {
  return function (n, from, to) {
    if (!n || !n.lunar) return orig(n, from, to);
    const yearly = n.yearly || (n.rep && n.rep.t === 'year'), out = [];
    if (!yearly) return orig(n, from, to);
    for (let y = +from.slice(0, 4) - 1; y <= +to.slice(0, 4); y++) { const r = lunarToSolar(y, n.lunar.m, n.lunar.d, n.lunar.leap); if (r && r.date >= from && r.date <= to && r.date >= n.date.slice(0, 4) + '-01-01') out.push(r.date); }
    return [...new Set(out)].sort();
  };
})(noteOccs);
// 일정 넣기 창: [양력 | 음력] · 윤달
viewHome2Dlg = (function (orig) {
  return function (D) {
    let h = orig(D); if (D.type !== 'hnNote' || !f10Home()) return h;
    const d = D.d, lu = d.lunar || null, cal = lu ? 'lunar' : 'solar';
    const seg = `<div class="seg v46cal" style="max-width:220px"><button class="${cal === 'solar' ? 'on' : ''}" data-act="v46Cal" data-v="solar">양력</button><button class="${cal === 'lunar' ? 'on' : ''}" data-act="v46Cal" data-v="lunar">음력</button></div>`;
    let lunarPart = '';
    if (lu) {
      const r = lunarToSolar(+String(d.date).slice(0, 4), lu.m, lu.d, lu.leap);
      lunarPart = `<div class="v46lunar"><select class="input" data-v46="lm" aria-label="음력 달">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${lu.m === i + 1 ? 'selected' : ''}>${i + 1}월</option>`).join('')}</select><select class="input" data-v46="ld" aria-label="음력 날">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}" ${lu.d === i + 1 ? 'selected' : ''}>${i + 1}일</option>`).join('')}</select><label class="check"><input type="checkbox" data-v46="ll" ${lu.leap ? 'checked' : ''}>윤달</label></div>
        <span class="sub small">${r ? `올해는 양력 <b>${r.date.slice(5).replace('-', '.')}</b>${r.fixed ? ` · ${esc(r.fixed)}` : ''}` : '2025~2050년만 바꿀 수 있어요'} · 매년 반복이면 해마다 양력으로 바꿔 달력 · 알림에 보여요</span>`;
    }
    return h.replace(/(<label class="field"><span class="label">날짜<\/span><input class="input" type="date" data-hn="date"[^>]*><\/label>)/, `<div class="field"><span class="label">날짜</span>${seg}</div>${lu ? lunarPart : '$1'}`);
  };
})(viewHome2Dlg);
HOME2_ACT.hnSave = (function (orig) {
  return async function () {
    const D = S.dialog, d = D && D.d; if (!d) return orig();
    const lu = d.lunar || null; if (lu) { const r = lunarToSolar(+String(d.date || todayStr()).slice(0, 4), lu.m, lu.d, lu.leap); if (r) d.date = r.date; }
    const before = new Set(Store.all('notes').map((n) => n.id + ':' + (n.updatedAt || 0)));
    await orig();
    const n = D.id ? Store.get('notes', D.id) : Store.all('notes').filter((x) => !x.deleted && x.title === String(d.title).trim()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (n && (lu || n.lunar)) { await Store.put('notes', { ...n, lunar: lu ? { m: lu.m, d: lu.d, leap: !!lu.leap } : null }); render(); }
  };
})(HOME2_ACT.hnSave);
HOME2_ACT.noteEdit = (function (orig) { return function (el) { orig(el); const n = Store.get('notes', el.dataset.id); if (n && S.dialog && S.dialog.d && n.lunar) { S.dialog.d.lunar = { ...n.lunar }; render(); } }; })(HOME2_ACT.noteEdit);
// 표시: 양력 크게 + 옆에 작게 (음 3.15)
noteRow = (function (orig) { return function (n, occ, opt) { const h = orig(n, occ, opt); return n && n.lunar ? h.replace(`${occ.replace(/-/g, '.')} · `, `${occ.replace(/-/g, '.')} <span class="v46lu">(음 ${lunarTxt(n)})</span> · `) : h; }; })(noteRow);

/* ═════════ B7. 알림 정리: 꾹 누르기 · 필수 · 주 1회 모아 보기 · 종류별 켜고 끄기 ═════════ */
const AL_REQ = new Set(['카드 결제', '백업', '백업 점검', '오래 기다림']);
const AL_MINE = new Set(['직접 넣은 일정', '기념일']);
const AL_AUTO = new Set(['분류 대기', '중복 의심', '반복 입력', '적금 만기', '잔액 안 맞음', '월말 점검', '받을 돈', '줄 돈', '자동']); // 이것만 주 1회로 모음 (처음 시작하기 같은 안내는 그대로)
const alCfg = () => f10St().v46al || { off: {}, hide: {}, snooze: {}, digest: 0 };
const alSave = (p) => f10Save({ v46al: { ...alCfg(), ...p } });
const alKey = (x) => `${x.tag || ''}|${x.id || x.t || ''}`;
const alReq = (x) => AL_REQ.has(x.tag) || (!!x.warn && /받을 돈|줄 돈|정산/.test(x.tag || '')); // 오래된 정산할 돈만 필수 (분류 대기는 주 1회)
// B8: 오래 안 끝난 정산할 돈 · 보험 청구 → 필수 알림 「청구 후 ○일째」
function longWaits() {
  const t = todayStr(), out = [];
  Store.all('recv').filter((r) => !r.deleted && recvOpen(r)).forEach((r) => {
    const days = Math.round((parseYmd(t) - parseYmd(r.claimDate || r.date)) / 864e5), lim = r.kind === '보험 청구' ? 30 : 60;
    if (days >= lim) out.push({ tag: '오래 기다림', ic: 'clock', t: `${r.who} · ${r.what || r.kind} ${won(recvLeft(r))}원`, s: `${r.kind === '보험 청구' ? '청구' : r.kind} 후 ${days}일째`, r: '보기', act: 'v8RvOpen', id: r.id });
  });
  return out;
}
h3Todos = (function (orig) {
  return function (a) {
    let T = orig(a);
    try {
      if (!f10Home()) return T;
      T = [...longWaits(), ...T];
      const C = alCfg(), t = todayStr(), auto = [];
      const out = [];
      T.forEach((x) => {
        const k = alKey(x), req = alReq(x); x.req = req; x.ak = k;
        if (C.hide[k] && (C.hide[k] === 'forever' || C.hide[k] >= t) && !req) return;
        if (req && C.snooze[k] && C.snooze[k] > t) return;
        if (req && C.hide[k] === 'done') return;
        if (!req && C.off[x.tag]) return;
        if (!req && AL_AUTO.has(x.tag) && C.offAuto !== false) { auto.push(x); return; } // 기본: 자동 알림은 주 1회 모아서
        out.push(x);
      });
      const fresh = !C.digest || Date.now() - C.digest > 7 * 864e5;
      if (auto.length && fresh) out.push({ tag: '이번 주 모아 보기', ic: 'list-checks', t: `확인할 것 ${auto.length}개`, s: [...new Set(auto.map((x) => x.tag))].slice(0, 3).join(' · '), r: '보기', act: 'v46Digest', ak: 'digest' });
      S.v46auto = auto;
      return out;
    } catch (e) { return T; }
  };
})(h3Todos);
h3TodoRow = (function (orig) { return function (t) { let h = orig(t); if (!t.ak || !f10Home()) return h; h = h.replace('<button class="h3todo"', `<button class="h3todo ${t.req ? 'v46req' : ''}" data-lp="v46AlMenu" data-ak="${esc(t.ak)}" data-tag="${esc(t.tag || '')}"`); if (t.req) h = h.replace('<span class="h3tm"><b>', '<span class="h3tm"><b><span class="v46must">필수</span>'); return h; }; })(h3TodoRow);
function viewAlDlg(D) {
  if (D.type === 'v46AlMenu') {
    const req = AL_REQ.has(D.tag) || D.req;
    return `<div class="dlg" style="max-width:420px"><h2 class="dlg-title">${req ? '<span class="v46must">필수</span> ' : ''}${esc(D.tag || '알림')}</h2>
      ${req ? `<span class="sub small">꼭 할 일이라 지울 수 없어요. 미루거나 끝냈다고 표시해요.</span><div class="v46albtns"><button class="btn" data-act="v46AlSnooze" data-d="1">나중에 · 1일</button><button class="btn" data-act="v46AlSnooze" data-d="3">3일</button><button class="btn" data-act="v46AlSnooze" data-d="7">7일</button><button class="btn ink" data-act="v46AlDone">끝냄</button></div>`
        : `<div class="v46albtns col"><button class="btn" data-act="v46AlHide" data-v="forever">${ic('x', 16)}지우기</button><button class="btn" data-act="v46AlHide" data-v="today">이번만 숨기기</button><button class="btn" data-act="v46AlOff">이 종류 알림 끄기 · ${esc(D.tag || '')}</button></div>`}
      <div class="dlg-btns"><button class="btn" data-act="closeDlg">닫기</button></div></div>`;
  }
  if (D.type === 'v46Digest') {
    const L = S.v46auto || [];
    return `<div class="dlg" style="max-width:480px"><h2 class="dlg-title">이번 주 확인할 것 ${L.length}개</h2><span class="sub small">자동 알림은 일주일에 한 번 모아서 보여요. 일정 화면 [알림 고르기]에서 바꿔요.</span>
      <div class="h3todos">${L.map((x) => h3TodoRow(x)).join('')}</div><div class="dlg-btns"><button class="btn ink" data-act="v46DigestOk">확인했어요 (다음 주에)</button></div></div>`;
  }
  if (D.type === 'v46AlCfg') {
    const C = alCfg(), tags = [['카드 결제', 1], ['백업', 1], ['오래 기다림', 1], ['직접 넣은 일정', 0], ['기념일', 0], ['분류 대기', 0], ['받을 돈', 0], ['줄 돈', 0], ['중복 의심', 0], ['반복 입력', 0], ['적금 만기', 0], ['잔액 안 맞음', 0], ['월말 점검', 0], ['보험', 0]];
    return `<div class="dlg" style="max-width:480px"><h2 class="dlg-title">알림 고르기</h2><span class="sub small">필수 알림은 늘 켜져 있어요. 나머지는 켜고 끌 수 있어요.</span>
      ${tags.map(([t, req]) => `<label class="check v44crow"><input type="checkbox" data-v46="alOn" data-tag="${esc(t)}" ${req || !C.off[t] ? 'checked' : ''} ${req ? 'disabled' : ''}><span>${esc(t)}${req ? ' <span class="v46must">필수</span>' : ''}</span></label>`).join('')}
      <label class="check"><input type="checkbox" data-v46="alAuto" ${C.offAuto !== false ? 'checked' : ''}><span>자동 알림은 일주일에 한 번 모아서 보기</span></label>
      <div class="dlg-btns"><button class="btn ink" data-act="closeDlg">닫기</button></div></div>`;
  }
  return '';
}
// 꾹 누르기 (알림 · 그 밖의 data-lp)
(function hookLP() {
  const root = document.getElementById('app'); if (!root) return; let tm = null, sup = 0;
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest('[data-lp]'); if (!el) return; const sx = e.clientX, sy = e.clientY; clearTimeout(tm);
    tm = setTimeout(() => { sup = Date.now(); const f = ACT[el.dataset.lp]; if (f) f(el); if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) { /* 없어도 됨 */ } }, 550);
    const stop = (ev) => { if (ev.type === 'pointermove' && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 10) return; clearTimeout(tm); root.removeEventListener('pointermove', stop); root.removeEventListener('pointerup', stop); root.removeEventListener('pointercancel', stop); };
    root.addEventListener('pointermove', stop); root.addEventListener('pointerup', stop); root.addEventListener('pointercancel', stop);
  });
  root.addEventListener('click', (e) => { if (sup && Date.now() - sup < 800) { sup = 0; e.stopPropagation(); e.preventDefault(); } }, true);
  root.addEventListener('contextmenu', (e) => { const el = e.target.closest && e.target.closest('[data-lp]'); if (!el) return; e.preventDefault(); const f = ACT[el.dataset.lp]; if (f) f(el); });
})();

/* ═════════ B8. 연결된 기록에 서로 날짜 · 흐름 ═════════ */
function recvFlowLines(r) {
  const L = [`${r.kind === '보험 청구' ? '청구' : r.kind} ${won(r.amount)}`];
  (r.receipts || []).forEach((p) => L.push(`└ ${p.date.slice(5).replace('-', '.')} ${won(p.amt)} ${r.dir === 'pay' ? '갚음' : '받음'}${p.txId && Store.get('tx', p.txId) && Store.get('tx', p.txId).bankId ? `(${bankName(Store.get('tx', p.txId).bankId)})` : p.how === 'cash' ? '(현금)' : ''}`));
  if (r.close) L.push(`└ ${String(r.close.date || '').slice(5).replace('-', '.')} ${won(r.close.amt || 0)} ${r.close.how === 'myExp' ? `${r.kind === '보험 청구' ? '본인부담' : '내 지출'} → ${(accOf(r.close.accId) || {}).name || ''}` : '정리'}`);
  else if (recvOpen(r)) L.push(`└ 기다리는 중 · ${r.kind === '보험 청구' ? '청구' : ''} 후 ${Math.max(0, Math.round((parseYmd(todayStr()) - parseYmd(r.claimDate || r.date)) / 864e5))}일째`);
  return L;
}
const recvOfTx = (x) => { const ids = [x.recvId, ...String(x.recvPay || '').split(','), x.recvClose].filter(Boolean); return ids.map((id) => Store.get('recv', id)).filter(Boolean); };
const origTxOf = (r) => (r && r.txId ? Store.get('tx', r.txId) : null);
txRow = (function (orig) {
  return function (x, opt) {
    let h = orig(x, opt); if (!f10Home() || !x) return h;
    if (x.recvClose || (x.source === '장부에만' && /차액/.test(x.merchant || ''))) h = h.replace('<span class="tag inner">장부에만</span>', '<span class="tag inner">차액 정리</span>');
    if (x.recordOnly) h = h.replace('<span class="tag inner">장부에만</span>', '<span class="tag inner">기록만</span>');
    if (x.famPaid) h = h.replace('<span class="tag inner">장부에만</span>', `<span class="tag inner">${esc(famName(x.famPaid))} 냄</span>`);
    const rs = recvOfTx(x); if (!rs.length) return h;
    let extra = '';
    rs.slice(0, 2).forEach((r) => {
      const o = origTxOf(r);
      if (o && o.id === x.id) extra += `<button class="v46flow" data-act="v8RvOpen" data-id="${r.id}">${recvFlowLines(r).map(esc).join('<br>')}</button>`;
      else if (o) extra += `<button class="v46flow" data-act="openTx" data-id="${o.id}">원래 지출 ${o.date.slice(5).replace('-', '.')} ${esc(txTitle(o))} ${won(o.amount)}</button>`;
      else extra += `<button class="v46flow" data-act="v8RvOpen" data-id="${r.id}">${esc(r.who)} · ${esc(r.what || r.kind)} ${won(r.amount)} (${r.date.slice(5).replace('-', '.')})</button>`;
    });
    return h.replace(/<\/div>\s*$/, `${extra}</div>`).replace('<div class="lrow', '<div class="lrow v46haslink');
  };
})(txRow);

/* ═════════ B9 · B12. 통장 화면: [전체] · 통장마다 잔액 · 맞추기 · 중복 점검 · 파일 · 「여기까지 맞음」 선 ═════════ */
const chkOf = (b) => (b && b.checks) || [];
const lastChk = (b) => chkOf(b).slice().sort((p, q) => (p.date < q.date ? 1 : -1))[0] || null;
function chkChanged(b, c) { // 맞춘 뒤 바뀐 기록 (그 줄보다 앞 날짜인데 맞춘 뒤 고친 것) · 또는 그때 잔액과 지금 그 줄 잔액이 다름
  const row = bankLedger(b.id).find((r) => r.x && r.x.id === c.txId);
  if (!row) return true;
  if (row.bal !== c.bal) return true;
  return liveTx().some((x) => touches(x, b.id) && x.date <= c.date && (x.updatedAt || 0) > c.at) || Store.all('tx').some((x) => x.deleted && touches(x, b.id) && x.date <= c.date && (x.deletedAt || x.updatedAt || 0) > c.at);
}
const chkLine = (b, c) => { const bad = chkChanged(b, c); return `<button class="v46chk ${bad ? 'bad' : ''}" id="chk-${c.txId}" data-act="v46ChkOpen" data-b="${b.id}" data-t="${c.txId}"><span class="v46ct">✓ ${c.date.slice(5).replace('-', '.')} 맞춤${c.real != null && c.real !== '' ? (+c.real === c.bal ? ' · 은행 같음' : ` · 차이 ${won(c.bal - c.real)}`) : ''}</span>${bad ? '<span class="v46cw">맞춘 뒤 바뀐 기록이 있어요</span>' : ''}</button>`; };
bankTable = (function (orig) {
  return function (L, id) {
    let h = orig(L, id); const b = bankOf(id); if (!b || !f10Home()) return h;
    chkOf(b).forEach((c) => { h = h.replace(new RegExp(`(<div class="(?:bk2|bkrow)[^"]*" data-act="openTx" data-id="${c.txId}"[\\s\\S]*?</div>)(?=\\s*<div class="(?:bk2|bkrow)|\\s*<button class="(?:archbar|morerows)"|\\s*$)`), `$1${chkLine(b, c)}`); });
    return h;
  };
})(bankTable);
bankHeadCard = (function (orig) {
  return function (b) {
    let h = orig(b); if (!f10Home()) return h;
    const lc = lastChk(b);
    h = h.replace('<div class="chips" style="width:100%">', `<div class="v46lastchk">${lc ? `<button class="linkbtn" data-act="v46ChkGo" data-t="${lc.txId}">마지막으로 맞춘 날: ${lc.date.slice(5).replace('-', '.')}${chkChanged(b, lc) ? ' · <b class="v46cwt">맞춘 뒤 바뀐 기록</b>' : ''}</button>` : '<span class="sub small">아직 「여기까지 맞음」 선이 없어요 · 내역 줄을 꾹 눌러 정해요</span>'}</div><div class="chips" style="width:100%">`);
    h = h.replace(/(<button class="btn" data-act="dlgRecon"[^>]*>잔액 맞추기<\/button>)/, `$1<button class="btn" data-act="v46DupBank" data-id="${b.id}">이 통장 중복 점검</button><button class="btn" data-act="v46FileBank" data-id="${b.id}">${ic('file-up', 16)}파일 올리기</button>`);
    return h;
  };
})(bankHeadCard);
viewBank = (function (orig) {
  return function (L) {
    if (!f10Home()) return orig(L);
    const list = banksOpen('home'); if (!list.length) return orig(L);
    if (!S.v46bankAll) return orig(L).replace('<div class="chips">', `<div class="chips"><button class="chip" data-act="v46BankAll" data-v="1">모든 통장</button>`).replace(/<div class="chips"><button class="chip" data-act="v46BankAll" data-v="1">전체<\/button>/, (m) => m) + '';
    // 전체: 모든 통장 모아 보기 (선 없음 · 맨 위에 맞춘 날 요약)
    const rows = list.flatMap((b) => bankLedger(b.id).filter((r) => !r.open).map((r) => ({ ...r, b }))).sort((p, q) => (p.x.date < q.x.date ? 1 : p.x.date > q.x.date ? -1 : (q.x.createdAt || 0) - (p.x.createdAt || 0)));
    const tot = list.reduce((s, b) => s + bankBalance(b.id), 0);
    const sum = list.map((b) => { const c = lastChk(b); return `<button class="linkbtn" data-act="v46ChkGoBank" data-b="${b.id}" data-t="${c ? c.txId : ''}">${esc(b.name)} ${c ? c.date.slice(5).replace('-', '.') : '아직'}</button>`; }).join(' · ');
    const one = (r) => `<div class="bk2" data-act="openTx" data-id="${r.x.id}" role="button" tabindex="0"><div class="bk2a"><span class="bd">${r.x.date.slice(5).replace('-', '.')}</span><span class="v46bn">${esc(r.b.name)}</span><span class="bm">${esc(txTitle(r.x))}</span><span class="amt ${clsOf(r.d)}">${moneyTxt(r.d)}</span></div><div class="bk2c"><span class="bk2b">${esc(r.b.name)} 잔액 ${r.bal < 0 ? '−' : ''}${won(r.bal)}원</span></div></div>`;
    return `<div class="stack" style="gap:14px"><div class="chips"><button class="chip on" data-act="v46BankAll" data-v="">모든 통장</button>${list.map((x) => `<button class="chip" data-act="pickBank" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>
      <section class="card card-pad"><span class="sub small">모든 통장 잔액</span><b class="v46big">${tot < 0 ? '−' : ''}${won(tot)}원</b><span class="sub small">맞춘 날: ${sum}</span></section>
      <section class="card" style="overflow:hidden"><div class="secrow" style="padding:8px 16px"><span class="sub small">${rows.length}줄 · 최신이 위</span></div>${rows.slice(0, 400).map(one).join('') || '<div class="empty">내역이 없어요.</div>'}</section></div>`;
  };
})(viewBank);
// 꾹 누르기(줄 열기) 창에 「여기까지 잔액 맞음」
viewRmDlg = (function (orig) {
  return function (D) {
    let h = orig(D); if (D.type !== 'rmMenu' || !f10Home()) return h;
    const x = Store.get('tx', D.id); if (!x) return h;
    const bid = S.screen === '통장' && !S.v46bankAll ? S.bankId : null, b = bid && touches(x, bid) ? bankOf(bid) : null;
    let add = '';
    if (b) { const row = bankLedger(b.id).find((r) => r.x && r.x.id === x.id); add = `<section class="v46chkbox"><b>여기까지 잔액 맞음</b><span class="sub small">이 줄까지 앱 잔액 ${won(row ? row.bal : 0)}원 · 은행 앱 잔액을 적으면 같은지 봐요 (선택)</span><input class="input" inputmode="numeric" data-v46="real" placeholder="은행 잔액 (선택)" value="${esc(D.real || '')}"><button class="btn ink" data-act="v46ChkSet" data-b="${b.id}" data-t="${x.id}">✓ 여기까지 맞음</button></section>`; }
    const rs = recvOfTx(x); if (rs.length) add += `<div class="v46flowbox">${rs.map((r) => `<button class="v46flow" data-act="v8RvOpen" data-id="${r.id}">${recvFlowLines(r).map(esc).join('<br>')}</button>`).join('')}</div>`;
    return add ? h.replace('<div class="dlg-btns">', add + '<div class="dlg-btns">') : h;
  };
})(viewRmDlg);
function viewChkDlg(D) {
  const b = bankOf(D.b), c = chkOf(b).find((v) => v.txId === D.t); if (!b || !c) return '';
  const rows = bankLedger(b.id).filter((r) => r.x).slice(-40).reverse();
  return `<div class="dlg" style="max-width:480px"><h2 class="dlg-title">✓ ${c.date.slice(5).replace('-', '.')} 맞춤 · ${esc(b.name)}</h2>
    <div class="drow"><span class="sub">그때 앱 잔액</span><b>${won(c.bal)}원</b></div>${c.real != null && c.real !== '' ? `<div class="drow"><span class="sub">은행 잔액</span><b>${won(+c.real)}원 ${+c.real === c.bal ? '✓ 같음' : `· 차이 ${won(c.bal - c.real)}원`}</b></div>` : ''}
    ${chkChanged(b, c) ? '<div class="v45warn">맞춘 뒤 바뀐 기록이 있어요. 다시 확인해 주세요.</div>' : ''}
    <label class="field"><span class="label">옮기기 (이 줄까지로)</span><select class="input" data-v46="mv">${rows.map((r) => `<option value="${r.x.id}" ${r.x.id === c.txId ? 'selected' : ''}>${r.x.date.slice(5).replace('-', '.')} ${esc(txTitle(r.x)).slice(0, 14)} · 잔액 ${won(r.bal)}</option>`).join('')}</select></label>
    <span class="sub small">맞춘 기록: ${chkOf(b).map((v) => v.date.slice(5).replace('-', '.')).join(' · ')}</span>
    <div class="dlg-btns"><button class="btn" data-act="v46ChkDel" data-b="${b.id}" data-t="${c.txId}">지우기</button><button class="btn" data-act="closeDlg">닫기</button><button class="btn ink" data-act="v46ChkMove" data-b="${b.id}" data-t="${c.txId}">옮기기</button></div></div>`;
}
async function chkPut(bid, list, msg) { const b = bankOf(bid), before = { ...b }; await Store.put('banks', { ...b, checks: list }); S.dialog = null; render(); toast(msg, { items: [{ col: 'banks', id: b.id, before }] }); }

/* ═════════ B10. 카드 명세서: [파일 올리기] · [이 카드 중복 점검] · [결제일 · 이용 기간 · 종류 고치기] · 「명세서와 맞춤」 ═════════ */
viewCardStmt = (function (orig) {
  return function (L) {
    let h = orig(L); if (!f10Home()) return h; const c = payOf(S.cardSel); if (!c) return h;
    const ym = typeof cardYM === 'function' ? cardYM() : todayStr().slice(0, 7), ok = (c.stmtOk || {})[ym];
    const bar = `<div class="chips v46cardbar"><button class="btn" data-act="v46FileCard" data-id="${c.id}">${ic('file-up', 16)}파일 올리기</button><button class="btn" data-act="v46DupCard" data-id="${c.id}">이 카드 중복 점검</button><button class="btn" data-act="editCard" data-id="${c.id}">결제일 · 이용 기간 · 종류 고치기</button><button class="btn ${ok ? '' : 'ink'}" data-act="v46StmtOk" data-id="${c.id}" data-ym="${ym}">${ok ? `✓ ${ok.slice(5).replace('-', '.')} 명세서와 맞춤 · 지우기` : '명세서와 맞춤'}</button></div>`;
    return h.replace('<div class="stack', `${bar}<div class="stack`).replace(/^/, '') ;
  };
})(viewCardStmt);

/* ═════════ B11. 설정 정리: 처음 정하는 것만 · 옮긴 것은 한 달 바로가기 ═════════ */
const MOVED = { v44GoClean: ['계정별', '계정별 [⋯] → 계정 정리'], v42HoliOpen: ['달력', '달력 [⋯] → 공휴일'], goRules: ['목록', '목록 [⋯] → 자동 분류 규칙'], goDict: ['목록', '목록 [⋯] → 분류 사전'], goTpl: ['통장', '통장 → 파일 올리기'], goBankAdmin: ['통장', '통장 화면'], goCards: ['카드 대금', '카드 화면'], goInst: ['카드 대금', '카드 화면 → 할부'], goDup: ['통장', '통장 · 카드 → 중복 점검'], goRepeats: ['전체 메뉴', '전체 메뉴 → 반복 입력'], goPlan: ['전체 메뉴', '전체 메뉴 → 고정 계획표'], goSavings: ['전체 메뉴', '전체 메뉴 → 적금'], v43GoMerge: ['가족별', '가족별 → 같은 사람 합치기'], v41InsOpen: ['보험', '보험 → 보험사 목록'], goNotes: ['일정·기념일', '일정 화면'], goRem: ['전체 메뉴', '전체 메뉴 → 기억할 것'] };
viewSettings = (function (orig) {
  return function () {
    let h = orig(); if (!f10Home()) return h;
    const until = f10St().v46movedUntil || 0, show = Date.now() < until;
    Object.entries(MOVED).forEach(([act, [to, where]]) => {
      h = h.replace(new RegExp(`<button class="row" data-act="${act}"[^>]*>[\\s\\S]*?<\\/button>`, 'g'), (m) => (show ? m.replace(/<span class="v">[\s\S]*?<\/span>/, `<span class="v v46mv">${esc(where)}(으)로 옮겼어요 →</span>`).replace(`data-act="${act}"`, `data-act="v46GoMoved" data-to="${esc(to)}" data-then="${act}"`) : ''));
    });
    return h;
  };
})(viewSettings);
// 옮긴 곳: 계정별 [⋯] · 달력 [⋯] · 목록 [⋯] · 일정 [⋯]
const SCREEN_MENU = {
  계정별: [['v44GoClean', '계정 정리 · 큰 분류'], ['goAcctEdit', '계정과목 편집']],
  달력: [['v42HoliOpen', '공휴일 (추가 · 고치기)'], ['noteNew', '일정 넣기']],
  목록: [['v46GoUnc', '분류 대기'], ['goRules', '자동 분류 규칙'], ['goDict', '분류 사전 · 온라인몰']],
  '일정·기념일': [['v46AlCfgOpen', '알림 고르기'], ['noteNew', '일정 넣기']],
  통장: [['goBankAdmin', '통장 관리 (추가 · 순서 · 해지)'], ['goTpl', '기억한 파일 모양']],
  '카드 대금': [['goCards', '카드 편집'], ['goInst', '할부 모아보기'], ['v46DupCard', '중복 점검']]
};
const screenMenuBtn = () => (SCREEN_MENU[S.screen] && f10Home() ? `<button class="btn v46scrmenu" data-act="v46ScrMenu" aria-label="이 화면 더 보기">${ic('ellipsis', 18)}<span>더 보기</span></button>` : '');
screenBody = (function (orig) { return function (L) { const h = orig(L); return SCREEN_MENU[S.screen] && f10Home() && L !== 'phone' ? `<div class="v46scrbar">${screenMenuBtn()}</div>${h}` : h; }; })(screenBody);
// 휴대폰: 머리줄 [⋯] 안에 이 화면 메뉴
viewV42More = (function (orig) { return function () { const h = orig(); const L = f10Home() ? SCREEN_MENU[S.screen] || [] : []; return L.length ? h.replace(/<\/div>\s*$/, `<div class="v46mhead">이 화면</div>${L.map(([a, t]) => `<button class="v42mi" data-act="v46MenuGo" data-a="${a}"><span class="v42mic">·</span><span>${esc(t)}</span></button>`).join('')}</div>`) : h; }; })(viewV42More);

/* ═════════ B13. 저장 직전 잔액 미리 보기 ═════════ */
function balPreview(f) {
  if (!f || f.kind === 'tr' && !(f.fromId || f.toId)) return '';
  if (f.payId === INNER_PAY) return `<div class="v46bal">${ic('landmark', 16)}<span>통장 잔액 그대로 (${f.recOnly ? '기록만' : '장부에만'})</span></div>`;
  const p = payOf(f.payId);
  if (f.kind === 'tr') { const a = bankOf(f.fromId), b = bankOf(f.toId); return [a && `${esc(a.name)} ${won(bankBalance(a.id))} → ${won(bankBalance(a.id) - f.amount)}`, b && `${esc(b.name)} ${won(bankBalance(b.id))} → ${won(bankBalance(b.id) + f.amount)}`].filter(Boolean).map((t) => `<div class="v46bal">${ic('landmark', 16)}<span>${t}</span></div>`).join(''); }
  if (p && p.kind === 'card' && p.cardType !== 'check') return `<div class="v46bal">${ic('credit-card', 16)}<span>통장 잔액 그대로 · 카드 결제일에 나가요</span></div>`;
  const bid = p && p.kind === 'card' ? p.bankId : f.bankId; const b = bid && bankOf(bid);
  if (!b) return p && p.kind === 'cash' ? `<div class="v46bal">${ic('banknote', 16)}<span>현금 · 통장 잔액 그대로</span></div>` : '';
  const now = bankBalance(b.id), d = f.kind === 'in' ? f.amount : -f.amount;
  return `<div class="v46bal">${ic('landmark', 16)}<span>${esc(b.name)} <b>${won(now)}</b> → <b>${won(now + d)}</b></span></div>`;
}
FL_STEP.conf = (function (orig) { return function (F, f) { const o = orig(F, f); if (f10Home() && F.k !== 'give' && !(F.k === 'ins' && F.ik === 'claim') && f.amount) o.body = o.body.replace('<div class="fl-sum">', `${balPreview(f)}<div class="fl-sum">`); return o; }; })(FL_STEP.conf);

/* ═════════ B15. 카드별 사용 = 그 카드의 이용 기간 · 실적 목표 ═════════ */
function curUseRange(c, date) { // 오늘이 든 이용 기간
  date = date || todayStr(); const S0 = c.cycleStart || 1, d = +date.slice(8), ym = date.slice(0, 7), sYM = d >= S0 ? ym : ymAdd(ym, -1);
  const from = `${sYM}-${pad2(S0)}`, endYM = S0 === 1 ? sYM : ymAdd(sYM, 1), endDay = S0 === 1 ? new Date(+sYM.slice(0, 4), +sYM.slice(5), 0).getDate() : S0 - 1;
  return [from, `${endYM}-${pad2(endDay)}`];
}
const cardUseRange = (c, [a, b]) => liveTx().filter((x) => x.kind === 'out' && x.payMethodId === c.id && x.date >= a && x.date <= b && !x.recordOnly && !x.perfEx).reduce((s, x) => s + x.amount, 0);
function perfBar(c) {
  const R = curUseRange(c), use = cardUseRange(c, R), goal = +c.perfGoal || 0, pct = goal ? Math.min(100, Math.round((use / goal) * 100)) : 0, man = (n) => (n >= 10000 ? `${Math.round(n / 1000) / 10}만` : won(n));
  return `<div class="v46perf"><span class="sub small">${R[0].slice(5).replace('-', '.')} ~ ${R[1].slice(5).replace('-', '.')}</span><b>${won(use)}원</b>${goal ? `<span class="gbar"><i style="width:${pct}%"></i></span><span class="sub small">${use >= goal ? '목표 달성 ✓' : `${man(use)} / ${man(goal)} · 남은 ${man(goal - use)}`}</span>` : ''}</div>`;
}
viewHome3 = (function (orig) {
  return function (L, a) {
    let h = orig(L, a); if (!f10Home()) return h;
    return h.replace(/(<section class="h3card v41hb"><div class="h3ch"><b>카드별 사용<\/b><span class="sub small">)이번 달(<\/span><\/div>)[\s\S]*?(<\/section>)/, (m, p1, p2, p3) => `${p1}카드마다 이용 기간${p2}${cardsOpen().filter((c) => cardUseRange(c, curUseRange(c)) || c.perfGoal).map((c) => `<button class="v46crd" data-act="v9CardOpen" data-id="${c.id}"><span>${esc(c.name)}</span>${perfBar(c)}</button>`).join('') || '<span class="sub small">이번 이용 기간 사용이 없어요.</span>'}${p3}`);
  };
})(viewHome3);
viewCards9 = (function (orig) {
  return function (L) {
    let h = orig(L); if (!f10Home()) return h;
    cardsOpen().forEach((c) => { h = h.replace(new RegExp(`(<button class="v9cbtn" data-act="v9CardOpen" data-id="${c.id}">[\\s\\S]*?)(</button>)`), `$1${perfBar(c)}$2`); });
    return h;
  };
})(viewCards9);
cardDraftFrom = (function (orig) { return function (c) { const d = orig(c); d.perfGoal = c.perfGoal || ''; return d; }; })(cardDraftFrom);

/* ───────── 이 통장 · 이 카드만 중복 점검 ───────── */
dupFind = (function (orig) { return function (m) { const L = orig(m), D = S.dupScope; if (!D || S.screen !== '중복 점검') return L; const ok = (x) => (D.bank ? touches(x, D.bank) : x.payMethodId === D.card || x.cardId === D.card); return L.filter((d) => ok(d.a) || ok(d.b)); }; })(dupFind);
screenBody = (function (orig) { return function (L) { const h = orig(L); if (S.screen !== '중복 점검' || !S.dupScope) return h; const D = S.dupScope; return `<div class="v45range">${ic('search', 16)}<span><b>${esc(D.bank ? bankName(D.bank) : (payOf(D.card) || {}).name || '')}</b>만 점검 중</span><button class="linkbtn" data-act="v46DupAll">모두 보기</button></div>${h}`; }; })(screenBody);
// 카드 고치기: 실적 목표액 칸
f10AfterRender = (function (orig) {
  return function () {
    orig();
    try {
      const D = S.dialog; if (!D || D.type !== 'card' || D.step !== 'form' || !f10Home()) return;
      const box = $app.querySelector('.dlg'); if (!box || box.querySelector('[data-v46="perf"]')) return;
      const btns = box.querySelector('.dlg-btns'); if (!btns) return;
      btns.insertAdjacentHTML('beforebegin', `<label class="field"><span class="label">실적 목표액 (선택 · 한 이용 기간)</span><input class="input" inputmode="numeric" data-v46="perf" value="${D.d.perfGoal ? won(D.d.perfGoal) : ''}" placeholder="예: 300,000"></label>`);
    } catch (e) { /* 그대로 */ }
  };
})(f10AfterRender);

/* ───────── 업데이트 뒤 처음 ───────── */
async function v46Upgrade() { if (!Store.current() || !f10Home() || f10St().v46up) return; await f10Save({ v46up: Date.now(), v46movedUntil: Date.now() + 31 * 864e5 }); }
v42Upgrade = (function (orig) { return async function () { try { await orig(); } finally { try { await v46Upgrade(); } catch (e) { /* 그대로 */ } } }; })(v42Upgrade);

/* ───────── 누르기 · 칸 · 창 ───────── */
const V46_ACT = {
  ...V46A_ACT, ...V46A2_ACT,
  v46Cal: (el) => { const d = S.dialog && S.dialog.d; if (!d) return; if (el.dataset.v === 'lunar') { const l = solarToLunar(d.date || todayStr()) || { m: 1, d: 1, leap: false }; d.lunar = { m: l.m, d: l.d, leap: l.leap }; d.yearly = true; d.rep = { t: 'year' }; } else d.lunar = null; render(); },
  v46AlMenu: (el) => { S.dialog = { type: 'v46AlMenu', ak: el.dataset.ak, tag: el.dataset.tag, req: el.classList.contains('v46req') }; render(); },
  v46AlHide: async (el) => { const D = S.dialog, C = alCfg(); await alSave({ hide: { ...C.hide, [D.ak]: el.dataset.v === 'forever' ? 'forever' : addDays(todayStr(), 1) } }); S.dialog = null; render(); toast(el.dataset.v === 'forever' ? '이 알림을 지웠어요' : '오늘만 숨겼어요'); },
  v46AlOff: async () => { const D = S.dialog, C = alCfg(); await alSave({ off: { ...C.off, [D.tag]: true } }); S.dialog = null; render(); toast(`「${D.tag}」 알림을 껐어요 · 일정 화면 [더 보기 → 알림 고르기]에서 다시 켜요`); },
  v46AlSnooze: async (el) => { const D = S.dialog, C = alCfg(); await alSave({ snooze: { ...C.snooze, [D.ak]: addDays(todayStr(), +el.dataset.d) } }); S.dialog = null; render(); toast(`${el.dataset.d}일 뒤에 다시 알려요`); },
  v46AlDone: async () => { const D = S.dialog, C = alCfg(); await alSave({ hide: { ...C.hide, [D.ak]: 'done' } }); S.dialog = null; render(); toast('끝냄으로 표시했어요'); },
  v46Digest: () => { S.dialog = { type: 'v46Digest' }; render(); },
  v46DigestOk: async () => { await alSave({ digest: Date.now() }); S.dialog = null; render(); },
  v46AlCfgOpen: () => { S.dialog = { type: 'v46AlCfg' }; render(); },
  v46BankAll: (el) => { S.v46bankAll = !!el.dataset.v; render(); },
  pickBank: (el) => { S.v46bankAll = false; S.bankId = el.dataset.id; render(); },
  v46ChkSet: async (el) => { const b = bankOf(el.dataset.b), x = Store.get('tx', el.dataset.t), row = bankLedger(b.id).find((r) => r.x && r.x.id === x.id), real = S.dialog && S.dialog.real ? toInt(S.dialog.real) : ''; const L = chkOf(b).filter((c) => c.txId !== x.id); L.push({ txId: x.id, date: x.date, bal: row ? row.bal : 0, real: real === '' ? null : real, at: Date.now() }); await chkPut(b.id, L, real !== '' && real !== (row || {}).bal ? `여기까지 맞춤 · 은행과 차이 ${won((row || {}).bal - real)}원` : '여기까지 잔액 맞음 ✓'); },
  v46ChkOpen: (el) => { S.dialog = { type: 'v46Chk', b: el.dataset.b, t: el.dataset.t }; render(); },
  v46ChkDel: async (el) => { const b = bankOf(el.dataset.b); await chkPut(b.id, chkOf(b).filter((c) => c.txId !== el.dataset.t), '맞춘 선을 지웠어요'); },
  v46ChkMove: async (el) => { const b = bankOf(el.dataset.b), to = S.dialog.mv || el.dataset.t, x = Store.get('tx', to), row = bankLedger(b.id).find((r) => r.x && r.x.id === to); const L = chkOf(b).filter((c) => c.txId !== el.dataset.t && c.txId !== to); L.push({ txId: to, date: x.date, bal: row ? row.bal : 0, real: null, at: Date.now() }); await chkPut(b.id, L, '맞춘 선을 옮겼어요'); },
  v46ChkGo: (el) => { const e = document.getElementById('chk-' + el.dataset.t); if (e) e.scrollIntoView({ block: 'center' }); },
  v46ChkGoBank: (el) => { S.v46bankAll = false; S.bankId = el.dataset.b; render(); setTimeout(() => { const e = document.getElementById('chk-' + el.dataset.t); if (e) e.scrollIntoView({ block: 'center' }); }, 50); },
  v46DupBank: (el) => { S.dupScope = { bank: el.dataset.id }; S.dupChk = {}; go('중복 점검'); },
  v46DupCard: (el) => { S.dupScope = { card: el.dataset.id || S.cardSel || '' }; S.dupChk = {}; go('중복 점검'); },
  v46DupAll: () => { S.dupScope = null; render(); },
  goDup: () => { S.dupScope = null; S.dupChk = {}; go('중복 점검'); if (typeof dupStamp === 'function') dupStamp(); },
  v46FileBank: (el) => { S.imp = { step: 'drop', v46bank: el.dataset.id }; go('파일 올리기'); },
  v46FileCard: (el) => { S.imp = { step: 'drop', v46card: el.dataset.id }; go('파일 올리기'); },
  v46StmtOk: async (el) => { const c = payOf(el.dataset.id), before = { ...c }, m = { ...(c.stmtOk || {}) }; if (m[el.dataset.ym]) delete m[el.dataset.ym]; else m[el.dataset.ym] = todayStr(); await Store.put('payMethods', { ...c, stmtOk: m }); render(); toast(m[el.dataset.ym] ? '명세서와 맞춤 ✓' : '맞춤 표시를 지웠어요', { items: [{ col: 'payMethods', id: c.id, before }] }); },
  v46GoMoved: (el) => { go(el.dataset.to); },
  v46GoUnc: () => ACT.goUnc(),
  v46ScrMenu: () => { S.dialog = { type: 'v46Menu' }; render(); },
  v46MenuGo: (el) => { S.dialog = null; render(); const f = ACT[el.dataset.a]; if (f) f(el); },
  cardSave: async () => { const D = S.dialog, id = D && D.id, pg = D && D.d ? toInt(D.d.perfGoal || '') : 0; await CARD_ACT.cardSave(); if (id && f10Home()) { const c = payOf(id); if (c && (c.perfGoal || 0) !== pg) await Store.put('payMethods', { ...c, perfGoal: pg || 0 }); render(); } }
};
function viewV46Dlg(D) {
  if (D.type === 'v46Note') return viewNoteDlg(D);
  if (D.type === 'v46Chk') return viewChkDlg(D);
  if (D.type === 'v46Menu') { const L = SCREEN_MENU[S.screen] || []; return `<div class="dlg v42menu" role="menu" aria-label="이 화면 더 보기">${L.map(([a, t]) => `<button class="v42mi" data-act="v46MenuGo" data-a="${a}"><span>${esc(t)}</span></button>`).join('')}</div>`; }
  return viewAlDlg(D);
}
function onV46Input(el) {
  const k = el.dataset && el.dataset.v46; if (!k) return false;
  const D = S.dialog;
  if (k === 'nb') { if (!el.value) return true; (async () => { const items = await rvNoBankFix(el.dataset.r, el.dataset.p, el.value); render(); if (items) toast(el.value === 'cash' ? '현금으로 받았다고 적었어요' : `${bankName(el.value)}에 넣었어요 · 수입 아님`, { items }); })(); return true; }
  if (k === 'lm' && D && D.d && D.d.lunar) { D.d.lunar.m = +el.value; render(); return true; }
  if (k === 'ld' && D && D.d && D.d.lunar) { D.d.lunar.d = +el.value; render(); return true; }
  if (k === 'll' && D && D.d && D.d.lunar) { D.d.lunar.leap = el.checked; render(); return true; }
  if (k === 'alOn') { (async () => { const C = alCfg(); await alSave({ off: { ...C.off, [el.dataset.tag]: !el.checked } }); })(); return true; }
  if (k === 'alAuto') { (async () => { await alSave({ offAuto: el.checked }); })(); return true; }
  if (k === 'real' && D) { D.real = el.value; return true; }
  if (k === 'mv' && D) { D.mv = el.value; return true; }
  if (k === 'perf' && D && D.d) { D.d.perfGoal = toInt(el.value); return true; }
  return false;
}

/* ═════════ 추가 요청 (1128 추가): 계산 방식 · 고치기 연동 · 의료비 정리 ═════════
   새 계산 방식 (장부마다 · 예전 기록이 있으면 바뀌는 숫자를 보여 주고 확인 뒤 켬):
   - 대신 냄 · 빌려줌: 나갈 때 통장 잔액 줄고 지출(「정산 전」). 돌려받으면 잔액 늘고, 받은 만큼 원래 지출에서 뺌.
   - 보험(실손): 병원비는 지출. 보험금을 받으면 받은 만큼 빼서 본인부담만 남음.
   - 빌림 ① 남이 대신 내 줌(가족이 냄 등): 통장 그대로 · 기록만. 갚을 때 그날 · 그 통장(현금)으로 지출.
   - 빌림 ② 직접 빌려 통장에 들어옴: 잔액은 늘고 수입 아님. 갚을 때 잔액은 줄고 지출도 아님.
   - 통장 · 현금으로 실제 오간 돈은 「기록만」이어도 통장 잔액에 반영. */
const v46On = () => { try { if (typeof S !== 'undefined' && S.v46force != null) return S.v46force; return typeof f10Home === 'function' && f10Home() && !!f10St().v46calc; } catch (e) { return false; } };
const isProxy = (r) => !!r && (r.kind === '가족이 냄' || !!r.proxy);
function v46MyAmt(x) {
  if (x.kind === 'in') return x.recvPay ? 0 : x.amount;
  if (x.kind !== 'out') return x.amount;
  const r = x.recvId ? Store.get('recv', x.recvId) : null;
  if (!r || r.deleted) return x.amount;
  if ((r.dir || 'get') === 'pay') return isProxy(r) ? x.amount : 0; // 빌림 ②를 갚은 돈은 지출 아님 · 대신 내 준 것을 갚으면 지출
  const got = Math.min(recvGot(r), r.amount || 0);
  return Math.max(0, x.amount - got); // 정산 전에는 지출 · 받은 만큼 빼요
}
bankDelta = (function (orig) { return function (x, id) { if (v46On() && isMoney(x) && x.recordOnly && x.bankId === id) return x.kind === 'in' ? x.amount : -x.amount; return orig(x, id); }; })(bankDelta);
// 「정산 전」 꼬리표
txRow = (function (orig) { return function (x, opt) { let h = orig(x, opt); if (!v46On() || !x || x.kind !== 'out' || !x.recvId) return h; const r = Store.get('recv', x.recvId); if (!r || (r.dir || 'get') !== 'get') return h; const tag = recvOpen(r) ? `<span class="tag v46pre">정산 전</span>` : recvGot(r) ? `<span class="tag">정산 끝 · 내 몫 ${won(myAmt(x))}</span>` : ''; return h.replace(/(<span class="lt">[^<]*)/, `$1 ${tag}`); }; })(txRow);

/* 넣기: 대신 냄 · 빌려줌은 「어디서 나갔나요?」 · 빌림은 「어떻게 빌렸나요?」 */
FL_STEP.gvFrom = (F, f) => ({ q: '어디서 나갔나요?', sub: `${F.who} · ${F.gk} ${won(f.amount)}원 · 정산 전 지출`, body: flGrid(2, [...(feat('banks') ? banksOpen('home') : []).map((b) => flTile('b:' + b.id, b.name, 'landmark', { s: `${won(bankBalance(b.id))}원` })), flTile('cash', '현금', 'banknote'), ...cardsOpen().filter((c) => !(c.name === '카드' && !c.company)).slice(0, 4).map((c) => flTile('c:' + c.id, c.name, 'credit-card')), flTile('rec', '기록만', 'list', { s: '돈은 안 나감' })], '', 'h96') });
FL_STEP.lnHow = (F, f) => ({ q: '어떻게 빌렸나요?', sub: `${F.who} · ${won(f.amount)}원 · 수입 아님`, body: flGrid(2, [...(feat('banks') ? banksOpen('home') : []).map((b) => flTile('b:' + b.id, `${b.name}으로 받음`, 'landmark')), flTile('cash', '현금으로 받음', 'banknote'), flTile('proxy', '대신 내 줌', 'house', { s: '통장 그대로 · 갚을 때 지출' })], '', 'h96') });
flAmtNext = (function (orig) {
  return function () {
    const F = flF(), f = S.f;
    if (F && f && v46On() && F.k === 'give' && !F.linkTx && !F.v46how && f.amount) {
      if (F.gk === '대신 냄' || F.gk === '빌려줌') { flGo('gvFrom'); return; }
      if (F.gk === '빌림') { flGo('lnHow'); return; }
      if (F.gk === '가족이 냄') F.v46how = 'proxy';
    }
    return orig();
  };
})(flAmtNext);
flPickApply = (function (orig) {
  return function (v) {
    const F = flF();
    if (F && (F.t === 'gvFrom' || F.t === 'lnHow')) { F.v46how = v; flToConf(); return; }
    return orig(v);
  };
})(flPickApply);
flSaveRecv = (function (orig) {
  return async function (again) {
    const F = flF(), f = S.f; const how = F && F.v46how, gk = F && F.gk, amt = f && f.amount, date = f ? flDate(f) : todayStr();
    const before = new Set(Store.all('recv').map((r) => r.id));
    await orig(again);
    if (!v46On() || !how) return;
    const r = Store.all('recv').find((x) => !before.has(x.id)); if (!r) return;
    const items = [];
    if (how === 'proxy') { await Store.put('recv', { ...Store.get('recv', r.id), proxy: true }); return; }
    if (how === 'rec') return;
    const pay = (Store.get('recv', r.id).dir || 'get') === 'pay';
    const acc = await flAcc(GIVE_ACC, pay ? 'in' : 'out', 'hand-coins', true);
    const bankId = how.startsWith('b:') ? how.slice(2) : null, card = how.startsWith('c:') ? how.slice(2) : null, cash = typeof payByKind === 'function' ? payByKind('cash') : null;
    const t = await Store.put('tx', { kind: pay ? 'in' : 'out', date, amount: amt, merchant: `${r.who} ${gk}`, memo: `${pay ? '줄 돈' : '정산할 돈'} · ${r.what || gk}`, accountId: acc.id, payMethodId: card || (bankId ? (typeof bankPayId === 'function' ? bankPayId() : null) : cash ? cash.id : null), bankId, status: '확인', source: '직접', deleted: false, ...(pay ? { recvPay: r.id, recvPaySum: amt } : { recvId: r.id, recvAmt: amt }) });
    items.push({ col: 'tx', id: t.id, before: null });
    await Store.put('recv', { ...Store.get('recv', r.id), txId: t.id });
    render(); toast(`${pay ? '줄 돈' : '받을 돈'}에 넣었어요 · ${bankId ? `${bankName(bankId)} ${pay ? '입금' : '출금'}` : card ? `${(payOf(card) || {}).name}` : '현금'}${pay ? ' (수입 아님)' : ' · 정산 전 지출'}`, { items });
  };
})(flSaveRecv);
// 마무리: 원래 지출이 있으면 차액 줄을 따로 만들지 않고 원래 지출에 남김(두 번 안 셈) · 대신 내 준 것을 갚을 때는 지출
flRecvSave = (function (orig) {
  return async function () {
    const f = S.f, F = flF(); if (!F || !v46On()) return orig();
    const rs = flRv(F), pay = flPayDir(F);
    const keepOrig = !pay && (F.short === 'myExp') && rs.length && rs.every((r) => r.txId && Store.get('tx', r.txId) && !Store.get('tx', r.txId).deleted);
    const proxyPay = pay && rs.some(isProxy);
    if (keepOrig) F.short = 'v46keep';
    // 대신 내 준 것을 현금으로 갚음 → 현금 지출 줄
    let cashTx = null;
    if (proxyPay && F.how === 'cash' && f.amount > 0) { const r0 = rs.find(isProxy), o = r0.txId && Store.get('tx', r0.txId), acc = (o && o.accountId) || (Store.all('accounts').find((a) => a.kind === 'out' && a.name === '기타지출' && !a.hidden) || {}).id, cash = payByKind('cash'); cashTx = await Store.put('tx', { kind: 'out', date: todayStr(), amount: Math.min(f.amount, flRvSum(F)), merchant: `${r0.who}에게 돌려줌`, memo: `${r0.what || r0.kind}`, accountId: acc || null, payMethodId: cash ? cash.id : null, bankId: null, status: acc ? '확인' : '미확인', source: '직접', deleted: false, recvId: r0.id }); F.dep = cashTx.id; F.how = 'bank'; }
    await orig();
    if (keepOrig) for (const r0 of rs) { const r = Store.get('recv', r0.id), left = recvLeft(r); if (left > 0) await Store.put('recv', { ...r, close: { date: todayStr(), how: 'myExp', amt: left, accId: (Store.get('tx', r.txId) || {}).accountId || '', onTx: r.txId } }); } // 원래 지출에 남김 (txId를 두지 않아 받음 취소 때 원래 지출이 지워지지 않게)
    // 갚은 돈 통장 줄 계정: 대신 내 준 것이면 원래 지출 계정(지출) · 아니면 주고받을 돈(지출 아님)
    if (proxyPay) for (const r0 of rs.filter(isProxy)) { const r = Store.get('recv', r0.id), o = r.txId && Store.get('tx', r.txId); (r.receipts || []).forEach(async (p) => { const t = p.txId && Store.get('tx', p.txId); if (t && t.kind === 'out' && o && o.accountId && t.accountId !== o.accountId) await Store.put('tx', { ...t, accountId: o.accountId, status: '확인' }); }); }
    render();
  };
})(flRecvSave);
// 지출 → [가족이 냄] → 「나중에 돌려줄까요? 예」: 지금은 기록만 · 돌려줄 때 지출
v8BeforeSave = (function (orig) {
  return async function (f, obj, before) {
    const items = await orig(f, obj, before);
    if (v46On() && f.famPaid && f.famBack && f.kind === 'out') {
      obj.id = obj.id || Store.uid(); obj.recordOnly = true;
      const r = Store.all('recv').filter((v) => v.kind === '가족이 냄' && !v.txId && v.amount === obj.amount).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
      if (r) await Store.put('recv', { ...r, txId: obj.id, proxy: true });
    }
    // 고치기: 종류에 맞는 방향 (가족이 냄 · 빌림 = 줄 돈)
    if (obj.recvId) { const r = Store.get('recv', obj.recvId); if (r) { const dir = rvDirOf(r.kind), fam = familyAll(true).find((p) => p.name === r.who); if ((r.dir || 'get') !== dir || (fam && !r.pid)) await Store.put('recv', { ...r, dir, ...(fam ? { pid: fam.id } : {}), ...(dir === 'pay' ? { proxy: true } : {}) }); } }
    return items;
  };
})(v8BeforeSave);

/* ═════════ 고치기 연동: 고치기 창 위 「이 지출은?」 ═════════ */
f10AfterRender = (function (orig) {
  return function () {
    orig();
    try {
      const f = S.f; if (!f || f.flow || f.step !== 'form' || f.kind !== 'out' || !f10Home()) return;
      const row = $app.querySelector('.v8pillrow'); if (!row || $app.querySelector('.v46ekind')) return;
      const cur = f.recv && f.recv.kind ? f.recv.kind : 'mine';
      const L = [['mine', '내 지출'], ['대신 냄', '대신 냄'], ['빌려줌', '빌려줌'], ['보험 청구', '보험 청구'], ['가족이 냄', '가족이 냄']];
      row.insertAdjacentHTML('beforebegin', `<div class="field v46ekind"><span class="label">이 지출은?</span><div class="seg wrap">${L.map(([k, l]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-act="v46EditKind" data-v="${k}">${l}</button>`).join('')}</div>${cur !== 'mine' ? '<span class="sub small">상대 · 금액을 고르면 정산할 돈에 들어가고 홈에도 보여요</span>' : ''}</div>`);
    } catch (e) { /* 그대로 */ }
  };
})(f10AfterRender);

/* ═════════ 예전 기록 다시 계산: 바뀌는 숫자 표 → 확인 → 적용 ═════════ */
function v46Plan() {
  const ro = [], why = {};
  Store.all('tx').filter((x) => !x.deleted && x.kind === 'out' && x.recvClose && /차액/.test(x.merchant || '')).forEach((x) => { const r = Store.get('recv', x.recvClose); if (r && r.txId && Store.get('tx', r.txId)) { ro.push(x.id); why[x.id] = '차액 줄 → 원래 지출에 남은 몫으로 (두 번 안 셈)'; } });
  Store.all('tx').filter((x) => !x.deleted && x.kind === 'out' && x.famPaid && x.internal && !x.recordOnly).forEach((x) => { const r = Store.all('recv').find((v) => !v.deleted && v.kind === '가족이 냄' && v.who === famName(x.famPaid) && v.amount === x.amount && recvOpen(v)); if (r) { ro.push(x.id); why[x.id] = '가족이 냄(돌려줄 것) → 기록만 · 돌려줄 때 지출'; } });
  const noTx = Store.all('recv').filter((r) => !r.deleted && recvOpen(r) && !r.txId && ['대신 냄', '빌려줌', '빌림'].includes(r.kind));
  // 바로잡기: 보험금은 수입(계정 「보험금」) · 현금으로 받은 보험금은 수입 줄을 만듦 · 「류병원-별도」 같은 계정은 「받으면 총액에서 빼기」
  const insAcc = Store.all('tx').filter((x) => !x.deleted && x.kind === 'in' && recvsOfPay(x).some(isClaim) && (accOf(x.accountId) || {}).name !== '보험금');
  insAcc.forEach((x) => { why[x.id] = '받은 보험금 → 「보험금」 수입'; });
  const insCash = []; Store.all('recv').filter((r) => !r.deleted && isClaim(r)).forEach((r) => (r.receipts || []).forEach((pp) => { if (pp.amt > 0 && !pp.txId && pp.how === 'cash') insCash.push({ r, p: pp }); }));
  const netAccs = Store.all('accounts').filter((a) => a.kind === 'out' && !a.netOff && /류병원.*별도/.test(a.name));
  return { ro, why, noTx, insAcc: insAcc.map((x) => x.id), insCash, netAccs };
}
function v46Numbers(P, sim) { // sim: 새 방식 + 바뀌는 기록을 적용했을 때
  const ym = todayStr().slice(0, 7), y = todayStr().slice(0, 4), set = new Set(sim ? P.ro : []);
  const L = liveTx().map((x) => (set.has(x.id) ? { ...x, recordOnly: true } : x)).filter(counted);
  if (sim) P.insCash.forEach(({ r, p: pp }) => L.push({ id: 'sim' + pp.id, kind: 'in', date: pp.date, amount: pp.amt, recvPay: r.id, accountId: null, deleted: false }));
  S.v46force = sim ? true : !!f10St().v46calc; if (sim) S.v46simNet = new Set(P.netAccs.map((a) => a.id));
  try {
    const m = sumTx(L.filter((x) => x.date.startsWith(ym))), yr = sumTx(L.filter((x) => x.date.startsWith(y)));
    const banks = banksOpen('home').map((b) => { const fr = b.openDate || '0000'; return [b.name, (b.openBalance || 0) + L.filter((x) => touches(x, b.id) && x.date >= fr).reduce((s, x) => s + bankDelta(x, b.id), 0)]; });
    return { m, yr, banks };
  } finally { S.v46force = null; S.v46simNet = null; }
}
function viewCalcMode() {
  const P = v46Plan(), A = v46Numbers(P, false), B = v46Numbers(P, true), st = f10St(), on = !!st.v46calc;
  const row = (n, a, b) => `<div class="v45crow"><span class="n">${esc(n)}</span><span class="c"><span class="sub small">지금</span><b>${won(a)}</b></span><span class="c ${a !== b ? 'bad' : ''}"><span class="sub small">바꾼 뒤</span><b>${won(b)}</b></span></div>`;
  return `<div class="stack" style="max-width:760px">
    <div class="${on ? 'v43tip' : 'v45warn'}">${ic(on ? 'check' : 'circle-alert', 18)}<span>${on ? '새 계산 방식을 쓰고 있어요.' : '계산 방식을 바꾸면 아래 숫자가 이렇게 바뀌어요. 확인한 뒤 [이대로 바꾸기]를 눌러 주세요. 바꾸기 전 모습을 앱 안 「되돌릴 지점」에 저장하고, [되돌리기]로 돌아갈 수 있어요.'}</span></div>
    <section class="card card-pad v44sec"><b>새 계산 방식</b><span class="sub small">· 대신 냄 · 빌려줌: 나갈 때 통장 잔액이 줄고 지출(정산 전), 돌려받으면 받은 만큼 지출에서 빼요.<br>· 보험(실손): 병원비는 지출 그대로, 받은 보험금은 「보험금」 수입 · 통계에 실제 부담 = 의료비 − 보험금.<br>· 「받으면 총액에서 빼기」 계정: 낼 때 지출, 돌려받으면 낸 돈 · 받은 돈 모두 기록만(수입 아님).<br>· 빌림(남이 대신 내 줌): 통장 그대로 · 갚을 때 지출.<br>· 빌림(통장에 들어옴): 잔액만 늘고 수입 아님, 갚을 때도 지출 아님.<br>· 통장 · 현금으로 실제 오간 돈은 「기록만」이어도 잔액에 들어가요.</span></section>
    ${on ? '' : `<section class="card card-pad v45calc">${row(`${+todayStr().slice(5, 7)}월 지출`, A.m.out, B.m.out)}${row(`${+todayStr().slice(5, 7)}월 수입`, A.m.inc, B.m.inc)}${row(`${todayStr().slice(0, 4)}년 지출`, A.yr.out, B.yr.out)}${A.banks.map(([n, v], i) => row(`${n} 잔액`, v, B.banks[i][1])).join('')}</section>
    ${P.ro.length ? `<section class="card card-pad v44sec"><b>바뀌는 기록 ${P.ro.length}건</b>${P.ro.slice(0, 40).map((id) => { const x = Store.get('tx', id); return `<div class="v44crow"><span>${x.date.slice(2).replace(/-/g, '.')} ${esc(txTitle(x))}</span><b>${won(x.amount)}원</b><span class="sub small">${esc(P.why[id])}</span></div>`; }).join('')}</section>` : ''}
    ${P.insAcc.length || P.insCash.length || P.netAccs.length ? `<section class="card card-pad v44sec"><b>보험 · 총액에서 빼기</b>${P.insAcc.map((id) => { const x = Store.get('tx', id); return `<div class="v44crow"><span>${x.date.slice(2).replace(/-/g, '.')} ${esc(txTitle(x))}</span><b>+${won(x.amount)}원</b><span class="sub small">받은 보험금 → 「보험금」 수입</span></div>`; }).join('')}${P.insCash.map(({ r, p: pp }) => `<div class="v44crow"><span>${pp.date.slice(2).replace(/-/g, '.')} ${esc(r.who)} 보험금 (현금)</span><b>+${won(pp.amt)}원</b><span class="sub small">수입 줄을 만들어요</span></div>`).join('')}${P.netAccs.map((a) => `<div class="v44crow"><span>계정 「${esc(a.name)}」</span><span class="sub small">「받으면 총액에서 빼기」를 켜요 · 지출은 받을 돈으로도 보여요</span></div>`).join('')}</section>` : ''}
    ${P.noTx.length ? `<section class="card card-pad v44sec"><b>돈이 오간 통장이 안 적힌 정산할 돈 ${P.noTx.length}건</b><span class="sub small">바꾼 뒤 정산할 돈 화면에서 통장을 고를 수 있어요(지금은 잔액에 없어요).</span>${P.noTx.slice(0, 20).map((r) => `<div class="v44crow"><span>${r.date.slice(2).replace(/-/g, '.')} ${esc(r.who)} · ${esc(r.kind)}</span><b>${won(r.amount)}원</b></div>`).join('')}</section>` : ''}
    <button class="btn ink big" data-act="v46CalcApply">이대로 바꾸기</button>`}</div>`;
}
async function v46CalcApply() {
  const P = v46Plan(); S.busy = true; render();
  try {
    let file = ''; try { file = await autoBackup('계산방식전_'); } catch (e) { file = ''; }
    await bigSnap('계산 방식 바꾸기');
    for (const id of P.ro) { const x = Store.get('tx', id); if (x) await Store.put('tx', { ...x, recordOnly: true, v46was: 'recalc' }); }
    Store.all('recv').filter((r) => !r.deleted && r.kind === '가족이 냄' && !r.proxy).forEach(async (r) => { await Store.put('recv', { ...r, proxy: true }); });
    for (const a of P.netAccs) await Store.put('accounts', { ...a, netOff: true });
    for (const { r, p: pp } of P.insCash) { const cash = payByKind('cash'); const t = await Store.put('tx', { kind: 'in', date: pp.date, amount: pp.amt, merchant: `${r.who} 보험금`, memo: '보험 청구 (현금)', accountId: await insAccId(), payMethodId: cash ? cash.id : null, bankId: null, status: '확인', source: '직접', deleted: false, recvPay: r.id, recvPaySum: pp.amt, v46made: true }); const cur = Store.get('recv', r.id); await Store.put('recv', { ...cur, receipts: cur.receipts.map((v) => (v.id === pp.id ? { ...v, txId: t.id } : v)) }); }
    await f10Save({ v46calc: Date.now() });
    await v46SyncSafe();
    await bigDone('계산 방식 바꾸기');
    S.busy = false; render(); toast(`계산 방식을 바꿨어요${file ? ` · 바꾸기 전 백업: ${file}` : ''} · [되돌리기]로 돌아갈 수 있어요`);
  } catch (e) { S.busy = false; render(); toast('바꾸지 못했어요 (' + e.message + ')'); }
}
// 새 장부(기록 없음)는 바로 새 방식 · 예전 장부는 홈 필수 알림으로 확인
v46Upgrade = (function (orig) { return async function () { await orig(); if (!Store.current() || !f10Home()) return; const st = f10St(); if (st.v46calc || st.v46calcAsk) return; const has = Store.all('tx').some((x) => !x.deleted) || Store.all('recv').some((r) => !r.deleted); if (!has) await f10Save({ v46calc: Date.now() }); else await f10Save({ v46calcAsk: Date.now() }); }; })(v46Upgrade);
h3Todos = (function (orig) { return function (a) { const T = orig(a); try { const st = f10St(); if (f10Home() && !st.v46calc && st.v46calcAsk) T.unshift({ tag: '백업', ic: 'circle-alert', t: '계산 방식 바꾸기 · 확인해 주세요', s: '통장 잔액이 안 맞던 원인 · 바뀌는 숫자를 보고 정해요', r: '보기', act: 'v46GoCalcMode', req: true, ak: 'calcmode' }); } catch (e) { /* 그대로 */ } return T; }; })(h3Todos);

/* ═════════ 의료비 정리: 병원 · 약국 · 의료비만 모아 누구 · 보험 청구 ═════════ */
const MED_RE = /의료|병원|약국|약값|치과|한의|안과|피부과|소아과|정형외과|이비인후과|진료|검진/; // v48: 병원 · 약국 · 의료비 계정 모두
const isMedTx = (x) => x.kind === 'out' && !x.deleted && !x.recordOnly && [x.accountId, ...(x.parts || []).map((p) => p.accId)].some((id) => MED_RE.test((accOf(id) || {}).name || ''));
function medWho(x) { if (x.parts && x.parts.some((p) => p.pid)) return 'split'; if (x.forWhom && x.forWhom.length > 1) return 'split'; if (x.forWhom && x.forWhom.length === 1) return x.forWhom[0].pid; return ''; }
function viewMedClean() {
  const M = S.v46med || (S.v46med = { chk: {}, y: todayStr().slice(0, 4) }), fam = familyAll(true).filter((p) => !p.hidden);
  const xs = liveTx().filter((x) => isMedTx(x) && x.date.startsWith(M.y)).sort(sortTx), on = xs.filter((x) => M.chk[x.id]);
  const who = (x) => `<select class="input" data-v46="medWho" data-id="${x.id}" aria-label="누구"><option value="">누구?</option>${fam.map((p) => `<option value="${p.id}" ${medWho(x) === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="split" ${medWho(x) === 'split' ? 'selected' : ''}>나눠서…</option></select>`;
  const claim = (x) => { const r = x.recvId && Store.get('recv', x.recvId); return `<label class="check v46mc"><input type="checkbox" data-v46="medClaim" data-id="${x.id}" ${r && r.kind === '보험 청구' && !r.deleted ? 'checked' : ''}><span>보험 청구${r && r.kind === '보험 청구' ? ` · ${esc(recvSt(r))}` : ''}</span></label>`; };
  return `<div class="stack" style="max-width:820px">
    <div class="secrow"><b>의료비 정리 · ${M.y}년 ${xs.length}건</b><span class="chips" style="gap:6px">${[+M.y - 1, +M.y].map((y) => `<button class="chip ${String(y) === M.y ? 'on' : ''}" data-act="v46MedY" data-v="${y}">${y}</button>`).join('')}</span></div>
    <span class="sub small">병원 · 약국 · 의료비 기록만 모았어요. 줄마다 누구인지, 보험 청구할지 골라요. 여러 개를 골라 한 번에 정할 수도 있어요.</span>
    ${on.length ? `<section class="card card-pad v46bulk"><b>고른 ${on.length}건 한 번에</b><div class="chips" style="gap:6px">${fam.map((p) => `<button class="btn" data-act="v46MedBulk" data-v="${p.id}">${esc(p.name)}</button>`).join('')}<button class="btn" data-act="v46MedBulkClaim">보험 청구로</button><button class="btn" data-act="v46MedNone">선택 끄기</button></div></section>` : ''}
    <section class="card v46med">${xs.map((x) => `<div class="v46mrow"><label class="v46mck"><input type="checkbox" data-v46="medChk" data-id="${x.id}" ${M.chk[x.id] ? 'checked' : ''} aria-label="고르기"></label><span class="v46mt"><b>${esc(txTitle(x))}</b><span class="sub small">${x.date.slice(2).replace(/-/g, '.')} · ${esc((accOf(x.accountId) || {}).name || '')}</span></span><b class="v46ma">${won(x.amount)}원</b><span class="v46mw">${who(x)}${claim(x)}</span></div>`).join('') || '<div class="empty">의료비 기록이 없어요.</div>'}</section></div>`;
}
async function medSetWho(id, pid) {
  const x = Store.get('tx', id); if (!x) return null; const before = { ...x };
  if (pid === 'split') { S.dialog = { type: 'v46MedSplit', id, a: {} }; render(); return null; }
  const n = { ...x }; if (pid) n.forWhom = [{ pid, amt: x.amount }]; else delete n.forWhom; delete n.forMode;
  await Store.put('tx', n); return { col: 'tx', id, before };
}
async function medSetClaim(id, on) {
  const x = Store.get('tx', id); if (!x) return [];
  const items = [{ col: 'tx', id, before: { ...x } }], r = x.recvId && Store.get('recv', x.recvId);
  if (on && !(r && !r.deleted)) {
    // v48: 보험사는 사람이 고를 때만 (목록 첫 값을 자동으로 넣지 않음) · 받음 처리 때 정해도 돼요
    const n = await Store.put('recv', { date: x.date, who: typeof INS_NONE !== 'undefined' ? INS_NONE : '보험사 미정', kind: '보험 청구', amount: x.amount, what: x.merchant || '병원비', claimDate: x.date, receipts: [], deleted: false, txId: x.id });
    items.push({ col: 'recv', id: n.id, before: null }); await Store.put('tx', { ...x, recvId: n.id, recvAmt: x.amount });
  } else if (!on && r && !recvGot(r)) { items.push({ col: 'recv', id: r.id, before: { ...r } }); await Store.put('recv', { ...r, deleted: true }); const n = { ...x }; delete n.recvId; delete n.recvAmt; await Store.put('tx', n); }
  return items;
}
function viewMedSplit(D) {
  const x = Store.get('tx', D.id), fam = familyAll(true).filter((p) => !p.hidden), sum = Object.values(D.a).reduce((s, v) => s + toInt(v), 0);
  return `<div class="dlg" style="max-width:420px"><h2 class="dlg-title">나눠서 · ${esc(txTitle(x))} ${won(x.amount)}원</h2>${fam.map((p) => `<label class="field"><span class="label">${esc(p.name)}</span><input class="input" inputmode="numeric" data-v46="medSplit" data-p="${p.id}" value="${esc(D.a[p.id] || '')}"></label>`).join('')}
    <span class="sub small">합계 ${won(sum)}원 / ${won(x.amount)}원 ${sum === x.amount ? '✓' : ''}</span><div class="err" data-err></div><div class="dlg-btns"><button class="btn" data-act="closeDlg">취소</button><button class="btn ink" data-act="v46MedSplitOk">저장</button></div></div>`;
}
screenBody = (function (orig) { return function (L) { if (S.screen === '계산 방식' && f10Home()) return viewCalcMode(); if (S.screen === '의료비 정리' && f10Home()) return viewMedClean(); return orig(L); }; })(screenBody);
Object.assign(PARENT, { '계산 방식': '설정', '의료비 정리': '계정별' });
SCREEN_MENU['계정별'].push(['v46GoMed', '의료비 정리 (누구 · 보험 청구)']);
SCREEN_MENU['보험'] = [['v46GoMed', '의료비 정리 (누구 · 보험 청구)'], ['v41InsOpen', '보험사 목록']];
SCREEN_MENU['가족별'] = [['v46GoMed', '의료비 정리'], ['v43GoMerge', '같은 사람 합치기']];
Object.assign(V46_ACT, {
  v46GoCalcMode: () => go('계산 방식'),
  v46CalcApply: () => v46CalcApply(),
  v46GoMed: () => { S.v46med = null; go('의료비 정리'); },
  v46MedY: (el) => { S.v46med.y = el.dataset.v; render(); },
  v46MedNone: () => { S.v46med.chk = {}; render(); },
  v46MedBulk: async (el) => { const items = []; for (const id of Object.keys(S.v46med.chk).filter((k) => S.v46med.chk[k])) { const it = await medSetWho(id, el.dataset.v); if (it) items.push(it); } S.v46med.chk = {}; render(); toast(`${items.length}건을 ${famName(el.dataset.v)}(으)로 정했어요`, { items }); },
  v46MedBulkClaim: async () => { const items = []; for (const id of Object.keys(S.v46med.chk).filter((k) => S.v46med.chk[k])) items.push(...await medSetClaim(id, true)); S.v46med.chk = {}; render(); toast(`보험 청구로 정했어요 · 정산할 돈에 들어가요`, { items }); },
  v46MedSplitOk: async () => { const D = S.dialog, x = Store.get('tx', D.id), fam = familyAll(true), L = Object.entries(D.a).map(([pid, v]) => ({ pid, amt: toInt(v) })).filter((v) => v.amt > 0), sum = L.reduce((s, v) => s + v.amt, 0); if (sum !== x.amount) { const e = $app.querySelector('.dlg [data-err]'); if (e) e.textContent = `합계가 ${won(x.amount)}원이어야 해요.`; return; } const before = { ...x }; await Store.put('tx', { ...x, forWhom: L, forMode: 'custom' }); void fam; S.dialog = null; render(); toast('나눠서 정했어요', { items: [{ col: 'tx', id: x.id, before }] }); },
  v46EditKind: (el) => { const f = S.f, v = el.dataset.v; if (v === 'mine') { f.recv = null; f.pill = ''; } else { f.recv = { ...(f.recv || {}), kind: v, who: (f.recv || {}).who || '', amt: (f.recv || {}).amt || won(f.amount || 0), memo: (f.recv || {}).memo || '' }; f.pill = 'recv'; } render(); }
});
viewV46Dlg = (function (orig) { return function (D) { if (D.type === 'v46MedSplit') return viewMedSplit(D); return orig(D); }; })(viewV46Dlg);
onV46Input = (function (orig) {
  return function (el) {
    const k = el.dataset && el.dataset.v46;
    if (k === 'medChk') { S.v46med.chk[el.dataset.id] = el.checked; render(); return true; }
    if (k === 'medWho') { (async () => { const it = await medSetWho(el.dataset.id, el.value); if (it) { render(); toast('정했어요', { items: [it] }); } })(); return true; }
    if (k === 'medClaim') { (async () => { const items = await medSetClaim(el.dataset.id, el.checked); render(); toast(el.checked ? '보험 청구 · 정산할 돈에 넣었어요' : '보험 청구를 뺐어요', { items }); })(); return true; }
    if (k === 'medSplit' && S.dialog) { S.dialog.a[el.dataset.p] = el.value; return true; }
    return orig(el);
  };
})(onV46Input);

// 설정 → 자료 점검에 「계산 방식」
viewSettings = (function (orig) { return function () { const h = orig(); if (!f10Home()) return h; const on = !!f10St().v46calc; return h.replace(/(<button class="row" data-act="v45GoCalc")/, `<button class="row" data-act="v46GoCalcMode"><span class="k">계산 방식</span><span class="v">${on ? '새 방식 (정산 전 지출 · 통장 잔액 반영)' : '바꾸기 확인 · 바뀌는 숫자 보기'}</span>${ic('chevron-right', 18, 'var(--sub)')}</button>$1`); }; })(viewSettings);

/* ═════════ 바로잡기 (1128 추가 2 · 이것이 우선) ═════════
   보험(실손): 병원비는 지출 그대로 · 받은 보험금은 「보험금」 수입 · 통장/현금 고르기 · 통계에 「실제 부담 = 의료비 − 보험금」
   「받으면 총액에서 빼기」 계정(예: 류병원-별도): 낼 때 지출 · 받음 처리/입금 연결되면 낸 돈 · 받은 돈 둘 다 기록만 · 수입 아님 · 잔액은 실제대로
   대신 냄 · 빌려줌 · 빌림은 앞 방식 그대로. 어느 길(넣기 · 고치기 · 받음 · 받음 취소 · 지우기)로 해도 같은 결과가 되게 저장 뒤 맞춤(v46Sync). */
const isClaim = (r) => !!r && r.kind === '보험 청구';
const isNetAcc = (id) => { const a = accOf(id); return !!(a && (a.netOff || (S.v46simNet && S.v46simNet.has(a.id)))); };
const recvsOfPay = (x) => String(x.recvPay || '').split(',').filter(Boolean).map((id) => Store.get('recv', id)).filter((r) => r && !r.deleted);
v46MyAmt = (function (orig) {
  return function (x) {
    if (x.kind === 'in' && x.recvPay) { const rs = recvsOfPay(x); if (rs.some(isClaim)) return x.amount; return 0; } // 보험금은 수입 · 그 밖의 받은 돈은 수입 아님
    if (x.kind === 'out' && x.recvId) { const r = Store.get('recv', x.recvId); if (isClaim(r) && !r.deleted) return x.amount; } // 병원비는 지출 그대로
    return orig(x);
  };
})(v46MyAmt);
async function insAccId() { const a = Store.all('accounts').find((v) => v.kind === 'in' && v.name === '보험금'); if (a) { if (a.hidden) await Store.put('accounts', { ...a, hidden: false }); return a.id; } return (await flAcc('보험금', 'in', 'umbrella', false)).id; }
const NET_KIND = '돌려받을 돈';
async function v46Sync() {
  if (!v46On()) return;
  const live = Store.all('tx').filter((x) => !x.deleted);
  // 1) 「받으면 총액에서 빼기」 계정의 지출 → 받을 돈 연결 · 다 받으면 둘 다 기록만
  for (const x of live.filter((v) => v.kind === 'out' && isNetAcc(v.accountId))) {
    let r = x.recvId && Store.get('recv', x.recvId);
    if (!r || r.deleted) { r = await Store.put('recv', { date: x.date, who: (accOf(x.accountId) || {}).name || '돌려받을 돈', kind: NET_KIND, amount: x.amount, what: x.merchant || '', memo: '받으면 총액에서 빼기', receipts: [], deleted: false, netOff: true, txId: x.id }); await Store.put('tx', { ...Store.get('tx', x.id), recvId: r.id, recvAmt: x.amount }); }
    else if (!r.netOff) { r = await Store.put('recv', { ...r, netOff: true, kind: r.kind === '대신 냄' ? NET_KIND : r.kind }); }
    else if (r.amount !== x.amount && !recvGot(r)) r = await Store.put('recv', { ...r, amount: x.amount });
    const full = recvGot(r) >= (r.amount || 0) && recvGot(r) > 0, cur = Store.get('tx', x.id);
    if (full && !cur.recordOnly) await Store.put('tx', { ...cur, recordOnly: true, v46netRO: true });
    if (!full && cur.recordOnly && cur.v46netRO) { const { v46netRO: _n, ...rest } = cur; await Store.put('tx', { ...rest, recordOnly: false }); }
  }
  // 2) 계정을 바꿔 더는 「빼기」 계정이 아닌 지출: 받은 게 없으면 받을 돈을 지움
  for (const r of Store.all('recv').filter((v) => !v.deleted && v.netOff)) {
    const x = r.txId && Store.get('tx', r.txId);
    if ((!x || x.deleted || !isNetAcc(x.accountId)) && !recvGot(r)) { await Store.put('recv', { ...r, deleted: true }); if (x && x.recvId === r.id) { const { recvId: _a, recvAmt: _b, v46netRO: _c, ...rest } = x; await Store.put('tx', { ...rest, recordOnly: x.v46netRO ? false : x.recordOnly }); } }
  }
  // 3) 원래 지출을 지우면: 아직 받은 게 없는 정산할 돈도 지움
  for (const r of Store.all('recv').filter((v) => !v.deleted && v.txId && !recvGot(v) && !v.close)) { const x = Store.get('tx', r.txId); if (x && x.deleted && x.recvId === r.id) await Store.put('recv', { ...r, deleted: true, v46auto: 'txGone' }); }
  // 4) 받은 돈 줄: 보험금은 「보험금」 수입 · 빼기 계정은 기록만 · 연결이 끊긴 자동 줄은 지움
  for (const t of Store.all('tx').filter((v) => !v.deleted && v.kind === 'in')) {
    const rs = recvsOfPay(t);
    if (rs.some(isClaim)) { const id = await insAccId(); if (t.accountId !== id || t.recordOnly) await Store.put('tx', { ...t, accountId: id, status: '확인', recordOnly: false }); continue; }
    if (rs.some((r) => r.netOff)) { if (!t.recordOnly) await Store.put('tx', { ...t, recordOnly: true, v46netRO: true }); continue; }
    if (!rs.length && t.v46made) await Store.put('tx', { ...t, deleted: true, deletedAt: Date.now() });
    else if (!rs.length && t.v46netRO && t.recordOnly) { const { v46netRO: _n, ...rest } = t; await Store.put('tx', { ...rest, recordOnly: false }); }
  }
  for (const t of Store.all('tx').filter((v) => !v.deleted && v.kind === 'out' && v.v46made && !v.recvId)) await Store.put('tx', { ...t, deleted: true, deletedAt: Date.now() });
}
const v46SyncSafe = async () => { try { await v46Sync(); } catch (e) { console.warn('v46Sync', e); } };
// 저장 · 받음 · 받음 취소 · 지우기 · 되돌리기 뒤에 맞춤
formFinal = (function (orig) { return async function () { await orig(); await v46SyncSafe(); render(); }; })(formFinal);
flRecvSave = (function (orig) {
  return async function () {
    const f = S.f, F = flF(); if (!F || !v46On()) return orig();
    const rs = flRv(F), claim = rs.some(isClaim), net = rs.some((r) => r.netOff), got = f.amount || 0;
    // 보험금 · 빼기 계정을 현금으로 받음: 보험금은 현금 수입 줄(통장 아님) · 빼기는 줄 없이(현금은 통장 밖)
    let made = null;
    if (claim && F.how === 'cash' && got > 0) { const cash = payByKind('cash'); made = await Store.put('tx', { kind: 'in', date: todayStr(), amount: got, merchant: `${flRvWho(F)} 보험금`, memo: `보험 청구 · ${rs.map((r) => r.what || '병원비').join(', ')}`, accountId: await insAccId(), payMethodId: cash ? cash.id : null, bankId: null, status: '확인', source: '직접', deleted: false, v46made: true }); F.dep = made.id; F.how = 'bank'; }
    await orig();
    // 우리가 만든 받은 돈 줄 표시 (받음 취소하면 함께 지움)
    for (const r0 of rs) { const r = Store.get('recv', r0.id); for (const p of r.receipts || []) { const t = p.txId && Store.get('tx', p.txId); if (t && !t.v46made && /받은 돈|갚은 돈|보험금/.test(t.merchant || '') && (t.createdAt || 0) > Date.now() - 60000) await Store.put('tx', { ...t, v46made: true }); } }
    void net; await v46SyncSafe(); render();
  };
})(flRecvSave);
flSaveRecv = (function (orig) { return async function (again) { await orig(again); await v46SyncSafe(); }; })(flSaveRecv);
recvReceive = (function (orig) { return async function (D) { const m = await orig(D); await v46SyncSafe(); render(); return m; }; })(recvReceive);
undoRun = (function (orig) { return async function (e) { await orig(e); await v46SyncSafe(); }; })(undoRun);
Object.assign(V46_ACT, {
  v8RvReopen: async (el) => { const r = Store.get('recv', el.dataset.id), made = (r.receipts || []).map((p) => p.txId).filter(Boolean); await V8_ACT.v8RvReopen(el); for (const id of made) { const t = Store.get('tx', id); if (t && t.v46made && !t.deleted) await Store.put('tx', { ...t, deleted: true, deletedAt: Date.now() }); } await v46SyncSafe(); render(); },
  v8RvDel: async (el) => { await V8_ACT.v8RvDel(el); await v46SyncSafe(); render(); },
  rmDelGo: async (el) => { await EDIT3_ACT.rmDelGo(el); await v46SyncSafe(); render(); },
  v46NetOff: async () => { const a = accOf(S.editAccId); if (!a) return; const before = { ...a }; await Store.put('accounts', { ...a, netOff: !a.netOff }); await v46SyncSafe(); render(); toast(a.netOff ? '「받으면 총액에서 빼기」를 껐어요' : '「받으면 총액에서 빼기」를 켰어요 · 이 계정 지출은 받을 돈으로도 보여요', { items: [{ col: 'accounts', id: a.id, before }] }); }
});
// 계정 편집: 「받으면 총액에서 빼기」 켜고 끄기
f10AfterRender = (function (orig) {
  return function () {
    orig();
    try {
      if (S.screen !== '계정과목 편집' || !f10Home() || !S.editAccId) return;
      const a = accOf(S.editAccId); if (!a || a.kind !== 'out' || $app.querySelector('[data-act="v46NetOff"]')) return;
      const anchor = $app.querySelector('[data-act="accPerfEx"]') || $app.querySelector('.content .autochk:last-of-type'); if (!anchor) return;
      anchor.insertAdjacentHTML('afterend', `<button class="autochk" data-act="v46NetOff" role="checkbox" aria-checked="${!!a.netOff}"><span class="chk ${a.netOff ? 'on' : ''}">${a.netOff ? ic('check', 14) : ''}</span><span>받으면 총액에서 빼기 <span class="sub small">낼 때 지출 · 돌려받으면 낸 돈 · 받은 돈 모두 기록만(수입 아님)</span></span></button>`);
    } catch (e) { /* 그대로 */ }
  };
})(f10AfterRender);
// 통계: 의료비 · 보험금 · 실제 부담
function medNet(from, to, pid) {
  const xs = liveTx().filter((x) => counted(x) && x.date >= from && x.date <= to);
  const medAcc = (id) => /의료|병원|약국/.test((accOf(id) || {}).name || '');
  const share = (x) => { if (!pid) return 1; const L = famShare(x); const s = L.filter((v) => v.pid === pid).reduce((a, v) => a + (v.amt || 0), 0); return x.amount ? s / x.amount : 0; };
  const med = xs.filter((x) => x.kind === 'out' && !x.recordOnly).reduce((s, x) => s + accParts(x).filter((p) => medAcc(p.acc)).reduce((a, p) => a + p.amt, 0) * (pid ? share(x) : 1), 0);
  const ins = xs.filter((x) => x.kind === 'in' && !x.recordOnly && recvsOfPay(x).some(isClaim)).reduce((s, x) => { const r = recvsOfPay(x).find(isClaim), o = r && r.txId && Store.get('tx', r.txId); return s + x.amount * (pid ? (o ? share(o) : 0) : 1); }, 0);
  return { med: Math.round(med), ins: Math.round(ins), net: Math.round(med - ins) };
}
const medNetHtml = (M, lab) => (M.med || M.ins ? `<section class="card card-pad v46mednet"><b>${esc(lab)} 의료비 · 보험금</b><div class="v46mnr"><span>의료비 (지출)</span><b>−${won(M.med)}원</b></div><div class="v46mnr"><span>보험금 (수입)</span><b>+${won(M.ins)}원</b></div><div class="v46mnr tot"><span>실제 부담 = 의료비 − 보험금</span><b>${won(M.net)}원</b></div>${typeof medBtn === 'function' ? medBtn() : ''}</section>` : '');
viewAcct = (function (orig) { return function (L) { const h = orig(L); if (!f10Home() || (S.acctKind || 'out') !== 'out') return h; const R = S.acctRange || [S.acctYM + '-01', S.acctYM + '-31', `${+S.acctYM.slice(5)}월`]; return h + medNetHtml(medNet(R[0], R[1]), R[2] || ''); }; })(viewAcct);
viewFamily = (function (orig) { return function () { const h = orig(); if (!f10Home()) return h; const F = S.fam || {}; if (!F.pid) return h; const [a, b] = F.y && F.y !== 'all' ? [`${F.y}-01-01`, `${F.y}-12-31`] : ['0000-00-00', '9999-12-31']; const M = medNet(a, b, F.pid); return M.med || M.ins ? h.replace(/<\/div>\s*$/, `${medNetHtml(M, `${famName(F.pid)} · ${F.y && F.y !== 'all' ? F.y + '년' : '누적'}`)}</div>`) : h; }; })(viewFamily);

/* ───────── 의료비 정리 바로 열기: 전체 메뉴 · 계정별 → 의료비(목록) · 의료비 · 보험금 묶음 ───────── */
try { const sec = H3_MENU.find(([n]) => n === '보기'); if (sec && !sec[1].some((m) => m[1] === 'v46GoMed')) sec[1].splice(2, 0, ['의료비 정리', 'v46GoMed', '', '', '', 'pill', '병원 · 약국 · 의료비 · 누구 · 보험 청구']); } catch (e) { /* 그대로 */ }
const medBtn = () => `<button class="btn ink v46medgo" data-act="v46GoMed">${ic('pill', 18)}의료비 정리 열기</button>`;
viewList = (function (orig) {
  return function (L) {
    const h = orig(L); if (!f10Home()) return h;
    const id = (S.listF || {}).accId, a = id && accOf(id);
    if (!a || !/의료|병원|약국/.test(a.name)) return h;
    return `<section class="card card-pad v46medbar"><span><b>${esc(a.name)}</b> 기록이에요 · 누구 · 보험 청구를 한 번에 정해요</span>${medBtn()}</section>` + h;
  };
})(viewList);
