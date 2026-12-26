/* 사이트 설정. 저자 명단, 말머리, 첫 화면 글, 책 정보는 관리자 화면의 '사이트 관리'에서 바꿉니다. */

// Apps Script를 웹 앱으로 배포한 주소 (https://script.google.com/macros/s/.../exec)
const API_URL = 'https://script.google.com/macros/s/AKfycbz-0UbXVaCa8q-qISt1idojtriv67TgBhFUdC_fxs-Yba0fbbzENUYlZuSpfpkCkP9L/exec';

// 아래는 서버에서 받기 전에 쓰는 기본값입니다.
let ADMIN_NAME = '권순부선생님';

// 저자 이름은 서버에서 받습니다. 이 파일은 누구나 볼 수 있으니 이름을 적지 마세요.
let AUTHORS = [];

let CATEGORIES = ['응원·공감', '가편집 의견', '16세 낙서 소환', '출판·표지 아이디어'];

const BOOK_DEFAULTS = { bookTitle: '드림낙서 2', bookSubtitle: '서른, 열여섯 나를 만나다', publisher: '드림출판사' };

const STATUS_LABELS = { draft: '작성 중', review: '검토 요청', completed: '완료' };

const MB = 1024 * 1024;
const MAX_BODY_CHARS = 180000;
