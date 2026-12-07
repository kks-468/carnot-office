#!/usr/bin/env bash
# Carnot office 메일 서버(Stalwart) 처음 설치 — 25번 포트가 열린 리눅스 서버에서 한 번 실행해요.
# 사용법: sudo ./setup.sh mail.carnot-office.com carnot-office.com
#   첫 번째 값: 메일 서버 주소 (DNS A 레코드가 이 서버 IP를 가리켜야 해요)
#   두 번째 값: 운영자용 기본 도메인 (관리자 계정 admin@이도메인 이 만들어져요)
set -euo pipefail
HOST="${1:?메일 서버 주소를 넣어 주세요. 예: mail.carnot-office.com}"
DOMAIN="${2:?기본 도메인을 넣어 주세요. 예: carnot-office.com}"
IMAGE="stalwartlabs/stalwart:latest"

command -v docker >/dev/null || { echo "Docker가 없어요. https://docs.docker.com/engine/install/ 로 먼저 설치해 주세요."; exit 1; }

echo "▶ 메일 서버를 띄워요 ($HOST)"
docker volume create stalwart-etc >/dev/null
docker volume create stalwart-data >/dev/null
docker rm -f stalwart >/dev/null 2>&1 || true
# 8080(관리용)은 이 서버 안에서만 열어요. 바깥에는 25·465·587·993·443만.
docker run -d --name stalwart --restart unless-stopped \
  -p 25:25 -p 465:465 -p 587:587 -p 993:993 -p 443:443 -p 127.0.0.1:8080:8080 \
  -v stalwart-etc:/etc/stalwart -v stalwart-data:/var/lib/stalwart "$IMAGE" >/dev/null

echo "▶ 처음 설정용 임시 비밀번호를 기다려요"
TMP=""
for i in $(seq 1 30); do
  TMP=$(docker logs stalwart 2>&1 | sed -n 's/.*password: *\([^ ]*\).*/\1/p' | head -1)
  [ -n "$TMP" ] && break
  sleep 2
done
[ -n "$TMP" ] || { echo "임시 비밀번호를 찾지 못했어요. docker logs stalwart 를 확인해 주세요."; exit 1; }

J() { curl -s -u "$1" -H 'Content-Type: application/json' http://127.0.0.1:8080/jmap/ -d "$2"; }
ACC=$(curl -s -u "admin:$TMP" http://127.0.0.1:8080/jmap/session | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['primaryAccounts'].get('urn:stalwart:jmap') or list(d['accounts'])[0])")

echo "▶ 서버 이름·도메인을 정하고 TLS 인증서(Let's Encrypt)를 받아요"
OUT=$(J "admin:$TMP" '{"using":["urn:ietf:params:jmap:core","urn:stalwart:jmap"],"methodCalls":[["x:Bootstrap/set",{"accountId":"'"$ACC"'","update":{"singleton":{"defaultHostname":"'"$HOST"'","defaultDomain":"'"$DOMAIN"'","requestTlsCertificate":true,"generateDkimKeys":true}}},"0"]]}')
ADMIN=$(echo "$OUT" | python3 -c "import json,sys;d=json.load(sys.stdin);u=d['methodResponses'][0][1]['updated']['singleton'];print(u['username']+'\t'+u['secret'])")
docker restart stalwart >/dev/null
sleep 5

USER=$(echo "$ADMIN" | cut -f1); PASS=$(echo "$ADMIN" | cut -f2)
KEY=$(head -c 32 /dev/urandom | base64 | tr -d '/+=' | head -c 40)
cat <<MSG

✅ 메일 서버를 설치했어요.

Render(카르노오피스 서버) → Environment 에 아래 값을 넣어 주세요. (이 값은 다시 보여 주지 않으니 안전한 곳에 적어 두세요)

  MAILSRV_URL       https://$HOST
  MAILSRV_ADMIN     $USER
  MAILSRV_PASSWORD  $PASS
  MAILSRV_KEY       $KEY
  MAILSRV_HOST      $HOST

※ MAILSRV_KEY는 직원 메일함 비밀번호를 암호화하는 열쇠예요. 한 번 정하면 바꾸지 마세요.
※ https://$HOST 가 열리지 않으면 DNS A 레코드($HOST → 이 서버 IP)와 방화벽(443)을 확인해 주세요.
MSG
