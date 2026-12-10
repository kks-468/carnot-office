package kr.carnot.office.file;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 첨부 정리.
 * - 서버가 켜질 때: 예전처럼 문서 안에 글자(data: 주소)로 들어 있던 첨부를 files 표로 옮겨요 (한 번 옮기면 다시 할 일이 없어요).
 * - 매일 새벽: 어떤 문서에도 남지 않은 파일을 지워요.
 */
@Component
public class FileMaintenance {
    private static final Logger log = LoggerFactory.getLogger(FileMaintenance.class);
    private final JdbcClient db;
    private final FileService files;

    public FileMaintenance(JdbcClient db, FileService files) {
        this.db = db;
        this.files = files;
    }

    record Old(String kind, String id, String org, String project, String name, String url) {}

    /** 영수증 사진(img)과 첨부(file 종류의 data)를 옮겨요. 시연 데이터를 넣은 뒤에 돌도록 ApplicationReady에서 해요. */
    @EventListener(ApplicationReadyEvent.class)
    public void migrate() {
        List<Old> rows = db.sql("""
            SELECT kind, id, org_id, project_id, coalesce(data->>'name', ''), coalesce(data->>'img', data->>'data') FROM records
            WHERE (kind = 'receipt' AND data->>'img' LIKE 'data:%') OR (kind = 'file' AND data->>'data' LIKE 'data:%')
            """).query((rs, i) -> new Old(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6))).list();
        int n = 0;
        for (Old o : rows) {
            Decoded d = decode(o.url());
            if (d == null || o.org() == null) continue;
            String name = o.name().isBlank() ? (o.kind().equals("receipt") ? "receipt-" + o.id() + ext(d.type()) : "file") : o.name();
            var m = files.insert(o.org(), o.project(), name, d.type(), d.bytes(), null);
            if (o.kind().equals("receipt")) {
                db.sql("UPDATE records SET data = jsonb_set(data, '{img}', to_jsonb(CAST(? AS text))) WHERE kind = 'receipt' AND id = ?")
                    .param("/api/files/" + m.id()).param(o.id()).update();
            } else {
                db.sql("UPDATE records SET data = (data - 'data') || jsonb_build_object('id', CAST(? AS text), 'size', CAST(? AS bigint), 'type', CAST(? AS text)) WHERE kind = 'file' AND id = ?")
                    .param(m.id()).param(m.size()).param(m.type()).param(o.id()).update();
            }
            n++;
        }
        if (n > 0) log.info("문서 안의 첨부 {}개를 파일 저장소로 옮겼어요.", n);
    }

    /** 매일 04:10 (서버 시간) */
    @Scheduled(cron = "0 10 4 * * *")
    public void cleanup() {
        int n = 0;
        for (String org : db.sql("SELECT DISTINCT org_id FROM files").query(String.class).list()) n += files.removeOrphans(org);
        if (n > 0) log.info("쓰지 않는 첨부 {}개를 지웠어요.", n);
    }

    record Decoded(String type, byte[] bytes) {}

    /** data:[종류][;base64],내용 */
    static Decoded decode(String url) {
        if (url == null || !url.startsWith("data:")) return null;
        int comma = url.indexOf(',');
        if (comma < 0) return null;
        String head = url.substring(5, comma);
        String body = url.substring(comma + 1);
        boolean b64 = head.endsWith(";base64");
        String type = (b64 ? head.substring(0, head.length() - 7) : head).split(";")[0];
        if (type.isBlank()) type = "application/octet-stream";
        try {
            byte[] bytes = b64 ? Base64.getDecoder().decode(body) : URLDecoder.decode(body, StandardCharsets.UTF_8).getBytes(StandardCharsets.UTF_8);
            return new Decoded(type, bytes);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static String ext(String type) {
        return switch (type) {
            case "image/png" -> ".png";
            case "image/jpeg" -> ".jpg";
            default -> "";
        };
    }
}
