// 주민가계부 — 상태 · 화면 틀 · 이동 · 누르기 처리 · 시작
'use strict';

const $app = document.getElementById('app');

/* ───────── 화면 설정 (기기마다 따로 기억: 글자 크기 · 색) ───────── */
const VIEW_KEY = 'jangbu.view';
const view = Object.assign({ fs: '보통', theme: '먹색', pal: '세이지 뮤트', inC: DATA.DEFAULT_IN, outC: DATA.DEFAULT_OUT, lastLedger: null, colorV: 0 }, readJSON(VIEW_KEY));
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
function saveView() { try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch (e) { /* 저장 안 돼도 화면은 그대로 */ } }
// 기본 색이 바뀜(수입 파랑/지출 빨강 → 수입 빨강/지출 파랑). 예전 기본 그대로 쓰던 기기만 새 기본으로. 직접 고른 색은 그대로.
if (view.colorV !== 2) {
  if (view.inC === '#3B5F8F' && view.outC === '#B5473F') { view.inC = DATA.DEFAULT_IN; view.outC = DATA.DEFAULT_OUT; }
  view.colorV = 2; saveView();
}
// 이 기기 이름 (백업 파일 이름에 들어감, 4-10)
function deviceName() { return view.device || (window.innerWidth < 600 ? '휴대폰' : window.innerWidth < 1024 ? '탭' : '노트북'); }

// 장부 종류 보이기 (4-27, 이 기기에만): 끈 종류는 잠금 화면 목록·새 장부 만들기에서 숨김. 장부와 자료는 그대로.
const typeVisible = (t) => !view.types || view.types[t] !== false;
const visibleLedgers = () => S.ledgers.filter((l) => typeVisible(l.type));

// 색 설정은 장부마다 따로 (v35): view.colorsBy[장부 id] = { theme, pal, inC, outC } · 이 기기에만
// 친구회는 처음에 디자인 규칙 v2(먹색 바탕 · 수입 빨강 · 지출 파랑 · 세이지), 가계부는 지금까지 쓰던 색 그대로
const CLUB_V2 = { theme: '먹색', pal: '세이지 뮤트', inC: '#B5473F', outC: '#3B5F8F' };
function lv(k) {
  const c = typeof Store !== 'undefined' && Store.isOpen && Store.isOpen() && S && S.mode === 'app' ? Store.current() : null;
  if (k === 'pal' && c && c.type !== 'club') return '세이지 뮤트'; // v40: 그래프 · 계정 아이콘은 색상 테마 단계 (초록 없음)
  const own = c && view.colorsBy && view.colorsBy[c.id];
  if (own && own[k] != null) return own[k];
  return c && c.type === 'club' ? CLUB_V2[k] : view[k];
}
function lvSet(o) {
  const c = typeof Store !== 'undefined' && Store.isOpen && Store.isOpen() && S.mode === 'app' ? Store.current() : null;
  if (!c) { Object.assign(view, o); saveView(); return; }
  view.colorsBy = { ...(view.colorsBy || {}), [c.id]: { ...((view.colorsBy || {})[c.id] || {}), ...o } }; saveView();
}
function applyView() {
  const T = DATA.THEMES[lv('theme')] || DATA.THEMES['먹색'];
  const r = document.documentElement.style;
  r.setProperty('--bg', T.bg); r.setProperty('--sf', T.sf); r.setProperty('--ink', T.ink);
  r.setProperty('--sub', T.sub); r.setProperty('--line', T.line); r.setProperty('--soft', T.soft);
  r.setProperty('--in', lv('inC')); r.setProperty('--out', lv('outC'));
  document.documentElement.dataset.book = S && S.mode === 'app' && Store.current() ? Store.current().type : ''; // 친구회 색 v2 (css [data-book="club"])
  r.setProperty('--fs', DATA.FONT_SIZES[view.fs] || 1);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', T.bg);
  if (typeof th10Apply === 'function') th10Apply(); // v40 색상 테마 (장부마다)
}

/* ───────── 상태 ───────── */
const now0 = new Date();
const S = {
  mode: 'boot',        // boot · create · lock · app
  ledgers: [], lockSel: null, createName: '',
  screen: '홈', hist: [], fwd: [],
  period: '이번 달', custom: null,
  calY: now0.getFullYear(), calM: now0.getMonth(), calSel: now0.getDate(),
  listYM: todayStr().slice(0, 7), listF: {}, detail: null, selMode: false, picked: {},
  acctKind: 'out', acctYM: todayStr().slice(0, 7),
  editKind: 'out', editAccId: null,
  bankId: null, sepId: null, banksFold: false, lastBank: null, lastTo: null,
  cardSel: null, cardAdd: null, cardPeriod: '이번 달', cardScope: '이 카드', cardCustom: null, showClosedCards: false, acctBasis: 'use',
  imp: null, uncTotal: null, uncSkip: [], uncLast: null, uncAll: false, uncAuto: true,
  f: null,             // 입력 시트 (form.js)
  merOpen: false, merList: [], lastPay: null,
  dialog: null, busy: false, version: '',
  bundle: { on: false, openerId: null, items: {}, hasKey: false }, // 이 기기 함께 열기 (switch.js)
  lockAll: true, lockMsg: ''
};

// 메뉴 5개: 장부 종류마다 (친구회: 홈 · 회원 · 목록 · 모임 · 설정)
function navList() { const c = Store.current(); return c && c.type === 'club' && typeof CLUB_NAV !== 'undefined' ? CLUB_NAV : DATA.NAV; }
function layout() {
  const w = window.innerWidth;
  return w < 600 ? 'phone' : w < 1024 ? 'compact' : 'wide';
}

/* ───────── 알림 띠 (토스트) + 되돌리기 ───────── */
let toastTimer = null, lastUndo = null;
function toast(msg, undo) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); }
  $app.appendChild(el);
  lastUndo = undo || null;
  if (undo && typeof logUndo === 'function') logUndo(msg, undo); // 「최근 한 일」에 적기 (undo2.js · v35)
  el.innerHTML = ic('check', 18) + `<span>${esc(msg)}</span>` + (undo ? '<button class="undobtn" data-act="undo">되돌리기</button>' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.remove(); lastUndo = null; }, undo ? 6000 : 2600);
}
async function doUndo() {
  const u = lastUndo; if (!u) return;
  lastUndo = null;
  if (u.logId && typeof undoRun === 'function') { const e = undoLog().list.find((v) => v.id === u.logId); if (e && !e.undone) { await undoRun([e]); render(); toast('되돌렸어요'); return; } }
  for (const it of u.items) {
    if (it.before) await Store.put(it.col, it.before, u.keepTime);
    else await Store.remove(it.col, it.id, u.keepTime);
  }
  render(); toast('되돌렸어요');
}
const soon = (what, step) => toast(`${what}은(는) ${step}단계에서 만들어요`);

/* ───────── 문제가 생겼을 때: 늘 화면에 「문제가 생겼어요」 + [다시 시도] + [오류 내용 복사] ───────── */
let errRetry = null, errDetail = '', errShowing = false;
function showError(err, retry) {
  try { console.error(err); } catch (e0) { /* 그대로 */ }
  const msg = (err && (err.message || err.reason)) || String(err || '알 수 없는 문제');
  errDetail = [
    '[장부 앱 오류]',
    `앱 버전: ${S.version || '?'}`,
    `시각: ${new Date().toLocaleString('ko-KR')}`,
    `화면: ${S.mode || ''} / ${S.screen || ''}${S.f ? ' / 입력 창' : ''}${S.imp && S.imp.step ? ' / 파일 ' + S.imp.step : ''}`,
    `기기: ${navigator.userAgent}`,
    `화면 크기: ${innerWidth}×${innerHeight}`,
    `오류: ${msg}`,
    err && err.stack ? String(err.stack).slice(0, 2000) : ''
  ].join('\n');
  errRetry = typeof retry === 'function' ? retry : null;
  S.busy = false;
  if (S.imp && (S.imp.step === 'loading')) S.imp = { step: 'drop' };
  if (S.xl && (S.xl.step === 'loading' || S.xl.step === 'saving')) S.xl = { step: 'drop' };
  S.dialog = { type: 'error', msg, canRetry: !!errRetry };
  if (errShowing) return; // 오류 창을 그리다 또 오류가 나면 되풀이하지 않음
  errShowing = true;
  try { render(); }
  catch (e2) {
    // 화면 그리기 자체가 안 될 때도 알림은 보이게
    $app.insertAdjacentHTML('beforeend', `<div class="dim"><div class="dlg" role="alertdialog"><h2 class="dlg-title">문제가 생겼어요</h2><div class="warnbox" style="word-break:break-all">${esc(msg)}</div><div class="dlg-btns"><button class="btn" data-act="errCopy">오류 내용 복사</button><button class="btn ink" data-act="errReload">앱 다시 열기</button></div></div></div>`);
  } finally { errShowing = false; }
}
/** 동작 하나를 실행하고, 실패하면(바로든 나중이든) 늘 오류 창을 띄움 */
function safeRun(f, retry) {
  try {
    const r = f();
    if (r && typeof r.then === 'function') r.catch((er) => showError(er, retry || f));
    return r;
  } catch (er) { showError(er, retry || f); }
}
window.addEventListener('error', (e) => {
  if (e.filename && !e.filename.startsWith(location.origin)) return; // 브라우저 확장 등 바깥 것은 무시
  if (/ResizeObserver/.test(e.message || '')) return;
  if (!e.error && !e.message) return;
  showError(e.error || new Error(e.message));
});
window.addEventListener('unhandledrejection', (e) => showError(e.reason || new Error('처리하지 못한 오류')));
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove(); return ok;
  }
}

/* ───────── 그리기 ───────── */
function render() {
  try { if (applyView.lid !== ((S.mode === 'app' && Store.current() || {}).id || '') || applyView.mode !== S.mode) { applyView.lid = (S.mode === 'app' && Store.current() || {}).id || ''; applyView.mode = S.mode; applyView(); } } catch (e) { /* 그대로 */ }
  const L = layout();
  $app.className = (S.mode === 'app' ? '' : 'gatewrap ') + (L === 'phone' ? 'phone compact' : L);
  const prev = $app.querySelector('.content');
  const keep = prev && prev.dataset.screen === S.screen ? prev.scrollTop : 0;
  const sb = $app.querySelector('.sheet-body');
  const keepSheet = sb ? sb.scrollTop : 0;
  // 대화 상자를 다시 그려도 보던 자리 · 치던 칸 그대로 (휴대폰에서 칸 하나 넣을 때마다 맨 위로 튀던 것 고침, v25)
  const dl = $app.querySelector('.dlg'), keepDlg = dl && S.dialog === lastDlg ? dl.scrollTop : null;
  const fk = focusKeyOf(document.activeElement);
  const toastEl = document.getElementById('toast');
  let html = '';
  if (S.mode === 'boot') html = '<div class="boot">여는 중…</div>';
  else if (S.mode === 'create') html = viewCreate();
  else if (S.mode === 'lock') html = S.lockAll && bundleReady().length ? viewLockAll() : viewLock();
  else html = viewApp(L);
  if (S.mode === 'app' && S.f) html += viewSheet();
  if (S.dialog) html += S.dialog.type === 'switch' && S.mode === 'app' ? viewSwitchPop(L) : viewDialog();
  $app.innerHTML = html;
  if (toastEl) $app.appendChild(toastEl);
  const c = $app.querySelector('.content');
  if (c) c.scrollTop = keep;
  const sb2 = $app.querySelector('.sheet-body');
  if (sb2) sb2.scrollTop = keepSheet;
  if (S.f) fillSheet();
  enhancePw($app); // 비밀번호 칸: 강도 · Caps Lock · 보기 (sec.js)
  enhanceDates($app); // 날짜 칸을 [연][월][일] 자동 이동 칸으로 (datebox.js)
  if (typeof f10AfterRender === 'function') f10AfterRender(); // v40 결제 고르기 이름 · 테마
  if (sb2) sb2.scrollTop = keepSheet; // 입력 시트 내용을 다 채운 뒤 다시 맞춤 (채우기 전엔 짧아서 위로 잘렸음)
  placeSwitchPop();
  const dl2 = $app.querySelector('.dlg');
  const sameDlg = !!S.dialog && S.dialog === lastDlg;
  if (dl2 && keepDlg != null && sameDlg) dl2.scrollTop = keepDlg;
  // 처음 열 때만 자동으로 칸에 들어감. 같은 창을 다시 그릴 때는 치던 칸으로 돌아가고, 그 칸이 가려지지 않게만 살짝 맞춤
  let back = sameDlg && fk ? $app.querySelector(fk.sel) : null;
  if (back && fk.seg) back = back.previousElementSibling && back.previousElementSibling.querySelector(`.dseg.${fk.seg}`); // 날짜 칸은 그 [연][월][일] 칸으로
  if (back) { back.focus({ preventScroll: true }); try { if (fk.pos != null && back.setSelectionRange) back.setSelectionRange(fk.pos, fk.pos); } catch (e) { /* 그대로 */ } if (fk.seen) keepInView(back); }
  else if (!sameDlg || !S.dialog) {
    const af = $app.querySelector('[data-autofocus]');
    if (af && (L !== 'phone' || S.mode === 'lock' || S.dialog)) af.focus();
  }
  lastDlg = S.dialog;
}
let lastDlg = null;
// 지금 치고 있는 칸을 다시 찾을 수 있는 이름표 (data-* · name)
function focusKeyOf(el) {
  if (!el || !$app.contains(el) || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.type === 'hidden') return null;
  if (el.classList.contains('dseg')) { const hid = el.closest('.dbx') && el.closest('.dbx').nextElementSibling; const k = hid && focusKeyOf(hid); return k ? { sel: k.sel, seg: el.dataset.dseg, pos: null, seen: true } : null; }
  const attrs = [...el.attributes].filter((a) => /^data-(?!autofocus|prev|dbx)/.test(a.name) || a.name === 'name').map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  if (!attrs) return null;
  let pos = null; try { pos = el.selectionStart; } catch (e) { pos = null; }
  // 보이던 칸만 다시 그린 뒤 보이게 맞춤 (내려서 다른 곳을 보고 있으면 그 자리 그대로)
  const box = el.closest('.dlg, .sheet-body, .content'), r = el.getBoundingClientRect(), b = box ? box.getBoundingClientRect() : null;
  const seen = !b || (r.bottom > b.top && r.top < b.bottom);
  return { sel: `${el.tagName.toLowerCase()}${attrs}`, pos, seen };
}
function keepInView(el) {
  const box = el.closest('.dlg, .sheet-body, .content'); if (!box) return;
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (r.top < b.top + 8) box.scrollTop -= (b.top + 8 - r.top);
  else if (r.bottom > b.bottom - 8) box.scrollTop += (r.bottom - b.bottom + 8);
}

/* 장부 만들기 */
function viewCreate() {
  const shown = DATA.LEDGER_TYPES.filter((t) => typeVisible(t.type));
  if (!shown.some((t) => t.ready && t.type === S.createType)) S.createType = (shown.find((t) => t.ready) || {}).type || 'home';
  const T = DATA.LEDGER_TYPES.find((t) => t.type === S.createType);
  const name = S.createName || T.defaultName;
  const types = shown.map((t) => `<button type="button" class="chip ${t.type === S.createType ? 'on' : ''}" ${t.ready ? `data-act="createType" data-t="${t.type}"` : 'disabled'}>${esc(t.label)}${t.ready ? '' : ' · 나중에'}</button>`).join('');
  const preset = S.createPreset || 'all';
  if (!shown.some((t) => t.ready)) {
    return `<div class="gate"><div class="gate-box"><h1 class="gate-title">새 장부 만들기</h1><span class="sub">이 기기에서 보이게 한 장부 종류 중 지금 만들 수 있는 것이 없어요.</span>
      <button class="btn ink big" data-act="showAllTypes">모든 장부 종류 다시 보이기</button>${S.ledgers.length ? '<button class="btn ghost" data-act="toLock">취소</button>' : ''}</div></div>`;
  }
  return `<div class="gate"><form class="gate-box wide" data-form="create" autocomplete="off" novalidate>
    <div style="display:flex;justify-content:center;color:var(--sub)">${ic('book-open', 44)}</div>
    <h1 class="gate-title" style="text-align:center">새 장부 만들기</h1>
    <span class="sub" style="text-align:center;font-size:${px(15)}">모든 내용은 이 기기 안에만, 암호화해서 저장해요.</span>
    <div class="field" style="margin-top:8px"><span class="label">장부 종류</span><div class="chips">${types}</div></div>
    <label class="field"><span class="label">장부 이름</span><input class="input" name="name" maxlength="20" value="${esc(name)}"></label>
    ${S.createType === 'club' ? '' : `<label class="field"><span class="label">이 장부의 주인 이름 <span style="font-weight:400">(꼭 · 「○○○의 ${S.createType === 'hospital' ? '회계장부' : '가계부'}」로 보여요)</span></span><input class="input" name="owner" maxlength="30" value="${esc(S.createOwner || '')}" placeholder="예: 홍길동"></label>`}
    ${S.createType === 'club' ? `<span class="sub small">회원 × 월 회비 · 생일선물 · 모임 지출 · 대출 · 결산표. 시작점 2026년 1월, 월 회비 30,000원으로 시작해요 (설정에서 바꾸기).</span>` : `<div class="field"><span class="label">어떻게 쓸까요?</span>
      <div class="seg"><button type="button" class="${preset === 'simple' ? 'on' : ''}" data-act="createPreset" data-p="simple">간단하게</button><button type="button" class="${preset === 'all' ? 'on' : ''}" data-act="createPreset" data-p="all">전부 쓰기</button></div>
      <span class="sub small">${preset === 'simple' ? '입력·목록·달력·계정별·통장·카드·파일 올리기만 보여요.' : '별도 통장·여행·적금·고정 계획표·금고 등 모든 기능이 보여요.'} 나중에 설정 → 사용할 기능에서 언제든 바꿀 수 있어요.</span></div>
    ${viewCreateCopy()}`}
    <label class="field"><span class="label">비밀번호 <span style="font-weight:400">(4자 이상)</span></span><input class="pw left" type="password" name="pw1" autocomplete="new-password" data-autofocus></label>
    <label class="field"><span class="label">비밀번호 한 번 더</span><input class="pw left" type="password" name="pw2" autocomplete="new-password"></label>
    <div class="warnbox">${ic('circle-alert', 22)}<div><b>비밀번호를 잊으면 아무도 열 수 없어요.</b><br>되찾는 방법이 없어요. 앱을 만든 사람도 열어 줄 수 없어요. 종이에 적어 안전한 곳에 두세요.</div></div>
    <label class="check"><input type="checkbox" name="agree">비밀번호를 잊으면 되찾을 수 없다는 것을 이해했어요</label>
    <div class="err" data-err></div>
    <button class="btn ink big" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? '만드는 중…' : '장부 만들기'}</button>
    ${visibleLedgers().length ? '<button class="btn ghost" type="button" data-act="toLock">취소</button>' : ''}
    <button class="btn ghost" type="button" data-act="pickBackup" data-mode="new">${ic('file-up', 18)}다른 기기의 백업 파일로 만들기</button>
  </form><input type="file" data-backup="new" hidden></div>`;
}

/* 잠금 화면 */
function viewLock() {
  const vis = visibleLedgers();
  if (!vis.length) {
    return `<div class="gate"><div class="gate-box"><div style="display:flex;justify-content:center;color:var(--sub)">${ic('lock', 40)}</div>
      <h1 class="gate-title" style="font-size:${px(24)}">보이는 장부가 없어요</h1><span class="sub">이 기기에서 장부 종류를 모두 숨겼어요. 장부와 자료는 그대로 있어요.</span>
      <button class="btn ink big" data-act="showAllTypes">모든 장부 종류 다시 보이기</button><button class="btn" data-act="toCreate">새 장부 만들기</button></div></div>`;
  }
  const cur = vis.find((l) => l.id === S.lockSel) || vis[0];
  S.lockSel = cur.id;
  const dupName = (l) => vis.filter((x) => sameName(x.name, l.name)).length > 1;
  const nth = (l) => dupName(l) ? ' ' + (vis.filter((x) => sameName(x.name, l.name)).indexOf(l) + 1) : '';
  const books = vis.map((l) => `<span class="bkchip"><button type="button" class="chip ${l.id === cur.id ? 'on' : ''}" style="min-height:40px;font-size:${px(13)}" data-act="pickBook" data-id="${l.id}">${esc(l.name)}${nth(l)}</button><button type="button" class="bkmore" data-act="bkMenu" data-id="${l.id}" aria-label="${esc(l.name)}${nth(l)} 관리">${ic('ellipsis', 18)}</button></span>`).join('');
  return `<div class="gate"><form class="gate-box" data-form="unlock" autocomplete="off">
    <div style="display:flex;justify-content:center;color:var(--sub)">${ic('lock', 40)}</div>
    <h1 class="gate-title">${esc(cur.name)}${dupName(cur) ? nth(cur) : ''}</h1>
    ${dupName(cur) ? `<span class="small" style="color:var(--warn)">이름이 같은 장부가 있어요. 오른쪽 ⋯ → [하나로 합치기]로 정리할 수 있어요.</span>` : ''}
    <span class="sub" style="font-size:${px(15)}">비밀번호를 입력하세요</span>
    <input class="pw" style="margin-top:12px" type="password" name="pw" placeholder="비밀번호" autocomplete="current-password" aria-label="비밀번호" data-autofocus>
    <div class="err" data-err></div>
    <button class="btn ink big" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? '여는 중…' : '열기'}</button>
    <div style="margin-top:36px;display:flex;flex-direction:column;align-items:center;gap:10px">
      <span class="sub small">장부 바꾸기</span>
      <div class="chips" style="justify-content:center;gap:6px">${books}<button class="chip" type="button" style="min-height:40px;font-size:${px(13)}" data-act="toCreate">${ic('plus', 14)}새 장부</button></div>
      <button class="btn ghost" type="button" style="font-size:${px(13)}" data-act="pickBackup" data-mode="new">${ic('file-up', 16)}백업 파일로 장부 만들기</button>
      ${bundleReady().length ? `<button class="btn ghost" type="button" style="font-size:${px(13)}" data-act="lockAllBack">${ic('lock-open', 16)}함께 열기 비밀번호로 모두 열기</button>` : ''}
    </div>
  </form><input type="file" data-backup="new" hidden></div>`;
}

/* 앱 뼈대: 왼쪽 메뉴(가로) 또는 아래 메뉴(세로·휴대폰) + 위 이동 버튼 */
const NO_FAB = ['처음 시작하기', '계정과목 편집', '휴지통', '카드 추가', '파일 올리기', '분류 대기', '사용할 기능', '금고', '엑셀 옮기기'];
function viewApp(L) {
  const phone = L === 'phone', compact = L !== 'wide';
  const navOn = PARENT[S.screen] || S.screen;
  const nav = () => navList().map(([n, i]) => `<button class="${n === navOn ? 'on' : ''}" data-act="go" data-to="${n}" ${n === navOn ? 'aria-current="page"' : ''}>${ic(i, 22)}${n}</button>`).join('');
  const book = Store.current().name;
  const isClub = Store.current().type === 'club';
  const isHome = S.screen === '홈';
  const canBack = S.hist.length > 0 || !isHome;
  const phoneHome = phone && isHome && !isClub;
  const pickedN = Object.keys(S.picked).length;
  const showSel = S.selMode && pickedN > 0;
  const showFab = false; // v40: 검은 ＋ 동그라미 없앰 → 홈 아래 [영수증][＋ 입력] · 화면마다 [＋ 입력] · 친구회 홈 아래 [＋ 입력]
  const clubBar = isClub && phone && isHome && !S.selMode;
  const swOpen = S.dialog && S.dialog.type === 'switch';
  // v38 새 홈 · 전체 메뉴 · 홈 꾸미기 (친구회 빼고 모든 장부): 디자인대로 머리 · 아래 메뉴 줄 · 옆 메뉴 없이, 휴대폰 홈은 아래 [＋지출][＋수입][영수증] 고정
  if (!isClub && typeof viewHome3 === 'function' && (isHome || S.screen === '전체 메뉴' || S.screen === '홈 꾸미기')) {
    // v39: 이동 단추 [← 뒤로] [홈] [→ 앞으로]는 새 홈 · 전체 메뉴 · 홈 꾸미기에도 늘 (4-20 규칙)
    const navRow = `<div class="top-nav h3nav"><button class="iconbtn" data-act="back" aria-label="뒤로" ${canBack ? '' : 'disabled'}>${ic('arrow-left', 22)}</button><button class="iconbtn" data-act="home" aria-label="홈">${ic('house', 22)}</button><button class="iconbtn" data-act="fwd" aria-label="앞으로" ${S.fwd.length ? '' : 'disabled'}>${ic('arrow-right', 22)}</button></div>`;
    return `<main class="h3main ${phone ? 'ph' : ''} ${isHome ? 'home' : ''}">${navRow}<div class="content h3content" data-screen="${esc(S.screen)}">${screenBody(L)}</div>${phone && isHome ? h3Bar() : ''}</main>`;
  }
  // 왼쪽 위: 앱 이름 없이 장부 이름 + ˅ (가로·노트북은 왼쪽 메뉴 맨 위)
  const bookBtn = compact
    ? `<button class="top-book" data-act="switchBook" data-swanchor aria-haspopup="dialog" aria-expanded="${!!swOpen}">${esc(book)}${ic(swOpen ? 'chevron-up' : 'chevron-down', 18)}</button>`
    : '';
  return `${compact ? '' : `<nav class="side" aria-label="메뉴">
      <button class="sidebook" data-act="switchBook" data-swanchor aria-haspopup="dialog" aria-expanded="${!!swOpen}"><span class="sb-l"><span class="sub small">장부</span><b>${esc(book)}</b></span>${ic(swOpen ? 'chevron-up' : 'chevron-down', 20)}</button>
      ${nav()}<span style="flex:1"></span>
      <button data-act="lockAll" class="sidelock">${ic('lock', 22)}모두 잠그기</button></nav>`}
  <main>
    <header class="top ${compact ? '' : 'wide'}">
      <div class="top-nav">
        <button class="iconbtn" data-act="back" aria-label="뒤로" ${canBack ? '' : 'disabled'}>${ic('arrow-left', 22)}</button>
        <button class="iconbtn" data-act="home" aria-label="홈">${ic('house', 22)}</button>
        <button class="iconbtn" data-act="fwd" aria-label="앞으로" ${S.fwd.length ? '' : 'disabled'}>${ic('arrow-right', 22)}</button>
      </div>
      <div class="top-mid">
        ${compact ? (isHome ? bookBtn : `${bookBtn.replace('class="top-book"', 'class="top-book small"')}<h1 class="top-title" ${typeof v42TitleStyle === 'function' ? v42TitleStyle(S.screen, L) : ''}>${esc(S.screen)}</h1>`)
          : `<h1 class="top-title big">${esc(isHome ? book : S.screen)}</h1>`}
      </div>
      ${phone && typeof v42PhoneRight === 'function' ? v42PhoneRight(isClub, isHome) : `<div class="top-right">${typeof helpBtn === 'function' ? helpBtn() : ''}${!isClub && !isHome && typeof f10AddBtn === 'function' ? f10AddBtn() : ''}${S.mode === 'app' ? undoTopBtn() : ''}${isHome || !isClub ? `<button class="iconbtn" data-act="coverNow" aria-label="화면 가리기" title="화면 가리기">${ic('shield-check', 22)}</button>` : ''}${compact ? `<button class="iconbtn" data-act="lockAll" aria-label="모두 잠그기" title="모두 잠그기">${ic('lock', 22)}</button>` : ''}</div>`}
    </header>
    <div class="content ${showFab || showSel ? 'fab-space' : ''}" data-screen="${esc(S.screen)}">${screenBody(L)}</div>
    ${clubBar ? `<div class="homebar"><button class="b2" data-act="${typeof flClubOpen === 'function' ? 'v41ClubIn' : 'clubPlus'}">${ic('plus', 20)}입력</button></div>` : ''}
    ${phoneHome ? `<div class="homebar">${feat('receipt') ? `<button class="b1" data-act="receipt">${ic('camera', 20)}영수증</button>` : ''}<button class="b2" data-act="plus">${ic('plus', 20)}입력</button></div>` : ''}
    ${compact ? `<nav class="tabbar" aria-label="메뉴">${nav()}</nav>` : ''}
  </main>
  ${showFab ? `<button class="fab ${isClub ? 'club' : ''}" data-act="${isClub ? 'clubPlus' : phone ? 'plus' : 'input'}" aria-label="입력">${ic('plus', 28)}</button>` : ''}
  ${showSel ? `<div class="selbar"><span style="font-size:${px(15)};font-weight:700">${pickedN}건 선택됨</span><span style="flex:1"></span>
    ${(isClub ? [['cat', '계정 바꾸기'], ['date', '날짜 바꾸기'], ['del', '지우기']] : [['cat', '분류 바꾸기'], ['pay', '결제수단 바꾸기'], ...(feat('banks') ? [['bank', '통장 바꾸기']] : []), ...(feat('trips') ? [['trip', '묶음 붙이기']] : []), ['date', '날짜 바꾸기'], ['del', '삭제']]).map(([k, l]) => `<button data-act="bulk" data-w="${k}">${l}</button>`).join('')}</div>` : ''}`;
}

/* ───────── 이동 (← 홈 →, 기기 뒤로가기) ───────── */
function go(to) {
  S.selMode = false; S.picked = {};
  if (to === '설정' && S.screen !== '설정') S.v48set = ''; // v48 설정 타일: 들어올 때는 타일부터
  if (to === S.screen) { render(); return; }
  S.hist = [...S.hist, S.screen].slice(-30);
  S.fwd = [];
  S.screen = to;
  render();
  const c = $app.querySelector('.content'); if (c) c.scrollTop = 0;
}
function back() {
  if (S.dialog) { S.dialog = null; render(); return true; }
  if (S.f && S.f.flow && typeof flBack === 'function') { flBack(); return true; } // v40 단계별 입력: 한 단계 뒤로
  if (S.f) { if (S.f.step === 'confirm') { S.f.step = 'form'; render(); } else closeForm(false); return true; }
  if (S.mode !== 'app') return false;
  if (S.selMode) { S.selMode = false; S.picked = {}; render(); return true; }
  if (S.screen === '설정' && S.v48set) { S.v48set = ''; render(); return true; } // v48 설정 묶음 → 타일
  if (S.hist.length) { S.fwd.push(S.screen); S.screen = S.hist.pop(); render(); return true; }
  if (S.screen !== '홈') { S.fwd.push(S.screen); S.screen = '홈'; render(); return true; }
  return false;
}
function forward() {
  if (!S.fwd.length) return;
  S.hist.push(S.screen); S.screen = S.fwd.pop(); render();
}

// 기기 뒤로가기: 항상 한 칸 여유를 두고, 눌리면 앱 안에서 한 화면 뒤로
let exitArmed = 0;
function setupBackButton() {
  history.replaceState({ g: 0 }, '');
  history.pushState({ g: 1 }, '');
  // v47: 크롬은 사람이 누르지 않고 만든 기록을 뒤로가기에서 건너뛸 수 있어서, 누를 때마다 여유 한 칸을 다시 확인
  window.addEventListener('click', () => { if (!(typeof v47Leaving !== 'undefined' && v47Leaving) && (!history.state || history.state.g !== 1)) history.pushState({ g: 1 }, ''); }, true);
  window.addEventListener('popstate', () => {
    if (typeof v47Leaving !== 'undefined' && v47Leaving) { history.back(); return; } // [닫기]: 앱 밖으로 나갈 때까지 뒤로
    if (typeof v47Back === 'function' ? v47Back() : back()) { history.pushState({ g: 1 }, ''); return; }
    if (typeof v47ExitAsk === 'function' && v47ExitAsk()) { history.pushState({ g: 1 }, ''); return; }
    if (Date.now() - exitArmed < 2000) { history.back(); return; }
    exitArmed = Date.now();
    toast('한 번 더 누르면 앱이 닫혀요');
    history.pushState({ g: 1 }, '');
  });
}

/* ───────── 자동 잠금 ───────── */
let lastAct = Date.now();
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
// 앱 전체 하나 (이 기기): 마지막 누르기·키·스크롤 기준, 화면이 숨겨진 시간도 포함
function checkAutoLock() {
  if (S.mode !== 'app') return;
  const min = autoLockMin();
  if (min && Date.now() - lastAct > min * 60000) doLock(`${min}분 동안 쓰지 않아서 열린 장부를 함께 잠갔어요.`);
}
setInterval(checkAutoLock, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  checkAutoLock();
  if (S.mode === 'app') makeDueRepeats().then((n) => { if (n && !S.f && !S.dialog) render(); }).catch(() => {});
});

// 모두 잠그기: 열린 장부 전부 (자동 잠금 · 🔒 · 작은 창 · 다른 탭)
function doLock(msg, fromOther) {
  const cur = Store.current();
  vaultLock();
  Store.lock();
  if (!fromOther) broadcastLock(msg);
  S.mode = 'lock'; S.dialog = null; S.busy = false; S.f = null; S.selMode = false; S.picked = {}; S.detail = null;
  S.imp = null; S.xl = null; if (typeof clubReset === 'function') clubReset();
  if (cur) S.lockSel = cur.id;
  S.screen = '홈'; S.hist = []; S.fwd = []; S.listF = {};
  for (const k of Object.keys(uiMem)) delete uiMem[k];
  S.lockAll = true; S.lockMsg = msg || '';
  lastUndo = null;
  render();
  refreshBundle().then(() => { if (S.mode === 'lock') render(); });
}

function afterOpen() {
  S.mode = 'app'; S.screen = '홈'; S.hist = []; S.fwd = []; S.listF = {}; S.detail = null;
  S.lastPay = null; S.lastBank = null; S.lastTo = null; S.bankId = null; S.sepId = null;
  S.recur = null; S.planId = null; S.planCmp = null; S.q = ''; S.qTab = '통합'; S.qPeriod = '1개월'; S.tripId = null; S.xl = null; S.yrSel = null;
  lastAct = Date.now();
  // 그날이 된 반복 입력을 '확인 대기'로 (다 만들면 다시 그림)
  setTimeout(() => makeDueRepeats().then((n) => { if (n && S.mode === 'app' && !S.f && !S.dialog) render(); }).catch(() => {}), 0);
  setTimeout(() => cleanPhotos().catch(() => {}), 0); // 내역이 완전히 지워진 영수증 사진 정리
  setTimeout(() => { checkStorage().catch(() => {}); if (typeof clubAutoRecord === 'function') clubAutoRecord().then((n) => { if (n && S.mode === 'app' && !S.f && !S.dialog) render(); }).catch(() => {}); cardNotify(); }, 0); // 저장 공간 · 생일 결과 기록 · 카드 해지일 알림
  // 같은 카드(이름·앞뒤 4자리 같음)가 두 장이면 하나로 (예전 버전에서 백업을 합쳐 두 장이 된 경우)
  if (typeof v7FeatNotice === 'function') v7FeatNotice();
  if (typeof v8OwnerAsk === 'function') v8OwnerAsk();
  setTimeout(() => { if (typeof v41Upgrade === 'function') v41Upgrade().then(() => (typeof v42Upgrade === 'function' ? v42Upgrade() : null)).catch(() => {}); }, 700); // v40: 업데이트 뒤 처음 한 번 자동 백업 // v38: 주인 이름 한 번 묻기
  S.h3hide = Store.current().type !== 'club' && (Store.get('meta', 'settings') || {}).home3HideStart !== false; // v39: 잠금 풀고 처음 홈 금액은 •••••• (누르면 보임) // v37: 꺼져 있던 기능을 켰으면 알림
  setTimeout(() => dedupeCards().then((n) => { if (n && S.mode === 'app') { render(); toast(`같은 카드 ${n}장을 하나로 합쳤어요`); } }).catch(() => {}), 0);
  // 친구회: 회칙 37개 조항(처음 한 번) · 회칙 지급 항목 계정
  setTimeout(() => { if (typeof clubRulesAutoSeed === 'function' && isClubBook()) Promise.all([clubRulesAutoSeed(), clubAccountsAdd()]).then(([a, b]) => { if ((a || b) && S.mode === 'app') render(); }).catch(() => {}); }, 0);
}

async function saveBankDraft() {
  const D = S.dialog, d = D.d;
  const before = D.id ? { ...bankOf(D.id) } : null;
  const obj = {
    ...(before || {}), id: D.id || undefined,
    name: d.name.trim(), type: d.type, bank: d.bank.trim(), owner: d.owner.trim(), memo: d.memo.trim(),
    openDate: d.openDate || '', openBalance: toInt(d.openBalance) * (d.neg ? -1 : 1),
    goal: d.type === 'sep' ? toInt(d.goal) : 0, accountNo: d.accountNo.trim(),
    closed: !!d.closed, closedDate: d.closed ? (d.closedDate || todayStr()) : '', hidden: !!d.hidden,
    order: before ? before.order : Store.all('banks').length
  };
  const saved = await Store.put('banks', obj);
  S.dialog = null;
  if (!before) { if (saved.type === 'sep') S.sepId = saved.id; else S.bankId = saved.id; }
  render();
  toast(before ? '통장을 고쳤어요' : `'${saved.name}' 통장을 만들었어요`, { items: [{ col: 'banks', id: saved.id, before }] });
}

function updAdjust() {
  const D = S.dialog; if (!D || D.type !== 'adjust') return;
  const real = toInt(D.d.real) * (D.d.neg ? -1 : 1), diff = real - bankBalance(D.id);
  const box = $app.querySelector('[data-part="adjDiff"]'), btn = $app.querySelector('[data-part="adjBtn"]');
  if (box) box.innerHTML = D.d.real === '' ? '실제 잔액을 넣어 주세요.' : diff === 0 ? '앱 잔액과 같아요. 맞출 것이 없어요.' : `차이 <b class="${clsOf(diff)}">${moneyTxt(diff)}</b>을(를) '잔액 조정'으로 기록해요.<br><b>이대로 기록할까요?</b>`;
  if (btn) btn.disabled = D.d.real === '' || diff === 0;
}

/* ───────── 누르기 처리 ───────── */
function monthShift(ym, n) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; }

const ACT = {
  go: (el) => { if (el.dataset.to === '목록') { S.listF = {}; S.detail = null; } go(el.dataset.to); },
  back: () => back(),
  fwd: () => forward(),
  home: () => go('홈'),
  lock: () => doLock('열린 장부를 모두 잠갔어요.'),
  undo: () => doUndo(),
  noop: () => {},
  period: (el) => { S.period = el.dataset.p; if (S.period === '직접') { S.dialog = { type: 'custom' }; } render(); },
  search: () => { S.q = S.q || ''; S.qTab = '통합'; go('검색'); },
  input: () => openNew(),
  inputOn: (el) => { const f = newForm(); const [y, mo, d] = el.dataset.date.split('-'); Object.assign(f, { y, mo, d }); openForm(f); },
  file: () => soon('파일 올리기', 4),
  repeatSoon: () => { if (!S.detail) return; S.f = { id: S.detail }; PLAN_ACT.repFromTx(); },
  basisSoon: () => toast('통장 나간 날 기준은 카드 대금을 만드는 4단계에서 열려요'),
  goUnc: () => { S.listF = { unc: true }; go('목록'); },
  // 달력
  calMove: (el) => {
    const d = new Date(S.calY, S.calM + Number(el.dataset.n), 1);
    S.calY = d.getFullYear(); S.calM = d.getMonth();
    const t = new Date();
    S.calSel = (t.getFullYear() === S.calY && t.getMonth() === S.calM) ? t.getDate() : 1;
    render();
  },
  calPick: (el) => { S.calSel = Number(el.dataset.d); render(); },
  openTx: (el) => openEdit(el.dataset.id),
  // 목록
  rowTap: (el) => {
    const id = el.dataset.id;
    if (S.selMode) { if (S.picked[id]) delete S.picked[id]; else S.picked[id] = 1; render(); return; }
    if (layout() === 'wide') { S.detail = id; render(); } else openEdit(id);
  },
  listMove: (el) => { S.listYM = monthShift(S.listYM, Number(el.dataset.n)); S.detail = null; render(); },
  listGroup: (el) => {
    const k = el.dataset.k;
    if (k === '전체') { S.listF = {}; render(); }
    else if (k === '통장별') { const b = banksAll()[0]; S.listF = { bankGroup: true, bankId: b ? b.id : null }; S.detail = null; render(); }
    else if (k === '카드별') { const c = cardsAll()[0]; S.listF = { cardGroup: true, payId: c ? c.id : null }; S.detail = null; render(); }
    else if (k === '묶음') go('여행');
  },
  listCard: (el) => { S.listF = { cardGroup: true, payId: el.dataset.id }; S.detail = null; render(); },
  acctBasis: (el) => { S.acctBasis = el.dataset.v; render(); },
  goRules: () => go('자동 분류 규칙'),
  goTpl: () => go('파일 서식'),
  listBank: (el) => { S.listF = { bankGroup: true, bankId: el.dataset.id }; S.detail = null; render(); },
  // 통장
  openBank: (el) => { const b = bankOf(el.dataset.id); if (!b) return; if (b.type === 'sep') { S.sepId = b.id; go('별도 통장'); } else { S.bankId = b.id; go('통장'); } },
  foldBanks: () => { S.banksFold = !S.banksFold; render(); },
  goSep: () => go('별도 통장'),
  goBankAdmin: () => go('통장 관리'),
  pickBank: (el) => { S.bankId = el.dataset.id; render(); },
  pickSep: (el) => { S.sepId = el.dataset.id; render(); },
  addBank: (el) => { S.dialog = { type: 'bank', id: null, step: 'form', d: newBankDraft(el.dataset.type) }; render(); },
  editBank: (el) => { const b = bankOf(el.dataset.id); S.dialog = { type: 'bank', id: b.id, step: 'form', d: bankDraftFrom(b) }; render(); },
  bankType: (el) => { S.dialog.d.type = el.dataset.v; render(); },
  bankNext: () => {
    const D = S.dialog, d = D.d, form = $app.querySelector('.dlg');
    const err = (m) => { const e = form.querySelector('[data-err]'); if (e) e.textContent = m; };
    if (!d.name.trim()) return err('통장 이름을 적어 주세요.');
    if (banksAll().some((b) => b.id !== D.id && b.name === d.name.trim())) return err('같은 이름의 통장이 이미 있어요.');
    D.step = 'confirm'; render();
  },
  bankBack: () => { S.dialog.step = 'form'; render(); },
  bankSave: () => saveBankDraft(),
  delBank: (el) => { S.dialog = { type: 'delBank', id: el.dataset.id }; render(); },
  delBankYes: async (el) => { const b = bankOf(el.dataset.id); await Store.remove('banks', b.id); S.dialog = null; render(); toast(`'${b.name}' 통장을 지웠어요`); },
  dlgAdjust: (el) => { S.dialog = { type: 'adjust', id: el.dataset.id, d: { real: '', neg: false, date: todayStr() } }; render(); updAdjust(); },
  adjustYes: async () => {
    const D = S.dialog, real = toInt(D.d.real) * (D.d.neg ? -1 : 1), diff = real - bankBalance(D.id);
    if (!diff) return;
    const saved = await Store.put('tx', { kind: 'adj', bankId: D.id, amount: diff, date: D.d.date || todayStr(), memo: '실제 잔액 ' + (real < 0 ? '−' : '') + won(real) + '원에 맞춤', source: '직접', deleted: false });
    S.dialog = null; render(); toast('잔액을 맞췄어요', { items: [{ col: 'tx', id: saved.id, before: null }] });
  },
  adjDel: async (el) => { const x = Store.get('tx', el.dataset.id), before = { ...x }; await Store.put('tx', { ...x, deleted: true, deletedAt: Date.now() }); S.dialog = null; render(); toast('휴지통으로 옮겼어요', { items: [{ col: 'tx', id: x.id, before }] }); },
  inputTr: (el) => {
    if (banksOpen().length < 2) { toast('이체하려면 통장이 2개 이상 있어야 해요'); return; }
    const f = newForm({ kind: 'tr', ...splitToday(), payId: lastPayId(), fromId: el.dataset.id });
    f.toId = defaultTo(f.fromId); openForm(f);
  },
  clearF: () => { S.listF = {}; render(); },
  toggleSel: () => { S.selMode = !S.selMode; S.picked = {}; render(); },
  pickAll: () => { (S.listF.unc ? liveTx().filter(isUnc) : listFiltered()).forEach((x) => { S.picked[x.id] = 1; }); render(); },
  bulk: (el) => { S.dialog = { type: 'bulk', what: el.dataset.w, val: null }; render(); },
  bulkVal: (el) => { S.dialog.val = el.dataset.v || el.dataset.id; render(); },
  bulkApply: async () => {
    const D = S.dialog, ids = Object.keys(S.picked), items = [];
    for (const id of ids) {
      const x = Store.get('tx', id); if (!x) continue;
      let nx = null;
      if (D.what === 'cat') { const a = accOf(D.val); if (x.kind === a.kind && !(x.club && ['fee', 'loan', 'gift'].includes(x.club.type))) nx = { ...x, accountId: a.id, status: '확인' }; } // 친구회 회비 · 대출 · 생일 줄은 그대로
      else if (D.what === 'pay') { if (isMoney(x)) nx = { ...x, payMethodId: D.val, bankId: (payOf(D.val) || {}).kind === 'bank' ? x.bankId : null }; }
      else if (D.what === 'bank') {
        const pk = (payOf(x.payMethodId) || {}).kind;
        if (isMoney(x) && pk !== 'card') {
          const bankPay = Store.all('payMethods').find((p) => p.kind === 'bank');
          nx = { ...x, bankId: D.val, payMethodId: pk === 'bank' ? x.payMethodId : (bankPay ? bankPay.id : x.payMethodId) };
        }
      }
      else if (D.what === 'date') nx = { ...x, date: D.val };
      else if (D.what === 'del') { nx = { ...x, deleted: true, deletedAt: Date.now() }; await markGone(x); }
      else if (D.what === 'trip') { if (isMoney(x)) nx = { ...x, tripId: D.val === 'none' ? null : D.val }; }
      if (nx) { items.push({ col: 'tx', id, before: { ...x } }); await Store.put('tx', nx); }
    }
    S.dialog = null; S.selMode = false; S.picked = {}; S.detail = null; render();
    toast(D.what === 'del' ? `${items.length}건을 휴지통으로 옮겼어요` : `${items.length}건을 바꿨어요`, { items });
  },
  // 계정별
  acctKind: (el) => { S.acctKind = el.dataset.k; render(); },
  acctMove: (el) => { S.acctYM = monthShift(S.acctYM, Number(el.dataset.n)); render(); },
  acctOpen: (el) => { S.listYM = el.dataset.ym; S.listF = { accId: el.dataset.id }; S.detail = null; go('목록'); },
  // 설정
  setFs: (el) => { view.fs = el.dataset.v; saveView(); applyView(); render(); },
  setTheme: (el) => { lvSet({ theme: el.dataset.v }); applyView(); render(); },
  setPal: (el) => { lvSet({ pal: el.dataset.v }); render(); },
  setIn: (el) => { lvSet({ inC: el.dataset.v }); applyView(); render(); },
  setOut: (el) => { lvSet({ outC: el.dataset.v }); applyView(); render(); },
  dlgRename: () => { S.dialog = { type: 'rename' }; render(); },
  dlgPw: () => { S.dialog = { type: 'pw' }; render(); },
  dlgAutoLock: () => SW_ACT.goSecurity(),
  dlgStart: () => { S.dialog = { type: 'start' }; render(); },
  setAutoLock: async (el) => {
    const st = Store.get('meta', 'settings') || { id: 'settings' };
    await Store.put('meta', { ...st, autoLockMin: Number(el.dataset.v) });
    S.dialog = null; render(); toast(`${el.dataset.v}분 동안 손대지 않으면 잠겨요`);
  },
  goAcctEdit: () => go('계정과목 편집'),
  goTrash: () => go('휴지통'),
  // 계정과목 편집
  editKind: (el) => { S.editKind = el.dataset.k; S.editAccId = null; render(); },
  editPick: (el) => { S.editAccId = el.dataset.id; render(); },
  // ☆ 자주 쓰는 계정 고정 · 순서
  accPin: async (el, e) => {
    if (e) e.stopPropagation();
    const a = accOf(el.dataset.id), before = { ...a };
    const mx = pinnedAccs(a.kind).reduce((m, x) => Math.max(m, x.pinOrder || 0), 0);
    await Store.put('accounts', { ...a, pin: !a.pin, pinOrder: a.pin ? 0 : mx + 1 });
    render(); toast(a.pin ? `'${a.name}' 고정을 풀었어요` : `'${a.name}'을(를) 자주 쓰는 계정으로 고정했어요`, { items: [{ col: 'accounts', id: a.id, before }] });
  },
  accPinMove: async (el) => {
    const a = accOf(el.dataset.id), list = pinnedAccs(a.kind), i = list.findIndex((x) => x.id === a.id), j = i + Number(el.dataset.n);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (const [k, x] of list.entries()) if ((x.pinOrder || 0) !== k + 1) await Store.put('accounts', { ...x, pinOrder: k + 1 });
    render();
  },
  editHide: async (el, e) => {
    e.stopPropagation();
    const a = accOf(el.dataset.id), before = { ...a };
    await Store.put('accounts', { ...a, hidden: !a.hidden });
    render(); toast(a.hidden ? `'${a.name}'을(를) 다시 보여요` : `'${a.name}'을(를) 숨겼어요. 입력할 때 안 보여요`, { items: [{ col: 'accounts', id: a.id, before }] });
  },
  editIcon: async (el) => { const a = accOf(S.editAccId); await Store.put('accounts', { ...a, icon: el.dataset.v }); render(); },
  dlgAddAcc: () => { S.dialog = { type: 'addAcc' }; render(); },
  dlgDelAcc: () => {
    const used = Store.all('tx').some((x) => x.accountId === S.editAccId);
    if (used) { toast('이 계정을 쓴 내역이 있어서 지울 수 없어요. 숨기기를 써 주세요'); return; }
    S.dialog = { type: 'delAcc' }; render();
  },
  delAccYes: async () => { const a = accOf(S.editAccId); await Store.remove('accounts', a.id); S.dialog = null; S.editAccId = null; render(); toast(`'${a.name}' 계정을 지웠어요`); },
  // 휴지통
  restore: async (el) => {
    const x = Store.get('tx', el.dataset.id), before = { ...x };
    await Store.put('tx', { ...x, deleted: false, deletedAt: null });
    await unmarkGone(x); // 지운 원본 기억도 풀기 (v33)
    render(); toast('되살렸어요', { items: [{ col: 'tx', id: x.id, before }] });
  },
  dlgEmptyTrash: () => { S.dialog = { type: 'emptyTrash' }; render(); },
  emptyTrashYes: async () => { for (const x of Store.all('tx').filter((t) => t.deleted)) await Store.remove('tx', x.id); await cleanPhotos(); S.dialog = null; render(); toast('휴지통을 비웠어요'); },
  // 대화 상자 · 장부
  closeDlg: () => { S.dialog = null; render(); },
  // 휴대폰 ＋: [직접 입력] [영수증 찍기] [파일 올리기] 중 고르기 (켠 기능만)
  plus: () => {
    if (layout() !== 'phone') { ACT.input(); return; }
    const ways = ['input', ...(feat('receipt') ? ['receipt'] : []), ...(feat('files') ? ['file'] : [])];
    if (ways.length === 1) { ACT.input(); return; }
    S.dialog = { type: 'plus', ways }; render();
  },
  plusGo: (el) => { S.dialog = null; render(); ACT[el.dataset.w](el); },
  errRetry: () => { const f = errRetry; S.dialog = null; render(); if (f) safeRun(f); },
  errCopy: async () => { const ok = await copyText(errDetail); toast(ok ? '오류 내용을 복사했어요. Claude에게 붙여 넣어 주세요' : '복사하지 못했어요. 화면을 캡처해 주세요'); },
  errReload: () => location.reload(),
  dupFileClose: () => { S.dialog = null; render(); },
  dupFileView: () => { S.dialog = null; S.imp = { step: 'drop' }; go('목록'); },
  dimClose: (el, e) => { if (e.target === el && !S.busy) { S.dialog = null; render(); } },
  discardYes: () => { S.dialog = null; closeForm(true); },
  ...SW_ACT, // 장부 바꾸기 · 함께 열기 · 모두 잠그기 (switch.js)
  ...CLUB_ACT, // 친구회 (club.js)
  ...CLUB4_ACT,
  ...CLUB5_ACT, // 친구회 입금 정리 (club5.js)
  ...UNDO_ACT, // 되돌리기 · 최근 한 일 (undo2.js · v35)
  ...SEC_ACT, // 화면 가림 · 보안 점검 (sec.js · v33)
  ...EDIT3_ACT,
  ...HOME2_ACT, // 가계부 홈 · 바로 내역 · 일정·기념일 · 홈 꾸미기 · 잔액 맞추기 (home2.js · v32)
  ...LEDGER2_ACT, // 통장 메모 · 내 메모 · 장부에만 · 짝 지우기 (ledger2.js)
  ...CLUB7_ACT,
  ...B2_ACT,
  ...B3_ACT,
  ...B4_ACT, // 생일 표 단순하게 (bday4.js · v35)
  ...E8_ACT, // 친구회 통장 여러 개 (club8.js · v34) // 생일 판정 · 연도 · 칸마다 정하기 (bday3.js · v34) // 생일 처리 다시 설계 (bday2.js · v33) // 대출 정리 · 넘친 돈 나누기 · 맞바꿈 · 생일 처리 (club7.js · v31)
  ...CLUB6_ACT, // 친구회 홈 숫자 → 통장 내역 · 수입 · 지출 · 미수금 (club6.js) // 친구회 회칙 책자 · 결의 기록 · 과거 입금 (club4.js)
  pickBook: (el) => { S.lockSel = el.dataset.id; view.lastLedger = S.lockSel; saveView(); render(); },
  toCreate: () => { S.mode = 'create'; S.createName = ''; render(); },
  toLock: () => { S.mode = Store.isOpen() ? 'app' : 'lock'; render(); }, // 열린 장부가 있으면 그 장부로 돌아감
  // 다시 그리지 않고 바꿈 (적어 둔 비밀번호가 지워지지 않게)
  createPreset: (el) => {
    S.createPreset = el.dataset.p;
    el.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
    const note = el.parentNode.nextElementSibling;
    if (note) note.textContent = (S.createPreset === 'simple' ? '입력·목록·달력·계정별·통장·카드·파일 올리기만 보여요.' : '별도 통장·여행·적금·고정 계획표·금고 등 모든 기능이 보여요.') + ' 나중에 설정 → 사용할 기능에서 언제든 바꿀 수 있어요.';
  },
  // 장부 종류 고르기 (다시 그리면 적은 비밀번호가 지워지니 이름 칸 기본값만 바꿔 다시 그림 — 아직 적기 전에 고르는 칸)
  createType: (el) => {
    const f = $app.querySelector('[data-form="create"]');
    const nm = f ? f.elements.name.value.trim() : '';
    const oldDef = (DATA.LEDGER_TYPES.find((t) => t.type === S.createType) || {}).defaultName;
    S.createType = el.dataset.t;
    S.createName = !nm || nm === oldDef ? '' : nm;
    render();
  },
  showAllTypes: () => { view.types = {}; saveView(); render(); },
  toggleType: (el) => {
    const t = el.dataset.t, types = { ...(view.types || {}) };
    const nowVis = typeVisible(t);
    if (nowVis && DATA.LEDGER_TYPES.filter((x) => typeVisible(x.type)).length === 1) { toast('한 가지는 보여야 해요'); return; }
    types[t] = !nowVis; view.types = types; saveView(); render();
    const nm = DATA.LEDGER_TYPES.find((x) => x.type === t).defaultName;
    toast(nowVis ? `이 기기에서 ${nm} 종류를 숨겼어요. 장부와 자료는 그대로예요` : `${nm} 종류를 다시 보여요`);
  },
  goFeatures: () => go('사용할 기능'),
  toggleFeat: async (el) => {
    const k = el.dataset.k, st = Store.get('meta', 'settings') || { id: 'settings' };
    const features = { ...(st.features || {}) }; features[k] = !feat(k);
    await Store.put('meta', { ...st, features, featLog: [...(st.featLog || []), { at: Date.now(), how: `「사용할 기능」에서 ${features[k] ? '켬' : '끔'}`, keys: [k] }].slice(-30) }); // v37: 언제 · 어떻게 바뀌었는지
    const f = DATA.FEATURES.find((x) => x.key === k);
    render(); toast(features[k] ? `'${f.name}'을(를) 켰어요` : `'${f.name}'을(를) 껐어요. 자료는 그대로예요`);
  },
  featPreset: async (el) => {
    const st = Store.get('meta', 'settings') || { id: 'settings' }, before = { ...st };
    const features = {}; DATA.FEATURES.forEach((f) => { features[f.key] = el.dataset.p === 'simple' ? f.simple : true; });
    await Store.put('meta', { ...st, features, featLog: [...(st.featLog || []), { at: Date.now(), how: el.dataset.p === 'simple' ? '[간단하게] 단추' : '[모두 켜기] 단추', keys: DATA.FEATURES.filter((f) => !features[f.key]).map((f) => f.key) }].slice(-30) });
    render(); toast(el.dataset.p === 'simple' ? '간단하게로 맞췄어요. 자료는 그대로예요' : '모든 기능을 켰어요', { items: [{ col: 'meta', id: 'settings', before }] });
  },
  ...FORM_ACT,
  ...CARD_ACT,
  ...FILE_ACT,
  ...BACKUP_ACT,
  ...PLAN_ACT,
  ...MORE_ACT,
  ...XL_ACT,
  ...RC_ACT,
  ...RESET_ACT,
  ...START_ACT,
  ...PF_ACT,
  ...SAFE_ACT,
  ...BOOK_ACT, // 장부 관리: 이름 바꾸기 · 하나로 합치기 · 완전 삭제 (books.js)
  ...INST_ACT,
  ...V9_ACT, // v39 카드 화면 (cards9.js)
  ...V8_ACT, // v38 (v38.js)
  ...H3_ACT, // v38 새 홈 (home3.js)
  ...V7OUT_ACT, // v37: 목록 내려받기 · 인쇄 · 칸 고르기 (print7.js)
  ...V37_ACT, // v37: 영수증 나눠 찍기 · 붙여넣기 · 돌리기 · 자르기 (v37.js)
  ...V36_ACT, // v36: 맞바꿈 · 짝으로 묶기 · 생일 여러 칸 (v36.js)
  ...V45_ACT, // v45 백업 · 불러오기 3가지 · 큰 일 되돌리기 · 계산 확인 · 앞으로 · 정산할 돈 · 가족이 냄 (v45.js)
  ...V44_ACT, // v44 그래프 · 가리기 · 계정 정리 · 큰 분류 · 결제 방법 (v44.js)
  ...V43_ACT, // v43 공휴일 · 가족 합치기 · 검색 합계 · 그래프 · 월말 점검 (v43.js)
  ...V42_ACT, // v42 머리줄 [⋯] · 카드 종류 · 목록 거르기 · 공휴일 · 친구회 단계별 (v42.js)
  ...V41_ACT, // v41 보험사 · 목록 거르기 · 나누기 · 보험 · 일정 · 도움말 (v41.js)
  ...F10_ACT, // v40 단계별 입력 · 색상 테마 · 받을 돈 마무리 (flow10.js)
  ...PW_ACT, // 돈 넣는 방식 · 카드값 결제 연결 (payway.js · v34 · 맨 뒤라야 카드값 결제를 덮음)
  ...V46_ACT, // v46 정산할 돈 방향 · 마무리 · 일정 · 검색 · 알림 · 통장 · 카드 · 설정 · 맞춤 선 · 음력 (v46.js) · 맨 뒤: 앞의 같은 이름 동작을 바꿈
  ...V47_ACT, // v47 뒤로가기 · 계산 규칙표 (v47.js)
  ...V48_ACT, // v48 1130 요청 (v48.js)
  archToggle: (el) => { S.archOpen = S.archOpen === el.dataset.id ? null : el.dataset.id; S.archShown = 200; render(); },
  archMore: () => { S.archShown = (S.archShown || 200) + 200; render(); },
  accPerfEx: async () => { const a = accOf(S.editAccId), before = { ...a }; await Store.put('accounts', { ...a, perfEx: !a.perfEx }); render(); toast(a.perfEx ? '다시 카드 실적에 넣어요' : `'${a.name}'은(는) 카드 실적에서 빼요`, { items: [{ col: 'accounts', id: a.id, before }] }); },
  swapColors: () => { lvSet({ inC: lv('outC'), outC: lv('inC') }); applyView(); render(); toast('수입 색과 지출 색을 바꿨어요'); },
  resetColors: () => { lvSet({ inC: DATA.DEFAULT_IN, outC: DATA.DEFAULT_OUT }); applyView(); render(); toast('기본 색(수입 빨강 · 지출 파랑)으로 돌렸어요'); }
};
if (typeof f10PatchAct === 'function') f10PatchAct(ACT); // v40: [＋ 입력] → 단계별 입력 · 결제 고르기 연결 먼저

$app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !$app.contains(el) || el.disabled) return;
  const field = e.target.closest('select,input,textarea'); // 줄 안의 고르기 칸을 누를 땐 줄을 열지 않음
  if (field && el.contains(field) && field !== el) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  if (!['dimClose', 'fDim'].includes(el.dataset.act)) e.preventDefault();
  safeRun(() => fn(el, e));
});
// 줄(div)도 Enter로 누를 수 있게
$app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
});

/* 입력 시트 글자 처리 */
$app.addEventListener('input', (e) => {
  const el = e.target;
  if (onPfInput(el)) return; // 모든 목록 공통 찾기 · 기간 (util.js)
  if (onV46Input(el)) return; // v46
  if (onV45Input(el)) return; // v45
  if (onV44Input(el)) return; // v44
  if (onV43Input(el)) return; // v43
  if (onV42Input(el)) return; // v42
  if (onV41Input(el)) return; // v41
  if (onF10Input(el)) return; // v40 단계별 입력
  if (onV9Input(el)) return; // v39 결제일 정하기
  if (onV8Input(el)) return; // v38
  if (onH3Input(el)) return; // v38 홈 기간
  if (onV7OutInput(el)) return; // v37 출력 창 (print7.js)
  if (onV37Input(el)) return; // v37 (v37.js)
  if (onV36Input(el)) return; // v36 (v36.js)
  if (onPwInput(el)) return; // 메모 칸 (payway.js · v35)
  if (onEdit3Input(el)) return; // 중복 점검 체크 (edit3.js)
  if (onHome2Input(el)) return; // 잔액 맞추기 · 일정·기념일 칸 (home2.js)
  if (onLedger2Input(el)) return; // 내 메모 칸 (ledger2.js)
  if (onE8Input(el)) return;
  if (onB4Input(el)) return;
  if (onB3Input(el)) return;
  if (onB2Input(el)) return; // 생일 처리 칸 (bday2.js)
  if (onClub7Input(el)) return; // 나눠 잡기 · 맞바꿈 · 생일 처리 칸 (club7.js)
  if (onClub5Input(el)) return; // 입금 정리 칸 (club5.js)
  if (onClub4Input(el)) return; // 회칙 · 결의 · 과거 입금 칸 (club4.js)
  if (onClubInput(el)) return; // 친구회 칸 (club.js)
  if (onBooksInput(el)) return; // 장부 관리 칸 (books.js)
  if (el.dataset && (el.dataset.tpl || el.dataset.tplmap != null) && S.dialog && S.dialog.type === 'tplEdit') { // 서식 고치기 칸
    const d = S.dialog.d;
    if (el.dataset.tplmap != null) d.map[+el.dataset.tplmap] = el.value;
    else if (el.dataset.tpl === 'h') { d.h = +el.value; const hdr = (d.src.rows[d.h] || []).map((c) => String(c ?? '').trim()); d.map = mapFor(hdr, d.type); }
    else d[el.dataset.tpl] = el.value;
    if (el.dataset.tpl !== 'name') render();
    return;
  }
  if (typeof onSafeInput === 'function' && onSafeInput(el)) return; // 합치기 확인 · 카드 계획 칸 (safe.js · inst.js)
  if (onStartInput(el)) return; // 처음 시작하기 · 카드 이월 칸 (start.js)
  if (el.dataset && el.dataset.f && S.f) onFormInput(el);
  if (el.matches && el.matches('[data-bulkdate]') && S.dialog) { S.dialog.val = el.value || null; render(); }
  if (el.matches && el.matches('[data-recurdate]') && S.recur) { S.recur.date = el.value; render(); }
  if (el.matches && el.matches('[data-q]')) onSearchInput(el);
  if (el.dataset && el.dataset.xlopt && S.xl && S.xl.sheets) onXlOpt(el);
  if (el.dataset && el.dataset.xlfix && S.xl && S.xl.sheets) onXlFix(el);
  if (el.dataset && el.dataset.xlstart != null && S.xl && S.xl.sheets) onXlStart(el);
  if (el.dataset && el.dataset.split && S.dialog && S.dialog.type === 'split') onSplitInput(el);
  if (el.dataset && el.dataset.dictw != null) S.dictW = el.value;
  if (el.dataset && el.dataset.dicta != null) S.dictAcc = el.value;
  if (el.dataset && el.dataset.mallw != null) S.mallW = el.value;
  if (el.dataset && el.dataset.dictq != null) { S.dictQ = el.value; const pos = el.selectionStart; render(); const i = $app.querySelector('[data-dictq]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (er) { /* 그대로 */ } } }
  // 카드 추가 칸
  if (el.dataset && el.dataset.ca && S.cardAdd) { const k = el.dataset.ca, num = k === 'last4' || k === 'first4'; S.cardAdd[k] = num ? digits(el.value).slice(0, 4) : el.value; if (num) el.value = S.cardAdd[k]; }
  // 파일 미리보기 칸
  if (el.dataset && (el.dataset.imp || el.dataset.impbulk != null) && S.imp && S.imp.items) onImpInput(el);
  if (el.dataset && el.dataset.uncone) uncPickOne(el);
  // 대화 상자 안 칸(data-d): 다시 그리지 않고 값만 기억 (커서 유지)
  if (el.dataset && el.dataset.d && S.dialog && S.dialog.d) {
    const k = el.dataset.d;
    if (el.type === 'checkbox') { S.dialog.d[k] = el.checked; if (k === 'closed') render(); }
    else if (['openBalance', 'goal', 'real', 'perfGoal', 'amount', 'monthly', 'deposit', 'paidBefore'].includes(k)) { const n = toInt(el.value); S.dialog.d[k] = el.value.trim() === '' ? '' : comma(n) || '0'; el.value = S.dialog.d[k]; }
    else S.dialog.d[k] = el.value;
    updAdjust();
  }
});
// 고르기 칸(select)·파일 고르기
$app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.map != null && S.imp) { S.imp.map[el.dataset.map] = el.value; render(); }
  else if (el.dataset && el.dataset.file != null) { const f = el.files && el.files[0]; el.value = ''; if (!f) { toast('파일을 고르지 않았어요'); return; } toast(`「${f.name}」 받았어요. 읽는 중…`); safeRun(() => startImport(f)); }
  else if (el.dataset && el.dataset.xlfile != null) { const f = el.files && el.files[0]; el.value = ''; if (!f) { toast('파일을 고르지 않았어요'); return; } toast(`「${f.name}」 받았어요. 읽는 중…`); safeRun(() => startXl(f)); }
  else if (el.dataset && el.dataset.tripcat) { const x = Store.get('tx', el.dataset.tripcat), before = { ...x }; Store.put('tx', { ...x, tripCat: el.value }).then(() => { render(); toast('여행 분류를 바꿨어요', { items: [{ col: 'tx', id: x.id, before }] }); }); }
  else if (el.dataset && el.dataset.backup != null && el.files && el.files[0]) { const f = el.files[0]; el.value = ''; onBackupFile(f, el.dataset.backup).catch((er) => toast('파일을 읽지 못했어요 (' + er.message + ')')); }
  else if (el.tagName === 'SELECT' && el.dataset && el.dataset.imp && S.imp && S.imp.items) onImpInput(el);
  else if (el.tagName === 'SELECT' && el.dataset && el.dataset.d && S.dialog && S.dialog.d) { S.dialog.d[el.dataset.d] = el.value; if (['endType', 'perfCycle'].includes(el.dataset.d)) render(); }
  else if (el.dataset && el.dataset.plan != null) onPlanSelect(el);
});
// 파일 끌어다 놓기
$app.addEventListener('dragover', (e) => { if (e.target.closest && e.target.closest('[data-drop]')) { e.preventDefault(); e.target.closest('[data-drop]').classList.add('over'); } });
$app.addEventListener('dragleave', (e) => { const d = e.target.closest && e.target.closest('[data-drop]'); if (d) d.classList.remove('over'); });
$app.addEventListener('drop', (e) => { const d = e.target.closest && e.target.closest('[data-drop]'); if (d) { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { toast(`「${f.name}」 받았어요. 읽는 중…`); safeRun(() => startImport(f)); } } });
$app.addEventListener('dragover', (e) => { if (e.target.closest && e.target.closest('[data-xldrop]')) e.preventDefault(); });
$app.addEventListener('drop', (e) => { const d = e.target.closest && e.target.closest('[data-xldrop]'); if (d) { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { toast(`「${f.name}」 받았어요. 읽는 중…`); safeRun(() => startXl(f)); } } });
// 검색창 Enter: 최근 검색어에 남김
$app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-q]')) { e.preventDefault(); rememberQuery(); e.target.blur(); } });
$app.addEventListener('keydown', (e) => { const el = e.target; if (el.dataset && el.dataset.f && S.f) onFormKey(e, el); });
$app.addEventListener('focusout', (e) => { const el = e.target; if (el.dataset && el.dataset.f && S.f) onFormBlur(el); });
$app.addEventListener('focusin', (e) => { const el = e.target; if (el.dataset && el.dataset.f === 'merchant' && S.f) { S.merOpen = true; updMer(); } });
// 휴대폰: 키보드가 올라와도 치는 칸이 가려지지 않게 (대화 상자 · 입력 시트 안 칸)
$app.addEventListener('focusin', (e) => {
  const el = e.target; if (layout() !== 'phone' || !el.matches || !el.matches('input:not([type=checkbox]):not([type=radio]),textarea,select') || !el.closest('.dlg, .sheet-body')) return;
  setTimeout(() => { if (document.activeElement === el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 320);
});
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { const el = document.activeElement; if (el && $app.contains(el) && el.closest && el.closest('.dlg, .sheet-body') && layout() === 'phone') el.scrollIntoView({ block: 'center' }); });

/* ───────── 입력 양식(작은 양식) 처리 ───────── */
function showErr(form, msg, field) {
  const el = form.querySelector('[data-err]');
  if (el) el.textContent = msg;
  form.querySelectorAll('.bad').forEach((x) => x.classList.remove('bad'));
  if (field && form.elements[field]) { form.elements[field].classList.add('bad'); form.elements[field].focus(); }
}

const FORM = {
  async create(f) {
    const name = f.elements.name.value.trim();
    const pw1 = f.elements.pw1.value, pw2 = f.elements.pw2.value;
    const owner = f.elements.owner ? f.elements.owner.value.trim().slice(0, 30) : '';
    S.createName = name; S.createOwner = owner;
    if (!name) return showErr(f, '장부 이름을 적어 주세요.', 'name');
    if (f.elements.owner && !owner) return showErr(f, '이 장부의 주인 이름을 적어 주세요.', 'owner');
    if (nameTaken(name)) return showErr(f, '이미 같은 이름의 장부가 있어요. 다른 이름으로 해 주세요.', 'name');
    if (pw1.length < 4) return showErr(f, '비밀번호는 4자 이상으로 해 주세요.', 'pw1');
    if (pw1 !== pw2) return showErr(f, '두 비밀번호가 서로 달라요.', 'pw2');
    if (!f.elements.agree.checked) return showErr(f, '위 안내를 읽고 확인 칸을 눌러 주세요.');
    S.busy = true; render();
    try {
      const type = S.createType || 'home';
      const id = await Store.createLedger({ type, name, password: pw1, preset: S.createPreset || 'all' });
      await Store.unlock(id, pw1);
      await Store.migrate();
      if (owner && typeof ownerSet === 'function') { await ownerSet(owner, true); S.createOwner = ''; } // v38 주인 이름
      let copied = 0;
      if (S.createImport && type !== 'club') { copied =await applyCopy(S.createImport); S.createImport = null; } // 다른 장부의 카드·통장·사전·서식
      S.ledgers = await Store.listLedgers();
      view.lastLedger = id; saveView();
      S.busy = false; S.createName = '';
      afterOpen();
      render(); toast(copied ? `장부를 만들었어요. 다른 장부에서 ${copied}개를 가져왔어요` : '장부를 만들었어요');
    } catch (err) {
      S.busy = false; render();
      showErr($app.querySelector('[data-form="create"]'), '장부를 만들지 못했어요. 다시 해 주세요. (' + err.message + ')');
    }
  },
  async unlock(f) {
    const pw = f.elements.pw.value;
    if (!pw) return showErr(f, '비밀번호를 넣어 주세요.', 'pw');
    const id = (visibleLedgers().find((l) => l.id === S.lockSel) || visibleLedgers()[0]).id;
    S.busy = true; render();
    const ok = await Store.unlock(id, pw).catch(() => false);
    S.busy = false;
    if (!ok) {
      render();
      return showErr($app.querySelector('[data-form="unlock"]'), '비밀번호가 맞지 않아요.', 'pw');
    }
    await Store.migrate();
    // 여는 비밀번호 장부를 따로 열었으면 묶음 열쇠도 메모리에 (나중에 다른 장부를 묶을 때 다시 안 물음)
    if (S.bundle.on && S.bundle.openerId === id) Store.bundleUseOpenerPw(pw).catch(() => false);
    view.lastLedger = id; saveView();
    afterOpen();
    render();
  },
  async rename(f) {
    const name = f.elements.name.value.trim();
    if (!name) return showErr(f, '장부 이름을 적어 주세요.', 'name');
    S.ledgers = await Store.listLedgers();
    if (nameTaken(name, Store.current().id)) return showErr(f, '이미 같은 이름의 장부가 있어요. 다른 이름으로 해 주세요.', 'name');
    await Store.renameLedger(name);
    S.ledgers = await Store.listLedgers();
    S.dialog = null; render(); toast('장부 이름을 바꿨어요');
  },
  async pw(f) {
    const old = f.elements.old.value, pw1 = f.elements.pw1.value, pw2 = f.elements.pw2.value;
    if (!old) return showErr(f, '지금 비밀번호를 넣어 주세요.', 'old');
    if (pw1.length < 4) return showErr(f, '새 비밀번호는 4자 이상으로 해 주세요.', 'pw1');
    if (pw1 !== pw2) return showErr(f, '두 새 비밀번호가 서로 달라요.', 'pw2');
    S.busy = true; render();
    const ok = await Store.changePassword(old, pw1).catch(() => false);
    S.busy = false;
    if (!ok) { render(); return showErr($app.querySelector('[data-form="pw"]'), '지금 비밀번호가 맞지 않아요.', 'old'); }
    await refreshBundle();
    S.dialog = null; render(); toast(S.bundle.items[Store.current().id] ? '비밀번호를 바꿨어요. 함께 열기는 설정 › 보안·잠금에서 다시 한 번 확인해 주세요' : '비밀번호를 바꿨어요');
  },
  async start(f) {
    const v = digits(f.elements.sp.value);
    if (v && !(v.length === 4 && +v.slice(2) >= 1 && +v.slice(2) <= 12)) return showErr(f, '2606처럼 연도 2자리 + 월 2자리로 적어 주세요.', 'sp');
    const items = await setStartPoint(v); // 시작점 이전 파일 내역은 '보관', 뒤로 간 것은 보관 풀기
    S.dialog = null; render(); toast(v ? `${v.slice(0, 2)}년 ${+v.slice(2)}월부터 합계를 셈해요` : '모든 내역을 셈해요', { items });
  },
  custom(f) {
    const from = f.elements.from.value, to = f.elements.to.value;
    if (!from || !to) return showErr(f, '시작과 끝 날짜를 골라 주세요.');
    if (from > to) return showErr(f, '시작 날짜가 끝 날짜보다 늦어요.');
    if (S.dialog.target === 'card') { S.cardCustom = { from, to }; S.cardPeriod = '직접'; } else if (S.dialog.target === 'search') { S.qCustom = { from, to }; S.qPeriod = '직접'; } else { S.custom = { from, to }; S.period = '직접'; }
    S.dialog = null; render();
  },
  async accName(f) {
    const name = f.elements.name.value.trim(), a = accOf(S.editAccId);
    if (!name) return showErr(f, '이름을 적어 주세요.', 'name');
    if (Store.all('accounts').some((x) => x.kind === a.kind && x.id !== a.id && x.name === name)) return showErr(f, '같은 이름의 계정이 이미 있어요.', 'name');
    const before = { ...a };
    await Store.put('accounts', { ...a, name });
    render(); toast('이름을 바꿨어요', { items: [{ col: 'accounts', id: a.id, before }] });
  },
  async addAcc(f) {
    const name = f.elements.name.value.trim(), kind = S.editKind;
    if (!name) return showErr(f, '이름을 적어 주세요.', 'name');
    if (Store.all('accounts').some((x) => x.kind === kind && x.name === name)) return showErr(f, '같은 이름의 계정이 이미 있어요.', 'name');
    const n = Store.all('accounts').length;
    const a = await Store.put('accounts', { name, kind, icon: kind === 'in' ? 'coins' : 'ellipsis', color: n % 7, hidden: false, order: n });
    S.editAccId = a.id; S.dialog = null; render(); toast(`'${name}' 계정을 만들었어요`, { items: [{ col: 'accounts', id: a.id, before: null }] });
  },
  ...BACKUP_FORM,
  ...SW_FORM,
  ...CLUB_FORM,
  ...PLAN_FORM,
  ...MORE_FORM,
  ...SAFE_FORM,
  ...INST_FORM
};

$app.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-form]');
  if (!f) return;
  e.preventDefault();
  if (S.busy) return;
  const fn = FORM[f.dataset.form];
  if (fn) safeRun(() => fn(f));
});

/* 노트북 단축키: Esc 닫기 · / 검색 */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !S.busy && (S.dialog || S.f)) { e.preventDefault(); back(); }
  else if (e.key === '/' && S.mode === 'app' && !S.dialog && !S.f && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); ACT.search(); }
});

/* 화면 크기가 바뀌면(탭 돌리기 등) 다시 그리기 */
let lastLayout = layout();
window.addEventListener('resize', () => {
  const L = layout();
  if (L !== lastLayout) { lastLayout = L; if (!S.f) render(); }
});

/* ───────── 시작 ───────── */
async function boot() {
  applyView();
  setupBackButton();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // 새 버전이 깔리면 알려 줌 (입력 중일 수 있어서 저절로 다시 열지는 않음)
    let hadCtrl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl) toast('새 버전을 받았어요. 앱을 한 번 닫았다 열면 적용돼요'); hadCtrl = true; });
  }
  if (window.caches && 'serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then(() => new Promise((r) => setTimeout(r, 500)))
      .then(() => caches.keys())
      .then((keys) => { S.version = keys.filter((k) => /^jangbu-v\d+$/.test(k)).sort((a, b) => +a.slice(8) - +b.slice(8)).pop() || ''; if (typeof secAutoCheck === 'function') secAutoCheck(); if (S.mode === 'app' && S.screen === '설정' && !S.dialog && !S.f) render(); })
      .catch(() => {});
  }
  try {
    S.ledgers = await Store.listLedgers();
  } catch (e) {
    $app.innerHTML = '<div class="gate"><div class="gate-box"><h1 class="gate-title">열 수 없어요</h1><span class="sub">이 브라우저에서는 기기 안 저장소를 쓸 수 없어요. 크롬이나 삼성 인터넷으로 열어 주세요. (비공개 창에서는 안 될 수 있어요)</span></div></div>';
    return;
  }
  await refreshBundle();
  askPersist(); // 저장 공간을 브라우저가 함부로 비우지 않게 요청 (safe.js)
  if (!S.ledgers.length) S.mode = 'create';
  else {
    S.mode = 'lock';
    S.lockSel = S.ledgers.some((l) => l.id === view.lastLedger) ? view.lastLedger : S.ledgers[0].id;
  }
  render();
}
boot();
