package kr.carnot.office.mail;

import java.nio.charset.StandardCharsets;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.common.crypto.DataCipher;
import kr.carnot.office.security.CurrentUser;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * 메일 서명: 직원마다 하나, 본인만 읽고 고쳐요 (관리자도 남의 서명은 못 봐요).
 * - 서명은 글자(줄바꿈 포함) 그대로 저장하고, 화면이 새 메일·답장 본문 아래에 넣어 줘요. 넣은 뒤에도 본문에서 고칠 수 있어요.
 * - 전화번호 같은 개인정보가 들어가서 DATA_KEY로 암호화해 둬요 (키가 없으면 enc = 0 으로 그대로).
 */
@Service
public class MailSignatureService {
    /** 서명 최대 길이 (글자 수). 메일 아래 몇 줄이면 충분해요. */
    public static final int MAX = 2000;

    private final JdbcClient db;
    private final DataCipher cipher;

    public MailSignatureService(JdbcClient db, DataCipher cipher) {
        this.db = db;
        this.cipher = cipher;
    }

    /** 서명 설정: text = 서명 글, onNew = 새 메일에 넣기, onReply = 답장·전달에 넣기 */
    public record Signature(String text, boolean onNew, boolean onReply) {
        static final Signature EMPTY = new Signature("", true, true);
    }

    /** 내 서명 (없으면 빈 서명) */
    public Signature get(CurrentUser u) {
        return db.sql("SELECT body, enc, on_new, on_reply FROM mail_signatures WHERE person_id = ?").param(u.personId())
            .query((rs, i) -> new Signature(new String(cipher.open(rs.getInt(2), rs.getBytes(1)), StandardCharsets.UTF_8), rs.getBoolean(3), rs.getBoolean(4)))
            .optional().orElse(Signature.EMPTY);
    }

    /** 내 서명 저장 (빈 글이면 지워요) */
    public Signature save(CurrentUser u, Signature s) {
        String text = s.text() == null ? "" : s.text().replace("\r\n", "\n").strip();
        if (text.length() > MAX) throw ApiException.bad("서명은 " + MAX + "자까지 넣을 수 있어요.");
        if (text.isEmpty()) {
            db.sql("DELETE FROM mail_signatures WHERE person_id = ?").param(u.personId()).update();
            return new Signature("", s.onNew(), s.onReply());
        }
        DataCipher.Sealed sealed = cipher.seal(text.getBytes(StandardCharsets.UTF_8));
        db.sql("""
            INSERT INTO mail_signatures (person_id, org_id, body, enc, on_new, on_reply) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (person_id) DO UPDATE SET body = EXCLUDED.body, enc = EXCLUDED.enc, on_new = EXCLUDED.on_new,
              on_reply = EXCLUDED.on_reply, updated_at = now()
            """).param(u.personId()).param(u.orgId()).param(sealed.data()).param(sealed.enc()).param(s.onNew()).param(s.onReply()).update();
        return new Signature(text, s.onNew(), s.onReply());
    }

    /** 직원 계정을 지울 때 서명도 지워요 */
    public void deleteOf(String personId) {
        db.sql("DELETE FROM mail_signatures WHERE person_id = ?").param(personId).update();
    }
}
