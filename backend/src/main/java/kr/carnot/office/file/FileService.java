package kr.carnot.office.file;

import java.security.SecureRandom;
import java.util.List;
import java.util.Set;
import kr.carnot.office.billing.SubscriptionService;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.common.crypto.DataCipher;
import kr.carnot.office.security.CurrentUser;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * 첨부 파일 저장소. 문서(JSON)에는 {id,name,type,size}만 두고 내용은 files 표에 따로 둬요.
 * 그래서 /api/state가 첨부 내용을 싣지 않고, 화면은 필요할 때만 /api/files/{id}로 받아요.
 */
@Service
public class FileService {
    public static final long MAX = 20L * 1024 * 1024;
    /** 문서 안에서 파일 id를 찾을 때 쓰는 모양 */
    public static final String ID_PATTERN = "fl_[A-Za-z0-9]{20}";
    private static final String CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    private static final SecureRandom RND = new SecureRandom();
    /** 브라우저에서 바로 열어도 안전한 종류 (나머지는 내려받기로만) */
    private static final Set<String> INLINE = Set.of("image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf");

    private final JdbcClient db;
    private final SubscriptionService subs;
    private final DataCipher cipher;

    public FileService(JdbcClient db, SubscriptionService subs, DataCipher cipher) {
        this.db = db;
        this.subs = subs;
        this.cipher = cipher;
    }

    public record Meta(String id, String name, String type, long size) {}
    public record Blob(String name, String type, byte[] data, boolean inline) {}

    public static String newId() {
        StringBuilder sb = new StringBuilder("fl_");
        for (int i = 0; i < 20; i++) sb.append(CHARS.charAt(RND.nextInt(CHARS.length())));
        return sb.toString();
    }

    /** 올리기: 크기·저장 공간을 확인하고, 연구단 과제 첨부면 그 과제 참여 기관인지 봐요. */
    public Meta put(CurrentUser u, String name, String type, byte[] data, String projectId) {
        if (data == null || data.length == 0) throw ApiException.bad("빈 파일이에요.");
        if (data.length > MAX) throw ApiException.bad("파일은 20MB까지 올릴 수 있어요.");
        subs.checkStorage(u.orgId());
        String pid = projectId == null || projectId.isBlank() ? null : projectId;
        if (pid != null && !participates(u.orgId(), pid)) throw ApiException.forbidden("이 과제에 파일을 올릴 수 없어요.");
        return insert(u.orgId(), pid, name, type, data, u.personId());
    }

    /** 저장 (권한 확인 없이 — 옮기기·시연 데이터용) */
    public Meta insert(String orgId, String projectId, String name, String type, byte[] data, String by) {
        String id = newId();
        String nm = clean(name);
        String tp = type == null || type.isBlank() || !type.matches("[\\w.+-]+/[\\w.+-]+") ? "application/octet-stream" : type.toLowerCase();
        // 내용은 DATA_KEY로 암호화해서 저장해요 (size는 원래 크기 — 용량 계산용)
        DataCipher.Sealed sealed = cipher.seal(data);
        db.sql("INSERT INTO files (id, org_id, project_id, name, type, size, data, enc, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
            .params(id, orgId, projectId, nm, tp, (long) data.length, sealed.data(), sealed.enc(), by).update();
        return new Meta(id, nm, tp, data.length);
    }

    /** 받기: 올린 기관이거나, 과제 첨부면 그 과제에 수락한 참여 기관만 */
    public Blob get(CurrentUser u, String id) {
        if (id == null || !id.matches(ID_PATTERN)) throw ApiException.notFound("파일이 없어요.");
        record Row(String org, String project, String name, String type, byte[] data, int enc) {}
        Row r = db.sql("SELECT org_id, project_id, name, type, data, enc FROM files WHERE id = ?").param(id)
            .query((rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getBytes(5), rs.getInt(6))).optional()
            .orElseThrow(() -> ApiException.notFound("파일이 없어요."));
        boolean ok = r.org().equals(u.orgId()) || (r.project() != null && participates(u.orgId(), r.project()));
        if (!ok) throw ApiException.notFound("파일이 없어요.");
        return new Blob(r.name(), r.type(), cipher.open(r.enc(), r.data()), INLINE.contains(r.type()));
    }

    /** 기관이 쓰는 첨부 용량 (바이트) */
    public long bytes(String orgId) {
        return db.sql("SELECT coalesce(sum(size), 0) FROM files WHERE org_id = ?").param(orgId).query(Long.class).single();
    }

    /** 어떤 문서에도 이름이 남지 않은 파일을 지워요 (올린 지 하루 지난 것만 — 저장 전에 지우지 않게). */
    public int removeOrphans(String orgId) {
        List<String> used = db.sql("""
            SELECT DISTINCT m[1] FROM records r, regexp_matches(r.data::text, ?, 'g') AS m WHERE r.org_id = ?
            """).param("(" + ID_PATTERN + ")").param(orgId).query(String.class).list();
        List<String> old = db.sql("SELECT id FROM files WHERE org_id = ? AND created_at < now() - interval '1 day'")
            .param(orgId).query(String.class).list();
        Set<String> keep = Set.copyOf(used);
        int n = 0;
        for (String id : old) if (!keep.contains(id)) n += db.sql("DELETE FROM files WHERE id = ?").param(id).update();
        return n;
    }

    public void removeOrg(String orgId) {
        db.sql("DELETE FROM files WHERE org_id = ?").param(orgId).update();
    }

    private boolean participates(String orgId, String projectId) {
        return db.sql("SELECT count(*) FROM project_orgs WHERE project_id = ? AND org_id = ? AND status = '수락'")
            .param(projectId).param(orgId).query(Integer.class).single() > 0
            || db.sql("SELECT count(*) FROM records WHERE kind = 'project' AND id = ? AND org_id = ?")
            .param(projectId).param(orgId).query(Integer.class).single() > 0;
    }

    private static String clean(String name) {
        String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", "_").trim();
        if (n.isEmpty()) n = "file";
        return n.length() > 200 ? n.substring(n.length() - 200) : n;
    }
}
