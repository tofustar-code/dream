/* 미리보기: 관리자가 저장한 시점의 원고를 책처럼 보여 줍니다. */

const hasChapter = chapter =>
  Boolean(chapter && (chapter.title || chapter.quote || chapter.memory || htmlToText(chapter.body)));

const tocItem = ({ name, number, chapter }) =>
  hasChapter(chapter)
    ? `<li><button data-act="openChapter" data-number="${number}">${number}. ${name}</button></li>`
    : `<li class="wait">${number}. ${name} (작성 중)</li>`;

const chapterHtml = ({ name, number, chapter }) => `
  <article class="chap" id="chapter${number}">
    <p class="small">${number}장 · ${name}</p>
    <h2>${escapeHtml(chapter.title || `${name}의 이야기`)}</h2>
    ${chapter.quote ? `<div class="old quote">${escapeHtml(chapter.quote)}</div>` : ''}
    ${chapter.memory ? `<div class="old">${escapeHtml(chapter.memory)}</div>` : ''}
    <div class="prose">${cleanHtml(chapter.body)}</div>
  </article>`;

async function loadPreview() {
  const box = $('previewBox');
  if (!box.innerHTML) box.innerHTML = '<p class="small">미리보기를 불러오는 중입니다.</p>';
  try {
    const data = await api('getPreview');
    const all = AUTHORS.map((name, index) => ({
      name,
      number: index + 1,
      chapter: data.chapters.find(item => item.name === name),
    }));
    const ready = all.filter(item => hasChapter(item.chapter));

    if (!ready.length) {
      box.innerHTML = `
        <div class="empty">
          <h2>아직 공개된 원고가 없습니다</h2>
          <p>작가들의 원고가 모이고 관리자가 미리보기를 저장하면 이곳에서 책처럼 이어 읽을 수 있습니다.</p>
          <a class="btn main" href="#studio">내 원고 쓰러 가기</a>
        </div>`;
      return;
    }
    $('previewDate').textContent =
      `${formatDate(data.publishedAt)}에 저장된 가편집본 · ${AUTHORS.length}편 중 ${ready.length}편`;
    box.innerHTML = `
      <div class="read">
        <nav class="toc" aria-label="목차"><h3>목차</h3><ol>${all.map(tocItem).join('')}</ol></nav>
        <div>${ready.map(chapterHtml).join('')}</div>
      </div>`;
  } catch (error) {
    console.error(error);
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
