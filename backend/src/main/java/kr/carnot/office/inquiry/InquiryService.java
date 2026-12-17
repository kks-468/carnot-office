package kr.carnot.office.inquiry;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.regex.Pattern;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.common.crypto.DataCipher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** 도입문의: 누구나 남기고, 운영자만 봐요. */
@Service
public class InquiryService {
    static final Pattern MAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    public static final List<String> STATUSES = List.of("새 문의", "연락함", "개설함", "보류");

    public record BizFile(String name, String type, String data) {}

    public record Req(String orgName, String orgType, String contactName, String phone, String email, Integer usersEst, List<String> features, String message,
                      boolean agree, String website, String bizNumber, BizFile bizFile) {}

    static final long MAX_FILE = 10L * 1024 * 1024;
    static final List<String> FILE_TYPES = List.of("application/pdf", "image/jpeg", "image/png");

    public record File(String name, String type, byte[] data) {}

    public record Row(long id, String orgName, String orgType, String contactName, String phone, String email, Integer usersEst, String features, String message,
                      String status, String opMemo, String orgId, OffsetDateTime createdAt, OffsetDateTime updatedAt,
                      String bizNumber, String bizFileName) {}

    private final JdbcClient db;
    private final DataCipher cipher;

    public InquiryService(JdbcClient db, DataCipher cipher) {
        this.db = db;
        this.cipher = cipher;
    }

    private static String t(String s, int max, String label) {
        String v = s == null ? "" : s.trim();
        if (v.length() > max) throw ApiException.bad(label + "이(가) 너무 길어요.");
        return v;
    }

    public void create(Req r, String ip) {
        // 사람 눈에 안 보이는 칸(website)이 채워졌으면 자동 등록 프로그램이에요. 받은 척만 해요.
        if (r.website() != null && !r.website().isBlank()) return;
        String org = t(r.orgName(), 100, "기관명");
        String name = t(r.contactName(), 50, "담당자 이름");
        String email = t(r.email(), 120, "이메일");
        if (org.isEmpty()) throw ApiException.bad("기관명을 입력해 주세요.");
        if (name.isEmpty()) throw ApiException.bad("담당자 이름을 입력해 주세요.");
        if (!MAIL.matcher(email).matches()) throw ApiException.bad("이메일을 확인해 주세요.");
        if (!r.agree()) throw ApiException.bad("개인정보 수집·이용에 동의해 주세요.");
        String biz = r.bizNumber() == null ? "" : r.bizNumber().replaceAll("[^0-9]", "");
        if (biz.length() != 10) throw ApiException.bad("사업자등록번호 10자리를 입력해 주세요.");
        if (r.bizFile() == null || r.bizFile().data() == null || r.bizFile().data().isBlank()) throw ApiException.bad("사업자등록증을 첨부해 주세요.");
        String ftype = r.bizFile().type() == null ? "" : r.bizFile().type().toLowerCase();
        if (!FILE_TYPES.contains(ftype)) throw ApiException.bad("사업자등록증은 PDF·JPG·PNG 파일만 올릴 수 있어요.");
        byte[] file;
        try {
            file = java.util.Base64.getDecoder().decode(r.bizFile().data().replaceFirst("^data:[^,]*,", ""));
        } catch (IllegalArgumentException e) {
            throw ApiException.bad("사업자등록증 파일을 읽지 못했어요.");
        }
        if (file.length == 0 || file.length > MAX_FILE) throw ApiException.bad("사업자등록증 파일은 10MB까지 올릴 수 있어요.");
        String fname = t(r.bizFile().name(), 200, "파일 이름").replaceAll("[\\\\/\\r\\n\\x00]", "_");
        Integer users = r.usersEst();
        if (users != null && (users < 1 || users > 100000)) throw ApiException.bad("사용 인원을 확인해 주세요.");
        // 같은 곳에서 한 시간에 5건까지
        long recent = db.sql("SELECT count(*) FROM inquiries WHERE ip = ? AND created_at > now() - interval '1 hour'").param(ip).query(Long.class).single();
        if (recent >= 5) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "slow", "문의가 많아요. 잠시 뒤 다시 남겨 주세요.");
        // 사업자등록증은 DATA_KEY로 암호화해서 저장해요
        DataCipher.Sealed sealed = cipher.seal(file);
        String feats = r.features() == null ? "" : String.join(",", r.features().stream().filter(List.of("mail", "consortium", "research", "service")::contains).toList());
        db.sql("""
            INSERT INTO inquiries (org_name, org_type, contact_name, phone, email, users_est, features, message, ip, biz_number, biz_file_name, biz_file_type, biz_file, biz_file_enc)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
            .param(org).param(t(r.orgType(), 30, "기관 종류")).param(name).param(t(r.phone(), 30, "연락처")).param(email)
            .param(users).param(feats).param(t(r.message(), 3000, "문의 내용")).param(ip)
            .param(biz).param(fname.isEmpty() ? "사업자등록증" : fname).param(ftype).param(sealed.data()).param(sealed.enc()).update();
    }

    public List<Row> list() {
        return db.sql("""
            SELECT id, org_name, org_type, contact_name, phone, email, users_est, features, message, status, op_memo, org_id, created_at, updated_at,
                   biz_number, biz_file_name
            FROM inquiries ORDER BY created_at DESC LIMIT 500""")
            .query((rs, i) -> new Row(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                (Integer) rs.getObject(7), rs.getString(8), rs.getString(9), rs.getString(10), rs.getString(11), rs.getString(12),
                rs.getObject(13, OffsetDateTime.class), rs.getObject(14, OffsetDateTime.class), rs.getString(15), rs.getString(16))).list();
    }

    /** 사업자등록증 파일 (운영자만) */
    public File bizFile(long id) {
        return db.sql("SELECT biz_file_name, biz_file_type, biz_file, biz_file_enc FROM inquiries WHERE id = ? AND biz_file IS NOT NULL").param(id)
            .query((rs, i) -> new File(rs.getString(1), rs.getString(2), cipher.open(rs.getInt(4), rs.getBytes(3)))).optional()
            .orElseThrow(() -> ApiException.notFound("첨부 파일이 없어요."));
    }

    public long countNew() {
        return db.sql("SELECT count(*) FROM inquiries WHERE status = '새 문의'").query(Long.class).single();
    }

    public void update(long id, String status, String memo) {
        if (status != null && !STATUSES.contains(status)) throw ApiException.bad("상태를 확인해 주세요.");
        int n = db.sql("UPDATE inquiries SET status = coalesce(?, status), op_memo = coalesce(?, op_memo), updated_at = now() WHERE id = ?")
            .param(status).param(memo).param(id).update();
        if (n == 0) throw ApiException.notFound("문의를 찾지 못했어요.");
    }

    public void opened(long id, String orgId) {
        db.sql("UPDATE inquiries SET status = '개설함', org_id = ?, updated_at = now() WHERE id = ?").param(orgId).param(id).update();
    }

}
