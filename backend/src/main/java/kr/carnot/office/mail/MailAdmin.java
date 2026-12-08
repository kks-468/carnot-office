package kr.carnot.office.mail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import kr.carnot.office.account.UserRepository;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.common.CarnotProperties;
import kr.carnot.office.store.Kind;
import kr.carnot.office.store.RecordRepository;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * 메일 서버 관리 (관리자 계정으로): 회사 도메인 등록, 직원 메일함 만들기.
 * 직원 메일함 비밀번호는 임의로 만들어 암호화해 두고, 메일을 읽을 때만 풀어 써요.
 */
@Service
public class MailAdmin {
    static final Pattern DOMAIN = Pattern.compile("^(?=.{4,190}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,24}$");

    public record Domain(String orgId, String domain, String srvId) {}

    public record Box(String personId, String orgId, String address, String srvId, String jmapAccount, String secretEnc) {}

    public record DnsRecord(String name, String type, String value) {}

    private final CarnotProperties.Mailsrv cfg;
    private final JdbcClient db;
    private final UserRepository users;
    private final RecordRepository records;
    private final Jmap jmap;
    private final SecretBox box;
    private volatile String adminAccount;

    public MailAdmin(CarnotProperties props, JdbcClient db, UserRepository users, RecordRepository records, ObjectMapper om) {
        this.cfg = props.mailsrv();
        this.db = db;
        this.users = users;
        this.records = records;
        boolean on = cfg != null && cfg.enabled();
        this.jmap = on ? new Jmap(cfg.url(), om) : null;
        this.box = on ? new SecretBox(cfg.key()) : null;
    }

    public boolean enabled() {
        return jmap != null;
    }

    Jmap jmap() {
        return need();
    }

    private Jmap need() {
        if (jmap == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "mail_off", "메일 서버가 아직 연결되지 않았어요. Carnot office 고객센터로 문의해 주세요.");
        return jmap;
    }

    /** 메일 서버 주소 (DNS 안내용) */
    public String host() {
        if (cfg != null && cfg.host() != null && !cfg.host().isBlank()) return cfg.host();
        if (cfg == null || cfg.url() == null) return "";
        return cfg.url().replaceAll("^https?://", "").replaceAll("[:/].*$", "");
    }

    private String adminAuth() {
        return Jmap.basic(cfg.admin(), cfg.password());
    }

    private String adminAccount() {
        if (adminAccount == null) {
            JsonNode s = need().session(adminAuth());
            String a = s.path("primaryAccounts").path("urn:stalwart:jmap").asText("");
            if (a.isEmpty()) throw new ApiException(HttpStatus.BAD_GATEWAY, "mail_admin", "메일 서버 관리자 계정이 아니에요. MAILSRV_ADMIN을 확인해 주세요.");
            adminAccount = a;
        }
        return adminAccount;
    }

    // ── 도메인 ─────────────────────────────

    public Optional<Domain> domainOf(String orgId) {
        return db.sql("SELECT org_id, domain, srv_id FROM mail_domains WHERE org_id = ?").param(orgId)
            .query((rs, i) -> new Domain(rs.getString(1), rs.getString(2), rs.getString(3))).optional();
    }

    /** 회사 도메인 등록 (한 번만). 메일 서버에 도메인과 DKIM 열쇠가 만들어져요. */
    public Domain setDomain(String orgId, String raw) {
        String d = raw == null ? "" : raw.trim().toLowerCase().replaceAll("^@", "");
        if (!DOMAIN.matcher(d).matches()) throw ApiException.bad("도메인 형식이 맞지 않아요. 예: saesol.ac.kr");
        if (domainOf(orgId).isPresent()) throw ApiException.bad("이미 도메인을 등록했어요. 바꾸려면 고객센터로 문의해 주세요.");
        if (db.sql("SELECT count(*) FROM mail_domains WHERE domain = ?").param(d).query(Long.class).single() > 0)
            throw ApiException.conflict("다른 회사가 이미 쓰는 도메인이에요.");
        Jmap j = need();
        var calls = j.calls();
        j.add(calls, "x:Domain/set", "0").put("accountId", adminAccount()).putObject("create").putObject("d").put("name", d);
        JsonNode r = Jmap.result(j.call(adminAuth(), Jmap.ADMIN, calls), "0");
        String id = r.path("created").path("d").path("id").asText("");
        if (id.isEmpty()) {
            JsonNode nc = r.path("notCreated").path("d");
            // 메일 서버에는 이미 있는데 우리 표에 없으면 (다시 연결) 그 도메인을 써요
            if ("primaryKeyViolation".equals(nc.path("type").asText())) id = nc.path("objectId").path("id").asText("");
            if (id.isEmpty()) throw new ApiException(HttpStatus.BAD_GATEWAY, "mail_error", "메일 서버에 도메인을 만들지 못했어요: " + nc.path("type").asText());
        }
        db.sql("INSERT INTO mail_domains (org_id, domain, srv_id) VALUES (?, ?, ?)").param(orgId).param(d).param(id).update();
        provisionAll(orgId);
        return new Domain(orgId, d, id);
    }

    /** 도메인 업체에 넣을 DNS 값 (메일 서버가 만들어 준 영역 파일에서) */
    public List<DnsRecord> dns(Domain d) {
        Jmap j = need();
        var calls = j.calls();
        ObjectNode a = j.add(calls, "x:Domain/get", "0");
        a.put("accountId", adminAccount());
        a.putArray("ids").add(d.srvId());
        a.putArray("properties").add("dnsZoneFile");
        String zone = Jmap.result(j.call(adminAuth(), Jmap.ADMIN, calls), "0").path("list").path(0).path("dnsZoneFile").asText("");
        return parseZone(zone);
    }

    /** "이름. IN 종류 값" 줄들을 읽어요 (괄호로 여러 줄에 걸친 TXT도) */
    static List<DnsRecord> parseZone(String zone) {
        List<DnsRecord> out = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        int depth = 0;
        for (String line : zone.split("\n")) {
            cur.append(' ').append(line.trim());
            depth += count(line, '(') - count(line, ')');
            if (depth > 0) continue;
            String s = cur.toString().trim().replace("(", " ").replace(")", " ");
            cur.setLength(0);
            if (s.isEmpty()) continue;
            String[] p = s.split("\\s+", 4);
            if (p.length < 4 || !"IN".equals(p[1])) continue;
            String val = p[3].trim();
            if ("TXT".equals(p[2])) {
                StringBuilder v = new StringBuilder();
                var m = Pattern.compile("\"([^\"]*)\"").matcher(val);
                while (m.find()) v.append(m.group(1));
                val = v.toString();
            }
            out.add(new DnsRecord(p[0].replaceAll("\\.$", ""), p[2], val.replaceAll("\\.$", "")));
        }
        return out;
    }

    private static int count(String s, char c) {
        int n = 0;
        for (char x : s.toCharArray()) if (x == c) n++;
        return n;
    }

    /** 회사를 지울 때: 메일 서버의 직원 메일함과 도메인도 지워요 (실패해도 회사 지우기는 계속해요) */
    public void removeOrg(String orgId) {
        if (!enabled()) return;
        try {
            Jmap j = need();
            List<String> accs = db.sql("SELECT srv_id FROM mailboxes WHERE org_id = ?").param(orgId).query(String.class).list();
            if (!accs.isEmpty()) {
                var calls = j.calls();
                var arr = j.add(calls, "x:Account/set", "0").put("accountId", adminAccount()).putArray("destroy");
                accs.forEach(arr::add);
                j.call(adminAuth(), Jmap.ADMIN, calls);
            }
            var d = domainOf(orgId);
            if (d.isPresent()) {
                var calls = j.calls();
                j.add(calls, "x:Domain/set", "0").put("accountId", adminAccount()).putArray("destroy").add(d.get().srvId());
                j.call(adminAuth(), Jmap.ADMIN, calls);
            }
        } catch (RuntimeException e) {
            org.slf4j.LoggerFactory.getLogger(MailAdmin.class).warn("메일 서버에서 회사 메일을 지우지 못했어요: {} ({})", orgId, e.getMessage());
        }
    }

    // ── 메일함 ─────────────────────────────

    /** 회사의 모든 직원 메일함을 만들어요 (사용 중지 계정은 빼요). 실패한 사람은 처음 메일을 열 때 다시 해요. */
    public int provisionAll(String orgId) {
        int n = 0;
        for (var u : users.byOrg(orgId)) {
            if ("중지".equals(u.status())) continue;
            try {
                ensureBox(u.personId(), orgId);
                n++;
            } catch (RuntimeException e) {
                org.slf4j.LoggerFactory.getLogger(MailAdmin.class).warn("메일함을 만들지 못했어요: {} ({})", u.login(), e.getMessage());
            }
        }
        return n;
    }

    /** 새 직원 계정: 회사 도메인이 있으면 메일함도 만들어요 (실패해도 계정 만들기는 그대로) */
    public void provisionQuietly(String personId, String orgId) {
        if (!enabled() || domainOf(orgId).isEmpty()) return;
        try {
            ensureBox(personId, orgId);
        } catch (RuntimeException e) {
            org.slf4j.LoggerFactory.getLogger(MailAdmin.class).warn("메일함을 만들지 못했어요: {} ({})", personId, e.getMessage());
        }
    }

    public Optional<Box> boxOf(String personId) {
        return db.sql("SELECT person_id, org_id, address, srv_id, jmap_account, secret_enc FROM mailboxes WHERE person_id = ?").param(personId)
            .query((rs, i) -> new Box(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6))).optional();
    }

    /** 직원 메일함: 없으면 만들어요 (회사 도메인이 있어야 해요) */
    public synchronized Box ensureBox(String personId, String orgId) {
        var have = boxOf(personId);
        if (have.isPresent()) return have.get();
        Domain d = domainOf(orgId).orElseThrow(() -> ApiException.bad("회사 메일 도메인이 아직 없어요. 기관 관리자가 기관설정 → 메일에서 도메인을 등록해야 해요."));
        var u = users.byPerson(personId).orElseThrow(() -> ApiException.forbidden("계정을 찾지 못했어요."));
        String local = u.login();
        if (!local.matches("[a-z0-9][a-z0-9._-]{0,63}")) throw ApiException.bad("이 아이디(" + local + ")로는 메일 주소를 만들 수 없어요. 영문 소문자·숫자·점·밑줄·하이픈만 돼요.");
        String name = records.find(Kind.PERSON, personId).map(r -> r.data().path("name").asText("")).orElse("");
        String pw = SecretBox.randomPassword();
        Jmap j = need();
        var calls = j.calls();
        ObjectNode acc = j.add(calls, "x:Account/set", "0").put("accountId", adminAccount()).putObject("create").putObject("u");
        acc.put("@type", "User").put("name", local).put("domainId", d.srvId());
        if (!name.isBlank()) acc.put("description", name);
        acc.putObject("credentials").putObject("0").put("@type", "Password").put("secret", pw);
        JsonNode r = Jmap.result(j.call(adminAuth(), Jmap.ADMIN, calls), "0");
        String id = r.path("created").path("u").path("id").asText("");
        if (id.isEmpty()) {
            JsonNode nc = r.path("notCreated").path("u");
            if (!"primaryKeyViolation".equals(nc.path("type").asText()))
                throw new ApiException(HttpStatus.BAD_GATEWAY, "mail_error", "메일함을 만들지 못했어요: " + nc.path("type").asText());
            // 메일 서버에 이미 있는 주소: 비밀번호만 새로 정해 연결해요
            id = nc.path("objectId").path("id").asText();
            var up = j.calls();
            ObjectNode upd = j.add(up, "x:Account/set", "0").put("accountId", adminAccount()).putObject("update").putObject(id);
            upd.putObject("credentials").putObject("0").put("@type", "Password").put("secret", pw);
            j.call(adminAuth(), Jmap.ADMIN, up);
        }
        String address = local + "@" + d.domain();
        String jmapAccount = j.mailAccountId(Jmap.basic(address, pw));
        db.sql("INSERT INTO mailboxes (person_id, org_id, address, srv_id, jmap_account, secret_enc) VALUES (?, ?, ?, ?, ?, ?)")
            .param(personId).param(orgId).param(address).param(id).param(jmapAccount).param(box.seal(pw)).update();
        records.audit(personId, orgId, "mail.box", "mailbox", personId, null);
        return boxOf(personId).orElseThrow();
    }

    public String personName(String personId) {
        return records.find(Kind.PERSON, personId).map(r -> r.data().path("name").asText("")).orElse("");
    }

    String auth(Box b) {
        return Jmap.basic(b.address(), box.open(b.secretEnc()));
    }

    /** 우리 회사 사람들의 메일 주소 (주소록) */
    public List<Map<String, String>> directory(String orgId) {
        var d = domainOf(orgId);
        if (d.isEmpty()) return List.of();
        return db.sql("""
            SELECT u.person_id, u.login, coalesce(r.data->>'name', u.login) AS name
            FROM users u LEFT JOIN records r ON r.kind = 'person' AND r.id = u.person_id
            WHERE u.org_id = ? AND u.status <> '중지' ORDER BY name""").param(orgId)
            .query((rs, i) -> Map.of("personId", rs.getString(1), "name", rs.getString(3), "email", rs.getString(2) + "@" + d.get().domain())).list();
    }
}
