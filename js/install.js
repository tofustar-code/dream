// 앱 설치 버튼. 바로 설치할 수 있는 브라우저에서는 설치 창을 열고, 아니면 기기에 맞는 방법을 알려 줍니다.
// 화면에 <button type="button" data-install hidden>앱 설치</button>를 두거나, window.appInstall('클래스')로 버튼을 받아 씁니다.
// 여러 사이트가 같은 파일을 씁니다. 원본은 작업 폴더의 '0. 공용 자료 > 앱 설치 버튼'에 있습니다.
(() => {
  'use strict';
  const me = document.currentScript, root = new URL(me.dataset.root || '../', me.src).href;
  const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
  const iphone = /iPhone|iPod/.test(ua), ios = iphone || /iPad/.test(ua) || (/Macintosh/.test(ua) && touch); // 아이패드는 맥이라고 알리기도 합니다
  const android = /Android/.test(ua) || (/X11; Linux/.test(ua) && touch); // 안드로이드 태블릿의 크롬은 PC라고 알리기도 합니다
  const kakao = /KAKAOTALK/i.test(ua);
  // 카카오톡처럼 다른 앱 안에서 연 화면에서는 설치할 수 없습니다
  const inside = kakao || /Instagram|FBA[NV]|FB_IAB|NAVER\(inapp|\bLine\/|Padlet/i.test(ua) || (android && /; wv\)/.test(ua)) || (ios && !/Safari\//.test(ua));
  const isApp = navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
  const name = document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content || document.title;
  const buttons = new Set();
  let ready = null, done = false; // ready: 브라우저가 건네준 설치 창

  function steps() {
    const open = `홈 화면의 ${name} 아이콘으로 엽니다.`;
    if (inside) return ['지금 화면은 다른 앱 안에서 열려 있어 설치할 수 없습니다. 인터넷 브라우저에서 다시 열어 주세요.', ['아래의 주소 복사를 누릅니다.', ios ? '사파리를 엽니다.' : '크롬이나 삼성 인터넷을 엽니다.', '주소 칸에 붙여 넣고 들어갑니다.', '이 화면에서 앱 설치를 다시 누릅니다.']];
    if (ios) return [`${iphone ? '아이폰' : '아이패드'}에서는 홈 화면에 직접 추가합니다.`, ['공유 버튼(네모에서 화살표가 위로 나온 모양)을 누릅니다. 보이지 않으면 점 세 개(…)를 먼저 누릅니다.', '목록을 위로 밀어 홈 화면에 추가를 누릅니다. 보이지 않으면 더 보기를 누릅니다.', '웹 앱으로 열기가 보이면 켜 둡니다.', '오른쪽 위의 추가를 누릅니다.', open]];
    if (/SamsungBrowser/.test(ua)) return ['삼성 인터넷의 메뉴에서 홈 화면에 추가합니다.', ['화면 아래나 위의 메뉴(줄 세 개)를 누릅니다.', '현재 페이지 추가를 누릅니다.', '홈 화면을 고르고 추가를 누릅니다.', open]];
    if (android) return [`브라우저 메뉴에서 설치합니다. 이미 설치했다면 ${open}`, ['오른쪽 위의 메뉴(점 세 개)를 누릅니다.', '홈 화면에 추가나 앱 설치를 누릅니다.', '설치를 누릅니다.']];
    if (/Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua)) return ['맥의 사파리에서는 Dock에 추가합니다.', ['위쪽 메뉴의 파일을 누릅니다.', 'Dock에 추가를 누릅니다.']];
    if (/Firefox/.test(ua)) return ['파이어폭스에서는 설치하지 못할 수 있습니다.', ['크롬이나 엣지로 이 주소를 엽니다.', '앱 설치를 다시 누릅니다.']];
    return ['컴퓨터에서는 브라우저 메뉴로 설치합니다. 이미 설치했다면 바탕 화면이나 시작 메뉴에서 엽니다.', ['주소 칸 오른쪽의 설치 아이콘을 누릅니다.', '보이지 않으면 메뉴(점 세 개)에서 이 페이지를 앱으로 설치를 찾아 누릅니다.']];
  }

  const make = (tag, css, ...kids) => { const n = document.createElement(tag); n.style.cssText = css; n.append(...kids); return n; };
  async function copyText(text, box) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 앱 안 브라우저는 막기도 합니다 */ }
    const t = make('textarea', 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;');
    t.value = text; box.append(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* 복사 못 함 */ }
    t.remove();
    return ok;
  }
  function guide() {
    const [intro, list] = steps(), url = location.href.split('#')[0];
    // 카카오톡은 기본 브라우저로 여는 주소가 따로 있고, 안드로이드의 다른 앱은 크롬을 바로 부릅니다
    const out = !inside ? '' : kakao ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` : android ? `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=${location.protocol.slice(0, -1)};package=com.android.chrome;end` : '';
    const btn = 'box-sizing:border-box;width:auto;min-height:46px;margin:0;padding:8px 18px;border:1px solid #23262f;border-radius:10px;box-shadow:none;font-family:inherit;font-size:16px;font-weight:700;line-height:1.3;cursor:pointer;', dark = 'background:#23262f;color:#fff;', light = 'background:#fff;color:#23262f;';
    const press = (label, css, fn) => { const b = make('button', btn + css, label); b.type = 'button'; b.onclick = fn; return b; };
    const d = make('dialog', 'position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(440px,calc(100vw - 24px));height:fit-content;max-height:calc(100dvh - 24px);overflow:auto;padding:24px;border:0;border-radius:20px;background:#fff;color:#1d2125;font:16px/1.6 "Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;text-align:left;word-break:keep-all;');
    d.className = 'install-guide m-dialog';
    d.setAttribute('aria-label', '앱 설치 방법');
    const title = make('h2', 'margin:0 0 6px;padding:0;color:inherit;font-family:inherit;font-size:21px;font-weight:700;line-height:1.35;letter-spacing:normal;', '앱 설치 방법');
    const address = make('p', 'margin:0 0 14px;padding:10px 12px;border-radius:10px;background:#f2f3f5;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all;', url);
    address.hidden = true; address.style.display = 'none';
    d.append(title, make('p', 'margin:0;color:inherit;font-size:16px;', intro));
    if (out) d.append(press(kakao ? '인터넷 브라우저로 열기' : '크롬으로 열기', `${dark}width:100%;margin:16px 0 8px;`, () => { location.href = out; }), make('p', 'margin:0;color:#5a6169;font-size:15px;', '열리지 않으면 아래 방법으로 합니다.'));
    d.append(make('ol', 'margin:14px 0 20px;padding:0 0 0 24px;list-style:decimal;', ...list.map((t) => make('li', 'display:list-item;margin:8px 0;padding:0;border:0;color:inherit;font-size:16px;', t))), address);
    const foot = make('div', 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;');
    if (inside) foot.append(press('주소 복사', light, async (e) => {
      const b = e.currentTarget, ok = await copyText(url, d);
      b.textContent = ok ? '복사했습니다' : '주소를 길게 눌러 복사하세요';
      address.hidden = ok; address.style.display = ok ? 'none' : 'block';
    }));
    foot.append(press('닫기', inside ? light : dark, () => d.close()));
    d.append(foot);
    d.addEventListener('close', (e) => { e.stopPropagation(); d.remove(); });
    document.body.append(d);
    d.showModal();
  }

  function mark(b) { b.textContent = android ? '설치했습니다. 홈 화면에서 여세요' : '앱을 설치했습니다'; b.disabled = true; }
  function use(b) {
    buttons.add(b);
    b.hidden = false;
    if (done) mark(b);
    b.addEventListener('click', async () => {
      if (!ready) return guide();
      const e = ready;
      ready = null; // 설치 창은 한 번만 열 수 있습니다
      try { await e.prompt(); await e.userChoice; } catch { guide(); }
    });
    return b;
  }
  // 이미 앱으로 열었으면 버튼을 만들지 않습니다(null)
  window.appInstall = (className = '') => {
    if (isApp) return null;
    const b = document.createElement('button');
    b.type = 'button'; b.className = className; b.textContent = '앱 설치';
    return use(b);
  };
  const start = () => { for (const b of document.querySelectorAll('[data-install]')) if (isApp) b.remove(); else use(b); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  if (isApp) return;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ready = e; });
  addEventListener('appinstalled', () => { ready = null; done = true; buttons.forEach(mark); });
  // 설치 조건으로 서비스 워커를 보는 브라우저가 있어 등록합니다. 아무것도 저장하지 않습니다(sw.js).
  if (!inside && window.top === window) navigator.serviceWorker?.register(root + 'sw.js').catch(() => {});
})();
