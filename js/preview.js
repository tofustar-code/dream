/* 미리보기: 저장한 원고를 책처럼 보여 줍니다. 작가는 본인 글만, 관리자는 전체를 봅니다. */

const hasChapter = chapter =>
  Boolean(chapter && (chapter.title || chapter.quote || chapter.memory || htmlToText(chapter.body)));

const tocItem = ({ name, number, chapter }) =>
  hasChapter(chapter)
    ? `<li><button data-act="openChapter" data-number="${number}">${number}. ${escapeHtml(name)}</button></li>`
    : `<li class="wait">${number}. ${escapeHtml(name)} (작성 중)</li>`;

const chapterHtml = ({ name, number, chapter }) => `
  <article class="chap" id="chapter${number}">
    <p class="small">${number}장 · ${escapeHtml(name)}</p>
    <h2>${escapeHtml(chapter.title || `${name}의 이야기`)}</h2>
    ${chapter.quote ? `<div class="old quote">${escapeHtml(chapter.quote)}</div>` : ''}
    ${chapter.memory ? `<div class="old">${escapeHtml(chapter.memory)}</div>` : ''}
    <div class="prose">${cleanHtml(chapter.body)}</div>
  </article>`;

function clearPreview() {
  $('previewBox').innerHTML = '';
}

async function loadPreview() {
  const box = $('previewBox');
  const viewer = admin || me.name;
  const isStale = () => viewer !== (admin || me?.name); // 불러오는 사이에 나갔거나 다른 사람이 들어옴
  $('previewDate').textContent = admin
    ? '작가들이 저장한 원고를 명단 순서로 모았습니다. 관리자만 볼 수 있습니다.'
    : `${me.name} 작가가 저장한 원고입니다. 본인과 관리자만 볼 수 있습니다.`;
  if (!box.innerHTML) box.innerHTML = '<p class="small">미리보기를 불러오는 중입니다.</p>';
  try {
    const [chapters] = await Promise.all([api('getPreview', viewerAuth()), loadSite()]);
    if (isStale()) return;
    const all = AUTHORS.map((name, index) => ({
      name,
      number: index + 1,
      chapter: chapters.find(item => item.name === name),
    }));
    const ready = all.filter(item => hasChapter(item.chapter));

    if (!ready.length) {
      box.innerHTML = `
        <div class="empty">
          <h2>아직 저장한 원고가 없습니다</h2>
          <p>${admin ? '작가들이 원고를 저장하면' : '집필실에서 원고를 저장하면'} 이곳에서 책처럼 읽을 수 있습니다.</p>
          ${admin ? '' : '<a class="btn main" href="#studio">내 원고 쓰러 가기</a>'}
        </div>`;
      return;
    }
    const pages = `<div>${ready.map(chapterHtml).join('')}</div>`;
    box.innerHTML = admin
      ? `<div class="read"><nav class="toc" aria-label="목차"><h3>목차</h3><ol>${all.map(tocItem).join('')}</ol></nav>${pages}</div>`
      : pages;
  } catch (error) {
    console.error(error);
    if (isStale()) return;
    box.innerHTML = `
      <div class="note warn row between">
        <span>미리보기를 불러오지 못했습니다.</span>
        <button class="btn" data-act="reloadPreview">다시 시도</button>
      </div>`;
  }
}

Object.assign(ACTIONS, {
  reloadPreview: () => loadPreview(),
  openChapter(button) {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $(`chapter${button.dataset.number}`).scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  },
});
