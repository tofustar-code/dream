/* 소통 게시판 */

const ALL = '전체';
let posts = [];
let category = ALL;
let openCommentId = null;  // 댓글 입력 칸이 열린 글
let boardAsAdmin = false;  // 관리자 이름으로 참여 중인지

const isAdminWriter = () => boardAsAdmin && Boolean(admin);
const writerAuth = () => (isAdminWriter() ? { token: admin } : { name: me.name, pin: me.pin });
const writerName = () => (isAdminWriter() ? ADMIN_NAME : me?.name || '');

/* ── 작성자 선택 ── */

function drawWriter() {
  $('bWriter').innerHTML = `
    <option value="">이름을 선택해 인증하세요</option>
    ${AUTHORS.map(name => `<option>${escapeHtml(name)}</option>`).join('')}
    <option value="${escapeHtml(ADMIN_NAME)}">${escapeHtml(ADMIN_NAME)} (관리자)</option>`;
  $('bWriter').value = writerName();
  $('bWriterNote').textContent = writerName()
    ? `${writerName()} 이름으로 글과 댓글을 남깁니다.`
    : '선택하면 PIN 번호를 확인합니다.';
}

$('bWriter').addEventListener('change', event => {
  const name = event.target.value;
  if (name === ADMIN_NAME && !admin) {
    toast('관리자 인증을 먼저 해 주세요.');
    goTo('admin');
  } else if (!name || name === ADMIN_NAME || name === me?.name) {
    if (name) boardAsAdmin = name === ADMIN_NAME;
    drawWriter();
  } else {
    askPin(name);
  }
});

function requireWriter() {
  if (writerName()) return true;
  toast('작성자 이름을 선택하고 인증해 주세요.');
  $('bWriter').scrollIntoView({ block: 'center' });
  $('bWriter').focus();
  return false;
}

/* ── 글 목록 ── */

function clearBoard() {
  posts = [];
  openCommentId = null;
  $('bPosts').innerHTML = '';
}

async function loadBoard() {
  const viewer = admin || me.name;
  const isStale = () => viewer !== (admin || me?.name);
  if (!$('bPosts').innerHTML) $('bPosts').innerHTML = '<p class="note">게시글을 불러오는 중입니다.</p>';
  try {
    const loaded = await api('listPosts', viewerAuth());
    if (isStale()) return;
    posts = loaded;
    drawPosts();
  } catch (error) {
    console.error(error);
    if (isStale()) return;
    $('bPosts').innerHTML = `
      <div class="note warn row between">
        <span>게시판을 불러오지 못했습니다.</span>
        <button class="btn" data-act="reloadBoard">다시 시도</button>
      </div>`;
  }
}

// 올린 지 7일이 안 된 글과 댓글에 붙는 'new'
const newTag = at => {
  const age = Date.now() - Date.parse(at);
  return age > -36e5 && age < 7 * 864e5 ? ' <span class="tag new">new</span>' : '';
};

const commentHtml = comment => `
  <div class="cm">
    <b>${escapeHtml(comment.author)}</b> <span class="small">${formatDate(comment.createdAt)}</span>${newTag(comment.createdAt)}
    <p>${escapeHtml(comment.content)}</p>
  </div>`;

const commentFormHtml = (postId, text) => `
  <div class="cform">
    <label for="commentText">${escapeHtml(writerName())} 이름으로 댓글</label>
    <textarea id="commentText" maxlength="1000">${escapeHtml(text)}</textarea>
    <div class="row">
      <button class="btn main" data-act="sendComment" data-id="${postId}">댓글 등록</button>
      <button class="btn quiet" data-act="closeComment">취소</button>
    </div>
  </div>`;

function postHtml(post, liked, typing) {
  const { id, comments } = post;
  // 제목을 비우면 본문 앞부분이 제목으로 저장되므로 두 번 보이지 않게 합니다.
  const titleIsAuto = post.content.replace(/\s+/g, ' ')
    .startsWith(post.title.replace(/…$/, '').replace(/\s+/g, ' '));
  return `
    <article class="post">
      <div class="row">
        <span class="ava" aria-hidden="true">${escapeHtml(post.author[0])}</span>
        <b>${escapeHtml(post.author)}</b>
        <span class="tag">${escapeHtml(post.category)}</span>${newTag(post.createdAt)}
        <span class="small end">${formatDate(post.createdAt)}</span>
      </div>
      ${titleIsAuto ? '' : `<h3>${escapeHtml(post.title)}</h3>`}
      <p class="txt">${escapeHtml(post.content)}</p>
      <div class="row">
        <button class="btn ${liked ? 'liked' : ''}" data-act="likePost" data-id="${id}" ${liked ? 'disabled' : ''}>♡ 공감 ${post.likes}</button>
        <button class="btn" data-act="openComment" data-id="${id}">댓글 쓰기</button>
        ${admin ? `<button class="btn quiet end" data-act="deletePost" data-id="${id}">삭제</button>` : ''}
      </div>
      ${comments.map(commentHtml).join('')}
      ${openCommentId === id ? commentFormHtml(id, typing) : ''}
    </article>`;
}

function drawPosts() {
  const visible = category === ALL ? posts : posts.filter(post => post.category === category);
  const likedIds = storage.get('dd2_liked') || [];
  const typing = $('commentText')?.value || ''; // 다시 그려도 쓰던 댓글을 유지

  $('bChips').innerHTML = [ALL, ...CATEGORIES]
    .map(name => [escapeHtml(name), name])
    .map(([label, name]) => `<button data-act="filterPosts" data-category="${label}" aria-pressed="${name === category}">${label}</button>`)
    .join('');
  $('bCount').textContent = `${category === ALL ? '전체 소통 기록' : category} (${visible.length}건)`;
  $('bPosts').innerHTML =
    visible.map(post => postHtml(post, likedIds.includes(post.id), typing)).join('') ||
    '<div class="empty"><h2>아직 글이 없습니다</h2><p>첫 번째 이야기를 남겨 보세요.</p></div>';
}

/* ── 글쓰기 ── */

function drawCategories() {
  const chosen = $('bCategory').value;
  $('bCategory').innerHTML = CATEGORIES.map(name => `<option>${escapeHtml(name)}</option>`).join('');
  if (CATEGORIES.includes(chosen)) $('bCategory').value = chosen;
  if (category !== ALL && !CATEGORIES.includes(category)) category = ALL;
  if (posts.length) drawPosts();
}
drawCategories();

function autoTitle(text) {
  const line = text.replace(/\s+/g, ' ');
  return line.length > 36 ? `${line.slice(0, 36)}…` : line;
}

$('boardForm').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.target.querySelector('button');
  const text = $('bText').value.trim();
  if (button.disabled || !requireWriter()) return;
  if (!text) return toast('메시지 내용을 입력해 주세요.');

  button.disabled = true;
  try {
    posts = await api('addPost', {
      ...writerAuth(),
      title: $('bTitle').value.trim() || autoTitle(text),
      content: text,
      category: $('bCategory').value,
    });
    $('bTitle').value = '';
    $('bText').value = '';
    category = ALL;
    drawPosts();
    toast('게시글을 올렸습니다.');
  } catch (error) {
    showError(error, '게시글을 등록하지 못했습니다. 다시 시도해 주세요.');
  } finally {
    button.disabled = false;
  }
});

/* ── 버튼 동작 ── */

Object.assign(ACTIONS, {
  reloadBoard: () => loadBoard(),

  filterPosts(button) {
    category = button.dataset.category;
    drawPosts();
  },

  async likePost(button) {
    const id = Number(button.dataset.id);
    try {
      const likes = await api('likePost', { ...viewerAuth(), postId: id });
      storage.set('dd2_liked', [...(storage.get('dd2_liked') || []), id]);
      const post = posts.find(item => item.id === id);
      if (post) post.likes = likes;
      drawPosts();
      toast('공감을 남겼습니다.');
    } catch (error) {
      showError(error, '공감을 남기지 못했습니다.');
    }
  },

  openComment(button) {
    if (!requireWriter()) return;
    if ($('commentText')) $('commentText').value = '';
    openCommentId = Number(button.dataset.id);
    drawPosts();
    $('commentText')?.focus();
  },

  closeComment() {
    openCommentId = null;
    drawPosts();
  },

  async sendComment(button) {
    const text = $('commentText').value.trim();
    if (!text) return toast('댓글 내용을 입력해 주세요.');
    if (!requireWriter()) return;
    try {
      posts = await api('addComment', { ...writerAuth(), postId: Number(button.dataset.id), content: text });
      openCommentId = null;
      drawPosts();
      toast('댓글을 남겼습니다.');
    } catch (error) {
      showError(error, '댓글을 등록하지 못했습니다.');
    }
  },

  async deletePost(button) {
    if (!confirm('이 게시글과 댓글을 삭제할까요? 되돌릴 수 없습니다.')) return;
    try {
      posts = await api('adminDeletePost', { token: admin, postId: Number(button.dataset.id) });
      drawPosts();
      toast('게시글을 삭제했습니다.');
    } catch (error) {
      showError(error, '게시글을 삭제하지 못했습니다.');
    }
  },
});
