# Bookiverse

Bookiverse는 독자반응이론을 기반으로 한 초등학생 대상 AI 독서교육 웹앱입니다. 초등학교 3~6학년 학생이 책 속 등장인물을 자신의 관점에서 해석하고, 그 해석을 담은 챗봇을 만들어 친구들과 나누는 활동을 목표로 합니다. 교사용 화면은 학급에서 이 독서 활동을 운영할 수 있도록 구성했습니다.

## 주요 기능과 개발 상태

| 기능 | 현재 구현 | 개발 예정 |
| --- | --- | --- |
| 등장인물 AI 챗봇 만들기 | 3단계 해석 작성, 인물 프로필 검토, 개발자 계정의 AI 시험 대화 | 챗봇 저장과 공유 |
| 챗봇과 대화하기 | 등장인물 챗봇 탐색 화면 | 실제 AI 대화 |
| 나의 서재와 우리들의 서재 | 책 등록, 챗봇 연결, 독서·해석 탐색 기록과 학급별 공유 | 교사용 기록 관리 화면 |
| 학급 | 교사의 학급 생성·참여 코드 복사·학생 명단 조회, 학생의 코드 가입·내 학급 조회 | 학급 내 독서 활동 및 챗봇 공유 |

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

### 학급 기능 로컬 실행

1. 테스트용 Firebase 프로젝트의 웹 설정과 같은 프로젝트의 서버용 `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON`을 루트 `.env.local`에 설정합니다. Firebase Authentication에서 Google 로그인을 활성화하고 승인된 도메인에 `localhost`를 추가합니다.
2. Firestore의 Rules에 저장소의 `firestore.rules`를 적용합니다. 기존 콘솔 규칙에 별도 변경이 있다면 학급 관련 규칙을 병합합니다. Firestore의 Indexes → Single Field에서 컬렉션 그룹 `classMemberships`, 필드 `studentUid`, 범위 Collection group, 방향 Ascending 인덱스를 추가하고 준비될 때까지 기다립니다. CLI를 사용한다면 `firebase.json`과 `firestore.indexes.json`을 사용하며, 기존 원격 인덱스 정의를 보존합니다.
3. `npm ci`를 실행한 뒤 Vercel 로컬 개발 서버를 실행합니다. 학급 화면은 같은 서버에서 제공하는 `/api/classes`를 사용합니다.

   ```sh
   npx --package=vercel -c 'node --env-file=.env.local "$(command -v vercel)" dev --local --listen 127.0.0.1:3000'
   ```

4. 브라우저에서 `http://localhost:3000`을 엽니다. 테스트 계정 두 개로 Google 로그인과 닉네임 설정을 완료합니다. Firebase Console에서 교사로 사용할 계정의 `users/{uid}.role`을 `teacher`로 변경한 후 해당 계정으로 다시 로그인합니다.
5. 교사 계정에서 **나의 학급 → 학급 만들기**로 학급을 만들고 코드를 복사합니다. 학생 계정에서 공백이나 소문자를 섞은 코드로 가입한 뒤, 같은 코드를 다시 입력하고 없는 코드도 입력해 봅니다. 학생 목록과 상세 화면을 확인하고, 교사 상세 화면에 학생의 닉네임이 한 번만 표시되는지 확인합니다.

Vercel에서는 환경별 웹 Firebase 설정과 서버용 서비스 계정이 같은 Firebase 프로젝트를 가리키도록 설정합니다. 기존 서버용 환경변수를 재사용하며 학급 기능에 별도 변수는 필요 없습니다.

Firebase CLI와 Java 21이 준비되어 있으면 격리된 데모 프로젝트에서 API와 Firestore 규칙을 검증할 수 있습니다.

```sh
firebase emulators:exec --project demo-bookiverse-classes --only auth,firestore 'node --experimental-strip-types --test tests/classes.emulator.test.ts'
```

### AI 시험 대화 로컬 실행

1. Firebase에서 Google 로그인으로 가입한 개발자 테스트 계정의 `users/{uid}` 문서에 관리자 권한으로 `role: teacher`를 설정합니다.
2. 루트 `.env.local`에 다음 서버용 변수를 설정합니다. Vercel에서도 시험 대화를 실행할 환경에 같은 이름으로 등록합니다. 서버용 변수에는 `VITE_`를 붙이지 않습니다.

   | 변수 | 설정 내용 |
   | --- | --- |
   | `OPENAI_API_KEY` | 기존 OpenAI 서버용 API 키 |
   | `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON` | 웹 앱과 같은 Firebase 프로젝트의 서비스 계정 JSON 전체를 한 줄 문자열로 설정 |
   | `OPENAI_CHAT_MODEL` | 선택 항목. 기본값은 `gpt-5.4-mini` |

   서비스 계정에는 Firebase Authentication 사용자 조회와 Firestore 읽기·쓰기 권한이 필요합니다. 로컬 환경 파일에는 한 줄 JSON 전체를 작은따옴표로 감싸고, JSON 내부의 개인 키 줄바꿈은 이스케이프된 형태 그대로 둡니다. Vercel 설정에는 JSON 값만 붙여넣습니다. 서비스 계정 JSON 파일은 저장소 밖에 보관합니다.

3. 같은 프로젝트의 `npm run dev`나 기존 Vercel 개발 서버를 종료한 뒤 아래 명령을 실행합니다. Node가 루트 `.env.local`을 읽어 Vercel CLI와 로컬 함수에 전달합니다. `--local`은 로컬 설정으로 실행합니다. `http://localhost:3000`에서 Google 로그인 후 챗봇 만들기 3단계를 진행합니다.

   ```sh
   npm ci
   npx --package=vercel -c 'node --env-file=.env.local "$(command -v vercel)" dev --local --listen 127.0.0.1:3000'
   ```

서버는 Firebase ID 토큰, 프로필 역할, 학생의 현재 학급 소속을 매 요청에서 확인합니다. 교사는 기존 담당 학급에서 챗봇 체험을 이용할 수 있습니다. 첫인사 AI 생성과 대화는 계정별 최근 1분 5회, 최근 24시간 30회를 공유합니다. 학생이 실제 질문으로 받은 답변은 개인 대화 기록에 저장되고 Responses API에는 `store: false`를 설정합니다. 학급 미가입 학생은 개인 기록을 열람하고 챗봇을 저장할 수 있으며, 직접 쓴 첫인사는 기존 안전검사를 거칩니다.

## Vercel 배포 준비

Vercel 프로젝트의 **Settings → Environment Variables**에서 실제로 시험할 배포 환경(Preview 또는 Production)에 다음 값을 설정합니다.

| 구분 | 변수 |
| --- | --- |
| Firebase 웹 설정 필수 | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` |
| Firebase 웹 설정 선택 | `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_MEASUREMENT_ID` |
| 서버 필수 | `OPENAI_API_KEY`, `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON`, `KAKAO_REST_API_KEY` |
| 시험 대화 서버 선택 | `OPENAI_CHAT_MODEL` (기본값 `gpt-5.4-mini`) |

### Firebase Console 설정

- **Authentication → 로그인 방법**에서 Google을 활성화합니다. **설정 → 승인된 도메인**에 실제 배포 호스트를 등록합니다. Preview에는 테스트 Firebase 프로젝트와 그 프로젝트의 서비스 계정을 사용합니다. [Google 로그인 설정](https://firebase.google.com/docs/auth/web/google-signin)
- 확인된 교사 계정은 먼저 로그인해 프로필을 만든 뒤, 권한 있는 관리자가 Firebase Console 또는 승인된 Admin SDK에서 정확한 UID의 `users/{uid}.role`을 `teacher`로 변경합니다. 클라이언트 가입은 `student`로만 가능하며 클라이언트에서 역할을 변경할 수 없습니다. 역할을 회수할 때는 담당 학급 인계 여부를 확인합니다.
- **Firestore → Rules**에 [최종 firestore.rules 전체 파일](firestore.rules)을 적용합니다. **Indexes → Single Field**에서 [최종 firestore.indexes.json 전체 파일](firestore.indexes.json)의 `classMemberships.studentUid` 인덱스가 **Collection group / Ascending**으로 활성화됐는지 확인합니다. 추가 복합 인덱스는 없습니다. 운영의 기존 규칙과 인덱스는 적용 전에 비교합니다. [Firestore 규칙 적용](https://firebase.google.com/docs/rules/manage-deploy) · [Firestore 인덱스 관리](https://firebase.google.com/docs/firestore/query-data/indexing)

승인 후 저장소 루트에서 대상 프로젝트 ID를 명시해 아래 명령을 실행할 수 있습니다. 인덱스가 준비된 뒤 규칙을 적용합니다.

```sh
firebase deploy --only firestore:indexes --project <PROJECT_ID>
firebase deploy --only firestore:rules --project <PROJECT_ID>
```

### 배포 순서

1. 배포용 브랜치를 GitHub에 push해 Vercel Preview에서 검증합니다. Preview와 Production의 Firebase 웹 설정·서버 자격 증명을 각각 같은 환경의 Firebase 프로젝트에 맞춥니다. 서버 키에는 `VITE_` 접두사를 사용하지 않습니다. [Vercel 배포 환경](https://vercel.com/docs/deployments/environments) · [Vercel 환경변수](https://vercel.com/docs/environment-variables)
2. 승인 후 운영 Firebase의 인덱스 준비 상태와 규칙 적용을 확인합니다. 운영을 가리키는 이전 앱이나 Preview 주소가 새 AI 권한 정책을 쓰는지 별도로 확인합니다.
3. Vercel에 설정된 Production Branch로 병합 또는 push해 운영 빌드를 시작합니다. Git 연동이 켜져 있으면 이 push로 자동 배포될 수 있습니다. 완료 후 아래 항목을 확인합니다.

### 배포 후 확인

- [ ] Google 신규 로그인과 학생 프로필 설정이 정상이고, 학생이 교사 역할을 직접 설정할 수 없다.
- [ ] 미가입 학생이 검색, 개인 서재·독서 기록, 챗봇 설정과 직접 쓴 첫인사 저장, 지난 대화의 목록·상세 열람을 할 수 있다.
- [ ] 미가입 학생에게 AI 이용 안내와 학급 참여 버튼이 표시되며, 생성형 API 요청도 `403`으로 제한된다. 인증 없는 요청은 `401`을 반환한다.
- [ ] 학급 가입 후 AI 프로필과 시험 대화, 본인·친구 챗봇 대화, 공유와 학급 서재가 동작한다. 다른 학급의 비공개 데이터에는 접근할 수 없다.
- [ ] 여러 학급 중 하나에서 제외되면 다른 소속에서 AI를 이용할 수 있다. 마지막 학급에서 제외되면 새 생성이 차단되고 개인 데이터와 이전 대화가 남는다.
- [ ] 담당 교사는 대상 학급만 관리하고 체험 대화는 학생 통계에 포함되지 않는다. 저장된 이모지와 첫인사가 재접속 후 표시된다.
- [ ] OpenAI·Kakao 호출, Firebase 함수 로그와 인덱스 상태, 계정별 AI 한도 응답을 확인한다.

배포 전 아래 검사를 실행합니다.

```sh
npm ci
npm audit
npm run build
npm run lint
node --experimental-strip-types --test tests/trialChat.test.ts
```

### 학급 챗봇 공유 확인

학급 공유는 기존 로그인, 학급 API, Vercel 로컬 개발 서버를 사용합니다. 위의 학급 기능 설정을 완료했다면 Firestore에 새 규칙이나 색인을 적용할 필요가 없습니다. 기존 `/classes/{classId}/{document=**}` 규칙이 공유 문서의 직접 읽기·쓰기도 차단합니다.

1. 학생 계정으로 학급에 참여한 뒤 챗봇을 저장합니다. **챗봇과 대화하기 → 내가 만든 챗봇 → 학급에 공유**에서 학급을 선택합니다.
2. 같은 학급의 다른 학생으로 로그인합니다. **나의 학급 → 친구들의 챗봇**에서 책 제목, 인물 이름, 닉네임으로 검색하고 카드를 엽니다. **친구의 해석 확인하기**는 AI 이용 권한과 관계없이 사용할 수 있습니다.
3. 담당 교사는 학급의 챗봇 카드에서 바로 해석을 보고 필요하면 해당 학급의 공유를 해제할 수 있습니다. 교사 체험은 담당 학급의 챗봇에서 이용할 수 있습니다.
4. 원본을 수정한 뒤 학급에서 다시 열어 변경 사항을 확인합니다. 공유를 해제하거나 원본을 삭제한 뒤에는 이전 주소를 직접 열어 접근이 차단되는지 확인합니다.

### 나의 서재와 우리들의 서재

개인 서재에서 책을 직접 입력하거나 Daum 도서 검색 결과를 선택할 수 있습니다. 챗봇 만들기 화면에서 선택한 새 책은 마지막 저장 때 챗봇과 함께 등록됩니다. 학급 상세의 **우리들의 서재** 탭에는 직접 공유한 책과 유효한 공유 챗봇 또는 공유 기록이 연결된 책이 표시됩니다.

#### 카카오 도서 검색 설정

1. [카카오디벨로퍼스](https://developers.kakao.com/)에 로그인해 **앱 → 앱 추가하기**에서 앱을 생성합니다. 앱의 **앱 → 플랫폼 키 → REST API 키**에서 사용할 키를 확인합니다. 도서 검색은 REST API 키 인증을 사용하며 카카오 로그인 설정은 필요하지 않습니다.
2. 기존 로컬 설정을 유지한 채 루트 `.env.local`에 `KAKAO_REST_API_KEY`를 추가합니다. [Vercel 환경변수](https://vercel.com/docs/environment-variables)에는 같은 이름을 사용할 환경에 등록합니다. 서버 함수만 사용하는 키이므로 변수명에 `VITE_`를 붙이지 않습니다.
3. 위의 학급 기능과 같은 Vercel 로컬 개발 서버 명령으로 실행합니다. 키가 비어 있거나 검색 제공자가 응답하지 않아도 책 직접 입력, 기존 서재 조회, 서재 도서 선택은 이용할 수 있습니다.
4. 앱의 **통계 → 쿼터**에서 적용된 한도를 확인합니다. 카카오 안내 기준 책 검색은 일 30,000건이며 Daum 검색 전체 합산은 일 50,000건입니다. Bookiverse는 계정당 최근 1분 12회, 최근 1시간 60회로 별도 제한합니다.

검색 API는 [공식 REST API 문서](https://developers.kakao.com/docs/ko/daum-search/dev-guide#search-book)에 따라 페이지당 10건을 요청하고, 최대 50페이지와 응답의 종료 신호를 반영합니다. 검색 결과 화면에서 출처와 원본 CDN 표지를 표시합니다. 검색 결과 목록·표지 URL·이미지 파일·출판사·상세 URL은 Firestore에 보관하지 않습니다. 선택한 책의 제목·작가·유효한 ISBN 또는 판본 식별값만 서재 등록 데이터로 사용합니다. 서재도 화면에 가까운 ISBN 보유 도서의 표지를 실시간 조회합니다. 목록과 상세에서 같은 ISBN은 브라우저 메모리로 5분간 재사용하며, 새로고침하면 다시 조회합니다. ISBN이 없거나 조회·이미지 로딩에 실패하면 기본 표지를 표시합니다. 표지 조회는 기존 검색과 별도로 계정당 최근 1분 30건, 최근 1시간 120건으로 제한합니다.

[카카오 운영정책](https://developers.kakao.com/terms/ko/site-policies)은 캐시의 사용 목적과 최신화를 제한합니다. [카카오 담당자 안내](https://devtalk.kakao.com/t/api-daum-search/152062)는 사용자가 고른 최소 정보의 캐시와 갱신을 다루며, 학급 공유를 위한 장기 보관 범위와 갱신 주기를 확정하지 않습니다. [표지 안내](https://devtalk.kakao.com/t/api/152780)는 개인 기기에 저장하는 사례입니다. 운영 앱에 키를 등록하기 전에 Bookiverse의 선택 도서 최소 정보 보관과 학급 내 표시 범위를 카카오에 확인하세요.

#### Firestore와 로컬 확인

기존 전체 차단 및 학급 하위 경로 차단 규칙을 재사용합니다. 기존 학급 기능의 `classMemberships.studentUid` 색인과 Firestore의 기본 단일 필드 색인을 사용합니다. 별도의 규칙·색인 배포나 기존 챗봇 마이그레이션은 필요 없습니다.

1. 학생으로 로그인해 **나의 서재 → 책 등록하기**를 엽니다. 제목·작가 검색, 더 보기, 직접 입력을 확인합니다.
2. 책 상세에서 **이 책으로 챗봇 만들기**를 열어 제목이 미리 채워졌는지 확인합니다. 만들기 화면에서 검색으로 새 책을 고른 뒤 나가 보고, 최종 저장한 경우에만 새 책이 생기는지 확인합니다.
3. **학급에 책 공유하기**로 두 학급에 공유합니다. 다른 학생이 **나의 학급 → 우리들의 서재**에서 책을 볼 수 있는지 확인합니다. 챗봇도 따로 공유하고 책 공유만 취소한 뒤, 연결된 책과 공개 챗봇이 계속 보이는지 확인합니다.
4. 담당 교사가 책 공유를 해제한 뒤 학생 개인 서재 및 다른 학급의 공유가 유지되는지 확인합니다. 이후 해당 학급에서 남은 챗봇 공유까지 해제해 책의 이전 URL 접근이 차단되는지 확인합니다.

공급자 응답 모의 테스트는 `node --experimental-strip-types --test tests/bookSearch.test.ts`로 실행할 수 있습니다. 서재의 Firestore 권한과 저장은 기존 Firebase Emulator 테스트 명령으로 함께 확인합니다.

### 독서 기록과 해석 탐색 기록

- 학생의 **나의 서재 → 책 상세 → 독서 기록**에서 별점과 생각을 기록할 수 있습니다. 별점은 선택이고, 글로 한 가지 이상 답하면 저장할 수 있습니다. **해석 탐색** 탭에서는 그 책으로 남긴 성찰을 읽고 고칠 수 있습니다.
- **나의 학급 → 친구들의 챗봇 → 친구의 해석 확인하기 → 나의 생각 돌아보기**에서 성찰을 작성합니다. 서재에 판본이 없다면 저장 전에 등록 동의를 받습니다. 해석 탐색 기록은 원본 챗봇이 삭제되거나 공유가 해제된 뒤에도 남습니다.
- 기본 공개 범위는 **나와 선생님만 보기**입니다. **학급 친구들과 함께 보기**를 선택하면 현재 소속된 반을 고를 수 있습니다. 담당 교사는 공유 여부와 관계없이 현재 소속 학생의 기록을 서버에서 조회할 수 있습니다.

기록 API는 기존 Vercel 함수 `/api/library`를 사용합니다. 학생 본인의 상세 조회는 `GET ?action=record&recordId=…`, 담당 교사의 학생별 조회는 `GET ?action=studentRecords&classId=…&studentUid=…`입니다. 해석 탐색을 열 때는 `GET ?action=reflectionContext&classId=…&chatbotId=…`로 현재 공유 권한과 도서 등록 필요 여부를 확인합니다. 기록 생성·수정·삭제의 POST 작업은 각각 `createRecord`, `updateRecord`, `deleteRecord`입니다. 기록 API는 Firebase ID 토큰을 검증하며 AI API를 호출하지 않습니다.

기록 원본은 `users/{uid}/libraryRecords/{recordId}`, 학급 공개 관계는 `classes/{classId}/classRecordShares/{shareId}`에 저장합니다. 요청 제한 시각은 `_libraryRecordLimits/{uid}`에 저장합니다. 기존의 Firestore 기본 직접 접근 차단과 학급 하위 경로 차단을 사용합니다. 기본 단일 필드 색인 외에 추가 색인이나 환경변수는 필요 없습니다.

#### 로컬 확인 순서

1. 위의 Vercel 개발 서버를 실행합니다. 학생으로 책 상세에서 독서 기록 탭을 열고 별점 없이 답변 하나를 저장합니다. 작성 중 이탈 안내, 수정, 삭제 확인, 기록이 있는 책 삭제 제한을 확인합니다.
2. 같은 학생으로 두 학급에 공유하고 다른 학생 계정의 **우리들의 서재**에서 공유 기록과 닉네임만 보이는지 확인합니다. 한 학급의 공유만 취소한 뒤 다른 학급에는 기록이 남는지 확인합니다.
3. 일반 학생으로 공유 챗봇의 해석을 읽고 대화 없이 성찰을 작성합니다. 자동 등록 동의가 필요한 책으로 먼저 동의 없이 저장을 시도한 뒤 동의하고 저장합니다. 제작자가 원본 챗봇 공유를 해제한 뒤 성찰은 남고 원본 해석에는 접근할 수 없는지 확인합니다.
4. 교사 비공개 열람과 기록 쓰기 금지는 Firebase Emulator 통합 테스트에서 확인합니다. 교사 대시보드의 기록 관리와 학생별 포트폴리오에서도 같은 권한 범위를 확인할 수 있습니다.
