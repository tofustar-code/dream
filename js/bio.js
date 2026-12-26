/* 작가 약력: 왼쪽 '열여섯의 나'(읽기 전용), 오른쪽 '서른의 나'(편집). 작가 화면과 관리자 창이 함께 사용합니다. */

const BIO_FIELDS = [
  ['headline', '한 줄 소개'],
  ['education', '소속 및 주요 이력'],
  ['intro', '작가 소개'],
];

const hasBio = bio => Boolean(bio && (bio.photo || BIO_FIELDS.some(([key]) => bio[key])));

/* ── 화면 ── */

const bioPhoto = (photo, name, failed) =>
  `<div class="photo">${photo ? `<img src="${photo}" alt="${escapeHtml(name)} 작가 사진">` : failed ? '사진을 불러오지 못했습니다. 글을 저장해도 사진은 그대로 남습니다.' : '사진 없음'}</div>`;

function bioList(bio, emptyText) {
  const items = BIO_FIELDS
    .filter(([key]) => bio[key])
    .map(([key, label]) => `<dt>${label}</dt><dd>${escapeHtml(bio[key])}</dd>`)
    .join('');
  return `<dl>${items || `<dd>${emptyText}</dd>`}</dl>`;
}

const bioViewHtml = (bio, photo, name, failed) => `
  ${bioPhoto(photo, name, failed)}
  ${bioList(bio, '글은 아직 없습니다.')}
  ${bio.updatedAt ? `<p class="small f">마지막 저장 ${formatDate(bio.updatedAt)}</p>` : ''}
  <div class="row">
    <button class="btn main" data-bio="edit">수정</button>
    <button class="btn" data-bio="delete">삭제</button>
  </div>`;

const bioFormHtml = (bio, photo, name, prefix, canCancel, failed) => `
  ${bioPhoto(photo, name, failed)}
  <div class="f">
    <label for="${prefix}File">작가 사진</label>
    <input type="file" id="${prefix}File" accept="image/*">
    ${photo || failed ? '<button type="button" class="btn quiet" data-bio="removePhoto">사진 빼기</button>' : ''}
  </div>
  <div class="f">
    <label for="${prefix}headline">한 줄 소개</label>
    <input id="${prefix}headline" maxlength="160" value="${escapeHtml(bio.headline)}">
  </div>
  <div class="f">
    <label for="${prefix}education">소속 및 주요 이력</label>
    <textarea id="${prefix}education" maxlength="3000">${escapeHtml(bio.education)}</textarea>
  </div>
  <div class="f">
    <label for="${prefix}intro">작가 소개</label>
    <textarea id="${prefix}intro" class="tall" maxlength="5000">${escapeHtml(bio.intro)}</textarea>
  </div>
  <div class="row">
    <button class="btn main" data-bio="save">저장</button>
    ${canCancel ? '<button class="btn" data-bio="cancel">취소</button>' : ''}
  </div>`;

function clearBio(box) {
  box.token = null; // 진행 중이던 불러오기 결과를 무시하게 합니다.
  box.dirty = false;
  box.owner = null;
  box.onclick = null;
  box.innerHTML = '';
}

// box 안에 약력 화면을 만듭니다. auth는 작가의 { pin } 또는 관리자의 { token }입니다.
// box.dirty는 저장하지 않은 내용이 있는지를 뜻합니다.
async function openBio(box, { name, prefix, auth }) {
  clearBio(box);
  const token = box.token = Symbol('bio');
  const isStale = () => box.token !== token;
  box.innerHTML = '<p class="small">약력을 불러오는 중입니다.</p>';

  let loaded;
  try {
    loaded = await api('getBio', { ...auth, name });
  } catch (error) {
    console.error(error);
    if (!isStale()) box.innerHTML = '<div class="note warn">약력을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</div>';
    return;
  }
  if (isStale()) return;

  const { bio16, keepsPhoto, photoFailed } = loaded;
  box.owner = name;
  let photoReplaced = false;
  let photoChanged = false; // 사진을 바꾸거나 뺐을 때만 서버에 사진을 보냅니다.
  let saved = loaded.bio30; // 서버에 저장된 내용
  let bio = saved;          // 화면에서 편집 중인 내용
  let photo = safeDataUrl(bio.photo);
  let editing = !hasBio(bio);

  const readForm = () => Object.fromEntries(BIO_FIELDS.map(([key]) => [key, $(prefix + key).value]));
  const setDisabled = value =>
    box.querySelectorAll('button, input, textarea').forEach(el => { el.disabled = value; });

  const failed = () => photoFailed && !photoChanged && !photoReplaced;

  function draw() {
    box.innerHTML = `
      <div class="bio">
        <section class="then"><h2>열여섯의 나</h2>${bioList(bio16, '등록된 내용이 없습니다.')}</section>
        <section class="now"><h2>서른의 나</h2>${editing
          ? bioFormHtml(bio, photo, name, prefix, hasBio(saved), failed())
          : bioViewHtml(bio, photo, name, failed())}</section>
      </div>`;
    if (!editing) return;
    $(`${prefix}File`).onchange = pickPhoto;
    for (const [key] of BIO_FIELDS) $(prefix + key).oninput = () => { box.dirty = true; };
  }

  function changePhoto(newPhoto) {
    bio = { ...bio, ...readForm() };
    photo = newPhoto;
    photoChanged = true;
    box.dirty = true;
    draw();
  }

  async function pickPhoto(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const newPhoto = await shrinkImageFile(file, 720);
      if (!isStale() && editing) changePhoto(newPhoto);
    } catch (error) {
      showError(error, '사진을 열지 못했습니다.');
    }
  }

  function setEditing(value) {
    bio = saved;
    photo = safeDataUrl(saved.photo);
    photoChanged = false;
    editing = value;
    box.dirty = false;
    draw();
  }

  // next가 null이면 삭제
  async function store(next) {
    setDisabled(true);
    try {
      const { photo: sent, ...texts } = next || {};
      const bioToSend = next && (photoChanged || !keepsPhoto ? next : texts);
      const { updatedAt } = await api('saveBio', { ...auth, name, bio: bioToSend });
      if (isStale()) return;
      if (photoChanged || !next) photoReplaced = true;
      saved = next ? { ...next, updatedAt } : {};
      setEditing(!next);
      toast(next ? '약력을 저장했습니다.' : '약력을 삭제했습니다.');
    } catch (error) {
      setDisabled(false);
      showError(error, '저장하지 못했습니다. 입력한 내용은 그대로 있으니 다시 시도해 주세요.');
    }
  }

  const bioActions = {
    edit: () => setEditing(true),
    cancel: () => setEditing(false),
    removePhoto: () => changePhoto(''),
    save() {
      const next = { photo };
      for (const [key, value] of Object.entries(readForm())) next[key] = value.trim();
      if (hasBio(next) || failed()) return store(next);
      toast('저장할 내용을 입력해 주세요.');
    },
    delete() {
      const question = `${name} 작가의 ‘서른의 나’ 약력과 사진을 삭제할까요?\n삭제하면 되돌릴 수 없습니다. ‘열여섯의 나’는 그대로 남습니다.`;
      if (confirm(question)) return store(null);
    },
  };
  box.onclick = event => {
    const button = event.target.closest('[data-bio]');
    if (button && !button.disabled) bioActions[button.dataset.bio]();
  };

  draw();
}

function openMyBio() {
  $('bioTitle').textContent = `${me.name} 작가 약력`;
  if ($('bioBox').dirty || $('bioBox').owner === me.name) return; // 이미 받았거나 쓰던 내용을 유지합니다.
  openBio($('bioBox'), { name: me.name, prefix: 'my', auth: { pin: me.pin } });
}
