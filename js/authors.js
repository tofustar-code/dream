/* 공동저자 명단과 PIN 인증 */

function drawAuthors(target) {
  const forBio = target === 'bio';
  $('authorsTitle').textContent =
    forBio ? '작가 약력' : currentRoute() === 'studio' ? '원고 집필실' : '공동저자 17인';
  $('authorsDesc').textContent =
    `본인 이름을 누르고 PIN 번호로 인증하면 ${forBio ? '내 약력이' : '내 작업실이'} 열립니다. 처음이라면 그 자리에서 PIN을 정합니다.`;
  $('names').innerHTML = AUTHORS.map(name => {
    const entered = me?.name === name;
    const label = entered ? '입장 중' : forBio ? '약력 열기' : '작업실 열기';
    return `
      <li><button class="${entered ? 'me' : ''}" data-act="pickAuthor" data-name="${name}" data-target="${target}">
        <b>${name}</b><span>${label}</span>
      </button></li>`;
  }).join('');
}

let pinRequest = null; // { name, target, isNew }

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
    const status = await api('pinStatus', { name });
    pinRequest = { name, target, isNew: !status.hasPin };
  } catch (error) {
    drawWriter();
    showError(error, '입장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    return;
  }

  const { isNew } = pinRequest;
  $('pinTitle').textContent = `${name} 작가`;
  $('pinDesc').textContent = isNew
    ? '처음 오셨네요. 앞으로 사용할 PIN을 숫자 4~12자리로 정해 주세요. 6자리 이상을 권합니다.'
    : '등록한 PIN 번호를 입력해 주세요.';
  $('pin1').value = '';
  $('pin2').value = '';
  $('pinError').textContent = '';
  $('pin2Box').hidden = !isNew;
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
  if (!/^\d{4,12}$/.test(pin)) return setError('숫자 4~12자리로 입력해 주세요.');
  if (isNew && pin !== $('pin2').value.trim()) return setError('두 PIN 번호가 서로 다릅니다.');

  $('pinSubmit').disabled = true;
  setError('');
  try {
    const work = await api(isNew ? 'registerPin' : 'getWork', { name, pin });
    if (me) leaveStudio();
    me = { name, pin };
    boardAsAdmin = false;
    fillStudio(work);
    $('pinDialog').close();
    if (target) goTo(target);
  } catch (error) {
    console.error(error);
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
