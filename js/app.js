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

function showView() {
  const route = currentRoute();
  const needsPin = (route === 'studio' || route === 'bio') && !me;
  const view = needsPin ? 'authors' : route; // 인증 전에는 명단부터 보여 줍니다.

  for (const name of VIEWS) $(`v-${name}`).hidden = name !== view;
  document.querySelectorAll('.top nav a').forEach(link => {
    if (link.hash === `#${route}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  scrollTo(0, 0);

  if (view === 'authors') drawAuthors(needsPin ? route : 'studio');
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

admin = sessionStorage.getItem(ADMIN_KEY);
boardAsAdmin = Boolean(admin);
showView();
