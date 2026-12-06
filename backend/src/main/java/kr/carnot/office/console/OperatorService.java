package kr.carnot.office.console;

import java.time.OffsetDateTime;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.common.CarnotProperties;
import kr.carnot.office.common.Passwords;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 운영자 로그인. 운영자가 하나도 없으면 OPERATOR_LOGIN/OPERATOR_PASSWORD(시연 모드면 carnot/시연 비밀번호)로 첫 계정을 만들어요. */
@Service
@Order(10)
public class OperatorService implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(OperatorService.class);
    private final JdbcClient db;
    private final PasswordEncoder enc;
    private final CarnotProperties props;

    public OperatorService(JdbcClient db, PasswordEncoder enc, CarnotProperties props) {
        this.db = db;
        this.enc = enc;
        this.props = props;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (db.sql("SELECT count(*) FROM operators").query(Integer.class).single() > 0) return;
        var op = props.operator();
        String login = op == null ? "" : op.login();
        String pw = op == null ? "" : op.password();
        String name = op == null || op.name() == null ? "Carnot 운영자" : op.name();
        if ((login == null || login.isBlank()) && props.demo().enabled()) {
            login = "carnot";
            pw = props.demo().password();
            log.warn("시연용 운영자 계정을 만들었어요: carnot / (시연 비밀번호). 운영에서는 OPERATOR_LOGIN·OPERATOR_PASSWORD를 넣고 DEMO_SEED를 끄세요.");
        }
        if (login == null || login.isBlank() || pw == null || pw.isBlank()) {
            log.warn("운영자 계정이 없어요. OPERATOR_LOGIN·OPERATOR_PASSWORD 환경 변수를 넣고 다시 시작하면 만들어져요.");
            return;
        }
        db.sql("INSERT INTO operators (login, name, password_hash) VALUES (?, ?, ?)").param(login.trim().toLowerCase()).param(name).param(enc.encode(pw)).update();
    }

    @Transactional(noRollbackFor = ApiException.class)
    public OperatorUser login(String login, String password) {
        record Row(long id, String login, String name, String hash, boolean active, int fails, OffsetDateTime locked) {}
        var r = db.sql("SELECT * FROM operators WHERE login = ?").param(login == null ? "" : login.trim().toLowerCase())
            .query((rs, i) -> new Row(rs.getLong("id"), rs.getString("login"), rs.getString("name"), rs.getString("password_hash"), rs.getBoolean("active"),
                rs.getInt("failed_count"), rs.getObject("locked_until", OffsetDateTime.class))).optional().orElse(null);
        if (r == null || !r.active()) {
            enc.matches(password == null ? "" : password, "$2a$12$C6UzMDM.H6dfI/f/IKcEeO5X1oQyCq0B1bWb9j6s8w8Fq5r8kq4cS");
            throw ApiException.bad("아이디 또는 비밀번호를 확인해 주세요.");
        }
        if (r.locked() != null && r.locked().isAfter(OffsetDateTime.now()))
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "locked", "여러 번 틀려 잠시 잠겼어요. 10분 뒤 다시 해 주세요.");
        if (password == null || !enc.matches(password, r.hash())) {
            db.sql("UPDATE operators SET failed_count = failed_count + 1, locked_until = CASE WHEN failed_count + 1 >= 5 THEN now() + interval '10 minutes' END WHERE id = ?")
                .param(r.id()).update();
            throw ApiException.bad("아이디 또는 비밀번호를 확인해 주세요.");
        }
        db.sql("UPDATE operators SET failed_count = 0, locked_until = NULL, last_login_at = now() WHERE id = ?").param(r.id()).update();
        return new OperatorUser(r.id(), r.login(), r.name());
    }

    @Transactional
    public void changePassword(OperatorUser me, String current, String next) {
        String hash = db.sql("SELECT password_hash FROM operators WHERE id = ?").param(me.id()).query(String.class).single();
        if (current == null || !enc.matches(current, hash)) throw ApiException.bad("지금 비밀번호가 맞지 않아요.");
        Passwords.require(next);
        db.sql("UPDATE operators SET password_hash = ? WHERE id = ?").param(enc.encode(next)).param(me.id()).update();
    }

    public boolean active(long id) {
        return db.sql("SELECT active FROM operators WHERE id = ?").param(id).query(Boolean.class).optional().orElse(false);
    }
}
