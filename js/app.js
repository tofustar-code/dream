/* 화면 이동, 버튼 연결, 시작. 다른 파일을 모두 불러온 뒤 마지막에 실행됩니다. */

const VIEWS = ['home', 'authors', 'studio', 'bio', 'preview', 'board', 'admin'];

function currentRoute() {
  const name = location.hash.slice(1);
  return VIEWS.includes(name) ? name : 'home';
}

function goTo(route) {
  if (currentRoute() === route) showView();
  else location.hash = route;
}

// 원고용 글꼴은 용량이 커서 원고를 읽거나 쓰는 화면에서만 받습니다.
const BOOK_FONT = 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&display=swap';

function loadBookFont() {
  if ($('bookFont')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'bookFont', rel: 'stylesheet', href: BOOK_FONT }));
}

function showView() {
  const route = currentRoute();
  const needsPin = !me && (['studio', 'bio'].includes(route) || (['preview', 'board'].includes(route) && !admin));
  const view = needsPin ? 'authors' : route; // 인증 전에는 명단부터 보여 줍니다.

  for (const name of VIEWS) $(`v-${name}`).hidden = name !== view;
  document.querySelectorAll('.top nav a').forEach(link => {
    if (link.hash === `#${route}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  scrollTo(0, 0);

  if (['studio', 'preview', 'admin'].includes(view)) loadBookFont();
  if (view === 'authors') {
    drawAuthors(needsPin ? route : 'studio');
  }
  if (view === 'bio') openMyBio();
  if (view === 'preview') loadPreview();
  if (view === 'board') {
    drawWriter();
    loadBoard();
  }
  if (view === 'admin') openAdmin();
}

function closeDownloadMenu(target) {
  const menu = document.querySelector('.menu[open]');
  if (menu && (!menu.contains(target) || target.closest('.menu div'))) menu.open = false;
}

document.addEventListener('click', async event => {
  closeDownloadMenu(event.target);
  const button = event.target.closest('[data-act]');
  if (!button || button.disabled) return;
  const result = ACTIONS[button.dataset.act](button);
  if (!(result instanceof Promise)) return;
  button.disabled = true; // 처리하는 동안 두 번 눌리지 않게
  try {
    await result;
  } finally {
    button.disabled = false;
  }
});

addEventListener('hashchange', showView);

// 화면을 오래 두었다가 돌아오면 새 내용을 받습니다.
let leftAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    leftAt = Date.now();
    return;
  }
  if (!leftAt || Date.now() - leftAt < 10 * 60 * 1000 || document.querySelector('dialog[open]')) return;
  leftAt = 0;
  loadSite(true).catch(console.error);
  if (!$('v-board').hidden) loadBoard();
  if (!$('v-preview').hidden) loadPreview();
  if (!$('v-admin').hidden && admin) loadAdmin();
});

admin = sessionStorage.getItem(ADMIN_KEY);
boardAsAdmin = Boolean(admin);
const savedSite = storage.get(SITE_KEY);
if (savedSite?.authors) applySite(savedSite); // 지난번에 받은 것을 먼저 보여 줍니다.
showView();
loadSite().catch(console.error);
