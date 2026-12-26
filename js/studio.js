/* 원고 집필실: 편집기, 임시 보관, 첨부, 내려받기 */

/* ── 서식 편집기 (관리자 원고 창과 함께 사용) ── */

const EDITOR_TOOLS = [
  ['bold', '굵게'],
  ['italic', '기울임'],
  ['H2', '소제목'],
  ['BLOCKQUOTE', '인용문'],
  ['insertUnorderedList', '목록'],
  ['undo', '되돌리기'],
  ['redo', '다시 실행'],
];

// 소제목과 인용문은 한 번 더 누르면 해제됩니다.
function toggleBlock(editor, tag) {
  const node = getSelection().anchorNode;
  const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  const current = element?.closest(tag);
  if (!current || !editor.contains(current)) document.execCommand('formatBlock', false, tag);
  else if (tag === 'H2') document.execCommand('formatBlock', false, 'P');
  else document.execCommand('outdent');
}

document.querySelectorAll('.tools').forEach(toolbar => {
  const editor = $(toolbar.dataset.for);
  toolbar.innerHTML = EDITOR_TOOLS
    .map(([command, label]) => `<button type="button" data-command="${command}">${label}</button>`)
    .join('');
  toolbar.addEventListener('mousedown', event => event.preventDefault()); // 글자 선택 유지
  toolbar.addEventListener('click', event => {
    const command = event.target.closest('[data-command]')?.dataset.command;
    if (!command) return;
    editor.focus();
    if (command === 'H2' || command === 'BLOCKQUOTE') toggleBlock(editor, command);
    else document.execCommand(command);
  });
});

document.querySelectorAll('.editor').forEach(editor => {
  editor.addEventListener('paste', event => {
    const html = event.clipboardData?.getData('text/html');
    if (!html) return;
    event.preventDefault();
    document.execCommand('insertHTML', false, cleanHtml(html, { images: false }));
  });
  editor.addEventListener('input', () => {
    // 내용을 모두 지우면 안내 문구가 다시 보이도록 비웁니다.
    if (!editor.textContent && !editor.querySelector('img, li')) editor.innerHTML = '';
  });
});

/* ── 원고 상태 ── */

let files = [];          // 첨부 파일 { name, type, size } + 저장된 것은 id, 새 것은 data
let savedAt = '';        // 서버에 마지막으로 저장된 시각. 동시 수정을 확인할 때 씁니다.
let savedSnapshot = '';  // 마지막으로 저장한 내용
let draft = null;        // 이 기기에 남아 있던, 아직 처리하지 않은 임시 글
let draftTimer;

const draftKey = () => `dd2_draft_${me.name}`;

const readWork = () => ({
  title: $('sTitle').value,
  quote: $('sQuote').value,
  memory: $('sMemory').value,
  body: $('sBody').innerHTML,
  note: $('sNote').value,
});

function writeWork(work) {
  $('sTitle').value = work.title || '';
  $('sQuote').value = work.quote || '';
  $('sMemory').value = work.memory || '';
  $('sBody').innerHTML = work.body ? cleanHtml(work.body) : '';
  $('sNote').value = work.note || '';
}

const takeSnapshot = () => JSON.stringify([readWork(), files.map(file => file.name + file.size)]);
const isWorkDirty = () => Boolean(me) && takeSnapshot() !== savedSnapshot;
const storeDraft = () => storage.set(draftKey(), { at: new Date().toISOString(), w: readWork() });

function setSaveState(text, type = '') {
  $('sState').textContent = text;
  $('sState').className = `state ${type}`;
}

function updateCount() {
  const html = $('sBody').innerHTML;
  $('sCount').textContent =
    `${countLetters(html).toLocaleString()}자 (공백 포함 ${htmlToText(html).length.toLocaleString()}자)`;
}

function fillStudio(work) {
  $('studioTitle').textContent = `${me.name} 작가의 작업실`;
  writeWork(work);
  files = work.files;
  savedAt = work.updatedAt;
  drawFiles();
  savedSnapshot = takeSnapshot();
  updateCount();
  showStatus(work.status);
  const hasWork = work.title || htmlToText(work.body);
  setSaveState(hasWork ? `마지막 저장 ${formatDate(savedAt)}` : '아직 저장한 원고가 없습니다');
  offerDraft();
}

// 관리자가 보는 진행 상태를 작가에게도 보여 줍니다.
function showStatus(status) {
  $('sStatus').textContent = STATUS_LABELS[status] || '';
  $('sReview').hidden = status !== 'draft';
}

function offerDraft() {
  draft = storage.get(draftKey());
  if (!draft || JSON.stringify(draft.w) === JSON.stringify(readWork())) {
    storage.remove(draftKey());
    draft = null;
  }
  $('draftNote').hidden = !draft;
  if (!draft) return;
  const serverIsNewer = savedAt && new Date(savedAt) > new Date(draft.at);
  $('draftText').textContent =
    `${formatDate(draft.at)}에 저장하지 않은 글이 이 기기에 남아 있습니다.${serverIsNewer ? ' 서버의 원고가 더 최신입니다.' : ''}`;
}

function onWorkChanged() {
  if (!me) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    if (!me) return;
    updateCount();
    if (!isWorkDirty()) {
      if (!draft) storage.remove(draftKey());
      setSaveState('저장됨', 'ok');
      return;
    }
    // 아직 처리하지 않은 이전 임시 글이 있으면 덮어쓰지 않습니다.
    const kept = !draft && storeDraft();
    setSaveState(kept ? '저장 전 · 이 기기에 임시 보관됨' : '저장 전', 'dirty');
  }, 600);
}

function confirmLeave() {
  if ($('bioBox').dirty && !confirm('저장하지 않은 약력이 있습니다. 저장하지 않고 나갈까요?')) return false;
  return !isWorkDirty() ||
    confirm('저장하지 않은 원고가 있습니다. 저장하지 않고 나갈까요?\n글은 이 기기에 임시 보관되지만, 새로 첨부한 파일은 보관되지 않습니다.');
}

function leaveStudio() {
  if (isWorkDirty() && !draft) storeDraft();
  clearTimeout(draftTimer);
  me = null;
  files = [];
  draft = null;
  savedAt = '';
  savedSnapshot = '';
  writeWork({});
  drawFiles();
  clearBio($('bioBox'));
  $('print').innerHTML = '';
  clearPreview();
  if (!admin) clearBoard();
}

$('studioForm').addEventListener('input', onWorkChanged);

addEventListener('beforeunload', event => {
  if (isWorkDirty() || $('bioBox').dirty) event.preventDefault();
});

addEventListener('keydown', event => {
  const isSaveKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's';
  if (!isSaveKey || !me || currentRoute() !== 'studio' || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  $('sSave').click();
});

/* ── 첨부 파일 ── */

function drawFiles() {
  $('sFiles').innerHTML = files.map((file, index) => attachmentRow(me.name, file, index, true)).join('');
}

async function prepareAttachment(file) {
  if (file.size <= 5 * MB) {
    return { name: file.name, type: file.type, size: file.size, data: await readAsDataUrl(file) };
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw userError(`${file.name} 파일이 5MB를 넘습니다.`);
  const data = await shrinkImageFile(file, 2400);
  toast(`${file.name} 사진을 줄여서 첨부했습니다.`);
  return { name: `${file.name.replace(/\.\w+$/, '')}.jpg`, type: 'image/jpeg', size: Math.round(data.length * 0.75), data };
}

$('sFile').addEventListener('change', async event => {
  const selected = [...event.target.files];
  const owner = me?.name;
  event.target.value = '';
  for (const file of selected) {
    try {
      const attachment = await prepareAttachment(file);
      if (me?.name !== owner) return;
      const total = files.reduce((sum, item) => sum + item.size, attachment.size);
      if (total > 20 * MB) throw userError('첨부 파일은 모두 합쳐 20MB까지 올릴 수 있습니다.');
      files.push(attachment);
      drawFiles();
      onWorkChanged();
    } catch (error) {
      showError(error, `${file.name} 파일을 첨부하지 못했습니다.`);
    }
  }
});

/* ── 내려받기 ── */

const workTitle = () => $('sTitle').value || `${me.name}의 이야기`;

function workAsHtml() {
  const section = (title, text) =>
    text.trim() ? `<h2>${title}</h2><p class="pre">${escapeHtml(text)}</p>` : '';
  return [
    `<h1>${escapeHtml(workTitle())}</h1><p>저자: ${escapeHtml(me.name)}</p>`,
    section('열여섯 살의 낙서', $('sQuote').value),
    section('그 시절의 기억', $('sMemory').value),
    `<h2>오늘의 이야기</h2><div>${cleanHtml($('sBody').innerHTML)}</div>`,
    section('편집자 메모', $('sNote').value),
  ].join('');
}

function workAsText() {
  return [
    `드림낙서 2\n${workTitle()}\n저자: ${me.name}`,
    `[열여섯 살의 낙서]\n${$('sQuote').value}`,
    `[그 시절의 기억]\n${$('sMemory').value}`,
    `[오늘의 이야기]\n${htmlToText($('sBody').innerHTML)}`,
    `[편집자 메모]\n${$('sNote').value}`,
  ].join('\n\n').replace(/\r?\n/g, '\r\n');
}

/* ── 버튼 동작 ── */

Object.assign(ACTIONS, {
  logout() {
    if (!confirmLeave()) return;
    leaveStudio();
    goTo('home');
    toast('작업실에서 나왔습니다.');
  },

  draftLoad() {
    writeWork(draft.w);
    draft = null;
    $('draftNote').hidden = true;
    updateCount();
    onWorkChanged();
  },

  draftDrop() {
    if (!confirm('이 기기에 남아 있는 글을 버릴까요?')) return;
    storage.remove(draftKey());
    draft = null;
    $('draftNote').hidden = true;
    onWorkChanged();
  },

  removeFile(button) {
    files.splice(Number(button.dataset.index), 1);
    drawFiles();
    onWorkChanged();
  },

  requestReview() {
    if (!$('sTitle').value.trim() && !htmlToText($('sBody').innerHTML)) return toast('원고를 쓴 뒤에 검토를 요청해 주세요.');
    if (confirm('지금 원고를 저장하고 검토를 요청할까요? 요청한 뒤에도 계속 고칠 수 있습니다.')) return ACTIONS.saveWork(null, true);
  },

  async saveWork(button, review = false) {
    const work = readWork();
    const snapshot = takeSnapshot();
    const sentFiles = [...files];
    const { name, pin } = me;
    if (work.body.length > MAX_BODY_CHARS) {
      toast('본문이 너무 깁니다. 본문에 붙여 넣은 이미지는 빼고 첨부로 올려 주세요.');
      return;
    }
    setSaveState('저장하는 중입니다');
    try {
      const saved = await saveWithConflictCheck('saveWork', {
        name, pin, review, baseUpdatedAt: savedAt, work: { ...work, body: cleanHtml(work.body), files: sentFiles },
      });
      if (me?.name !== name) return;
      if (!saved) {
        setSaveState('저장 전', 'dirty');
        return;
      }
      sentFiles.forEach((file, index) => { // 새로 올린 파일에 서버의 id를 붙입니다.
        delete file.data;
        Object.assign(file, saved.files[index]);
      });
      drawFiles();
      if (saved.status) showStatus(saved.status);
      savedAt = saved.updatedAt;
      savedSnapshot = snapshot;
      if (!draft) storage.remove(draftKey());
      if (isWorkDirty()) onWorkChanged(); // 저장하는 사이에 더 쓴 글이 있음
      else setSaveState(`저장됨 · ${formatDate(savedAt)}`, 'ok');
      toast(review ? '원고를 저장하고 검토를 요청했습니다.' : '원고를 저장했습니다.');
    } catch (error) {
      if (me?.name === name) setSaveState('저장하지 못했습니다', 'dirty');
      showError(error, '원고를 저장하지 못했습니다. 쓴 글은 그대로 있으니 다시 시도해 주세요.');
    }
  },

  downloadTxt() {
    // 맨 앞의 BOM은 메모장에서 한글이 깨지지 않게 합니다.
    downloadText(`\ufeff${workAsText()}`, `${me.name}_드림낙서2_원고.txt`, 'text/plain;charset=utf-8');
  },

  downloadHtml() {
    const style = 'body{max-width:720px;margin:40px auto;padding:0 20px;font:17px/2 serif}.pre{white-space:pre-wrap}img{max-width:100%}';
    const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>${escapeHtml(me.name)} 원고</title><style>${style}</style>${workAsHtml()}</html>`;
    downloadText(page, `${me.name}_드림낙서2_원고.html`, 'text/html;charset=utf-8');
  },

  printWork() {
    $('print').className = '';
    $('print').innerHTML = workAsHtml();
    window.print();
  },
});
