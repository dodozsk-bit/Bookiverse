# Bookiverse

Bookiverse는 독자반응이론을 기반으로 한 초등학생 대상 AI 독서교육 웹앱입니다. 초등학교 3~6학년 학생이 책 속 등장인물을 자신의 관점에서 해석하고, 그 해석을 담은 챗봇을 만들어 친구들과 나누는 활동을 목표로 합니다. 교사용 화면은 학급에서 이 독서 활동을 운영할 수 있도록 구성했습니다.

## 주요 기능과 개발 상태

| 기능 | 현재 구현 | 개발 예정 |
| --- | --- | --- |
| 등장인물 AI 챗봇 만들기 | 등장인물 해석을 입력하는 화면 | AI 응답 생성, 챗봇 저장과 공유 |
| 챗봇과 대화하기 | 등장인물 챗봇 탐색 화면 | 실제 AI 대화 |
| 우리들의 서재 | 내 서재와 공유 서재 화면 | 챗봇과 독서 기록 저장·공유 |
| 디지털 핫시팅 | 활동 안내와 예시 화면 | 핫시팅 방 생성과 참여 |
| 교사용 학급 관리 | 교사 대시보드와 학급·학생·챗봇·독서 기록·핫시팅 관리 화면 | 학급 생성, 학생 소속 관리, 활동 데이터 조회와 관리 |

Google 로그인, 닉네임·아바타 설정과 수정, Firestore 프로필 저장을 구현했습니다. 최초 프로필은 학생 권한으로 생성되며, 프로젝트 관리자가 Firebase Console에서 교사 권한을 부여합니다. 교사만 교사용 화면과 학생·교사 모드 전환을 이용할 수 있습니다. Firestore 규칙은 본인 프로필에 대한 접근과 허용된 필드 수정을 제한하며, 클라이언트의 권한 변경을 차단합니다.

## 기술 스택

- React, TypeScript, Vite, React Router
- Firebase Authentication, Cloud Firestore
- ESLint, Vercel

## 로컬 실행

Node.js 22.12 이상을 사용합니다. Firebase 프로젝트에서 Google 로그인과 Cloud Firestore를 설정하고, [firestore.rules](firestore.rules)의 규칙을 해당 프로젝트에 적용합니다. Firebase Authentication의 승인된 도메인에 로컬 실행 주소의 호스트를 등록합니다.

프로젝트 루트의 `.env.local`에 Firebase 웹 앱 설정을 입력합니다.

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

Firebase 설정에 따라 `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_MEASUREMENT_ID`도 추가할 수 있습니다.

```sh
npm ci
npm run dev
```

터미널에 표시되는 주소에서 앱을 엽니다. 프로덕션 빌드는 `npm run build`, 린트 검사는 `npm run lint`로 실행합니다.
