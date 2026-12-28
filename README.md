# Carnot office

대학 산학협력단과 연구비 행정 기관을 위한 연구행정 그룹웨어예요.
연구제안·연구행정(집행·증빙)·연구단(여러 기관 공동 과제)·전자결재·업무보고·회사일정·파일공유·직원 급여를 한곳에서 다뤄요.

| 폴더 | 내용 |
| --- | --- |
| `frontend/` | 화면 — React 18 + TypeScript + Vite |
| `backend/` | 서버 — Java 21 + Spring Boot 3.5 + PostgreSQL 16 (Flyway) |
| `prototype/` | 예전 단일 HTML 프로토타입 (기능 비교용 원본, 수정하지 않아요) |

## 빠르게 실행하기

### 1) 시연 모드 (서버 없이 화면만)

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

백엔드가 없으면 브라우저 안의 시연 데이터로 동작해요. 위쪽 시연 막대에서 기관·사람을 바꿔 볼 수 있고, 새로고침하면 처음 상태로 돌아가요.

### 2) 개발 (서버 + 화면)

```bash
# PostgreSQL 준비 (한 번)
createuser -P carnot          # 비밀번호: carnot
createdb -O carnot carnot

# 서버 (http://localhost:8080) — DEMO_SEED=true면 빈 DB에 시연 데이터를 넣어요
cd backend
DEMO_SEED=true ./gradlew bootRun

# 화면 (http://localhost:5173, /api는 8080으로 넘어가요)
cd frontend
npm run dev
```

시연 데이터 계정 (비밀번호는 모두 `demo1234`):

로그인은 **아이디·비밀번호**만 넣어요. 회사마다 주소가 따로 있어서(`서비스 주소/회사 아이디`, 예: `http://localhost:5173/saesol`) 그 주소로 들어오면 회사 로고가 보이고, 서비스 주소(`/`)에서 로그인해도 서버가 회사를 찾아 주소를 `/회사아이디`로 바꿔요. 같은 아이디·비밀번호가 여러 회사에 있으면 회사 주소로 들어와야 해요. 관리자가 만든 직원 계정은 받은 임시 비밀번호로 처음 로그인할 때 새 비밀번호를 정해요.

| 회사 아이디 | 아이디 | 사람 |
| --- | --- | --- |
| `saesol` | `seoyun.kim` | 새솔대 연구책임자 |
| `saesol` | `admin` | 새솔대 기관 관리자 |
| `gaon` | `wooseok.jung` | 가온소재 (연구단 참여기관) |
| `nuritech` | `taeo.kang` | 누리테크 |

### 3) 시연 화면만 무료로 올리기 (서버·DB 없음)

Render → New → **Static Site** → 이 저장소 선택 후
- Root Directory: `frontend` · Build Command: `npm ci && npm run build:demo` · Publish Directory: `dist`
- Redirects/Rewrites: Source `/*` → Destination `/index.html` · Action **Rewrite**

(또는 New → Blueprint에서 Blueprint Path를 `render-demo.yaml`로.) 시연 데이터로 동작하고 저장되지 않아요. 회사 주소는 `…onrender.com/saesol`.

### 4) 임시 서버에 올리기 (Render + Neon)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/kks-468/carnot-office)

1. [Neon](https://console.neon.tech/signup)에서 DB를 만들고(지역: Singapore) 접속 정보를 받아요.
2. 위 버튼(또는 [Render 대시보드 → New → Blueprint](https://dashboard.render.com/blueprints))에서 이 저장소를 고르고 `DB_URL`·`DB_USER`·`DB_PASSWORD`를 넣어요. 설정은 `render.yaml`에 있어요.
3. 빌드가 끝나면 `https://carnot-office.onrender.com` 같은 주소로 열려요.

### 화면은 Vercel, 서버는 Render로 나누기

1. 위 4)대로 Render에 서버를 먼저 올려 주소를 받아요 (예: `https://carnot-office.onrender.com`).
2. 주소가 다르면 `frontend/vercel.json`의 `/api` 주소를 그 주소로 바꿔요.
3. Vercel → Add New → Project → 이 저장소 → **Root Directory `frontend`** → Deploy.
4. `https://….vercel.app/saesol`로 접속해요. `/api` 요청은 Vercel이 Render 서버로 넘겨요 (로그인 쿠키도 같은 주소라 그대로 돼요).

### 5) 배포 (Docker)

```bash
cp .env.example .env          # DB_PASSWORD 등 값 채우기
docker compose up -d --build  # http://서버:8080
```

이미지 하나에 화면과 서버가 같이 들어가요(Spring Boot가 화면 파일도 내보내요). 기관 내부 서버 설치도 같은 방법이에요.
클라우드에 올린다면 CSAP 인증을 받은 국내 클라우드를 권장하고, 앞단에 HTTPS(로드밸런서·nginx)를 두고 `COOKIE_SECURE=true`로 켜 주세요.

## 구조

### 화면 (`frontend/src`)

```
core/        프로토타입의 업무 로직 (예산·인건비·증빙·결재선·성과 계산, 시연 데이터)
  actions.js 버튼 동작 모음 A — 영역별 동작은 core/act/(work·auth·project·staff·research·settings·approval·nav)에서 합쳐요
  state.ts   화면 상태 S 하나와 render() — S를 바꾸고 render()를 부르면 다시 그려요
ui/          여러 화면이 함께 쓰는 부품 (In, Field, Btn, Nav, MonthGrid, Picker …)
layout/      틀 (Shell, SideMenu(왼쪽 메뉴 묶음 접기·펴기), pageTitle(탭 제목 "메뉴 · 회사 | 카르노오피스"), TopBar, MainBody, DemoBar)
pages/       메뉴별 화면 (admin, approval, team, proposal, perf, staff, settings …)
modals/      입력 창 38종 — ModalHost가 창 종류(k)로 고르고, 영역별 파일(ProjectModals·WorkModals·AccountModals·ResearchModals)에 나눠 있어요. 공통 틀은 parts.tsx
platform/    바깥과 연결 (api, 서버 저장 sync, 첨부 files, PDF·ZIP 도구 libs, 서버용 동작 serverActions, AI, PDF)
test/        계산 함수 테스트 (vitest)
```

- 새 입력 창은 `modals/*Modals.tsx` 표에 `이름: (m, f) => …` 한 줄, 새 버튼 동작은 `core/act/*.js`의 알맞은 파일에 더해요.
- 버튼은 `data-a="동작"` `data-x="값"`, 입력은 `data-b="이름"`으로 `core/actions`의 `A`와 연결돼요 (`core/events`가 한곳에서 받아요).
- 입력칸은 `ui/primitives`의 `In`(비제어 입력)을 써요. 타자 치는 중에 다시 그려도 커서가 튀지 않아요.
- 인쇄용 A4 문서·도장 그림은 `core/print`가 HTML 글로 만들어요 (PDF로 바꾸기 쉬워서).

### 서버 (`backend/src/main/java/kr/carnot/office`)

```
account/   로그인·첫 로그인 비밀번호 정하기·직원 계정 관리 (bcrypt, 5번 틀리면 10분 잠금, 관리자의 직원 아이디·이메일 수정 PUT /api/accounts/{id})
signup/    기관 가입 (사업자번호 확인 · 회사 아이디 중복 확인 · 이메일 인증)
web/       회사 주소(/회사아이디)로 화면 열기, 로그인 전 회사 이름·로고
state/     불러오기(StateService)와 저장(SyncService) — 기관별 권한을 여기서 지켜요
project/   연구단 참여 신청 · 1회용 초대번호 · 초대할 기관 찾기
ai/        Anthropic API 프록시 (API 키는 서버에만)
store/     records · org_docs · project_orgs 표
file/      첨부 파일 저장소 (/api/files), 예전 첨부 옮기기, 안 쓰는 파일 정리
security/  세션 쿠키 + CSRF + CSP, 계정이 멈추면 바로 로그아웃
demo/      시연 데이터 넣기 (DEMO_SEED=true일 때만)
billing/   구독·용량: 요금 계산, 계약 인원·저장 공간 한도, 중지된 회사 막기
console/   운영자 콘솔 API (/api/console) — Carnot 운영자 계정만
mail/      자체 메일: 메일 서버(Stalwart)와 JMAP(HTTPS)으로 연결, 회사 도메인·직원 메일함
```

### 데이터와 권한

화면 데이터는 종류(`kind`)별 JSON 문서로 `records` 표에 저장하고, 권한 확인에 필요한 값(소유 기관·과제)만 열로 뽑아 둬요.
화면은 `/api/state`로 한 번에 불러오고, 바뀐 문서만 `/api/sync`로 보내요 (0.6초씩 모아서).
창으로 돌아올 때와 1분마다 `/api/state/version`(짧은 표식)만 물어보고, 다른 사람이 바꿨을 때만 전체를 다시 받아요.

**첨부 파일은 문서와 따로** `files` 표에 저장해요 (`POST /api/files` → `{id,name,type,size}`).
문서(`S.files`, 영수증 `img` 등)에는 이 정보나 `/api/files/{id}` 주소만 남아서 불러오기가 가벼워요.

- 화면에서 파일을 붙일 때는 `platform/files.ts`의 `attachFile(키, 파일, 과제)`를 쓰고, 꺼낼 때는 `fileBlob()`·`fileUrl()`을 써요. `S.files`에 브라우저 `File`을 직접 넣지 마세요 (JSON으로 바꾸면 `{}`가 돼 저장되지 않아요).
- 받을 수 있는 사람: 올린 기관, 과제(`proj`)를 붙여 올렸으면 그 과제에 수락한 참여 기관. 이미지·PDF만 브라우저에서 바로 열리고 나머지는 내려받기로만 가요.
- 서버가 켜질 때 예전처럼 문서 안에 `data:` 글자로 들어 있던 첨부를 `files`로 옮겨요. 어떤 문서에도 남지 않은 파일은 하루 뒤 새벽에 지워요.
- 저장 공간 = 문서 크기(`records.bytes`, 저장할 때 같이 적어 둬요) + 기관 설정 + 첨부 크기.
- PDF·ZIP 도구(jspdf·html2canvas·jszip)는 처음 화면에 싣지 않고 쓸 때 받아요 (`platform/libs.ts`의 `loadLibs`).

| 종류 | 누가 보나 | 누가 고치나 |
| --- | --- | --- |
| 집행·증빙·회의·결재·영수증·공지·업무보고·회사일정·문서 | 우리 기관 | 우리 기관 |
| 파일공유 (양식·규정 등) | 우리 기관 | 우리 기관이 올리기, 고치기·지우기는 올린 사람·관리자 |
| 연구단 과제 | 참여(수락) 기관 모두 | 총괄기관은 전부, 참여기관은 **자기 기관 몫만** (예산 항목·인력·성과 목표 칸·과업·공정·월별 계획) |
| 다른 참여기관의 집행 | 월별 **합계만** | — |
| 다른 참여기관의 회의 | 날짜·주제만 (비용·참석자는 숨김) | — |
| 제안서 취합 제출본 | 총괄기관 + 제출한 기관 | 제출한 기관 |
| 신청·초대 중인 과제 | 과제 이름과 참여 상태만 | 초대 수락만 |
| 전문가 | 공유 범위(기관·팀·나만)에 따라 | 등록한 사람·관리자 |
| 구성원·기관 정보 | 우리 기관 (다른 기관 사람은 이름·소속만) | 기관 관리자 |
| 계정·비밀번호 | — | 계정 API로만 (화면 데이터에 비밀번호가 없어요) |

### 파일공유 (업무지원)

양식·규정·교육 자료처럼 기관 모두가 쓰는 파일을 폴더별로 모아 둬요 (`pages/share/SharePage.tsx`, 동작 `core/act/share.js`).

- 문서 종류 `share`(records): `{ type: 'folder' | 'file', name, folder, file: FileRef, size, by, at }`. 파일 내용은 `/api/files`에만 두고(DATA_KEY 암호화·구독 용량에 포함), 문서에는 FileRef만 남겨요.
- 같은 기관 누구나 보고 올리고 내려받아요. 고치기·지우기는 올린 사람과 관리자만, 파일이 든 폴더는 못 지워요. 올린 사람(`by`)은 서버가 로그인한 사람으로 정해요 (`SyncService`).
- 폴더는 한 단계, 파일 하나 20MB, 같은 이름은 `이름 (2).확장자`로 바꿔 올려요. 이름으로 모든 폴더를 찾아요.

### 용역 현황 (용역관리)

용역(계약) 한 건마다 개요·일정·보고서·**행정서류**·청구·입금을 관리해요 (`svc/SvcPage.tsx`, 데이터 `svc/svcData.ts`, 문서 종류 `svc`). 청구·입금과 금액은 매출 권한이 있는 사람만 봐요.

- **행정서류**: 구분(예: 착수계)을 직접 적고 파일을 올려요 (여러 개, 하나 20MB). 입력칸 추천 목록은 자주 쓰는 구분(계약서·착수계·준공계·과업지시서·보안서약서·세금계산서·기타)과 우리 기관 다른 용역에서 이미 쓴 구분이에요. 용역 문서에는 `docs: [{ id, kind, name, at, by }]`만 남고, 파일은 보고서 첨부와 같이 `S.files['svc|용역id|서류id']` → `/api/files`(DATA_KEY 암호화)에 둬요. 계약서·착수계·준공계는 '필수 서류'로 올렸는지 표시하고, 용역을 지우면 서류도 같이 지워져요.

### 직원 정보 수정 (기관 관리자)

**직원·급여 → 직원 계정**이나 **기관설정 → 설정 → 구성원**의 **[수정]**으로 직원 계정 만들기와 같은 창을 열어 아이디·새 비밀번호·이름·부서·직위·직급·이메일·학생연구원을 한 번에 고쳐요 (급여는 ‘급여·인건비 기준’ 탭).

- 아이디·이메일은 `PUT /api/accounts/{id}`, 새 비밀번호는 `POST /api/accounts/{id}/password`, 이름·부서·직위·직급은 구성원 문서(`/api/sync`)로 저장해요. 모두 서버가 관리자인지 다시 확인해요.
- 아이디 규칙은 만들 때와 같아요 (영문 소문자·숫자·점·밑줄·하이픈 3~40자, 회사 안에서 겹치지 않기). 바꾸면 다음 로그인부터 새 아이디를 써요.
- 다른 관리자의 아이디·비밀번호는 그 관리자만 바꿔요 (창에서 잠기고 서버도 막아요).
- 아이디를 바꿔도 **회사 메일 주소는 그대로**예요 (바깥 사람들이 아는 주소라서). 아이디 변경은 바꾸기 전·후를, 이메일 변경은 값 없이 기록해요.
- 왼쪽 메뉴는 묶음(메일·업무지원·연구단 관리 …)마다 접고 펴요. 처음엔 지금 메뉴가 든 묶음만 펴고, 접은 상태는 그 브라우저에 기억해요. 접힌 묶음에도 알림 수를 합쳐 보여 줘요.

### 열람 권한 (기관 관리자가 정해요)

왼쪽 메뉴 **기관설정 → 열람 권한**(기관 관리자에게만 보여요)에서 정해요. 기관 관리자는 언제나 볼 수 있고, 권한이 없는 사람에게는 메뉴와 과제가 아예 보이지 않아요 (서버도 그 데이터를 보내지 않아요).

| 범위 | 대상 | 처음 값 |
| --- | --- | --- |
| 급여 정보 | 직원·급여 메뉴(급여·인상·휴가)와 구성원별 급여 | 관리자만 |
| 연구비 · 기관 기본 | 연구제안·연구행정·연구단 과제 | 과제 참여 인력·관리팀 |
| 연구비 · 과제별 | 따로 정한 과제만 기본값 대신 적용 | — |

대상은 **기관 전체 · 과제 참여 인력·관리팀(연구비만) · 직위 이상 · 부서(하위 부서 포함) · 직접 지정한 사람**을 섞어 고를 수 있고, 하나라도 맞으면 볼 수 있어요.
급여 범위에는 '연구비 열람자에게 인건비 계산용 급여 보이기'(처음엔 켬)가 있어요. 끄면 급여 권한이 없는 사람은 다른 사람의 급여·기준 인건비를 볼 수 없고 인건비가 0원으로 계산돼요.

권한이 없는 저장은 서버가 거절하거나(`rejected`), 허용된 부분만 반영해 고친 문서를 돌려줘요(`corrected`). 모든 삭제·계정 작업은 `audit_log`에 남아요.

## 첫 화면 (소개 페이지)

서비스 주소(`/`)로 들어오면 왼쪽에 소개, 오른쪽에 로그인이 있고, 아래로 기능 소개(실제 화면)와 도입문의 띠가 이어져요.
회사 주소(`/saesol` 등)는 회사 로고가 있는 로그인 화면만 보여요.
문구와 화면은 `frontend/src/pages/landing/content.ts` 한 파일에서 고치고, 화면 이미지는 `frontend/src/assets/landing/*.webp`예요
(1600×1134, 시연 데이터로만 찍어요 — 실제 고객 정보는 절대 넣지 마세요). 소개에는 실제로 되는 기능만 적어요.

## 운영자 콘솔과 구독 (`/console`)

Carnot 운영팀이 고객사를 관리하는 화면이에요. 주소는 `https://서버주소/console`이고, 고객사 계정으로는 들어올 수 없어요 (운영자 계정은 따로 있어요).

- **고객사**: 회사별 요금제·상태·계정 수·저장 공간·월 요금·기간 끝·마지막 로그인. 누르면 구독 바꾸기, 결제 기록 적기, 최근 작업 기록을 봐요.
- **구독 범위**: 고객사마다 **메일 · 연구단 관리 · 연구 관리**를 골라요. 고른 기능만 그 회사 메뉴에 보이고, 업무지원·기관설정은 언제나 들어가요.
  메일·연구단 참여 API는 서버에서도 막아요(`403 feature`). 기관 관리자는 **기관설정 → 구독·용량**에서 우리 회사 범위를 봐요.
- **도입문의**: 첫 화면의 ‘도입문의’(로그인 없이, 사업자등록번호·사업자등록증 필수)로 들어온 문의를 보고, 사업자등록증을 열어 보고(운영자만), 상태(새 문의·연락함·개설함·보류)와 메모를 적어요. 새 문의 수가 탭에 표시돼요.
- **고객사 열기**: 회사 이름·회사 아이디(주소)·관리자 아이디·요금제·인원·구독 범위를 넣으면 회사와 관리자 계정이 만들어지고, **임시 비밀번호가 한 번만** 보여요(관리자 이메일이 있으면 안내 메일도 보내요). 관리자는 처음 로그인할 때 새 비밀번호를 정해요.
  기관이 스스로 가입하는 길은 닫혀 있어요 (`SIGNUP_OPEN=true`로만 열려요).
- **관리자 계정**: 고객사 창에서 관리자 비밀번호를 운영자가 직접 다시 정해요(6자 이상, 잠김도 풀려요). 회사를 열 때도 임시 비밀번호 대신 비밀번호를 직접 정할 수 있어요.
- **고객사 삭제**: 구독하지 않기로 한 회사를 지워요. 구독 상태가 해지·중지·체험 끝일 때만 되고, 회사 아이디를 한 번 더 입력해야 해요. 직원 계정·업무 자료·구독·결제·메일 도메인과 메일함이 지워지고(되돌릴 수 없어요) 작업 기록만 남아요. 다른 기관과 함께하는 연구단 과제가 있으면 막아요.
- **메일 도메인**: 고객사 창에서 회사 메일 도메인을 연결하면 직원 메일함이 만들어지고, 고객 DNS에 넣을 값이 보여요. 회사 관리자는 기관설정 → 메일 설정에서 보기만 해요.
- **요금제**: 1명당 월 요금, 1명당 기본 용량, 추가 용량(10GB) 값, 최소 인원을 고치고 새로 만들어요.
- 월 요금 = 계약 인원 × 1명당 요금 + 추가 10GB 수 × 10GB 값 (부가세 별도)
- 저장 공간 = 계약 인원 × 1명당 기본 용량 + 추가 10GB 수 × 10GB

| 상태 | 고객사는 |
| --- | --- |
| 체험 | 쓸 수 있어요. 기간이 끝나면 로그인이 막혀요 (새로 가입하면 30일 체험) |
| 사용 중 | 쓸 수 있어요. 기간이 지나면 콘솔에 '결제 지남'으로 보여요 (막지는 않아요) |
| 중지 · 해지 | 로그인이 막히고, 이미 들어와 있던 사람도 로그아웃돼요 |

- 계약 인원만큼만 직원 계정을 만들거나 다시 켤 수 있어요 (사용 중지한 계정은 세지 않아요).
- 저장 공간을 다 쓰면 새로 저장은 못 하고 지우기만 돼요.
- 결제 기록에 '이용 기간 끝'을 넣으면 구독이 '사용 중'으로 바뀌고 기간 끝이 맞춰져요.
- 기관 관리자는 **기관설정 → 구독·용량**에서 우리 회사 요금제·사용량을 봐요 (바꾸려면 고객센터에 요청).

우리 회사(Carnot) 계정은 환경 변수 `HOME_ORG_CODE`(회사 아이디)·`HOME_ADMIN_LOGIN`·`HOME_ADMIN_PASSWORD`(·`HOME_ORG_NAME`, 기본 '카르노')를 넣으면
서버가 켜질 때 처음 한 번 만들어요 (프리미엄·50명·모든 기능·10년). 그 회사 아이디가 이미 있으면 아무것도 안 해요.

운영자 계정은 환경 변수로 처음 한 번 만들어요: `OPERATOR_LOGIN`, `OPERATOR_PASSWORD`(10자 이상 권장), `OPERATOR_NAME`.
둘 다 비어 있고 `DEMO_SEED=true`이면 시연용 `carnot / demo1234`가 생겨요 — 운영에서는 꼭 바꾸세요. 로그인한 뒤 콘솔 오른쪽 위 **비밀번호**로 바꿀 수 있어요.

## 메일 (`아이디@회사도메인`)

왼쪽 메뉴 맨 위 **메일** 묶음(받은메일함·보낸메일함·임시보관함·스팸메일함, 휴지통은 화면 오른쪽 위)에서 메일을 보고, 메일 쓰기·답장·전체 답장·전달(첨부 포함, 합쳐서 20MB)을 해요. 안 읽은 메일 수는 메뉴 옆에 1분마다 새로 표시돼요.
회사 도메인은 Carnot 운영자가 콘솔에서 연결하고, 기관 관리자는 **기관설정 → 메일 설정**에서 도메인 업체에 넣을 DNS 값(MX·SPF·DKIM·DMARC)을 봐요.

- 메일은 별도 메일 서버(Stalwart)가 주고받고, 카르노오피스는 HTTPS(JMAP)로만 연결해요. 설치 방법은 [`deploy/mail/README.md`](deploy/mail/README.md).
- 환경 변수: `MAILSRV_URL`, `MAILSRV_ADMIN`, `MAILSRV_PASSWORD`, `MAILSRV_KEY`(16자 이상, 바꾸지 마세요), `MAILSRV_HOST`. 비워 두면 메일 메뉴에 '연결 안 됨' 안내만 나와요.
- 메일 서버는 **정식 TLS 인증서**(Let's Encrypt)가 있어야 연결돼요. 콘솔에 "메일 서버에 연결하지 못했어요"가 뜨면 메일 서버에서 `bash setup.sh --tls`를 실행해요 (2026-12-17, Stalwart 1.3에서 처음 설치 때 인증서가 안 받아지던 문제를 고침).
- 지금 운영 메일 서버: 네이버클라우드 Micro(1년 무료, `mail.carnot.co.kr`) + 보내기 릴레이 Resend 무료.
- 받은 HTML 메일은 DOMPurify로 거르고 스크립트가 돌지 않는 틀(iframe sandbox)에 보여 줘요.
- **메일 서명**: 메일 화면 위 **[서명]**에서 직원마다 각자 정해요 (새 메일·답장·전달에 넣을지 고르기, 2,000자까지). 쓰기 창을 열 때 본문 아래 `-- ` 구분선과 함께 들어가고, 답장·전달은 원문 인용보다 위에 들어가요. 본인만 읽고 고칠 수 있고(`GET/PUT /api/mail/signature`), DB(`mail_signatures`)에는 `DATA_KEY`로 암호화해 둬요.
- 시연 모드에서는 예시 메일함으로 동작해요 (같은 회사 시연 계정끼리 보내면 받은메일함에 들어가요).

## 확인 방법

```bash
cd frontend && npm run build              # 타입 검사 + 빌드
cd frontend && npm test                   # 예산·증빙·첨부 계산 테스트 (vitest)
cd frontend && npm run lint               # 오류 0이어야 해요 (any는 경고로만 — 타입을 붙여 가며 줄이는 중)
cd backend && ./gradlew test              # 권한 규칙·흐름 테스트 (PostgreSQL carnot_test 필요)
# 메일 주고받기 시험: 메일 서버가 있을 때만 MAILSRV_TEST_URL·MAILSRV_TEST_ADMIN·MAILSRV_TEST_PASSWORD 를 주고 실행
```

`backend` 테스트 DB 주소는 `CARNOT_TEST_DB_URL`로 바꿀 수 있어요 (기본 `jdbc:postgresql://localhost:5432/carnot_test`).

## 보안 메모

### 암호화 현황

| 대상 | 방식 |
| --- | --- |
| 로그인·운영자 비밀번호, 임시 비밀번호, 가입 인증번호, 연구단 초대번호 | bcrypt 해시 (되돌릴 수 없음) |
| 직원 메일함 비밀번호 | AES-256-GCM (`MAILSRV_KEY`) |
| **첨부 파일, 도입문의 사업자등록증, 메일 서명** | AES-256-GCM (`DATA_KEY`) — `common/crypto/DataCipher` |
| 주고받는 길 | HTTPS, DB SSL, Secure 쿠키 |

- `DATA_KEY`(32자 이상)는 Render 환경 변수에만 넣고, **한 번 정하면 바꾸지 마세요** (바꾸면 암호화된 파일을 못 열어요). 따로 안전하게 백업해 두세요.
- `DATA_KEY`가 없으면 평문으로 저장하고 서버 로그와 운영자 콘솔에 경고를 보여요. 넣고 다시 켜면 기존 파일도 자동으로 암호화돼요(`FileMaintenance.encryptExisting`).
- 파일마다 열쇠 번호(`files.enc`, `inquiries.biz_file_enc`)를 저장해서, 나중에 열쇠를 바꿀 때 새 번호로 다시 잠글 수 있어요.
- 아직 암호화하지 않은 것: 급여 칸(권한으로만 보호), 직원 연락처. 급여는 다음 단계로 암호화할 예정이에요.

- 시연 계정(`DEMO_SEED`)은 개발·시연에만 켜세요. 운영 DB에는 넣지 마세요.
- 운영자 계정은 `OPERATOR_LOGIN`·`OPERATOR_PASSWORD`로 만들고, 시연용 `carnot` 계정은 운영에서 쓰지 마세요.
- `.env`(DB 비밀번호, `ANTHROPIC_API_KEY`)는 절대 git에 올리지 마세요. `.gitignore`에 들어 있어요.
- 메일 서버를 설정하지 않으면 가입 인증번호·임시 비밀번호가 서버 로그에만 남아요. 운영 전에 `MAIL_*`을 꼭 설정하세요.

## 다음 단계 (아직 안 한 것)

- 결재·양식 관리 같은 다른 메뉴의 권한 세분화 (지금은 급여·연구비만 열람 권한으로 나눠요)
- 첨부 파일을 DB(`files` 표) 대신 S3 호환 저장소로 (`FileService`만 바꾸면 돼요)
- 큰 화면 파일 나누기: `pages/team/TeamTabs.tsx`(1,464줄)·`pages/settings/SettingsPage.tsx`(1,403줄)를 탭별 파일로
- 같은 문서를 두 사람이 동시에 고칠 때 충돌 알림 (지금은 나중에 저장한 쪽이 남아요. `records.version`을 쓰면 돼요)
- 대학 통합인증(SSO: OIDC·SAML) 연결
- 메일 다음 단계: 계정 사용 중지 시 메일함도 멈추기, 메일 용량을 구독 저장 공간에 합치기, 자동 응답, 서식 있는 서명·회사 공통 서명 양식, 받은 첨부를 증빙·자료실로 저장, 기존 메일(IMAP) 연결
- 결제 자동화 (카드 정기 결제·세금계산서) — 지금은 운영자가 결제 기록을 손으로 적어요
- `core/*.js`를 TypeScript로 차례로 옮기며 타입 붙이기
