// 카카오톡처럼 앱 안에서 열었을 때 크롬이나 사파리로 열도록 알려 줍니다. 7일 동안 닫아 둘 수 있습니다.
(() => {
  'use strict';
  const ua = navigator.userAgent, KEY = 'inapp-close';
  const app = /KAKAOTALK/i.test(ua) ? '카카오톡' : /Instagram/i.test(ua) ? '인스타그램' : /FBA[NV]|FB_IAB/i.test(ua) ? '페이스북' : /NAVER\(inapp/i.test(ua) ? '네이버 앱' : /\bLine\//i.test(ua) ? '라인' : '';
  if (!app || window.top !== window) return;
  try { if (Date.now() - +localStorage.getItem(KEY) < 7 * 86400000) return; } catch { /* 저장소 차단 */ }
  const android = /Android/i.test(ua), url = location.href;
  // 카카오톡은 기본 브라우저로 여는 주소가 따로 있고, 안드로이드의 다른 앱은 크롬을 바로 부릅니다.
  const open = app === '카카오톡' ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url)
    : android && !location.hash ? 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=' + location.protocol.slice(0, -1) + ';package=com.android.chrome;end' : '';
  const make = (tag, css, text) => { const n = document.createElement(tag); n.style.cssText = css; if (text) n.textContent = text; return n; };
  const btn = 'flex:none;min-height:44px;margin:0;padding:6px 16px;border:1px solid #23262f;border-radius:8px;font:700 15px/1.3 inherit;font-family:inherit;cursor:pointer;';
  function show() {
    const bar = make('aside', 'position:relative;z-index:60;box-sizing:border-box;width:100%;padding:14px 16px;background:#fff3c9;color:#23262f;border-bottom:1px solid #d9c57c;font-size:15px;line-height:1.55;text-align:left;');
    bar.className = 'inapp';
    bar.setAttribute('aria-label', '브라우저 안내');
    const box = make('div', 'max-width:960px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px;align-items:center;'), say = make('p', 'flex:1 1 260px;margin:0;color:inherit;font-size:15px;');
    say.textContent = app + ' 안에서는 사진이나 파일이 저장되지 않을 수 있습니다. 크롬이나 사파리로 열어 주세요.' + (open ? '' : ' 화면 구석의 메뉴에서 다른 브라우저로 열기를 누르거나, 주소를 복사해 붙여 넣으면 됩니다.');
    say.setAttribute('role', 'status');
    box.append(say);
    if (open) { const go = make('button', btn + 'background:#23262f;color:#fff;', (android ? '크롬' : '사파리') + '로 열기'); go.type = 'button'; go.onclick = () => { location.href = open; }; box.append(go); }
    const copy = make('button', btn + 'background:#fff;color:#23262f;', '주소 복사'), close = make('button', btn + 'background:transparent;color:#23262f;border-color:transparent;', '닫기');
    copy.type = close.type = 'button';
    copy.onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(url); ok = true; } catch {
        const t = make('textarea', 'position:fixed;left:0;top:0;opacity:0;'); t.value = url; document.body.append(t); t.select();
        try { ok = document.execCommand('copy'); } catch { /* 복사 못 함 */ } t.remove();
      }
      copy.textContent = ok ? '복사했습니다' : '복사하지 못했습니다';
    };
    close.onclick = () => { try { localStorage.setItem(KEY, Date.now()); } catch { /* 저장소 차단 */ } bar.remove(); };
    box.append(copy, close); bar.append(box); document.body.prepend(bar);
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
