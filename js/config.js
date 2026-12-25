/* 사이트 설정. 저자 명단이나 말머리를 바꿀 때는 이 파일만 고치면 됩니다. */

// Apps Script를 웹 앱으로 배포한 주소 (https://script.google.com/macros/s/.../exec)
const API_URL = 'https://script.google.com/macros/s/AKfycbz-0UbXVaCa8q-qISt1idojtriv67TgBhFUdC_fxs-Yba0fbbzENUYlZuSpfpkCkP9L/exec';

const ADMIN_NAME = '권순부선생님';

// 가나다순. 구글 시트 '원고'의 이름과 같아야 합니다.
// 이름을 바꾸면 index.html의 손글씨 글꼴 주소(text=)에도 새 글자를 더해 주세요.
const AUTHORS = [
  '권순부',
  '김도연', '김예은', '문정원', '서가은', '서은비', '신지효',
  '왕서연', '우수연', '이다정', '이서희', '이수빈', '이수정',
  '지한영', '최예주', '한도연', '한수연', '황희진',
];

// Apps Script(Code.gs)의 말머리와 같아야 합니다.
const CATEGORIES = ['응원·공감', '가편집 의견', '16세 낙서 소환', '출판·표지 아이디어'];

const STATUS_LABELS = { draft: '작성 중', review: '검토 요청', completed: '완료' };

const MB = 1024 * 1024;
const MAX_BODY_CHARS = 180000;
