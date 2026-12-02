// v48 (2026-12-01): 업데이트요청_1130 1~10 · 계산은 계산_규칙표(2026-11-30) 기준
// 저장 자료 모양 그대로(새 칸은 선택 칸만: recv.v48insOk · tx.v48dupOf · settings.v48autoDl · meta v48pts는 이 기기에만).
// 친구회 화면은 그대로(백업 · 되돌릴 지점 · 백업 버튼만 함께 바뀜). 장부끼리 섞지 않음.
'use strict';
// 설정 타일 「색상 테마」 아이콘 (같은 선 모양)
if (window.SVG && !window.SVG.palette) window.SVG.palette = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1"></circle><circle cx="17.5" cy="10.5" r="1"></circle><circle cx="8.5" cy="7.5" r="1"></circle><circle cx="6.5" cy="12.5" r="1"></circle><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"></path></svg>';

/* ═════════ 1. 보험사: 사람이 고를 때만 · 자동으로 들어간 것 정리 ═════════ */
const v48InsFirst = () => { const L = typeof insurersAll === 'function' ? insurersAll(true) : []; return [typeof INS_DEF !== 'undefined' ? INS_DEF[0] : '삼성화재', ...(L[0] ? [L[0].name] : [])]; };
// 의료비 정리 [보험 청구]로 만든 청구 중 보험사가 목록 첫 값인 것 (사람이 고른 것인지 알 수 없어서 확인을 받음)
function v48AutoIns() {
  const first = new Set(v48InsFirst());
  return Store.all('recv').filter((r) => !r.deleted && r.kind === '보험 청구' && !r.v48insOk && first.has(r.who) && r.txId && Store.get('tx', r.txId) && r.claimDate === r.date)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}
async function v48InsSet(id, who) {
  const r = Store.get('recv', id); if (!r) return null; const before = { ...r };
  await Store.put('recv', { ...r, who, v48insOk: true }); return { col: 'recv', id, before };
}
function v48AutoInsHtml() {
  const L = v48AutoIns(); if (!L.length) return '';
  const ins = insurersAll();
  return `<section class="card card-pad v48autoins"><div class="secrow"><b>보험사가 자동으로 들어갔을 수 있는 청구 ${L.length}건</b><button class="btn" data-act="v48InsAllNone">모두 미정으로</button></div>
    <span class="sub small">예전에는 [보험 청구]만 골라도 목록 맨 위 보험사(${esc(v48InsFirst()[0])})가 들어갔어요. 맞으면 [맞아요], 아니면 [미정으로 바꾸기]나 보험사를 골라 주세요. 미정이면 받음 처리 때 정해도 돼요.</span>
    ${L.map((r) => { const x = Store.get('tx', r.txId); return `<div class="v48insrow"><span class="v48it"><b>${esc(txTitle(x))}</b><span class="sub small">${r.date.slice(2).replace(/-/g, '.')} · ${won(r.amount)}원 · 지금: ${esc(r.who)}</span></span>
      <span class="v48ib"><button class="btn" data-act="v48InsNone" data-id="${r.id}">미정으로 바꾸기</button><select class="input" data-v48="insPick" data-id="${r.id}" aria-label="보험사 고르기"><option value="">보험사 고르기</option>${ins.map((p) => `<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('')}</select><button class="linkbtn" data-act="v48InsOk" data-id="${r.id}">맞아요</button></span></div>`; }).join('')}</section>`;
}

/* ═════════ 2. 의료비 정리: 건수 · 기간 · 포함 계정 · 기간 바꾸기 ═════════ */
function v48MedRange(M) {
  const t = todayStr(), y = t.slice(0, 4);
  if (M.p === '작년') return [`${+y - 1}-01-01`, `${+y - 1}-12-31`];
  if (M.p === '3개월') return [addDays(t, -91), t];
  if (M.p === '직접') return [M.a || `${y}-01-01`, M.b || t];
  if (M.p === '전체') return ['0000-01-01', '9999-12-31'];
  return [`${y}-01-01`, t];
}
viewMedClean = function () {
  const M = S.v46med || (S.v46med = { chk: {} }); if (!M.p) M.p = '올해';
  const fam = familyAll(true).filter((p) => !p.hidden), [a, b] = v48MedRange(M);
  const xs = liveTx().filter((x) => isMedTx(x) && x.date >= a && x.date <= b).sort(sortTx), on = xs.filter((x) => M.chk[x.id]);
  const accs = Store.all('accounts').filter((c) => !c.hidden && c.kind === 'out' && MED_RE.test(c.name || ''));
  const byAcc = {}; xs.forEach((x) => { const n = (accOf(x.accountId) || {}).name || '나눔'; byAcc[n] = (byAcc[n] || 0) + 1; });
  const fmt = (d) => (d.startsWith('0000') || d.startsWith('9999') ? '' : d.replace(/-/g, '.'));
  const per = M.p === '전체' ? '전체 기간' : `${fmt(a)} ~ ${fmt(b)}`, tot = xs.reduce((s, x) => s + x.amount, 0);
  const who = (x) => `<select class="input" data-v46="medWho" data-id="${x.id}" aria-label="누구"><option value="">누구?</option>${fam.map((p) => `<option value="${p.id}" ${medWho(x) === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="split" ${medWho(x) === 'split' ? 'selected' : ''}>나눠서…</option></select>`;
  const claim = (x) => { const r = x.recvId && Store.get('recv', x.recvId); return `<label class="check v46mc"><input type="checkbox" data-v46="medClaim" data-id="${x.id}" ${r && r.kind === '보험 청구' && !r.deleted ? 'checked' : ''}><span>보험 청구${r && r.kind === '보험 청구' ? ` · ${esc(r.who)} · ${esc(recvSt(r))}` : ''}</span></label>`; };
  return `<div class="stack" style="max-width:820px">
    <section class="card card-pad v48medhd"><b class="v48medn">${xs.length}건 · 기간 ${per}</b><span class="sub small">합계 ${won(tot)}원</span>
      <div class="chips" style="gap:6px">${['올해', '작년', '3개월', '전체', '직접'].map((k) => `<button class="chip ${M.p === k ? 'on' : ''}" data-act="v48MedP" data-v="${k}">${k === '3개월' ? '최근 3개월' : k}</button>`).join('')}</div>
      ${M.p === '직접' ? `<div class="v48medd"><input class="input" type="date" data-v48="medA" value="${esc(a)}" aria-label="시작일"><span>~</span><input class="input" type="date" data-v48="medB" value="${esc(b)}" aria-label="끝일"></div>` : ''}
      <span class="sub small">모은 계정: ${accs.map((c) => `${esc(c.name)}${byAcc[c.name] ? ` ${byAcc[c.name]}건` : ''}`).join(' · ') || '없음'}${byAcc['나눔'] ? ` · 나눠서 넣은 것 ${byAcc['나눔']}건` : ''}</span>
      <span class="sub small">이름에 의료 · 병원 · 약국 · 치과 · 한의 · 안과 · 소아과 · 진료 · 검진이 들어간 지출 계정을 모두 모아요.</span></section>
    ${v48AutoInsHtml()}
    ${on.length ? `<section class="card card-pad v46bulk"><b>고른 ${on.length}건 한 번에</b><div class="chips" style="gap:6px">${fam.map((p) => `<button class="btn" data-act="v46MedBulk" data-v="${p.id}">${esc(p.name)}</button>`).join('')}<button class="btn" data-act="v46MedBulkClaim">보험 청구로</button><button class="btn" data-act="v46MedNone">선택 끄기</button></div></section>` : ''}
    <span class="sub small">줄마다 누구인지, 보험 청구할지 골라요. 보험사는 고르지 않으면 「보험사 미정」이고, 받음 처리 때 정해도 돼요.</span>
    <section class="card v46med">${xs.map((x) => `<div class="v46mrow"><label class="v46mck"><input type="checkbox" data-v46="medChk" data-id="${x.id}" ${M.chk[x.id] ? 'checked' : ''} aria-label="고르기"></label><span class="v46mt"><b>${esc(txTitle(x))}</b><span class="sub small">${x.date.slice(2).replace(/-/g, '.')} · ${esc((accOf(x.accountId) || {}).name || '나눔')}</span></span><b class="v46ma">${won(x.amount)}원</b><span class="v46mw">${who(x)}${claim(x)}</span></div>`).join('') || '<div class="empty">이 기간 의료비 기록이 없어요.</div>'}</section></div>`;
};

/* ═════════ 3 · 5. 백업 버튼 · 앱 안 「되돌릴 지점」 ═════════ */
const V48_PTS_MAX = 5;
const v48Pts = () => (Store.get('meta', 'v48pts') || {}).list || [];
const V48_PREFIX = { '지우기전_': '지우기', '합치기전_': '합치기', '업데이트전_': '앱 업데이트', '중복정리전_': '중복 정리', '되돌리기전_': '되돌리기', '덮어쓰기전_': '덮어쓰기', '계산방식전_': '계산 방식 바꾸기', '생일정리전_': '생일 정리' };
let v48LastPt = 0;
async function v48PointAdd(label) {
  if (!Store.isOpen || !Store.current()) return;
  if (Date.now() - v48LastPt < 4000) return; // 같은 일에서 두 번 저장하지 않음
  const cols = Store.snapshot(); delete cols.photos; // 사진은 커서 빼요(되돌려도 사진은 그대로)
  const L = [{ id: Store.uid(), label: String(label || '큰 일').slice(0, 30), at: Date.now(), n: (cols.tx || []).filter((x) => !x.deleted).length, cols }, ...v48Pts()].slice(0, V48_PTS_MAX); // 오래된 것은 자동으로 지움
  await Store.put('meta', { id: 'v48pts', list: L }); v48LastPt = Date.now();
}
const v48AutoDl = () => !!f10St().v48autoDl;
// 지금 하는 일의 백업 고르기: 창(S.dialog) → 계산 방식 화면(S.v48calc) → 설정
const v48Ctx = () => (S.dialog ? S.dialog : S.screen === '계산 방식' ? (S.v48calc || (S.v48calc = {})) : null);
const v48NoBk = () => { const D = v48Ctx(); return !!(D && D.bk === false); };
const v48MustFile = () => !!(S.dialog && /^(bkDel|delBook)$/.test(S.dialog.type)); // 장부를 지우면 앱 안 지점도 같이 지워져서 파일로
const v48WantDl = () => { if (v48MustFile()) return true; const D = v48Ctx(); return D && D.dl != null ? !!D.dl : v48AutoDl(); };
autoBackup = (function (orig) {
  return async function (prefix) {
    if (v48NoBk()) return '';
    const lab = (V48_PREFIX[prefix || '지우기전_'] || '큰 일') + ' 전';
    if (!v48MustFile()) { try { await v48PointAdd(lab); } catch (e) { /* 파일로라도 */ } }
    if (!v48WantDl()) return '앱 안 「되돌릴 지점」';
    return orig(prefix);
  };
})(autoBackup);
bigSnap = (function (orig) { return async function (label) { await orig(label); if (!v48NoBk()) { try { await v48PointAdd(label + ' 전'); } catch (e) { /* 그대로 */ } } }; })(bigSnap);
async function v48PtRestore(id) {
  const P = v48Pts().find((p) => p.id === id); if (!P) { toast('그 지점이 없어요'); return; }
  S.busy = true; render();
  try {
    v48LastPt = 0; await v48PointAdd('되돌리기 전');
    await Store.replaceAll(P.cols, 'photos');
    await Store.put('meta', { id: 'undoLog', list: [] });
    await Store.migrate();
    S.busy = false; S.dialog = null; S.f = null; afterOpen(); go('홈');
    toast(`「${P.label}」 지점으로 되돌렸어요 · 되돌리기 전 모습도 지점으로 남겼어요`);
  } catch (e) { S.busy = false; render(); toast('되돌리지 못했어요 (' + e.message + ')'); }
}
// 「백업하지 않기」 체크칸 (기본 꺼짐 = 백업함) + 「백업 파일도 내려받기」 (기본 꺼짐 · 설정을 따름)
bkCheck = function (D, label, disabledWhy) {
  const no = D.bk === false || !!disabledWhy, must = /^(bkDel|delBook)$/.test(D.type), dl = D.dl != null ? !!D.dl : v48AutoDl();
  return `<div class="v48bk"><label class="check" style="min-height:44px"><input type="checkbox" data-act="bkToggle" ${no ? 'checked' : ''} ${disabledWhy ? 'disabled' : ''}>백업하지 않기</label>
    ${no ? bkWarn(disabledWhy || '백업 없이 하면 되돌릴 수 없어요.')
      : must ? '<span class="sub small">장부를 지우면 앱 안 「되돌릴 지점」도 같이 지워져서, 백업 파일로 내려받아요.</span>'
        : `<span class="sub small">하기 전 모습을 앱 안 「되돌릴 지점」에 저장해요 (최근 ${V48_PTS_MAX}개 · 설정 → 백업에서 되돌려요).</span><label class="check" style="min-height:40px"><input type="checkbox" data-act="v48DlToggle" ${dl ? 'checked' : ''}>백업 파일도 내려받기</label>`}</div>`;
};
// 큰 일 창의 진행 버튼: 백업하면 [백업하고 진행] · 「백업하지 않기」면 [백업 없이 진행]
const V48_RUN = ['rsRun', 'bkDelYes', 'bkMergeYes', 'bkSameYes', 'mergeYes', 'delBookRun', 'v45Over', 'v46CalcApply', 'v48MergeGo'];
function v48RunLabel(h, D) {
  if (!D || S.busy || !/data-act="bkToggle"/.test(h)) return h;
  const lab = D.bk === false ? '백업 없이 진행' : D.type === 'restore' && /data-act="mergeYes"/.test(h) ? '확인하고 합치기' : '백업하고 진행'; // 합치기는 비교를 보고 [확인하고 합치기]
  return h.replace(new RegExp(`(<button[^>]*data-act="(?:${V48_RUN.join('|')})"[^>]*>)([^<]*)(</button>)`), (m, a, t, c) => `${a.replace(/class="btn ink"/, D.bk === false ? 'class="btn warnbtn"' : 'class="btn ink"')}${lab}${c}`);
}
// 장부 통째로 지우기 · 덮어쓰기에도 같은 체크칸 (예전에는 늘 백업)
viewDialog = (function (orig) {
  return function () {
    const D = S.dialog; let h = orig();
    try {
      if (D && D.type === 'delBook' && !/bkToggle/.test(h)) h = h.replace(/(<div class="err" data-err><\/div>\s*<div class="dlg-btns">)/, `${bkCheck(D)}$1`);
      if (D && D.type === 'restore' && D.step === 'confirm' && D.choice === 'over' && !/bkToggle/.test(h)) h = h.replace(/(<div class="err" data-err><\/div><div class="dlg-btns"><button class="btn" data-act="closeDlg">취소<\/button><button class="btn warnbtn" data-act="v45Over")/, `${bkCheck(D)}$1`);
      if (D && D.type === 'sfMerged') h = h.replace(/(data-act="sfUndoMerge"[^>]*>[\s\S]*?)되돌리기(<\/button>)/, '$1합치기 전으로 되돌리기$2').replace('합치기 전 백업 파일</span>', '합치기 전 백업</span>').replace(/잘못 합쳤으면 \[되돌리기\]를 누르세요\. 창을 닫은 뒤에는 위 파일을 \[백업 파일로 장부 만들기\]로 열어 되찾을 수 있어요\./, '잘못 합쳤으면 [합치기 전으로 되돌리기]를 누르세요. 창을 닫은 뒤에는 설정 → 백업 → 되돌릴 지점에서 「합치기 전」으로 돌아갈 수 있어요.') + '';
      if (D && D.type === 'sfMerged' && D.v48ba) h = h.replace('<div class="drow"><span class="sub">합치기 전 백업</span>', `<div class="drow"><span class="sub">이번 달 지출</span><b class="${D.v48ba.warn ? 'v48orange' : ''}">${won(D.v48ba.a)}원 → ${won(D.v48ba.b)}원</b></div><div class="drow"><span class="sub">합치기 전 백업</span>`);
      h = v48RunLabel(h, D);
    } catch (e) { /* 그대로 */ }
    return h;
  };
})(viewDialog);
// 장부 통째로 지우기: 「백업하지 않기」면 파일을 만들지 않음 (reset.js는 늘 autoBackup을 부름 → autoBackup이 v48NoBk로 건너뜀)
// 계산 방식 화면에도 같은 체크칸 · 버튼 이름
viewCalcMode = (function (orig) {
  return function () {
    const h = orig(); if (f10St().v46calc) return h; const D = S.v48calc || (S.v48calc = {});
    return v48RunLabel(h.replace(/(<button class="btn ink big" data-act="v46CalcApply">)/, `${bkCheck(D)}$1`), D);
  };
})(viewCalcMode);

/* 설정 → 백업: 자동 백업 파일 내려받기 · 되돌릴 지점 */
const v48BkRows = () => `<button class="row" data-act="v48AutoDl" role="switch" aria-checked="${v48AutoDl()}"><span class="k">자동 백업 파일 내려받기</span><span class="v">${v48AutoDl() ? '켜짐 · 큰 일 전에 파일도 내려받아요' : '꺼짐 · 앱 안에만 저장'}</span><span class="tg ${v48AutoDl() ? 'on' : ''}"><i></i></span></button>
  <button class="row" data-act="v48PtsOpen"><span class="k">되돌릴 지점</span><span class="v">${v48Pts().length ? `${v48Pts().length}개 · 마지막 ${stamp(v48Pts()[0].at)}` : '아직 없어요'}</span>${ic('chevron-right', 18, 'var(--sub)')}</button>`;
const v48AddBkRows = (h) => h.replace(/(<button class="row"[^>]*data-act="dlgBackup"[\s\S]*?<\/button>)/, `$1${v48BkRows()}`);
viewClubSettings = (function (orig) { return function () { return v48AddBkRows(orig()); }; })(viewClubSettings);
function viewV48Pts() {
  const L = v48Pts();
  return `<div class="dlg" style="max-width:520px"><h2 class="dlg-title">되돌릴 지점</h2>
    <span class="sub small" style="line-height:1.55">초기화 · 합치기 · 덮어쓰기 · 계산 방식 바꾸기 같은 큰 일 전에 앱 안에 저장한 모습이에요. 최근 ${V48_PTS_MAX}개만 남고 오래된 것은 자동으로 지워져요. 이 기기에만 있고 백업 파일에는 안 들어가요.</span>
    ${L.length ? L.map((p) => `<div class="v48pt"><span><b>${esc(p.label)}</b><span class="sub small">${new Date(p.at).toLocaleString('ko-KR')} · 내역 ${p.n}건</span></span><button class="btn" data-act="v48PtAsk" data-id="${p.id}">이때로 되돌리기</button></div>`).join('') : '<div class="empty">아직 저장한 지점이 없어요.</div>'}
    ${S.dialog.ask ? `<div class="v45warn">${ic('circle-alert', 20)}<span>「${esc((L.find((p) => p.id === S.dialog.ask) || {}).label || '')}」 모습으로 돌아가요. 그 뒤에 넣거나 고친 것은 없어져요. 지금 모습도 지점으로 남겨요.</span></div>` : ''}
    <div class="dlg-btns"><button class="btn" data-act="closeDlg">닫기</button>${S.dialog.ask ? `<button class="btn ink" data-act="v48PtGo" ${S.busy ? 'disabled' : ''}>${S.busy ? '되돌리는 중…' : '되돌리기'}</button>` : ''}</div></div>`;
}

/* ═════════ 4. 합치기 전 비교 ═════════ */
const V48_KEY = ['date', 'amount', 'kind', 'accountId', 'payMethodId', 'bankId', 'fromId', 'toId', 'recordOnly', 'internal', 'deleted', 'merchant'];
const v48Diff = (a, b) => V48_KEY.filter((k) => (a[k] ?? '') !== (b[k] ?? '') && !(k === 'recordOnly' || k === 'internal' || k === 'deleted' ? !!a[k] === !!b[k] : false));
const v48TxLine = (x) => x ? `${x.date.slice(2).replace(/-/g, '.')} · ${esc(txTitle(x))} · ${x.kind === 'in' ? '+' : x.kind === 'out' ? '−' : ''}${won(x.amount)}원${x.accountId ? ` · ${esc((accOf(x.accountId) || {}).name || '')}` : ''}${x.recordOnly ? ' · 기록만' : ''}${x.deleted ? ' · 휴지통' : ''}` : '없음';
// 합친 뒤 모습을 미리 셈 (저장하지 않고 Store를 잠깐 겹쳐 봄)
function v48WithPlan(P, fn) {
  const ov = {}, del = new Set(P.dels.map(([c, id]) => c + '|' + id));
  for (const [col, o] of P.puts) (ov[col] = ov[col] || new Map()).set(o.id, o);
  const g0 = Store.get, a0 = Store.all;
  Store.get = (c, id) => { if (del.has(c + '|' + id)) return undefined; const m = ov[c]; return m && m.has(id) ? m.get(id) : g0.call(Store, c, id); };
  Store.all = (c) => { const base = a0.call(Store, c).filter((o) => !del.has(c + '|' + o.id) && !(ov[c] && ov[c].has(o.id))); return ov[c] ? [...base, ...ov[c].values()] : base; };
  TXC.v = -1;
  try { return fn(); } finally { Store.get = g0; Store.all = a0; TXC.v = -1; }
}
const v48MonthOut = () => sumTx(txOfMonth(todayStr().slice(0, 7)).filter(counted)).out;
function v48Cmp(D) {
  if (D.v48cmp) return D.v48cmp;
  const P = D.plan, p = D.payload, inc = new Map(((p.cols || {}).tx || []).map((o) => [o.id, o]));
  const last = syncInfo().lastMerge, since = last ? last.at || 0 : 0;
  const conf = [], dup = [], neu = [];
  const incomingIds = new Set(inc.keys());
  for (const [col, o] of P.puts) {
    if (col !== 'tx') continue;
    const loc = Store.get('tx', o.id);
    if (!loc) {
      if (o.deleted) continue; neu.push(o.id);
      const same = liveTx().find((x) => !incomingIds.has(x.id) && x.kind === o.kind && x.date === o.date && x.amount === o.amount && ((x.merchant && o.merchant && norm(x.merchant) === norm(o.merchant)) || (x.payMethodId && x.payMethodId === o.payMethodId && !x.merchant)));
      if (same) dup.push({ id: o.id, here: same.id });
      continue;
    }
  }
  // 양쪽에서 다르게 고친 것: 마지막으로 합친 뒤 두 기기 모두 고쳤고 중요한 칸이 다름 (합치기는 칸마다 나중 것을 골라요)
  for (const raw of inc.values()) {
    const loc = Store.get('tx', raw.id); if (!loc) continue;
    const df = v48Diff(loc, raw);
    if (df.length && (loc.updatedAt || 0) > since && (raw.updatedAt || 0) > since) conf.push({ id: raw.id, df });
  }
  const st = (cols) => ((cols.meta || []).find((m) => m.id === 'settings') || {});
  const calcBk = !!st(p.cols || {}).v46calc, calcHere = !!f10St().v46calc;
  const before = v48MonthOut();
  D.v48cmp = { conf, dup, neu, calcBk, calcHere, before, pick: {} };
  D.v48cmp.after = v48AfterOut(D);
  return D.v48cmp;
}
function v48AdjPlan(D) { // 고른 것대로 합칠 계획을 고침 (원래 계획은 D.plan0에)
  const C = D.v48cmp; if (!C) return D.plan;
  const P0 = D.plan0 || (D.plan0 = { ...D.plan, puts: D.plan.puts.slice() }), inc = new Map(((D.payload.cols || {}).tx || []).map((o) => [o.id, o])), now = Date.now();
  const puts = [], seen = new Set();
  for (const [col, o] of P0.puts) {
    if (col === 'tx') seen.add(o.id);
    if (col === 'tx' && C.pick[o.id] === 'here') continue; // 이 기기 것 그대로
    if (col === 'tx' && C.pick[o.id] === 'bk') { puts.push([col, { ...(inc.get(o.id) || o), updatedAt: now }]); continue; }
    if (col === 'tx' && C.pick[o.id] === 'one') { const d = C.dup.find((v) => v.id === o.id); puts.push([col, { ...o, deleted: true, deletedAt: now, updatedAt: now, v48dupOf: d ? d.here : '' }]); continue; } // 휴지통으로(다음 합치기에 다시 안 들어오게)
    puts.push([col, o]);
  }
  for (const c of C.conf) if (C.pick[c.id] === 'bk' && !seen.has(c.id) && inc.get(c.id)) puts.push(['tx', { ...inc.get(c.id), updatedAt: now }]); // 이 기기 칸이 더 나중이라 원래는 안 바뀌던 것
  return { ...P0, puts };
}
function v48AfterOut(D) { try { return v48WithPlan(v48AdjPlan(D), v48MonthOut); } catch (e) { return null; } }
const v48Big = (a, b) => b != null && Math.abs(b - a) >= Math.max(100000, a * 0.1);
function v48CmpHtml(D) {
  const C = v48Cmp(D), inc = new Map(((D.payload.cols || {}).tx || []).map((o) => [o.id, o]));
  const seg = (id, opts) => `<span class="v48seg">${opts.map(([k, l]) => `<button class="${(C.pick[id] || opts[opts.length - 1][0]) === k ? 'on' : ''}" data-act="v48Pick" data-id="${id}" data-v="${k}">${l}</button>`).join('')}</span>`;
  const warnCalc = C.calcBk !== C.calcHere ? `<div class="v45warn">${ic('circle-alert', 20)}<span><b>⚠ 두 기기의 계산 방식이 달라요</b> (이 기기: ${C.calcHere ? '새 방식' : '예전 방식'} · 백업: ${C.calcBk ? '새 방식' : '예전 방식'}). 먼저 맞추고 합쳐 주세요. ${C.calcHere ? '백업을 만든 기기에서 설정 → 계산 방식을 새 방식으로 바꾼 뒤 다시 백업해 주세요.' : '이 기기에서 계산 방식을 먼저 바꿔 주세요.'}${C.calcHere ? '' : ' <button class="linkbtn" data-act="v48GoCalc">계산 방식 맞추러 가기</button>'}</span></div>` : '';
  const big = v48Big(C.before, C.after);
  return `<div class="v48cmp">${warnCalc}
    <div class="mcount v48mc"><div><span class="l">새로 들어올 기록</span><span class="a">${C.neu.length}건</span></div><div><span class="l">양쪽에서 다르게 고친 것</span><span class="a">${C.conf.length}건</span></div><div><span class="l">중복 의심</span><span class="a ${C.dup.length ? 'v48orange' : ''}">${C.dup.length}건</span></div></div>
    ${C.conf.length ? `<details class="v45det" open><summary>양쪽에서 다르게 고친 것 ${C.conf.length}건</summary>${C.conf.map((c) => `<div class="v48cf"><div class="v48two"><div><span class="sub small">이 기기</span><span>${v48TxLine(Store.get('tx', c.id))}</span></div><div><span class="sub small">백업</span><span>${v48TxLine(inc.get(c.id))}</span></div></div>${seg(c.id, [['here', '이 기기 것'], ['bk', '백업 것'], ['auto', '나중에 고친 쪽']])}</div>`).join('')}</details>` : ''}
    ${C.dup.length ? `<details class="v45det" open><summary>중복 의심 ${C.dup.length}건 · 같은 날 · 같은 금액 · 같은 가게</summary>${C.dup.map((d) => `<div class="v48cf"><div class="v48two"><div><span class="sub small">이 기기</span><span>${v48TxLine(Store.get('tx', d.here))}</span></div><div><span class="sub small">백업 (새로 들어옴)</span><span>${v48TxLine(inc.get(d.id))}</span></div></div>${seg(d.id, [['one', '하나만 남기기'], ['both', '둘 다']])}</div>`).join('')}<span class="sub small">[하나만 남기기]는 백업에서 들어온 쪽을 휴지통으로 보내요.</span></details>` : ''}
    <div class="drow v48ba"><span class="sub">합친 뒤 ${+todayStr().slice(5, 7)}월 지출</span><b class="${big ? 'v48orange' : ''}">${won(C.before)}원 → ${C.after == null ? '?' : won(C.after) + '원'}${big ? ` (${C.after > C.before ? '+' : '−'}${won(Math.abs(C.after - C.before))})` : ''}</b></div>
    ${big ? `<span class="small v48orange">지출이 크게 바뀌어요. 위 중복 의심 · 다르게 고친 것을 확인해 주세요.</span>` : ''}</div>`;
}
viewBackupDlg = (function (orig) {
  return function (D) {
    let h = orig(D);
    try {
      if (D.type === 'restore' && D.step === 'confirm' && D.plan && !D.plan.tooNew && (D.choice || 'merge') === 'merge' && D.payload) {
        h = h.replace(/<div class="mcount">[\s\S]*?<\/div><\/div>/, v48CmpHtml(D))
          .replace(/(<button class="btn ink" data-act="mergeYes"[^>]*>)([^<]*)(<\/button>)/, (m, a, t, c) => `${a}${S.busy ? t : '확인하고 합치기'}${c}`);
      }
    } catch (e) { /* 그대로 */ }
    return h;
  };
})(viewBackupDlg);
applyMerge = (function (orig) {
  return async function () {
    const D = S.dialog; let ba = null;
    if (D && D.type === 'restore' && D.v48cmp) { D.plan = v48AdjPlan(D); ba = { a: D.v48cmp.before, b: null }; }
    else if (D && D.type === 'restore') { ba = { a: v48MonthOut(), b: null }; }
    await orig();
    if (ba && S.dialog && S.dialog.type === 'sfMerged') { TXC.v = -1; ba.b = v48MonthOut(); ba.warn = v48Big(ba.a, ba.b); S.dialog.v48ba = ba; if (!S.dialog.preName) S.dialog.preName = '없음 (백업하지 않기)'; render(); }
  };
})(applyMerge);

/* ═════════ 6. 그래프: 막대 위 짧은 금액 · 아래 표 · 막대 누르면 내역 ═════════ */
const v48Short = (v) => { const a = Math.abs(v); return a >= 1e8 ? `${Math.round(a / 1e7) / 10}억` : a >= 1e4 ? `${Math.round(a / 1e4)}만` : a ? won(a) : ''; };
v43Bars = function (items, o) {
  o = o || {}; const P = gPal(), n = items.length, two = items.some((i) => i.b != null) && o.two !== false;
  const W = Math.max(320, n * (two ? 64 : 48) + 40), H = 230, top = 30, bot = 30, ch = H - top - bot;
  const mx = Math.max(1, ...items.map((i) => Math.max(i.a || 0, i.b || 0))), lmx = Math.max(1, ...items.map((i) => Math.abs(i.line || 0)));
  const bw = (W - 40) / n, y = (v) => top + ch - (v / mx) * ch, ly = (v) => top + ch - (Math.max(0, v) / lmx) * ch;
  const lab = (cx, v, c) => (v ? `<text x="${cx}" y="${y(v) - 4}" text-anchor="middle" font-size="10" fill="${c}" class="v48bl">${v48Short(v)}</text>` : '');
  const bars = items.map((it, i) => { const x0 = 30 + i * bw, w = two ? bw * 0.34 : bw * 0.56, act = it.act ? `data-act="${it.act}" ${it.ds || ''} style="cursor:pointer" role="button" aria-label="${esc(it.lab)} 내역"` : '';
    const xa = two ? x0 + bw * 0.14 : x0 + bw * 0.22, xb = x0 + bw * 0.52;
    return `<g ${act}><rect x="${x0}" y="0" width="${bw}" height="${H}" fill="transparent"/>${it.a ? `<rect x="${xa}" y="${y(it.a)}" width="${w}" height="${top + ch - y(it.a)}" rx="3" fill="${P[1]}"/>${lab(xa + w / 2, it.a, '#5F5E62')}` : ''}${two && it.b ? `<rect x="${xb}" y="${y(it.b)}" width="${w}" height="${top + ch - y(it.b)}" rx="3" fill="${P[4]}"/>${lab(xb + w / 2, it.b, '#5F5E62')}` : ''}<text x="${x0 + bw / 2}" y="${H - 10}" text-anchor="middle" font-size="12" fill="#77767A">${esc(it.lab)}</text></g>`; }).join('');
  const hasLine = items.some((i) => i.line != null);
  const line = hasLine ? `<polyline points="${items.map((it, i) => `${30 + i * bw + bw / 2},${ly(it.line || 0)}`).join(' ')}" fill="none" stroke="${P[3]}" stroke-width="2"/>${items.map((it, i) => `<circle cx="${30 + i * bw + bw / 2}" cy="${ly(it.line || 0)}" r="3" fill="${P[3]}"/>`).join('')}` : '';
  const legend = o.legend ? `<div class="v43leg">${o.legend.map(([c, t]) => `<span><i style="background:${P[c]}"></i>${t}</span>`).join('')}</div>` : '';
  const names = o.legend ? o.legend.map(([, t]) => t) : [o.label || '금액'];
  const cols = [['a', names[0]], ...(two ? [['b', names[1] || '지출']] : []), ...(hasLine ? [['line', names[2] || '잔액']] : [])];
  const table = o.table === false ? '' : `<div class="v48tw"><table class="v48gt"><thead><tr><th></th>${cols.map(([, t]) => `<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>${items.map((it) => `<tr ${it.act ? `data-act="${it.act}" ${it.ds || ''} role="button" tabindex="0"` : ''}><th>${esc(it.lab)}</th>${cols.map(([k]) => `<td>${it[k] == null ? '—' : (it[k] < 0 ? '−' : '') + won(it[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  return `${legend}<div class="v43barwrap"><svg viewBox="0 0 ${W} ${H}" width="${Math.max(W, 320)}" height="${H}" class="v43bars" role="img" aria-label="${esc(o.label || '막대 그래프')}"><line x1="28" y1="${top + ch}" x2="${W - 8}" y2="${top + ch}" stroke="#E7E7E3"/>${bars}${line}</svg></div>${table}`;
};
// 가족별 비교: 막대를 누르면 그 사람 원형 + [내역 보기]
viewFlowCards = (function (orig) {
  return function (L) {
    const h = orig(L), sel = S.v43FamSel;
    return sel ? h.replace(/(<b class="sub">[^<]*· 계정별<\/b>)/, `$1<button class="btn" data-act="v43PersonGo" data-id="${sel}">${esc(famName(sel))} 내역 보기</button>`) : h;
  };
})(viewFlowCards);

/* ═════════ 7. 설정: 아이콘 타일 · 옮긴 기능은 한 줄로 접기 ═════════ */
const V48_SET = [
  ['ledger', '장부 · 가족', 'book-open', '장부 이름 · 가족 · 통장 · 홈 꾸미기', ['장부', '장부 주인 · 가족', '홈', '기억할 것', '계획 · 보안']],
  ['lock', '보안 · 잠금', 'lock', '비밀번호 · 잠금 · 보안 점검', ['보안 · 잠금']],
  ['bk', '백업', 'upload', '백업 저장 · 불러오기 · 되돌릴 지점', ['자료']],
  ['theme', '색상 테마', 'palette', '테마 · 글자 크기 · 수입/지출 색', ['색 · 입력', '화면', '색']],
  ['def', '기본값', 'sliders', '계정 · 결제수단 · 사용할 기능', ['분류 · 결제', '카드', '기능']],
  ['help', '도움말', 'info', '계산은 이렇게 해요 · 계산 확인 · 앱 정보', ['자료 점검', '앱 정보']]
];
function v48SetSections(h) {
  const secs = []; const re = /<section class="card"[^>]*>\s*<h2 class="h2"[^>]*>([^<]*)<\/h2>[\s\S]*?<\/section>/g; let m;
  while ((m = re.exec(h))) secs.push({ t: m[1].trim(), html: m[0] });
  return secs;
}
viewSettings = (function (orig) {
  return function () {
    let h = orig(); if (!f10Home()) return v48AddBkRows(h);
    h = v48AddBkRows(h);
    // 옮긴 기능: 한 줄로 접기
    const mv = []; h = h.replace(/<button class="row" data-act="v46GoMoved"[\s\S]*?<\/button>/g, (r) => { mv.push(r); return ''; });
    const moved = mv.length ? `<details class="v48moved"><summary>옮긴 기능 ${mv.length}개 보기 ▾</summary><section class="card" style="padding:4px 22px">${mv.join('')}</section></details>` : '';
    const files = (h.match(/<input type="file"[^>]*>/g) || []).join('');
    const secs = v48SetSections(h).filter((s) => /<button class="row"|<div class="seg"|<input/.test(s.html.replace(/<h2[\s\S]*?<\/h2>/, '')));
    const grp = (k) => { const G = V48_SET.find((g) => g[0] === k); const named = secs.filter((s) => G[4].includes(s.t)); if (k === 'def') named.push(...secs.filter((s) => !V48_SET.some((g) => g[4].includes(s.t)))); return named; };
    const sel = S.v48set;
    if (sel === 'all') return `<div class="stack" style="max-width:820px">${secs.map((s) => s.html).join('')}${moved}${files}</div>`;
    if (sel && V48_SET.some((g) => g[0] === sel)) {
      const G = V48_SET.find((g) => g[0] === sel);
      const help = sel === 'help' ? `<section class="card" style="padding:16px 22px 4px"><h2 class="h2" style="font-size:${px(17)};margin-bottom:4px">도움말</h2><button class="row" data-act="v48GoRules"><span class="k">계산은 이렇게 해요</span><span class="v">수입 · 지출 · 통장 잔액을 세는 규칙</span>${ic('chevron-right', 18, 'var(--sub)')}</button></section>` : '';
      return `<div class="stack" style="max-width:820px"><button class="linkbtn v48setback" data-act="v48SetGo" data-v="">${ic('chevron-left', 18)}설정</button><h2 class="h2">${ic(G[2], 20)} ${G[1]}</h2>${help}${grp(sel).map((s) => s.html).join('') || '<div class="empty">여기에는 아직 없어요.</div>'}${files}</div>`;
    }
    return `<div class="stack" style="max-width:820px"><div class="v48tiles">${V48_SET.map(([k, t, icn, d]) => `<button class="v48tile" data-act="v48SetGo" data-v="${k}">${ic(icn, 26)}<b>${t}</b><span class="sub small">${d}</span></button>`).join('')}</div>${moved}<button class="linkbtn" data-act="v48SetGo" data-v="all">모든 설정 한 화면에 보기</button>${files}</div>`;
  };
})(viewSettings);
// 뒤로가기 · 설정으로 들어오기: app.js back() · go()에서 S.v48set을 비움

/* ═════════ 8. 「여기까지 맞음」 선: 맞춘 기록과 그 뒤 새 기록의 경계 ═════════ */
// 최신순이면 맞춘 기록 위, 과거순이면 아래 (v46은 늘 아래였어요)
bankTable = (function (orig) {
  return function (L, id) {
    let h = orig(L, id); const b = bankOf(id); if (!b || !f10Home() || !chkOf(b).length) return h;
    const s = colSortOf('bank:' + id, 'date'); if (s.c !== 'date' || s.d !== 'desc') return h; // 과거순(▲)은 그대로 아래
    chkOf(b).forEach((c) => {
      const line = new RegExp(`(<div class="(?:bk2|bkrow)[^"]*" data-act="openTx" data-id="${c.txId}"[\\s\\S]*?)(<button class="v46chk[^"]*" id="chk-${c.txId}"[\\s\\S]*?</button>)`);
      h = h.replace(line, (m, row, ln) => `${ln}${row}`);
    });
    return h;
  };
})(bankTable);
// 카드 명세서 「명세서와 맞춤」 선도 같게: 그 달 명세서 기록과 그 뒤 기록의 경계
viewCardStmt = (function (orig) {
  return function (L) {
    let h = orig(L); if (!f10Home()) return h;
    try {
      const c = payOf(S.cardSel); const ym = typeof cardYM === 'function' ? cardYM() : todayStr().slice(0, 7);
      const ok = c && (c.stmtOk || {})[ym]; if (!ok) return h;
      const line = `<div class="v46chk v48cline"><span class="v46ct">✓ ${ok.slice(5).replace('-', '.')} 명세서와 맞춤 · 여기까지</span></div>`;
      // 명세서 줄은 늘 최신순 → 맞춘 기록 위(맨 위)에 선. 과거순으로 보여 줄 때는 아래.
      const rows = h.match(/<button class="lrow v9srow"[\s\S]*?<\/button>/g); if (!rows || !rows.length) return h;
      const old = S.v48stmtOld === true;
      return old ? h.replace(rows[rows.length - 1], rows[rows.length - 1] + line) : h.replace(rows[0], line + rows[0]);
    } catch (e) { return h; }
  };
})(viewCardStmt);

/* ═════════ 9. 카드별 사용: 넓은 화면 2~3칸 타일 · 휴대폰 한 칸 두 줄 ═════════ */
function v48CardTile(c) {
  const R = curUseRange(c), use = cardUseRange(c, R), goal = +c.perfGoal || 0, pct = goal ? Math.min(100, Math.round((use / goal) * 100)) : 0;
  const need = !goal || (c.cardType !== 'check' && !c.billingDay);
  return `<div class="v48ct"><button class="v48ctb" data-act="v9CardOpen" data-id="${c.id}"><span class="v48ct1"><b>${esc(c.name)}</b><b class="${use ? 'neg' : ''}">${use ? '−' : ''}${won(use)}원</b></span>
    <span class="v48ct2"><span class="sub small">${R[0].slice(5).replace('-', '.')} ~ ${R[1].slice(5).replace('-', '.')}</span>${goal ? `<span class="sub small">${use >= goal ? '목표 달성 ✓' : `${v48Short(use) || 0} / ${v48Short(goal)}`}</span>` : ''}</span>
    ${goal ? `<span class="gbar"><i style="width:${pct}%"></i></span>` : ''}</button>${need ? `<button class="linkbtn v48ctset" data-act="editCard" data-id="${c.id}">기간·목표 정하기 ›</button>` : ''}</div>`;
}
viewHome3 = (function (orig) {
  return function (L, a) {
    const h = orig(L, a); if (!f10Home()) return h;
    return h.replace(/(<section class="h3card v41hb"><div class="h3ch"><b>카드별 사용<\/b>[\s\S]*?<\/div>)[\s\S]*?(<\/section>)/, (m, p1, p3) => { const cs = cardsOpen().filter((c) => cardUseRange(c, curUseRange(c)) || c.perfGoal); return `${p1}${cs.length ? `<div class="v48cgrid">${cs.map(v48CardTile).join('')}</div>` : '<span class="sub small">이번 이용 기간 사용이 없어요.</span>'}${p3}`; });
  };
})(viewHome3);
viewCards9 = (function (orig) {
  return function (L) {
    let h = orig(L); if (!f10Home()) return h;
    cardsOpen().forEach((c) => { if (!(+c.perfGoal) || (c.cardType !== 'check' && !c.billingDay)) h = h.replace(new RegExp(`(<div class="v9card"><button class="v9cbtn" data-act="v9CardOpen" data-id="${c.id}">[\\s\\S]*?</button>)`), `$1<button class="linkbtn v48ctset" data-act="editCard" data-id="${c.id}">기간·목표 정하기 ›</button>`); });
    const i = h.indexOf('<div class="v9card">'), j = h.indexOf('<div style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn" style="flex:1 1 200px;min-height:52px" data-act="goAddCard">');
    return i >= 0 && j > i ? `${h.slice(0, i)}<div class="v48cgrid v48cg9">${h.slice(i, j)}</div>${h.slice(j)}` : h;
  };
})(viewCards9);

/* ═════════ 10. 도움말 「계산은 이렇게 해요」 (계산_규칙표 2026-11-30을 쉬운 말로) ═════════ */
const V48_RULES = [
  ['기본', [
    ['수입 · 지출', '내 돈이 실제로 들어오고 나간 것만 수입 · 지출로 세요.'],
    ['기록만', '합계에 안 들어가요. 다만 통장 · 현금이 실제로 움직였으면 잔액에는 들어가요.'],
    ['장부에만 (무출금)', '지출로는 세지만 통장 잔액은 그대로예요.'],
    ['통장 간 이체 · 적금 넣기', '수입 · 지출이 아니에요. 통장끼리 돈만 옮겨요.'],
    ['카드값 결제', '지출이 아니에요(쓴 날 이미 지출로 셌어요). 결제일에 통장만 줄어요.'],
    ['신용카드 · 체크카드', '쓴 날 지출이에요. 체크카드는 그날 통장도 줄어요.']
  ]],
  ['정산할 돈', [
    ['대신 냄 · 빌려줌', '나갈 때 지출(정산 전)이고 통장이 줄어요.'],
    ['└ 돌려받음', '받은 만큼 그 지출에서 빼요. 통장은 늘고, 수입은 아니에요.'],
    ['└ 못 받음 · 안 받기로', '지출로 남고, 고른 「내 지출」 계정으로 옮겨요.'],
    ['└ 더 받은 돈 [수입으로]', '더 받은 만큼만 수입이에요.'],
    ['받으면 총액에서 빼기 계정', '낼 때 지출, 돌려받으면 낸 돈 · 받은 돈 모두 「기록만」(수입 아님). 통장은 실제대로.'],
    ['빌림 ① 가족이 냄 · 대신 내 줌', '그때는 기록만이에요. 갚은 날 지출(통장 · 현금 줄어요). 안 갚기로 하면 아무것도 안 바뀌어요.'],
    ['빌림 ② 통장으로 빌림', '통장만 늘고 수입이 아니에요. 갚을 때도 통장만 줄고 지출이 아니에요.']
  ]],
  ['보험', [
    ['병원비', '「의료비」 지출이에요. 보험금을 받아도 그대로예요.'],
    ['받은 보험금', '「보험금」 수입이에요(고른 통장이나 현금으로).'],
    ['실제 부담', '의료비 − 보험금 으로 따로 보여 줘요.'],
    ['보험사', '고를 때만 들어가요. 안 고르면 「보험사 미정」 · 받을 때 정해요.']
  ]],
  ['그 밖에', [
    ['맞바꿈', '무입금 + 무출금이라 수입 · 지출 통계에는 들어가고 잔액은 그대로예요.'],
    ['나누기', '한 번 낸 돈을 사람 · 계정별로 나눠 세요. 통장에서는 한 줄이에요.'],
    ['어느 길로 해도 같아요', '새로 넣기 · 고치기 · 받음 · 취소 · 지우기 · 되돌리기 · 백업 합치기 모두 같은 결과가 되게 맞춰요.'],
    ['친구회', '회비 30,000원 · 미수금 · 생일(제16조) · 결혼 축의금 · 대출 · 두 통장 · 맞바꿈은 친구회 규칙대로 세요.']
  ]]
];
function viewRules48() {
  return `<div class="stack" style="max-width:820px"><div class="infoline">${ic('info', 18)}홈 · 목록 · 계정별 · 검색 · 달력 · 통장 · 카드 · PDF가 모두 이 규칙으로 같은 숫자를 보여 줘요. 설정 → 도움말 → [계산 확인]에서 화면마다 비교할 수 있어요.</div>
    ${V48_RULES.map(([t, L]) => `<section class="card card-pad v48rule"><b>${t}</b>${L.map(([k, v]) => `<div class="v48rr"><span class="k">${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</section>`).join('')}
    <button class="btn" data-act="v45GoCalc">계산 확인 열기</button></div>`;
}
screenBody = (function (orig) { return function (L) { if (S.screen === '계산 규칙' && f10Home()) return viewRules48(); return orig(L); }; })(screenBody);
Object.assign(PARENT, { '계산 규칙': '설정' });
// 계산 확인 화면에서도 바로 가기
viewCalcCheck = (function (orig) { return function (...a) { const h = orig(...a); return f10Home() ? h.replace(/^(<div class="stack"[^>]*>)/, `$1<button class="linkbtn" style="align-self:flex-start" data-act="v48GoRules">계산은 이렇게 해요 (규칙) ›</button>`) : h; }; })(viewCalcCheck);

/* ═════════ 창 · 입력 · 버튼 ═════════ */
function viewV48Dlg(D) { if (D.type === 'v48Pts') return viewV48Pts(); return ''; }
onV46Input = (function (orig) {
  return function (el) {
    const k = el.dataset && el.dataset.v48;
    if (k === 'insPick') { if (!el.value) return true; (async () => { const it = await v48InsSet(el.dataset.id, el.value); render(); toast(`보험사: ${el.value}`, { items: it ? [it] : [] }); })(); return true; }
    if (k === 'medA' || k === 'medB') { S.v46med[k === 'medA' ? 'a' : 'b'] = el.value; render(); return true; }
    return orig(el);
  };
})(onV46Input);
const V48_ACT = {
  v48InsNone: async (el) => { const it = await v48InsSet(el.dataset.id, INS_NONE); render(); toast('보험사 미정으로 바꿨어요', { items: it ? [it] : [] }); },
  v48InsOk: async (el) => { const r = Store.get('recv', el.dataset.id); if (!r) return; const it = await v48InsSet(r.id, r.who); render(); toast(`보험사 ${r.who} 그대로 둘게요`, { items: it ? [it] : [] }); },
  v48InsAllNone: async () => { const items = []; for (const r of v48AutoIns()) { const it = await v48InsSet(r.id, INS_NONE); if (it) items.push(it); } render(); toast(`${items.length}건을 보험사 미정으로 바꿨어요`, { items }); },
  v48MedP: (el) => { S.v46med.p = el.dataset.v; S.v46med.chk = {}; render(); },
  v48DlToggle: () => { const D = v48Ctx() || S.dialog; if (!D) return; D.dl = !(D.dl != null ? D.dl : v48AutoDl()); render(); },
  v48AutoDl: async () => { await f10Save({ v48autoDl: !v48AutoDl() }); render(); toast(v48AutoDl() ? '큰 일 전에 백업 파일도 내려받아요' : '큰 일 전에는 앱 안 「되돌릴 지점」에만 저장해요'); },
  v48PtsOpen: () => { S.dialog = { type: 'v48Pts' }; render(); },
  v48PtAsk: (el) => { S.dialog.ask = el.dataset.id; render(); },
  v48PtGo: () => { if (!S.busy && S.dialog && S.dialog.ask) v48PtRestore(S.dialog.ask); },
  v48Pick: (el) => { const D = S.dialog; if (!D || !D.v48cmp) return; D.v48cmp.pick[el.dataset.id] = el.dataset.v; D.v48cmp.after = v48AfterOut(D); render(); },
  v48GoCalc: () => { S.dialog = null; go('계산 방식'); },
  v48SetGo: (el) => { S.v48set = el.dataset.v || ''; render(); },
  v48GoRules: () => go('계산 규칙')
};
// 「백업하지 않기」 체크칸: 창 · 계산 방식 화면 둘 다 (예전 bkToggle은 창만 받음)
V48_ACT.bkToggle = () => { const D = v48Ctx(); if (!D) return; D.bk = D.bk === false; render(); };
