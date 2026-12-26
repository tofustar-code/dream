# 드림낙서 2

열여섯 살의 낙서를 서른의 시선으로 다시 쓰는 공동 집필 웹페이지입니다.

사이트: https://tofustar-code.github.io/dream/

## 구성

| 파일 | 내용 |
| --- | --- |
| `index.html` | 화면 구조 |
| `css/style.css` | 디자인 (PC, 태블릿, 스마트폰, 인쇄) |
| `js/config.js` | 설정: 서버 주소와 처음 값 |
| `js/site.js` | 관리자 화면에서 바꾼 저자 명단, 제목, 말머리를 서버에서 받아 화면에 넣기 |
| `js/utils.js` | 공통 도구: 알림, 글자 다루기, 이미지 줄이기 |
| `js/api.js` | 서버(Apps Script)와 주고받기 |
| `js/authors.js` | 공동저자 명단, PIN 인증 |
| `js/studio.js` | 원고 집필실 |
| `js/bio.js` | 작가 약력 |
| `js/preview.js` | 미리보기 (작가는 본인 글, 관리자는 전체) |
| `js/board.js` | 소통 게시판 |
| `js/admin.js` | 관리자 작업실 |
| `js/book.js` | 출판 원고 만들기 (DOCX, PDF) |
| `js/app.js` | 화면 이동, 버튼 연결, 시작 |
| `images/` | 책 표지 (`cover*.webp`는 화면용, `dream-doodle-2.jpg`는 링크 공유용) |

별도 빌드 과정 없이 GitHub Pages에서 그대로 동작합니다. 글은 구글 시트에, 첨부 파일과 사진은 구글 드라이브에 저장하며, 모든 읽기와 쓰기는 Apps Script를 거칩니다. 외부 라이브러리는 쓰지 않습니다.

## 주의

이 저장소는 공개되어 있습니다. `Code.gs`(저자 약력 포함), 비밀번호, 초대 코드, 구글 시트 공유 링크는 올리지 마세요.
