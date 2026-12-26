/* 서버(구글 Apps Script)와 주고받기 */

const REQUEST_TIMEOUT = 120000;
let activeRequests = 0;

function changeActiveRequests(amount) {
  activeRequests += amount;
  document.body.classList.toggle('busy', activeRequests > 0);
}

// 내용을 바꾸지 않는 요청은 연결이 바로 끊기면 한 번 더 보냅니다.
const READ_ACTIONS = new Set(['getBio', 'getFile', 'getPreview', 'getWork', 'listPosts', 'site']);

async function sendRequest(body, again = false) {
  const began = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    // 헤더를 따로 넣지 않아야 Apps Script가 다른 사이트의 요청을 받아 줍니다.
    const response = await fetch(API_URL, { method: 'POST', body, signal: controller.signal });
    return await response.json();
  } catch (error) {
    if (again && Date.now() - began < 15000) {
      await new Promise(done => setTimeout(done, 1200));
      return sendRequest(body);
    }
    console.error(error);
    throw userError('서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 잠시 후 다시 시도해 주세요.');
  } finally {
    clearTimeout(timer);
  }
}

async function api(action, params = {}) {
  if (!API_URL) throw userError('서버 주소가 아직 없습니다. js/config.js의 API_URL을 입력해 주세요.');
  changeActiveRequests(1);
  try {
    const result = await sendRequest(JSON.stringify({ action, ...params }), READ_ACTIONS.has(action));
    if (result.ok) return result.data;
    if (result.code === 'ADMIN') leaveAdmin(); // 관리자 로그인 만료
    throw Object.assign(userError(result.message), { code: result.code });
  } finally {
    changeActiveRequests(-1);
  }
}

// 불러온 뒤 다른 곳에서 먼저 저장했다면 덮어쓸지 물어봅니다. 취소하면 null을 돌려줍니다.
async function saveWithConflictCheck(action, params) {
  try {
    return await api(action, params);
  } catch (error) {
    if (error.code !== 'CONFLICT') throw error;
    const question = '이 원고를 불러온 뒤 다른 곳에서 먼저 저장한 내용이 있습니다.\n지금 화면의 내용으로 덮어쓸까요?';
    return confirm(question) ? api(action, { ...params, force: true }) : null;
  }
}

ACTIONS.downloadAttachment = async button => {
  const { author, id, name } = button.dataset;
  const auth = me?.name === author && !button.closest('dialog') ? { pin: me.pin } : { token: admin };
  try {
    const url = safeDataUrl(await api('getFile', { ...auth, name: author, id }));
    if (!url) throw userError('파일을 찾을 수 없습니다.');
    downloadUrl(url, name);
  } catch (error) {
    showError(error, '파일을 받지 못했습니다.');
  }
};
