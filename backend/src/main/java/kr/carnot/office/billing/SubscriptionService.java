package kr.carnot.office.billing;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import kr.carnot.office.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * 고객사 구독과 사용량: 인원 한도, 용량 한도, 사용 중지.
 * 요금 = 계약 인원 × 1명당 요금 + 추가 용량(10GB 단위) × 단가. 용량 한도 = 계약 인원 × 1명당 용량 + 추가 용량.
 */
@Service
public class SubscriptionService {
    public static final long MB = 1024L * 1024;
    public static final long GB10 = 10L * 1024 * MB;
    public static final String TRIAL = "체험", ACTIVE = "사용 중", SUSPENDED = "중지", CANCELED = "해지";

    private final JdbcClient db;
    /** 저장할 때마다 전체 용량을 세지 않도록 1분 동안 기억해요 */
    private final java.util.concurrent.ConcurrentHashMap<String, long[]> storageCache = new java.util.concurrent.ConcurrentHashMap<>();

    long storageCached(String orgId) {
        long now = System.currentTimeMillis();
        long[] c = storageCache.get(orgId);
        if (c != null && now - c[1] < 60_000) return c[0];
        long v = usage(orgId).storage();
        storageCache.put(orgId, new long[] {v, now});
        return v;
    }

    /** 구독 범위 (업무지원·기관설정은 언제나) */
    public static final List<String> FEATURES = List.of("mail", "consortium", "research", "service");
    public static final Map<String, String> FEATURE_NAME = Map.of("mail", "메일", "consortium", "연구단 관리", "research", "연구 관리", "service", "용역관리");

    /** 이 회사가 쓰는 기능. 구독이 없으면 모두 (가입 직후 등) */
    public List<String> features(String orgId) {
        String f = db.sql("SELECT features FROM subscriptions WHERE org_id = ?").param(orgId).query(String.class).optional().orElse(String.join(",", FEATURES));
        return FEATURES.stream().filter(x -> ("," + f + ",").contains("," + x + ",")).toList();
    }

    public boolean has(String orgId, String feature) {
        return features(orgId).contains(feature);
    }

    /** 이 기능을 구독하지 않았으면 막아요 */
    public void checkFeature(String orgId, String feature) {
        if (!has(orgId, feature))
            throw new ApiException(HttpStatus.FORBIDDEN, "feature", FEATURE_NAME.get(feature) + " 기능은 구독하지 않았어요. 기관 관리자에게 문의해 주세요.");
    }

    public void setFeatures(String orgId, List<String> list) {
        String f = String.join(",", FEATURES.stream().filter(x -> list != null && list.contains(x)).toList());
        int n = db.sql("UPDATE subscriptions SET features = ?, updated_at = now() WHERE org_id = ?").param(f).param(orgId).update();
        if (n == 0) throw ApiException.bad("구독 정보가 없어요. 먼저 구독을 저장해 주세요.");
    }

    public SubscriptionService(JdbcClient db) {
        this.db = db;
    }

    public record Plan(String id, String name, int pricePerUser, int storagePerUserMb, int extra10gbPrice, int minUsers, boolean active, int sort, String memo) {}

    public record Sub(String orgId, Plan plan, int seats, int extra10gb, String status, LocalDate startedOn, LocalDate endsOn, String memo) {
        public long storageLimit() {
            return seats * (long) plan.storagePerUserMb() * MB + extra10gb * GB10;
        }

        public long monthly() {
            return (long) seats * plan.pricePerUser() + (long) extra10gb * plan.extra10gbPrice();
        }

        /** 지금 쓸 수 있는지까지 따진 상태: 체험 기간이 지나면 '체험 끝' */
        public String effective() {
            if (TRIAL.equals(status) && endsOn != null && endsOn.isBefore(LocalDate.now())) return "체험 끝";
            if (ACTIVE.equals(status) && endsOn != null && endsOn.isBefore(LocalDate.now())) return "결제 지남";
            return status;
        }

        public boolean blocked() {
            String e = effective();
            return SUSPENDED.equals(e) || CANCELED.equals(e) || "체험 끝".equals(e);
        }
    }

    public record Usage(int users, long storage) {}

    public List<Plan> plans() {
        return db.sql("SELECT * FROM plans ORDER BY sort, id").query((rs, i) -> new Plan(rs.getString("id"), rs.getString("name"), rs.getInt("price_per_user"),
            rs.getInt("storage_per_user_mb"), rs.getInt("extra_10gb_price"), rs.getInt("min_users"), rs.getBoolean("active"), rs.getInt("sort"), rs.getString("memo"))).list();
    }

    public Optional<Sub> get(String orgId) {
        return db.sql("""
            SELECT s.*, p.name, p.price_per_user, p.storage_per_user_mb, p.extra_10gb_price, p.min_users, p.active, p.sort, p.memo AS pmemo
            FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.org_id = ?
            """).param(orgId).query((rs, i) -> new Sub(rs.getString("org_id"),
            new Plan(rs.getString("plan_id"), rs.getString("name"), rs.getInt("price_per_user"), rs.getInt("storage_per_user_mb"), rs.getInt("extra_10gb_price"),
                rs.getInt("min_users"), rs.getBoolean("active"), rs.getInt("sort"), rs.getString("pmemo")),
            rs.getInt("seats"), rs.getInt("extra_10gb"), rs.getString("status"), rs.getObject("started_on", LocalDate.class), rs.getObject("ends_on", LocalDate.class),
            rs.getString("memo"))).optional();
    }

    /** 계정 수(중지 제외)와 저장 용량(문서·설정·첨부 바이트 합 — 문서 크기는 저장할 때 bytes 칸에 적어 둔 값) */
    public Usage usage(String orgId) {
        int users = db.sql("SELECT count(*) FROM users WHERE org_id = ? AND status <> '중지'").param(orgId).query(Integer.class).single();
        long storage = db.sql("""
            SELECT coalesce((SELECT sum(bytes) FROM records WHERE org_id = :o), 0)
                 + coalesce((SELECT sum(bytes) FROM org_docs WHERE org_id = :o), 0)
                 + coalesce((SELECT sum(size) FROM files WHERE org_id = :o), 0)
            """).param("o", orgId).query(Long.class).single();
        return new Usage(users, storage);
    }

    /** 모든 고객사의 사용량 (운영자 콘솔) */
    public Map<String, Usage> usageAll() {
        Map<String, Usage> m = new LinkedHashMap<>();
        db.sql("""
            SELECT o.id,
              (SELECT count(*) FROM users u WHERE u.org_id = o.id AND u.status <> '중지') AS users,
              coalesce((SELECT sum(r.bytes) FROM records r WHERE r.org_id = o.id), 0)
                + coalesce((SELECT sum(d.bytes) FROM org_docs d WHERE d.org_id = o.id), 0)
                + coalesce((SELECT sum(f.size) FROM files f WHERE f.org_id = o.id), 0) AS storage
            FROM organizations o
            """).query((rs, i) -> m.put(rs.getString(1), new Usage(rs.getInt(2), rs.getLong(3)))).list();
        return m;
    }

    public void startTrial(String orgId) {
        db.sql("INSERT INTO subscriptions (org_id, plan_id, seats, status, ends_on) VALUES (?, 'trial', 10, ?, CURRENT_DATE + 30) ON CONFLICT DO NOTHING")
            .param(orgId).param(TRIAL).update();
    }

    public void put(String orgId, String planId, int seats, int extra10gb, String status, LocalDate endsOn, String memo) {
        db.sql("""
            INSERT INTO subscriptions (org_id, plan_id, seats, extra_10gb, status, ends_on, memo) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (org_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, seats = EXCLUDED.seats, extra_10gb = EXCLUDED.extra_10gb,
              status = EXCLUDED.status, ends_on = EXCLUDED.ends_on, memo = EXCLUDED.memo, updated_at = now()
            """).param(orgId).param(planId).param(seats).param(extra10gb).param(status).param(endsOn).param(memo).update();
    }

    // ---- 막기 ----

    static ApiException blockedError(Sub s) {
        String m = switch (s.effective()) {
            case "체험 끝" -> "무료 체험 기간이 끝났어요. 계속 쓰려면 Carnot office 고객센터로 구독을 신청해 주세요.";
            case CANCELED -> "구독이 해지된 회사예요. Carnot office 고객센터로 문의해 주세요.";
            default -> "사용이 중지된 회사예요. Carnot office 고객센터로 문의해 주세요.";
        };
        return new ApiException(HttpStatus.FORBIDDEN, "subscription", m);
    }

    /** 로그인할 수 있는 회사인지 */
    public void checkUsable(String orgId) {
        get(orgId).filter(Sub::blocked).ifPresent(s -> {
            throw blockedError(s);
        });
    }

    public boolean usable(String orgId) {
        return get(orgId).map(s -> !s.blocked()).orElse(true);
    }

    /** 계정을 하나 더 만들거나 다시 켤 수 있는지 */
    public void checkSeat(String orgId) {
        var s = get(orgId).orElse(null);
        if (s == null) return;
        if (s.blocked()) throw blockedError(s);
        int used = usage(orgId).users();
        if (used >= s.seats())
            throw ApiException.bad("계약 인원(" + s.seats() + "명)을 모두 썼어요. 인원을 늘리려면 기관설정 → 구독·용량에서 확인하고 Carnot office에 요청해 주세요.");
    }

    /** 저장 공간이 남았는지 (지우기는 언제나 돼요) */
    public void checkStorage(String orgId) {
        var s = get(orgId).orElse(null);
        if (s == null) return;
        if (storageCached(orgId) >= s.storageLimit())
            throw new ApiException(HttpStatus.INSUFFICIENT_STORAGE, "storage", "저장 공간을 모두 썼어요. 필요 없는 첨부를 지우거나 용량을 늘려 주세요 (기관설정 → 구독·용량).");
    }
}
