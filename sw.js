// 앱 설치 조건을 맞추려고 둔 파일입니다. 화면이나 자료를 저장하지 않고, 모든 요청은 평소처럼 인터넷으로 갑니다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
