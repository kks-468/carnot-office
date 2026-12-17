# 메일 서버 (자체 메일 `아이디@회사도메인`)

카르노오피스의 메일은 **Stalwart** 메일 서버가 주고받고, 카르노오피스는 그 서버와 **HTTPS(JMAP)** 로만 이야기해요.
그래서 카르노오피스 서버(Render)는 그대로 두고, 메일 서버만 따로 하나 빌리면 돼요.

```
직원 브라우저 ──HTTPS──▶ 카르노오피스(Render) ──HTTPS(JMAP)──▶ 메일 서버(Stalwart) ◀──25번 포트──▶ 네이버·구글 등 바깥 메일
```

## 왜 메일 서버를 따로 두나요?

- 바깥 메일 서버는 **25번 포트**로 메일을 보내와요. Render는 유료 요금제에서도 25번을 막아서 메일을 받을 수 없어요.
- 메일 서버는 작은 서버(1~2GB 메모리)로 충분해요.
- **보내는 메일은 릴레이(Resend·Amazon SES)로 넘겨요.** 새로 빌린 서버 IP는 평판이 없어 스팸함에 가기 쉽고,
  오라클·Vultr 등은 바깥으로 나가는 25번 포트를 막아 두기 때문이에요. 릴레이는 587번으로 나가서 막히지 않아요.
  같은 서버 안(우리 회사 도메인끼리) 메일은 릴레이를 거치지 않아요.

| 어디에 | 비용 | 메모 |
| --- | --- | --- |
| 오라클 클라우드 무료(Always Free) | 0원 | 시험·초기용. 만들 때 '자리 없음'이 뜰 수 있고, 오래 한가하면 회수될 수 있어요 |
| Vultr 서울 1GB / 2GB | 월 $5 / $10 | 고객이 생기면 추천 |
| 릴레이: Resend 무료 | 0원 | 월 3,000통·하루 100통. 무료는 보내는 도메인 1개 |
| 릴레이: Amazon SES | 1,000통당 약 $0.1 | 양이 많거나 고객사 도메인이 여러 개일 때 |

## 설치 순서 — 오라클 무료 서버 (처음 한 번, 1시간쯤)

1. **가입** — https://cloud.oracle.com → 가입 (카드 확인만, 무료 범위는 청구 안 됨). **Home Region은 Seoul**로 (나중에 못 바꿔요).
2. **서버 만들기** — Compute → Instances → Create
   - Image: **Ubuntu 24.04**, Shape: **Ampere(VM.Standard.A1.Flex) 1 OCPU · 6GB** (Always Free 표시 확인)
   - SSH 키: '키 저장'으로 받아 두기 · 만든 뒤 **공인 IP**를 적어 두기
   - '용량 부족(Out of capacity)'이 뜨면 잠시 뒤 다시 시도해요
3. **클라우드 방화벽 열기** — 서버의 Subnet → Security List → Add Ingress Rules
   - Source `0.0.0.0/0`, TCP, 포트 `25,80,443,465,587,993`
   - (서버 안 방화벽은 setup.sh 가 열어요)
4. **DNS** — 도메인 업체(호스팅케이알) DNS 레코드 관리에 `A` · `mail` · 서버 공인 IP
5. **Resend 준비** — https://resend.com 가입 → **Domains → Add Domain** 에 `carnot.co.kr` → 나온 DNS 값(TXT·MX)을 호스팅케이알에 넣고 Verify
   → **API Keys → Create API Key**(Sending access) → `re_…` 값 적어 두기
6. **설치** — 서버에 접속(SSH)해서
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   curl -fsSLO https://raw.githubusercontent.com/kks-468/carnot-office/main/deploy/mail/setup.sh
   sudo bash setup.sh mail.carnot.co.kr carnot.co.kr
   ```
   릴레이를 물어보면 주소·포트·아이디는 Enter(기본값 smtp.resend.com · 587 · resend), 비밀번호에 `re_…` API 키를 넣어요.
   끝나면 `MAILSRV_*` 값 다섯 개가 나와요.
7. **Render 환경 변수** — 카르노오피스 서버 → Environment 에 그 값을 넣고 저장(자동으로 다시 시작해요).
8. **회사별 도메인** — 운영자 콘솔(`/console`) → 고객사 → **메일 도메인**에 회사 도메인을 넣고 연결하면
   직원 메일함이 자동으로 만들어지고 MX·SPF·DKIM·DMARC 값이 나와요. 이 값을 그 회사 도메인 업체에 넣어요.
   회사 관리자는 기관설정 → 메일 설정에서 같은 값을 볼 수 있어요.
   - 릴레이를 쓰면 **SPF에 릴레이도 넣어야** 해요 (Resend 화면에 나온 값). 고객사 도메인마다 릴레이(Resend·SES)에도 도메인을 추가해야
     그 도메인으로 보낸 메일이 스팸으로 덜 가요. Resend 무료는 도메인 1개뿐이라, 고객사가 여러 곳이면 SES가 맞아요.

Vultr 등 다른 서버도 같아요 (3번 대신 그 회사 방화벽 화면에서 같은 포트를 열어요).

### 네이버클라우드 Micro(1년 무료)로 할 때 (지금 운영 중)

- VPC `10.0.0.0/16` → Subnet `10.0.1.0/24`(Public) → Server: 이미지 Ubuntu 24.04, **서버 스펙 첫 칸 Micro(mi1-g3)**, 공인 IP 새로 할당(월 4,032원), 디스크 10GB 그대로(늘리면 유료), 반납 보호 설정.
- ACG Inbound: TCP `25,465,587,993,80,443` ← `0.0.0.0/0`, `22` ← 내 IP만. 기본으로 들어 있는 3389·22(전체)는 지워요.
- 집·회사 인터넷이 바깥 22번을 막으면 SSH가 안 돼요. 그때는 콘솔의 **서버 접속 콘솔**(브라우저)로 들어가요. 이 창은 한글이 ◆로 깨지고 붙여넣기가 안 될 수 있어서 명령은 짧게:
  ```bash
  curl -fsSL get.docker.com | sh
  wget github.com/kks-468/carnot-office/raw/main/deploy/mail/setup.sh
  bash setup.sh mail.carnot.co.kr carnot.co.kr
  ```
- 네이버클라우드는 바깥으로 나가는 25번을 막는 경우가 많아서 보내기는 꼭 릴레이(Resend·SES)를 써요.

### 정식 인증서 다시 받기 (콘솔에 "메일 서버에 연결하지 못했어요")

카르노오피스는 메일 서버와 HTTPS로만 이야기해서, 메일 서버가 임시(self-signed) 인증서면 연결하지 않아요.
Stalwart 1.3은 처음 설정(Bootstrap)의 인증서 요청만으로는 ACME 계정(연락 이메일)이 없어 발급하지 않아요 — 지금 setup.sh는 설치 때 같이 처리해요.
이미 설치한 서버는 아래 명령 한 번이면 돼요 (DNS `A mail → 서버 IP`, 방화벽 443이 열려 있어야 해요).

```bash
wget -O setup.sh github.com/kks-468/carnot-office/raw/main/deploy/mail/setup.sh   # 새 스크립트로 바꾸기
bash setup.sh --tls          # MAILSRV_ADMIN(admin@도메인)·MAILSRV_PASSWORD → 인증서 발급 확인까지 해 줘요
```

인증서 이름은 `mail.도메인` 하나만 넣어요. 도메인 자체(`carnot.co.kr`)는 Render 등 다른 곳을 가리킬 수 있어서 넣으면 발급이 실패해요.

### 릴레이 바꾸기 (예: Resend → Amazon SES)

```bash
sudo bash setup.sh --relay
# MAILSRV_ADMIN·MAILSRV_PASSWORD 입력 → 주소(email-smtp.ap-northeast-2.amazonaws.com)·587·SMTP 아이디·비밀번호
```

## 알아 둘 것

- 회사 도메인을 등록하면 지금 직원 모두의 메일함이 만들어지고, 이후 새 직원 계정을 만들 때도 같이 만들어져요.
- 직원 메일함 비밀번호는 사람이 쓰지 않는 임의 값이고, `MAILSRV_KEY` 로 암호화해 DB에 둬요.
- DNS 값을 넣기 전에도 **같은 회사 직원끼리**는 주고받을 수 있어요.
- 메일 서버 관리 화면(웹 UI)은 서버 안에서만 열려요: `ssh -L 8080:127.0.0.1:8080 서버` 후 `http://localhost:8080/admin`.
- 백업: Docker 볼륨 `stalwart-data` 를 매일 복사해 두세요.

## 아직 안 한 것

- 직원 계정을 '사용 중지'하면 메일함도 멈추기 (지금은 카르노오피스 로그인만 막혀요)
- 메일 용량을 구독 저장 공간에 합치기
- 아웃룩·휴대폰 메일 앱용 비밀번호 보기
- 메일 서명, 자동 응답, 받은 메일 첨부를 증빙·자료실로 저장
