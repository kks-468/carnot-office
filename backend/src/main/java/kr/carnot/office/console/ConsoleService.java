package kr.carnot.office.console;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kr.carnot.office.billing.SubscriptionService;
import kr.carnot.office.billing.SubscriptionService.Plan;
import kr.carnot.office.billing.SubscriptionService.Sub;
import kr.carnot.office.billing.SubscriptionService.Usage;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.store.RecordRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 운영자 콘솔: 고객사 목록·사용량, 구독 바꾸기, 결제 기록, 요금제. */
@Service
public class ConsoleService {
    static final Set<String> STATUSES = Set.of(SubscriptionService.TRIAL, SubscriptionService.ACTIVE, SubscriptionService.SUSPENDED, SubscriptionService.CANCELED);

    private final JdbcClient db;
    private final SubscriptionService subs;
    private final RecordRepository records;
    private final com.fasterxml.jackson.databind.ObjectMapper om;

    private final kr.carnot.office.common.crypto.DataCipher cipher;

    public ConsoleService(JdbcClient db, SubscriptionService subs, RecordRepository records, com.fasterxml.jackson.databind.ObjectMapper om,
                          kr.carnot.office.common.crypto.DataCipher cipher) {
        this.cipher = cipher;
        this.om = om;
        this.db = db;
        this.subs = subs;
        this.records = records;
    }

    static Map<String, Object> subMap(Sub s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("planId", s.plan().id());
        m.put("planName", s.plan().name());
        m.put("seats", s.seats());
        m.put("extra10gb", s.extra10gb());
        m.put("status", s.status());
        m.put("effective", s.effective());
        m.put("blocked", s.blocked());
        m.put("startedOn", s.startedOn());
        m.put("endsOn", s.endsOn());
        m.put("memo", s.memo());
        m.put("monthly", s.monthly());
        m.put("storageLimit", s.storageLimit());
        m.put("pricePerUser", s.plan().pricePerUser());
        m.put("storagePerUserMb", s.plan().storagePerUserMb());
        m.put("extra10gbPrice", s.plan().extra10gbPrice());
        return m;
    }

    public static Map<String, Object> subMapPublic(Sub s) {
        Map<String, Object> m = subMap(s);
        m.remove("memo");
        return m;
    }

    static Map<String, Object> usageMap(Usage u) {
        return Map.of("users", u.users(), "storage", u.storage());
    }

    public Map<String, Object> overview() {
        Map<String, Usage> usage = subs.usageAll();
        List<Map<String, Object>> orgs = new ArrayList<>();
        long monthly = 0;
        int active = 0, trial = 0, blocked = 0;
        record Row(String id, String code, String name, OffsetDateTime created, String type, String adminName, String adminEmail, OffsetDateTime lastLogin, String adminLogin) {}
        List<Row> rows = db.sql("""
            SELECT o.id, o.code, o.name, o.created_at, r.data->>'type' AS type,
              (SELECT p.data->>'name' FROM users u JOIN records p ON p.kind = 'person' AND p.id = u.person_id WHERE u.org_id = o.id AND u.admin ORDER BY u.id LIMIT 1) AS admin_name,
              (SELECT u.email FROM users u WHERE u.org_id = o.id AND u.admin ORDER BY u.id LIMIT 1) AS admin_email,
              (SELECT u.login FROM users u WHERE u.org_id = o.id AND u.admin ORDER BY u.id LIMIT 1) AS admin_login,
              (SELECT max(u.last_login_at) FROM users u WHERE u.org_id = o.id) AS last_login
            FROM organizations o LEFT JOIN records r ON r.kind = 'org' AND r.id = o.id
            WHERE o.code NOT LIKE 'pending-%'
            ORDER BY o.created_at DESC
            """).query((rs, i) -> new Row(rs.getString("id"), rs.getString("code"), rs.getString("name"), rs.getObject("created_at", OffsetDateTime.class),
            rs.getString("type"), rs.getString("admin_name"), rs.getString("admin_email"), rs.getObject("last_login", OffsetDateTime.class), rs.getString("admin_login"))).list();
        for (Row r : rows) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.id());
            m.put("code", r.code());
            m.put("name", r.name());
            m.put("type", r.type());
            m.put("createdAt", r.created());
            m.put("adminName", r.adminName());
            m.put("adminEmail", r.adminEmail());
            m.put("adminLogin", r.adminLogin());
            m.put("lastLogin", r.lastLogin());
            m.put("usage", usageMap(usage.getOrDefault(r.id(), new Usage(0, 0))));
            m.put("features", subs.features(r.id()));
            Sub s = subs.get(r.id()).orElse(null);
            if (s != null) {
                m.put("sub", subMap(s));
                String e = s.effective();
                if (s.blocked()) blocked++;
                else if (SubscriptionService.TRIAL.equals(e)) trial++;
                else {
                    active++;
                    monthly += s.monthly();
                }
            }
            orgs.add(m);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("orgs", orgs);
        out.put("plans", subs.plans());
        // 첨부 암호화 열쇠(DATA_KEY)가 있는지 — 없으면 콘솔 위에 경고를 보여요
        out.put("dataEncryption", cipher.enabled());
        out.put("newInquiries", db.sql("SELECT count(*) FROM inquiries WHERE status = '새 문의'").query(Long.class).single());
        out.put("totals", Map.of("orgs", rows.size(), "active", active, "trial", trial, "blocked", blocked, "monthly", monthly,
            "users", usage.values().stream().mapToInt(Usage::users).sum(), "storage", usage.values().stream().mapToLong(Usage::storage).sum()));
        return out;
    }

    /** 구독 범위 (메일 · 연구단 관리 · 연구 관리) */
    @Transactional
    public void setFeatures(OperatorUser op, String orgId, List<String> features) {
        subs.setFeatures(orgId, features);
        records.audit("op:" + op.login(), orgId, "console.features", "org", orgId,
            com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode().put("features", String.join(",", subs.features(orgId))));
    }

    public record SubReq(String planId, Integer seats, Integer extra10gb, String status, LocalDate endsOn, String memo) {}

    @Transactional
    public void updateSub(OperatorUser op, String orgId, SubReq r) {
        if (db.sql("SELECT count(*) FROM organizations WHERE id = ?").param(orgId).query(Integer.class).single() == 0) throw ApiException.notFound("고객사를 찾지 못했어요.");
        Plan plan = subs.plans().stream().filter(p -> p.id().equals(r.planId())).findFirst().orElseThrow(() -> ApiException.bad("요금제를 골라 주세요."));
        if (r.status() == null || !STATUSES.contains(r.status())) throw ApiException.bad("상태를 골라 주세요.");
        int seats = r.seats() == null ? 0 : r.seats();
        if (seats < 1 || seats > 100000) throw ApiException.bad("계약 인원을 확인해 주세요.");
        if (seats < plan.minUsers()) throw ApiException.bad(plan.name() + " 요금제는 " + plan.minUsers() + "명부터예요.");
        int extra = r.extra10gb() == null ? 0 : r.extra10gb();
        if (extra < 0 || extra > 10000) throw ApiException.bad("추가 용량을 확인해 주세요.");
        subs.put(orgId, plan.id(), seats, extra, r.status(), r.endsOn(), r.memo() == null ? null : r.memo().trim());
        records.audit("op:" + op.login(), orgId, "console.subscription", "org", orgId,
            om.valueToTree(r));
    }

    public record PaymentReq(LocalDate paidOn, Long amount, LocalDate periodFrom, LocalDate periodTo, String method, String memo) {}

    public List<Map<String, Object>> payments(String orgId) {
        return db.sql("SELECT * FROM payments WHERE org_id = ? ORDER BY paid_on DESC, id DESC").param(orgId).query((rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("paidOn", rs.getObject("paid_on", LocalDate.class));
            m.put("amount", rs.getLong("amount"));
            m.put("periodFrom", rs.getObject("period_from", LocalDate.class));
            m.put("periodTo", rs.getObject("period_to", LocalDate.class));
            m.put("method", rs.getString("method"));
            m.put("memo", rs.getString("memo"));
            m.put("createdBy", rs.getString("created_by"));
            return m;
        }).list();
    }

    /** 결제를 적어요. 결제 기간 끝을 넣으면 구독을 '사용 중'으로 바꾸고 끝나는 날을 그 날로 맞춰요. */
    @Transactional
    public void addPayment(OperatorUser op, String orgId, PaymentReq r) {
        if (r.paidOn() == null || r.amount() == null || r.amount() < 0) throw ApiException.bad("결제일과 금액을 넣어 주세요.");
        if (r.periodFrom() != null && r.periodTo() != null && r.periodTo().isBefore(r.periodFrom())) throw ApiException.bad("결제 기간을 확인해 주세요.");
        db.sql("INSERT INTO payments (org_id, paid_on, amount, period_from, period_to, method, memo, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
            .param(orgId).param(r.paidOn()).param(r.amount()).param(r.periodFrom()).param(r.periodTo()).param(r.method()).param(r.memo()).param(op.login()).update();
        if (r.periodTo() != null)
            db.sql("UPDATE subscriptions SET status = CASE WHEN status IN ('체험', '중지') THEN '사용 중' ELSE status END, ends_on = ?, updated_at = now() WHERE org_id = ?")
                .param(r.periodTo()).param(orgId).update();
        records.audit("op:" + op.login(), orgId, "console.payment", "org", orgId, null);
    }

    public record PlanReq(String id, String name, Integer pricePerUser, Integer storagePerUserMb, Integer extra10gbPrice, Integer minUsers, Boolean active, Integer sort, String memo) {}

    @Transactional
    public void savePlan(OperatorUser op, String id, PlanReq r, boolean create) {
        String pid = (create ? r.id() : id);
        if (pid == null || !pid.matches("[a-z0-9-]{2,30}")) throw ApiException.bad("요금제 아이디는 영문 소문자·숫자로 2자 이상이에요.");
        if (r.name() == null || r.name().isBlank()) throw ApiException.bad("요금제 이름을 넣어 주세요.");
        if (r.pricePerUser() == null || r.pricePerUser() < 0 || r.storagePerUserMb() == null || r.storagePerUserMb() < 1 || r.extra10gbPrice() == null || r.extra10gbPrice() < 0)
            throw ApiException.bad("요금과 용량을 확인해 주세요.");
        boolean exists = db.sql("SELECT count(*) FROM plans WHERE id = ?").param(pid).query(Integer.class).single() > 0;
        if (create && exists) throw ApiException.bad("이미 있는 요금제 아이디예요.");
        if (!create && !exists) throw ApiException.notFound("요금제를 찾지 못했어요.");
        db.sql("""
            INSERT INTO plans (id, name, price_per_user, storage_per_user_mb, extra_10gb_price, min_users, active, sort, memo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, price_per_user = EXCLUDED.price_per_user, storage_per_user_mb = EXCLUDED.storage_per_user_mb,
              extra_10gb_price = EXCLUDED.extra_10gb_price, min_users = EXCLUDED.min_users, active = EXCLUDED.active, sort = EXCLUDED.sort, memo = EXCLUDED.memo
            """).param(pid).param(r.name().trim()).param(r.pricePerUser()).param(r.storagePerUserMb()).param(r.extra10gbPrice())
            .param(r.minUsers() == null ? 1 : r.minUsers()).param(r.active() == null || r.active()).param(r.sort() == null ? 0 : r.sort()).param(r.memo()).update();
        records.audit("op:" + op.login(), null, create ? "console.plan.create" : "console.plan.update", "plan", pid, null);
    }

    /** 고객사 한 곳의 최근 기록 (감사 기록) */
    public List<Map<String, Object>> audit(String orgId) {
        return db.sql("SELECT at, person_id, action, kind, record_id FROM audit_log WHERE org_id = ? ORDER BY at DESC LIMIT 30").param(orgId).query((rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("at", rs.getObject("at", OffsetDateTime.class));
            m.put("by", rs.getString("person_id"));
            m.put("action", rs.getString("action"));
            m.put("kind", rs.getString("kind"));
            m.put("id", rs.getString("record_id"));
            return m;
        }).list();
    }

    @SuppressWarnings("unused")
    private static String text(JsonNode n, String f) {
        return n == null || !n.hasNonNull(f) ? "" : n.get(f).asText();
    }
}
