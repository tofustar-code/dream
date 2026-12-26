/* 관리자 작업실. 모든 요청은 서버가 로그인 토큰을 다시 확인합니다. */

let rows = [];             // 저자별 원고 요약
let editingRow = null;     // 원고 창에서 편집 중인 원고
let keptWork = null;       // 로그인이 만료되어 저장하지 못한 원고 { name, work }
let editingSnapshot = '';  // 원고 창을 열었을 때의 내용

/* ── 로그인 ── */

// 새로고침해도 로그인이 유지되고, 브라우저 탭을 닫으면 사라집니다.
const ADMIN_KEY = 'dd2_admin';

function enterAdmin(token) {
  admin = token;
  boardAsAdmin = !me;
  sessionStorage.setItem(ADMIN_KEY, token);
}

function leaveAdmin() {
  // 원고를 고치는 중에 로그인이 만료되면 내용을 보관했다가 다시 로그인한 뒤 이어서 씁니다.
  if ($('workDialog').open) {
    if (hasUnsavedChanges($('workDialog'))) keptWork = { name: editingRow.name, work: readWorkDialog() };
    $('workDialog').close();
  }
  admin = null;
  rows = [];
  boardAsAdmin = false;
  sessionStorage.removeItem(ADMIN_KEY);
  $('adminRows').innerHTML = '';
  $('adminKpi').innerHTML = '';
  siteDirty = false;
  $('adminInvite').textContent = '';
  $('print').innerHTML = '';
  clearPreview();
  if (!me) clearBoard();
  drawAdminGate();
  if (['preview', 'board'].includes(currentRoute())) showView(); // 로그인이 만료되면 바로 가립니다.
}

function drawAdminGate() {
  $('adminLogin').hidden = Boolean(admin);
  $('adminDesk').hidden = !admin;
  $('adminTop').hidden = !admin;
}

function openAdmin() {
  drawAdminGate();
  if (admin) loadAdmin();
}

$('adminLogin').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.target.querySelector('button');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const result = await api('adminLogin', { password: $('adminPassword').value.trim(), list: true });
    enterAdmin(result.token || result);
    $('adminPassword').value = '';
    drawAdminGate();
    if (result.list) takeAdminList(result.list);
    else loadAdmin();
    if (keptWork) await openWorkDialog(keptWork.name, keptWork.work);
  } catch (error) {
    showError(error, '로그인하지 못했습니다.');
  } finally {
    button.disabled = false;
  }
});

/* ── 원고 목록 ── */

async function loadAdmin() {
  try {
    takeAdminList(await api('adminList', { token: admin }));
  } catch (error) {
    showError(error, '원고 목록을 불러오지 못했습니다.');
  }
}

function takeAdminList({ inviteCode, works, site: latest }) {
  if (latest) applySite(latest);
  rows = works.sort(byAuthorOrder);
  $('adminInvite').textContent = inviteCode;
  drawAdmin();
  fillSiteForm();
}

const statusOptions = selected =>
  Object.entries(STATUS_LABELS)
    .map(([value, label]) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${label}</option>`)
    .join('');

function adminRowHtml(row) {
  const name = escapeHtml(row.name);
  const details = [
    `${row.letters.toLocaleString()}자`,
    row.fileCount && `첨부 ${row.fileCount}개`,
    row.hasNote && '메모 있음',
  ].filter(Boolean).join(' · ');
  const button = (action, label, style = '') =>
    `<button class="btn ${style}" data-act="${action}" data-name="${name}">${label}</button>`;
  return `
    <tr>
      <td class="who"><b>${name}</b></td>
      <td>${escapeHtml(row.title || '제목 없음')}<div class="small">${details}</div></td>
      <td><select data-status="${name}" aria-label="${name} 진행 상태">${statusOptions(row.status)}</select></td>
      <td class="small">${formatDate(row.updatedAt)}</td>
      <td><div class="row">
        ${button('adminOpenWork', '원고 보기·수정')}
        ${button('adminOpenBio', '약력 보기·수정')}
        ${button('moveUp', '▲', 'quiet').replace('data-act', `aria-label="${name} 위로" data-act`)}
        ${button('moveDown', '▼', 'quiet').replace('data-act', `aria-label="${name} 아래로" data-act`)}
        <details class="more"><summary class="btn quiet">더 보기</summary><div class="row">
          ${button('resetPin', 'PIN 초기화', 'quiet')}
          ${button('renameAuthor', '이름 바꾸기', 'quiet')}
          ${button('deleteWork', '원고 삭제', 'quiet')}
          ${button('removeAuthor', '명단에서 삭제', 'quiet')}
        </div></details>
      </div></td>
    </tr>`;
}

function drawAdmin() {
  const countStatus = status => rows.filter(row => row.status === status).length;
  const started = rows.filter(row => row.letters || row.title).length;
  const summary = [
    ['저자', `${rows.length}명`],
    ['원고를 시작한 작가', `${started}명`],
    ['검토 요청', `${countStatus('review')}편`],
    ['완료', `${countStatus('completed')}편`],
    ['본문 글자 수', `${rows.reduce((sum, row) => sum + row.letters, 0).toLocaleString()}자`],
  ];
  $('adminKpi').innerHTML = summary.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  $('adminRows').innerHTML = rows.map(adminRowHtml).join('');
}

$('adminRows').addEventListener('change', async event => {
  const name = event.target.dataset.status;
  if (!name) return;
  const status = event.target.value;
  event.target.disabled = true;
  try {
    await api('adminSetStatus', { token: admin, name, status });
    const row = rows.find(item => item.name === name);
    if (row) row.status = status;
    toast(`${name} 작가: ${STATUS_LABELS[status]}`);
  } catch (error) {
    showError(error, '진행 상태를 바꾸지 못했습니다.');
  }
  drawAdmin();
});

/* ── 사이트 관리 ── */

const SITE_FORM = {
  siteHeading: 'heading', siteIntro: 'intro', siteBoardIntro: 'boardIntro', siteAdminName: 'adminName',
  siteBookTitle: 'bookTitle', siteBookSubtitle: 'bookSubtitle', sitePublisher: 'publisher',
};
let siteDirty = false;

function fillSiteForm() {
  $('siteForm').hidden = !site.authors; // 서버 코드가 예전 것이면 감춥니다.
  if (siteDirty || !site.authors) return;
  for (const [id, key] of Object.entries(SITE_FORM)) {
    $(id).value = site[key] || '';
    $(id).placeholder = siteDefaults[key] || BOOK_DEFAULTS[key] || '';
  }
  $('siteCategories').value = CATEGORIES.join('\n');
  $('siteInvite').value = $('adminInvite').textContent;
  $('siteClosed').checked = site.closed;
}

$('siteForm').addEventListener('input', () => { siteDirty = true; });

$('siteForm').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('siteSave');
  if (button.disabled) return;
  const next = Object.fromEntries(Object.entries(SITE_FORM).map(([id, key]) => [key, $(id).value.trim()]));
  next.categories = $('siteCategories').value.split('\n').map(name => name.trim()).filter(Boolean);
  next.closed = $('siteClosed').checked;
  button.disabled = true;
  try {
    const saved = await api('adminSaveSite', { token: admin, site: next, inviteCode: $('siteInvite').value.trim() });
    siteDirty = false;
    applySite(saved.site);
    $('adminInvite').textContent = saved.inviteCode;
    fillSiteForm();
    toast('사이트 정보를 저장했습니다. 웹페이지에 바로 반영됩니다.');
  } catch (error) {
    showError(error, '저장하지 못했습니다. 입력한 내용은 그대로 있으니 다시 시도해 주세요.');
  } finally {
    button.disabled = false;
  }
});

// 저자 추가와 이름 바꾸기. from이 비어 있으면 추가입니다.
function askAuthorName(from = '') {
  $('authorDialog').from = from;
  $('authorTitle').textContent = from ? `${from} 작가 이름 바꾸기` : '저자 추가';
  $('authorHint').textContent = from
    ? '원고, 약력, 게시판에 쓴 이름이 함께 바뀝니다. PIN은 그대로 씁니다.'
    : '추가한 작가는 초대 코드로 처음 PIN을 정하고 들어옵니다.';
  $('authorName').value = from;
  $('authorError').textContent = '';
  $('authorDialog').showModal();
  $('authorName').select();
}

$('authorForm').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('authorSave');
  const { from } = $('authorDialog');
  const newName = $('authorName').value.trim();
  if (button.disabled) return;
  if (newName === from) return $('authorDialog').close();
  button.disabled = true;
  $('authorError').textContent = '';
  try {
    takeAdminList(await api('adminAuthor', { token: admin, op: from ? 'rename' : 'add', name: from, newName }));
    $('authorDialog').close();
    toast(from ? '이름을 바꿨습니다.' : `${newName} 작가를 추가했습니다.`);
  } catch (error) {
    $('authorError').textContent = error.friendly || '저장하지 못했습니다. 다시 시도해 주세요.';
  } finally {
    button.disabled = false;
  }
});

// 순서는 화면에서 먼저 바꾸고, 잠시 뒤 한 번에 저장합니다.
let orderTimer;

function moveAuthor(name, step) {
  const from = rows.findIndex(row => row.name === name);
  const to = from + step;
  if (to < 0 || to >= rows.length) return;
  [rows[from], rows[to]] = [rows[to], rows[from]];
  drawAdmin();
  document.querySelector(`[data-act="${step < 0 ? 'moveUp' : 'moveDown'}"][data-name="${CSS.escape(name)}"]`)?.focus();
  clearTimeout(orderTimer);
  orderTimer = setTimeout(async () => {
    try {
      const saved = await api('adminSaveSite', { token: admin, site: { order: rows.map(row => row.name) } });
      applySite(saved.site);
      toast('저자 순서를 저장했습니다.');
    } catch (error) {
      showError(error, '순서를 저장하지 못했습니다.');
      if (admin) loadAdmin();
    }
  }, 1000);
}

/* ── 원고·약력 창 ── */

const readWorkDialog = () => ({
  title: $('mTitle').value,
  quote: $('mQuote').value,
  memory: $('mMemory').value,
  body: $('mBody').innerHTML,
  note: $('mNote').value,
  status: $('mStatus').value,
});

function hasUnsavedChanges(dialog) {
  if (dialog.id === 'workDialog') return JSON.stringify(readWorkDialog()) !== editingSnapshot;
  if (dialog.id === 'bioDialog') return $('adminBioBox').dirty;
  return false;
}

const canClose = dialog =>
  !hasUnsavedChanges(dialog) || confirm('저장하지 않은 내용이 있습니다. 닫을까요?');

document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('cancel', event => { // Esc 키
    if (!canClose(dialog)) event.preventDefault();
  });
});

// kept: 로그인이 만료되기 전에 쓰던 내용. 있으면 불러온 원고 위에 넣습니다.
async function openWorkDialog(name, kept) {
  try {
    const row = await api('getWork', { token: admin, name });
    editingRow = row;
    $('workDialogTitle').textContent = `${row.name} 작가 원고`;
    $('mTitle').value = row.title;
    $('mQuote').value = row.quote;
    $('mMemory').value = row.memory;
    $('mBody').innerHTML = cleanHtml(row.body);
    $('mNote').value = row.note;
    $('mStatus').innerHTML = statusOptions(row.status);
    $('mFiles').innerHTML =
      row.files.map(file => attachmentRow(row.name, file)).join('') || '<p class="small">첨부 파일이 없습니다.</p>';
    editingSnapshot = JSON.stringify(readWorkDialog());
    $('workDialog').showModal();
    $('workDialog').scrollTop = 0;
    keptWork = null;
    if (!kept) return;
    $('mTitle').value = kept.title;
    $('mQuote').value = kept.quote;
    $('mMemory').value = kept.memory;
    $('mBody').innerHTML = cleanHtml(kept.body);
    $('mNote').value = kept.note;
    $('mStatus').value = kept.status;
    toast('저장하지 못한 내용을 다시 넣었습니다. 확인하고 저장해 주세요.');
  } catch (error) {
    showError(error, '원고를 불러오지 못했습니다.');
  }
}

$('bioDialog').addEventListener('close', () => clearBio($('adminBioBox')));

/* ── 출판 원고 ── */

let bookScript = null;

function loadBookScript() {
  bookScript ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: 'js/book.js', onload: resolve });
    script.onerror = () => {
      bookScript = null;
      reject(userError('인터넷 연결을 확인하고 다시 시도해 주세요.'));
    };
    document.head.append(script);
  });
  return bookScript;
}

/* ── 버튼 동작 ── */

Object.assign(ACTIONS, {
  closeDialog(button) {
    const dialog = button.closest('dialog');
    if (canClose(dialog)) dialog.close();
  },

  async adminLogout() {
    try {
      await api('adminLogout', { token: admin });
    } catch (error) {
      console.error(error);
    }
    leaveAdmin();
    goTo('home');
  },

  async makeBook(button) {
    toast('원고를 모으는 중입니다. 잠시 기다려 주세요.');
    try {
      await loadBookScript();
      await makeBook(button.dataset.kind);
    } catch (error) {
      showError(error, '출판 원고를 만들지 못했습니다. 다시 시도해 주세요.');
    }
  },

  adminOpenWork: button => openWorkDialog(button.dataset.name),

  addAuthor: () => askAuthorName(),
  renameAuthor: button => askAuthorName(button.dataset.name),
  moveUp: button => moveAuthor(button.dataset.name, -1),
  moveDown: button => moveAuthor(button.dataset.name, 1),

  async removeAuthor(button) {
    const { name } = button.dataset;
    if (!confirm(`${name} 작가를 명단에서 삭제할까요?\n원고, 약력, 첨부 파일, PIN이 모두 지워지고 되돌릴 수 없습니다. 게시판에 쓴 글은 남습니다.`)) return;
    try {
      takeAdminList(await api('adminAuthor', { token: admin, op: 'remove', name }));
      toast(`${name} 작가를 명단에서 삭제했습니다.`);
    } catch (error) {
      showError(error, '명단에서 삭제하지 못했습니다.');
    }
  },

  async adminSaveWork() {
    const work = readWorkDialog();
    const { name, updatedAt } = editingRow;
    if (work.body.length > MAX_BODY_CHARS) {
      toast('본문이 너무 깁니다. 이미지를 빼 주세요.');
      return;
    }
    try {
      const saved = await saveWithConflictCheck('adminSaveWork', {
        token: admin, name, baseUpdatedAt: updatedAt, work: { ...work, body: cleanHtml(work.body) },
      });
      if (!saved) return;
      $('workDialog').close();
      toast(`${name} 작가의 원고를 저장했습니다.`);
      loadAdmin();
    } catch (error) {
      showError(error, '원고를 저장하지 못했습니다. 다시 시도해 주세요.');
    }
  },

  adminOpenBio(button) {
    const { name } = button.dataset;
    $('bioDialogTitle').textContent = `${name} 작가 약력`;
    $('bioDialog').showModal();
    openBio($('adminBioBox'), { name, prefix: 'admin', auth: { token: admin } });
  },

  async resetPin(button) {
    const { name } = button.dataset;
    if (!confirm(`${name} 작가의 PIN을 초기화할까요? 다음 방문 때 초대 코드로 새 PIN을 정하게 됩니다.`)) return;
    try {
      await api('adminResetPin', { token: admin, name });
      loadSite(true).catch(console.error);
      toast(`${name} 작가의 PIN을 초기화했습니다.`);
    } catch (error) {
      showError(error, 'PIN을 초기화하지 못했습니다.');
    }
  },

  async deleteWork(button) {
    const { name } = button.dataset;
    if (!confirm(`${name} 작가의 원고와 첨부 파일을 모두 삭제할까요?\n삭제하면 되돌릴 수 없습니다. PIN은 그대로 남습니다.`)) return;
    try {
      await api('adminClearWork', { token: admin, name });
      toast('원고를 삭제했습니다.');
    } catch (error) {
      showError(error, '원고를 삭제하지 못했습니다.');
    }
    loadAdmin();
  },
});
