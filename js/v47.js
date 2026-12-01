// v47 (2026-12-01): 휴대폰 뒤로가기 = 앱 [←] · 홈에서는 「앱을 닫을까요?」 · 입력 중이면 임시 저장 후 이전 단계
//                   + 계산 규칙표(2026-11-30) 맞추기
'use strict';

/* ═════════ 휴대폰 뒤로가기 ═════════ */
var v47Leaving = false; // app.js popstate가 봄
function v47Back() {
  // 단계별 입력 중: 임시 저장 알리고 이전 단계 (첫 단계에서는 원래대로 닫으며 「임시로 남겨 둬요」)
  const F = typeof flF === 'function' ? flF() : null;
  if (F && !S.dialog && F.hist && F.hist.length && !F.pop) {
    try { if (typeof flDraftSave === 'function') flDraftSave(); } catch (e) { /* 그대로 */ }
    const r = back(); toast('임시 저장했어요 · 이전 단계로'); return r;
  }
  return back();
}
// 홈(더 갈 데가 없음)에서 뒤로가기: 바로 끄지 않고 물어봄
function v47ExitAsk() {
  if (S.mode !== 'app' || S.f) return false;
  S.dialog = { type: 'v47Exit' }; render(); return true;
}
function v47Close() {
  S.dialog = null; render();
  v47Leaving = true;
  history.back(); // 앱 안 기록 칸을 모두 지나 앱 밖으로 (설치한 앱은 닫히고, 크롬 탭은 앞 페이지로) · app.js popstate가 이어서 뒤로
  setTimeout(() => { try { window.close(); } catch (e) { /* 크롬 탭은 못 닫을 수 있음 */ } }, 600);
  setTimeout(() => { if (!v47Leaving) return; v47Leaving = false; history.pushState({ g: 1 }, ''); toast('앞 화면이 없어요 · 크롬 탭이면 탭을 닫아 주세요'); }, 2000); // 그래도 남아 있으면 다시 지킴
}
function viewV47Dlg(D) {
  if (D.type === 'v47Exit') return `<div class="dlg" style="max-width:360px"><h2 class="dlg-title">앱을 닫을까요?</h2><span class="sub small">적던 입력은 임시로 남아 있어요.</span><div class="dlg-btns"><button class="btn" data-act="closeDlg">취소</button><button class="btn ink" data-act="v47Close">닫기</button></div></div>`;
  return '';
}

/* ═════════ 계산 규칙표: 대신 냄 · 빌려줌 「못 받음 · 안 받기로」 → 그대로 남고 내 지출 계정으로 옮김 ═════════ */
flRecvSave = (function (orig) {
  return async function () {
    const F = typeof flF === 'function' ? flF() : null;
    const want = F && v46On() && !flPayDir(F) && (F.short === 'myExp' || F.none) ? F.acc : null, rs = F ? flRv(F) : [];
    await orig();
    if (!want) return;
    for (const r0 of rs) { const r = Store.get('recv', r0.id), x = r && r.txId && Store.get('tx', r.txId); if (!x || x.deleted || isClaim(r) || r.netOff) continue; if (r.close && x.accountId !== want) await Store.put('tx', { ...x, accountId: want, status: '확인' }); }
    render();
  };
})(flRecvSave);

const V47_ACT = { v47Close: () => v47Close() };
