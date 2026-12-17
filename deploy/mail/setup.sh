#!/usr/bin/env bash
# Carnot office 메일 서버(Stalwart) 설치·설정 스크립트
#
# 처음 설치:   sudo ./setup.sh mail.carnot.co.kr carnot.co.kr
#   첫 번째 값: 메일 서버 주소 (DNS A 레코드가 이 서버 IP를 가리켜야 해요)
#   두 번째 값: 운영자용 기본 도메인 (관리자 계정 admin@이도메인 이 만들어져요)
#   설치 중에 '보내는 메일 릴레이'(Resend 등) 값을 물어봐요. 비워 두면 서버가 직접 보내요(25번 포트가 열려 있어야 해요).
#
# 릴레이만 바꾸기 (이미 설치된 서버):   sudo ./setup.sh --relay
# 정식 인증서만 다시 받기:             sudo ./setup.sh --tls [mail.carnot.co.kr carnot.co.kr]
#   MAILSRV_ADMIN·MAILSRV_PASSWORD(설치 때 받은 값)를 물어보고, 보내는 메일 릴레이를 새로 정해요.
#
# 미리 넣어 둘 수 있는 환경 변수 (안 넣으면 물어봐요)
#   RELAY_HOST  기본 smtp.resend.com      RELAY_PORT  기본 587 (STARTTLS)
#   RELAY_USER  기본 resend               RELAY_PASS  Resend API 키 (re_로 시작)
#   SKIP_RELAY=1  릴레이를 쓰지 않아요
set -euo pipefail
IMAGE="stalwartlabs/stalwart:latest"
JMAP="${JMAP_URL:-http://127.0.0.1:8080}"   # 관리용 주소 (서버 안에서만 열려 있어요)
CTR="${STALWART_CONTAINER:-stalwart}"

USING='["urn:ietf:params:jmap:core","urn:stalwart:jmap"]'
J() { curl -s -u "$1" -H 'Content-Type: application/json' "$JMAP/jmap/" -d "$2"; }
admin_account() { curl -s -u "$1" "$JMAP/jmap/session" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['primaryAccounts'].get('urn:stalwart:jmap') or list(d['accounts'])[0])"; }

# 보내는 메일을 릴레이(Resend·SES 등)로 넘겨요. 같은 회사 안(우리 서버 도메인) 메일은 그대로 바로 넣어요.
#  - 새로 빌린 서버 IP는 평판이 없어 스팸함에 가기 쉽고, 오라클·Vultr 등은 바깥으로 나가는 25번 포트를 막아요.
#  - 릴레이는 587(STARTTLS)로 나가서 막히지 않아요.
setup_relay() {
  local auth="$1" acc
  acc=$(admin_account "$auth")
  if [ "${SKIP_RELAY:-}" = "1" ]; then echo "▶ 릴레이 없이 서버가 직접 보내요"; return 0; fi
  local host="${RELAY_HOST:-}" port="${RELAY_PORT:-}" user="${RELAY_USER:-}" pass="${RELAY_PASS:-}"
  if [ -z "$pass" ] && [ -t 0 ]; then
    echo
    echo "보내는 메일 릴레이를 설정해요. (Resend: https://resend.com → API Keys → Create)"
    read -r -p "  Relay host / 릴레이 주소 [smtp.resend.com]: " host || true
    read -r -p "  Port / 포트 [587]: " port || true
    read -r -p "  User / 아이디 [resend]: " user || true
    read -r -s -p "  Password or API key re_... / 비밀번호 또는 API 키 (비워 두면 릴레이 안 씀): " pass || true; echo
  fi
  host="${host:-smtp.resend.com}"; port="${port:-587}"; user="${user:-resend}"
  if [ -z "$pass" ]; then echo "▶ 릴레이 없이 서버가 직접 보내요 (바깥으로 나가는 25번 포트가 열려 있어야 해요)"; return 0; fi

  echo "▶ 보내는 메일 릴레이를 설정해요 ($host:$port)"
  local body
  body=$(RH="$host" RP="$port" RU="$user" RS="$pass" ACC="$acc" python3 - <<'PY'
import json,os
route={"@type":"Relay","name":"relay","description":"보내는 메일 릴레이 (Carnot office setup.sh)",
       "host":os.environ["RH"],"port":int(os.environ["RP"]),"implicitTls":os.environ["RP"]=="465",
       "auth":{"@type":"Basic","username":os.environ["RU"],"secret":{"@type":"Value","secret":os.environ["RS"]}}}
print(json.dumps({"route":route,"acc":os.environ["ACC"]}))
PY
)
  # 이미 relay 경로가 있으면 고치고, 없으면 만들어요
  local existing
  existing=$(J "$auth" '{"using":'"$USING"',"methodCalls":[["x:MtaRoute/get",{"accountId":"'"$acc"'"},"0"]]}' \
    | python3 -c "import json,sys;l=json.load(sys.stdin)['methodResponses'][0][1]['list'];print(next((r['id'] for r in l if r.get('name')=='relay'),''))")
  local req
  req=$(B="$body" EX="$existing" python3 - <<'PY'
import json,os
b=json.loads(os.environ["B"]); r=b["route"]; ex=os.environ["EX"]
op={"update":{ex:{k:v for k,v in r.items() if k not in("@type","name")}}} if ex else {"create":{"r":r}}
op["accountId"]=b["acc"]
print(json.dumps({"using":["urn:ietf:params:jmap:core","urn:stalwart:jmap"],"methodCalls":[["x:MtaRoute/set",op,"0"]]}))
PY
)
  local out
  out=$(J "$auth" "$req")
  echo "$out" | python3 -c "import json,sys;r=json.load(sys.stdin)['methodResponses'][0][1];bad=r.get('notCreated') or r.get('notUpdated');sys.exit('릴레이 경로를 만들지 못했어요: '+json.dumps(bad,ensure_ascii=False)) if bad else None"

  # 우리 서버 도메인으로 가는 메일은 local, 나머지는 relay
  out=$(J "$auth" '{"using":'"$USING"',"methodCalls":[["x:MtaOutboundStrategy/set",{"accountId":"'"$acc"'","update":{"singleton":{"route":{"match":{"0":{"if":"is_local_domain(rcpt_domain)","then":"'"'"'local'"'"'"}},"else":"'"'"'relay'"'"'"}}}},"0"]]}')
  echo "$out" | python3 -c "import json,sys;r=json.load(sys.stdin)['methodResponses'][0][1];bad=r.get('notUpdated');sys.exit('보내기 경로를 바꾸지 못했어요: '+json.dumps(bad,ensure_ascii=False)) if bad else None"
  docker restart "$CTR" >/dev/null   # 경로 설정은 다시 켤 때 적용돼요
  sleep 5
  echo "  ✓ 바깥으로 보내는 메일은 $host 로 나가요"
}

# 메일 서버 주소(HOST)의 정식 TLS 인증서(Let's Encrypt)를 받게 해요.
#  - Stalwart 1.3은 Bootstrap의 requestTlsCertificate만으로는 연락 이메일이 없어 ACME 계정을 만들지 못하고,
#    임시(self-signed) 인증서로 남아요. 그러면 카르노오피스(Render)가 HTTPS로 연결하지 못해요.
#  - 그래서 ACME 계정(연락 이메일 = admin@DOMAIN, 443번 TLS-ALPN 방식)을 만들고,
#    기본 도메인의 인증서 관리를 '자동'으로 바꾸되 인증서 이름은 HOST 하나로만 정해요
#    (carnot.co.kr 같은 도메인 자체는 다른 곳(Render)을 가리킬 수 있어서 넣으면 발급이 실패해요).
#  - 같은 명령을 다시 실행해도 괜찮아요 (있는 ACME 계정을 다시 써요).
setup_tls() {
  local auth="$1" host="$2" domain="$3" acc out acme dom
  acc=$(admin_account "$auth")
  echo "▶ TLS certificate / 정식 인증서를 요청해요 ($host)"
  acme=$(J "$auth" '{"using":'"$USING"',"methodCalls":[["x:AcmeProvider/get",{"accountId":"'"$acc"'"},"0"]]}' \
    | python3 -c "import json,sys;l=json.load(sys.stdin)['methodResponses'][0][1]['list'];print(l[0]['id'] if l else '')")
  if [ -z "$acme" ]; then
    out=$(J "$auth" '{"using":'"$USING"',"methodCalls":[["x:AcmeProvider/set",{"accountId":"'"$acc"'","create":{"a":{"contact":{"admin@'"$domain"'":true},"challengeType":"TlsAlpn01"}}},"0"]]}')
    acme=$(echo "$out" | python3 -c "import json,sys;r=json.load(sys.stdin)['methodResponses'][0][1];c=r.get('created') or {};sys.exit('ACME account failed / ACME 계정을 만들지 못했어요: '+json.dumps(r.get('notCreated'),ensure_ascii=False)) if 'a' not in c else print(c['a']['id'])")
  fi
  dom=$(J "$auth" '{"using":'"$USING"',"methodCalls":[["x:Domain/get",{"accountId":"'"$acc"'"},"0"]]}' \
    | D="$domain" python3 -c "import json,sys,os;l=json.load(sys.stdin)['methodResponses'][0][1]['list'];print(next((d['id'] for d in l if d['name']==os.environ['D']),''))")
  [ -n "$dom" ] || { echo "Domain not found / 도메인 $domain 을 찾지 못했어요"; exit 1; }
  out=$(J "$auth" '{"using":'"$USING"',"methodCalls":[["x:Domain/set",{"accountId":"'"$acc"'","update":{"'"$dom"'":{"certificateManagement":{"@type":"Automatic","acmeProviderId":"'"$acme"'","subjectAlternativeNames":{"'"$host"'":true}}}}},"0"]]}')
  echo "$out" | python3 -c "import json,sys;r=json.load(sys.stdin)['methodResponses'][0][1];bad=r.get('notUpdated');sys.exit('Certificate setting failed / 인증서 설정을 바꾸지 못했어요: '+json.dumps(bad,ensure_ascii=False)) if bad else None"
  docker restart "$CTR" >/dev/null
  # 발급까지 보통 1분 안쪽이에요. 2분 동안 기다리며 인증서 발급자를 확인해요.
  local issuer=""
  for i in $(seq 1 24); do
    sleep 5
    issuer=$(echo | openssl s_client -connect 127.0.0.1:443 -servername "$host" 2>/dev/null | openssl x509 -noout -issuer 2>/dev/null || true)
    case "$issuer" in *"Let's Encrypt"*|*"O = Let"*) break ;; esac
  done
  case "$issuer" in
    *"Let's Encrypt"*|*"O = Let"*) echo "  ✓ OK: $issuer" ;;
    *) echo "  ✗ Not issued yet / 아직 발급되지 않았어요 ($issuer)"
       echo "    Check: DNS A $host → this server IP, cloud firewall TCP 443 open"
       docker logs "$CTR" 2>&1 | grep -i acme | tail -5 || true ;;
  esac
}

# 비밀번호가 틀리면 JMAP 세션 대신 오류가 와요. 알아보기 쉬운 말로 멈춰요.
check_admin() {
  curl -s -o /dev/null -w '%{http_code}' -u "$1" "$JMAP/jmap/session" | grep -q '^200$' \
    || { echo "Wrong MAILSRV_ADMIN / MAILSRV_PASSWORD (관리자 아이디·비밀번호가 맞지 않아요)"; exit 1; }
}

# 오라클 클라우드 우분투처럼 서버 안 방화벽(iptables)이 기본으로 막혀 있으면 메일 포트를 열어요.
# (클라우드 화면의 방화벽 — 오라클 Security List, Vultr Firewall — 은 따로 열어야 해요)
open_host_firewall() {
  command -v iptables >/dev/null || return 0
  iptables -S INPUT 2>/dev/null | grep -q -- '-j REJECT' || return 0
  echo "▶ 서버 안 방화벽(iptables)에서 메일 포트를 열어요"
  local pos
  pos=$(iptables -L INPUT --line-numbers -n | awk '$2=="REJECT"{print $1; exit}')
  for p in 25 80 443 465 587 993; do
    iptables -C INPUT -p tcp --dport "$p" -m state --state NEW -j ACCEPT 2>/dev/null \
      || iptables -I INPUT "$pos" -p tcp --dport "$p" -m state --state NEW -j ACCEPT
  done
  if command -v netfilter-persistent >/dev/null; then netfilter-persistent save >/dev/null 2>&1 || true
  elif [ -d /etc/iptables ]; then iptables-save > /etc/iptables/rules.v4; fi
}

if [ "${1:-}" = "--relay" ] || [ "${1:-}" = "--tls" ]; then
  ADM="${MAILSRV_ADMIN:-}"; PW="${MAILSRV_PASSWORD:-}"
  [ -n "$ADM" ] || read -r -p "MAILSRV_ADMIN: " ADM
  [ -n "$PW" ] || { read -r -s -p "MAILSRV_PASSWORD: " PW; echo; }
  check_admin "$ADM:$PW"
  if [ "$1" = "--relay" ]; then
    setup_relay "$ADM:$PW"
  else
    # --tls 메일서버주소 도메인 (생략하면 관리자 아이디 admin@도메인 에서 도메인을, mail.도메인 을 주소로 써요)
    D="${3:-${ADM#*@}}"; H="${2:-mail.$D}"
    setup_tls "$ADM:$PW" "$H" "$D"
  fi
  exit 0
fi

HOST="${1:?메일 서버 주소를 넣어 주세요. 예: mail.carnot.co.kr}"
DOMAIN="${2:?기본 도메인을 넣어 주세요. 예: carnot.co.kr}"

command -v docker >/dev/null || { echo "Docker가 없어요. curl -fsSL https://get.docker.com | sh 로 먼저 설치해 주세요."; exit 1; }

open_host_firewall

echo "▶ 메일 서버를 띄워요 ($HOST)"
docker volume create stalwart-etc >/dev/null
docker volume create stalwart-data >/dev/null
docker rm -f "$CTR" >/dev/null 2>&1 || true
# 8080(관리용)은 이 서버 안에서만 열어요. 바깥에는 25·465·587·993·443만.
docker run -d --name "$CTR" --restart unless-stopped \
  -p 25:25 -p 465:465 -p 587:587 -p 993:993 -p 443:443 -p 127.0.0.1:8080:8080 \
  -v stalwart-etc:/etc/stalwart -v stalwart-data:/var/lib/stalwart "$IMAGE" >/dev/null

echo "▶ 처음 설정용 임시 비밀번호를 기다려요"
TMP=""
for i in $(seq 1 30); do
  TMP=$(docker logs "$CTR" 2>&1 | sed -n 's/.*password: *\([^ ]*\).*/\1/p' | head -1)
  [ -n "$TMP" ] && break
  sleep 2
done
[ -n "$TMP" ] || { echo "임시 비밀번호를 찾지 못했어요. docker logs $CTR 를 확인해 주세요."; exit 1; }

ACC=$(admin_account "admin:$TMP")

echo "▶ 서버 이름·도메인을 정하고 TLS 인증서(Let's Encrypt)를 받아요"
OUT=$(J "admin:$TMP" '{"using":'"$USING"',"methodCalls":[["x:Bootstrap/set",{"accountId":"'"$ACC"'","update":{"singleton":{"defaultHostname":"'"$HOST"'","defaultDomain":"'"$DOMAIN"'","requestTlsCertificate":true,"generateDkimKeys":true}}},"0"]]}')
ADMIN=$(echo "$OUT" | python3 -c "import json,sys;d=json.load(sys.stdin);u=d['methodResponses'][0][1]['updated']['singleton'];print(u['username']+'\t'+u['secret'])")
docker restart "$CTR" >/dev/null
sleep 5

USER=$(echo "$ADMIN" | cut -f1); PASS=$(echo "$ADMIN" | cut -f2)
setup_tls "$USER:$PASS" "$HOST" "$DOMAIN"
setup_relay "$USER:$PASS"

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
※ https://$HOST 가 열리지 않으면 DNS A 레코드($HOST → 이 서버 IP)와 클라우드 화면의 방화벽(443)을 확인해 주세요.
※ 릴레이(Resend)를 쓰면 Resend 화면 → Domains 에 보내는 도메인을 추가하고, 나온 DNS 값을 도메인 업체에 넣어야 해요.
MSG
