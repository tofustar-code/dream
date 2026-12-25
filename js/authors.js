/* 공동저자 명단과 PIN 인증 */

// 이름을 눌러 인증한 뒤 이동할 화면별 문구: 제목, 버튼, 안내
const PIN_TARGETS = {
  studio: ['원고 집필실', '작업실 열기', '내 작업실이 열립니다.'],
  bio: ['작가 약력', '약력 열기', '내 약력이 열립니다.'],
  preview: ['드림낙서 2 미리보기', '내 글 보기', '내가 저장한 글을 책 모양으로 볼 수 있습니다. 관리자는 화면 아래 ‘관리자’에서 로그인하세요.'],
  board: ['소통 게시판', '게시판 열기', '게시판이 열립니다. 작가와 관리자만 볼 수 있으며, 관리자는 화면 아래 ‘관리자’에서 로그인하세요.'],
};

function drawAuthors(target) {
  const [title, action, result] = PIN_TARGETS[target];
  $('authorsTitle').textContent = currentRoute() === 'authors' ? `공동저자 ${AUTHORS.length}인` : title;
  $('authorsDesc').textContent =
    `본인 이름을 누르고 PIN 번호로 인증하면 ${result} 처음이라면 그 자리에서 PIN을 정합니다.`;
  $('names').innerHTML = AUTHORS.map(name => {
    const entered = me?.name === name;
    const label = entered ? '입장 중' : action;
    return `
      <li><button class="${entered ? 'me' : ''}" data-act="pickAuthor" data-name="${name}" data-target="${target}">
        <b>${name}</b><span>${label}</span>
      </button></li>`;
  }).join('');
}

let pinRequest = null;    // { name, target, isNew }
let registered = null;    // PIN을 정한 작가 이름을 담은 Promise

// 이름을 누르기 전에 미리 받아 두어 인증 창이 바로 열리게 합니다.
function loadRegistered() {
  registered ??= api('pinStatus').catch(error => {
    registered = null;
    throw error;
  });
  return registered;
}

// target: 인증한 뒤 이동할 화면. 비우면 지금 화면에 머뭅니다.
async function askPin(name, target) {
  if (me?.name === name) {
    if (target) goTo(target);
    return;
  }
  if (me && !confirmLeave()) {
    drawWriter();
    return;
  }

  try {
    pinRequest = { name, target, isNew: !(await loadRegistered()).includes(name) };
  } catch (error) {
    drawWriter();
    showError(error, '입장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    return;
  }

  const { isNew } = pinRequest;
  $('pinTitle').textContent = `${name} 작가`;
  $('pinDesc').textContent = isNew
    ? '처음 오셨네요. 앞으로 사용할 PIN을 숫자 6~12자리로 정해 주세요.'
    : '등록한 PIN 번호를 입력해 주세요.';
  $('pin1').value = '';
  $('pin2').value = '';
  $('pinError').textContent = '';
  $('invite').value = '';
  $('pin2Box').hidden = !isNew;
  $('inviteBox').hidden = !isNew;
  $('pinSubmit').textContent = isNew ? 'PIN 정하고 입장하기' : '입장하기';
  $('pinDialog').showModal();
  $('pin1').focus();
}

$('pinForm').addEventListener('submit', async event => {
  event.preventDefault();
  if ($('pinSubmit').disabled) return;

  const { name, target, isNew } = pinRequest;
  const pin = $('pin1').value.trim();
  const setError = message => { $('pinError').textContent = message; };
  if (!/^\d{6,12}$/.test(pin)) return setError('숫자 6~12자리로 입력해 주세요.');
  if (isNew && pin !== $('pin2').value.trim()) return setError('두 PIN 번호가 서로 다릅니다.');
  const inviteCode = $('invite').value.trim();
  if (isNew && !inviteCode) return setError('초대 코드를 입력해 주세요.');

  $('pinSubmit').disabled = true;
  setError('');
  try {
    const work = isNew
      ? await api('registerPin', { name, pin, inviteCode })
      : await api('getWork', { name, pin });
    if (isNew) registered = null;
    if (me) leaveStudio();
    me = { name, pin };
    boardAsAdmin = false;
    fillStudio(work);
    $('pinDialog').close();
    goTo(target || currentRoute());
  } catch (error) {
    console.error(error);
    registered = null; // 다른 기기에서 PIN을 정했거나 초기화했을 수 있습니다.
    setError(error.friendly || '입장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  } finally {
    $('pinSubmit').disabled = false;
  }
});

$('pinDialog').addEventListener('close', () => {
  $('pin1').value = '';
  $('pin2').value = '';
  drawWriter();
});

ACTIONS.pickAuthor = button => askPin(button.dataset.name, button.dataset.target);
