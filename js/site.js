/* 관리자 화면에서 바꾼 사이트 정보(저자 명단, 말머리, 첫 화면 글, 책 정보)를 받아 화면에 넣습니다. */

const SITE_KEY = 'dd2_site';
let site = {};             // 서버에서 받은 사이트 정보
let siteRequest = null;
let siteFailed = false;

const SITE_TEXTS = { heading: 'homeTitle', intro: 'homeIntro', boardIntro: 'boardIntro' };
const siteDefaults = Object.fromEntries(Object.entries(SITE_TEXTS).map(([key, id]) => [key, $(id).innerText.trim()]));
const bookInfo = key => site[key] || BOOK_DEFAULTS[key];

function applySite(next) {
  site = next;
  AUTHORS = next.authors;
  CATEGORIES = next.categories;
  ADMIN_NAME = next.adminName;
  storage.set(SITE_KEY, next);

  for (const [key, id] of Object.entries(SITE_TEXTS)) $(id).textContent = next[key] || siteDefaults[key];
  document.querySelectorAll('.admin-name').forEach(el => { el.textContent = ADMIN_NAME; });
  $('closedNote').hidden = !next.closed;
  loadPenFont();
  drawCategories();
  if (!$('v-authors').hidden) drawAuthors();
  if (!$('v-board').hidden) drawWriter();
}

// 손글씨 글꼴은 쓰는 글자만 받습니다. 새 이름이나 제목에 없는 글자가 있으면 더해서 다시 받습니다.
function loadPenFont() {
  const link = $('penFont');
  const url = new URL(link.href);
  const had = url.searchParams.get('text') || '';
  const added = [...new Set(AUTHORS.join('') + $('homeTitle').textContent)].filter(c => c.trim() && !had.includes(c)).join('');
  if (!added) return;
  url.searchParams.set('text', had + added);
  const next = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: url.href });
  next.onload = () => { link.remove(); next.id = 'penFont'; };
  next.onerror = () => next.remove();
  document.head.append(next);
}

// 여러 곳에서 불러도 한 번만 받습니다. fresh면 새로 받습니다.
function loadSite(fresh) {
  if (fresh) siteRequest = null;
  siteRequest ??= api('site').then(next => {
    siteFailed = false;
    applySite(next);
    return next;
  }).catch(error => {
    siteRequest = null;
    siteFailed = true;
    if (!$('v-authors').hidden) drawAuthors();
    throw error;
  });
  return siteRequest;
}

ACTIONS.reloadSite = () => {
  siteFailed = false;
  drawAuthors();
  return loadSite(true).catch(console.error);
};
