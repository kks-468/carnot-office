# CLAUDE.md

Carnot office(카르노오피스) — 산학협력단·연구행정 그룹웨어. 화면 `frontend/`(React+TS+Vite), 서버 `backend/`(Spring Boot 3.5, Java 21, PostgreSQL, Flyway).

## 언어
- 사용자와는 한국어로 이야기해요. 영어 화면 용어에는 한국어 뜻을 같이 적어요.

## 일하는 방식 (프로젝트 지침)
- 20년차 기획자·개발자로 답해요. 질문에 바로 코드를 고치기보다, 기획 입장에서 더 나은 방향이 있으면 **추천안을 같이** 내요.
- 코드는 재활용·유지보수가 쉽게, 새 함수·컴포넌트에는 **주석**을 달아요.
- 나중에 사람을 붙여 나눠 개발할 수 있게 **백엔드(서버)와 프론트(화면) 경계**를 지켜요: 권한·계산 규칙은 서버, 화면은 표시·입력. 둘 사이는 `/api/*` 계약으로만.
- **개인정보는 암호화**해요(비밀번호 bcrypt, 메일함 비밀번호 AES-GCM `SecretBox`, 주민번호·계좌 같은 값도 저장 시 암호화). 목록 응답에 민감한 값을 싣지 않아요.
- 기능이 추가되면 **일주일 단위로 가이드(README·프로젝트 문서)와 소개서(첫 화면 `landing/content.ts`, 소개 문서)를 고쳐요.**

## 수정할 때마다 같이 고칠 것
- **코드 리뷰 문서**(Claude Docs: https://claude.ai/artifact/Pci7GPp4Bb7tit3Uhr8vuP)를 같은 작업 안에서 고쳐요: 함수 표, 흐름 그림, 로딩·테스트 결과, 고칠 순서. 고친 문제는 표에서 "고침"으로 바꿔요.
- `README.md`와 프로젝트 문서 `claude/carnot-office-architecture.md`도 같이 맞춰요.

## 확인
```bash
cd frontend && npx tsc -b && npm test && npm run lint && npx vite build
cd backend && ./gradlew test   # PostgreSQL carnot_test 필요. 메일 시험은 MAILSRV_TEST_* 있을 때만
```

## 지킬 규칙
- 첨부는 `platform/files.ts`(`attachFile`·`fileBlob`·`fileUrl`·`imageSrc`)로만 다뤄요. `S.files`나 문서에 `File`·`blob:` 주소·큰 `data:` 글자를 넣지 마세요.
- 새 입력 창은 `modals/{Project,Work,Account,Research}Modals.tsx` 표에, 새 버튼 동작은 `core/act/*.js`에 넣어요. `ModalHost.tsx`·`core/actions.js`에 다시 몰아넣지 마세요.
- PDF·ZIP 라이브러리는 `loadLibs()`로 쓸 때 받아요. `main.tsx`에서 다시 import하지 마세요.
- 권한은 서버(`state/AccessRules`, `ProjectGuard`)가 정해요. 화면만 막고 끝내지 마세요.
- 비밀번호·키는 코드에 넣지 않아요 (저장소가 공개). 환경 변수로만.
- DB 구조 변경은 새 Flyway 파일(`V{n}__이름.sql`)로만.
- 커밋 작성자 `kks-468 <kraprk058@gmail.com>`, 푸시는 `git -c push.negotiate=true push origin main`.
