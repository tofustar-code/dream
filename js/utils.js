/* 여러 화면이 함께 쓰는 상태와 도구 */

let me = null;     // PIN으로 입장한 작가 { name, pin }
let admin = null;  // 관리자 로그인 토큰

// 게시판과 미리보기를 읽을 때 쓰는 인증 정보
const viewerAuth = () => (admin ? { token: admin } : { name: me.name, pin: me.pin });

// 시트에 적힌 순서와 관계없이 저자 명단 순서로 정렬할 때 씁니다.
const byAuthorOrder = (a, b) => AUTHORS.indexOf(a.name) - AUTHORS.indexOf(b.name);

// data-act="이름" 버튼이 실행할 함수 모음. 각 파일이 자기 동작을 등록합니다.
const ACTIONS = {};

const $ = id => document.getElementById(id);

/* ── 글자 다루기 ── */

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"'`]/g, c => `&#${c.charCodeAt(0)};`);

const formatDate = value =>
  value ? new Date(value).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '';

// 허용한 태그만 남기고 속성은 모두 지웁니다. 이미지는 본문에 직접 담긴 것만 남깁니다.
const ALLOWED_TAGS = new Set(['P', 'BR', 'DIV', 'B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'H2', 'H3', 'BLOCKQUOTE']);
const REMOVED_TAGS = 'script, style, template, noscript, iframe, object, embed, svg, math, title, textarea, select, button';

function cleanHtml(html, { images = true } = {}) {
  const { body } = new DOMParser().parseFromString(html || '', 'text/html');
  body.querySelectorAll(REMOVED_TAGS).forEach(el => el.remove());
  for (const el of body.querySelectorAll('*')) {
    const src = el.tagName === 'IMG' && images ? el.getAttribute('src') : '';
    const isImage = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
    if (!isImage && !ALLOWED_TAGS.has(el.tagName)) {
      el.replaceWith(...el.childNodes);
      continue;
    }
    for (const { name } of [...el.attributes]) el.removeAttribute(name);
    if (isImage) el.setAttribute('src', src);
  }
  const comments = document.createNodeIterator(body, NodeFilter.SHOW_COMMENT);
  while (comments.nextNode()) comments.referenceNode.remove();
  return body.innerHTML;
}

function htmlToText(html) {
  const withBreaks = String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '$&\n');
  const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
  doc.querySelectorAll('style, script').forEach(el => el.remove());
  return doc.body.textContent.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

const countLetters = html => htmlToText(html).replace(/\s/g, '').length;

/* ── 알림과 오류 ── */

let toastTimer;

function toast(message) {
  const box = $('toast');
  const openDialog = [...document.querySelectorAll('dialog[open]')].pop();
  (openDialog || document.body).append(box); // 창이 열려 있으면 그 위에 보이도록
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 4200);
}

// 사용자에게 그대로 보여 줄 수 있는 오류
const userError = message => Object.assign(new Error(message), { friendly: message });

function showError(error, fallback) {
  console.error(error);
  toast(error?.friendly || fallback);
}

/* ── 브라우저 저장소 ── */

const storage = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* 저장소를 쓸 수 없는 환경 */ }
  },
};

/* ── 파일과 이미지 ── */

const safeDataUrl = url =>
  /^data:[\w.+\/-]*(;[\w=.+-]+)*;base64,[A-Za-z0-9+/=]+$/.test(url || '') ? url : '';

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(userError('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
}

// 긴 변이 maxSize를 넘지 않는 JPEG로 바꿉니다.
function shrinkImage(src, maxSize, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const { naturalWidth: width, naturalHeight: height } = image;
      const scale = Math.min(1, maxSize / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale) || 1;
      canvas.height = Math.round(height * scale) || 1;
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    image.onerror = () => reject(userError('이 이미지 형식은 열 수 없습니다. JPG나 PNG로 바꿔 주세요.'));
    image.src = src;
  });
}

async function shrinkImageFile(file, maxSize) {
  const url = URL.createObjectURL(file);
  try {
    return await shrinkImage(url, maxSize);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function downloadUrl(url, name) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
}

function downloadText(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  downloadUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const formatSize = bytes => (bytes < MB ? `${Math.ceil(bytes / 1024)}KB` : `${(bytes / MB).toFixed(1)}MB`);

// 첨부 파일 한 줄. 저장된 파일(id)은 누를 때 서버에서 받습니다. canRemove면 삭제 버튼도 나옵니다.
function attachmentRow(author, file, index, canRemove) {
  const name = escapeHtml(file.name);
  return `
    <div class="file">
      <span>${name} <span class="small">${formatSize(file.size)}${file.id ? '' : ' · 저장 전'}</span></span>
      ${file.id ? `<button class="btn" data-act="downloadAttachment" data-author="${escapeHtml(author)}" data-id="${escapeHtml(file.id)}" data-name="${name}">받기</button>` : ''}
      ${canRemove ? `<button class="btn quiet" data-act="removeFile" data-index="${index}" aria-label="${name} 삭제">삭제</button>` : ''}
    </div>`;
}
