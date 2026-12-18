package kr.carnot.office.account;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {
    private final JdbcClient db;

    public UserRepository(JdbcClient db) {
        this.db = db;
    }

    private UserRow map(ResultSet rs, int i) throws SQLException {
        return new UserRow(rs.getLong("id"), rs.getString("person_id"), rs.getString("org_id"), rs.getString("login"), rs.getString("email"),
            rs.getString("password_hash"), rs.getString("temp_hash"), rs.getObject("temp_expires_at", OffsetDateTime.class), rs.getString("status"),
            rs.getBoolean("admin"), rs.getInt("failed_count"), rs.getObject("locked_until", OffsetDateTime.class));
    }

    public Optional<UserRow> byLogin(String orgId, String login) {
        return db.sql("SELECT * FROM users WHERE org_id = ? AND login = ?").param(orgId).param(login).query(this::map).optional();
    }

    /** 회사 아이디 없이 로그인할 때: 모든 회사에서 이 아이디 (가입 대기 중인 빈 기관은 빼요) */
    public List<UserRow> allByLogin(String login) {
        return db.sql("SELECT u.* FROM users u JOIN organizations o ON o.id = u.org_id WHERE u.login = ? AND o.code NOT LIKE 'pending-%' ORDER BY u.id")
            .param(login).query(this::map).list();
    }

    public Optional<UserRow> byPerson(String personId) {
        return db.sql("SELECT * FROM users WHERE person_id = ?").param(personId).query(this::map).optional();
    }

    public List<UserRow> byOrg(String orgId) {
        return db.sql("SELECT * FROM users WHERE org_id = ?").param(orgId).query(this::map).list();
    }

    public long insert(String personId, String orgId, String login, String email, String passwordHash, String tempHash, OffsetDateTime tempExpires, String status, boolean admin) {
        return db.sql("""
            INSERT INTO users (person_id, org_id, login, email, password_hash, temp_hash, temp_expires_at, status, admin)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
            """).param(personId).param(orgId).param(login).param(email).param(passwordHash).param(tempHash).param(tempExpires).param(status).param(admin)
            .query(Long.class).single();
    }

    public void loginFailed(long id, boolean lock) {
        db.sql("UPDATE users SET failed_count = failed_count + 1, locked_until = CASE WHEN ? THEN now() + interval '10 minutes' ELSE locked_until END WHERE id = ?")
            .param(lock).param(id).update();
    }

    public void loginOk(long id) {
        db.sql("UPDATE users SET failed_count = 0, locked_until = NULL, last_login_at = now() WHERE id = ?").param(id).update();
    }

    public void setPassword(long id, String hash) {
        db.sql("UPDATE users SET password_hash = ?, temp_hash = NULL, temp_expires_at = NULL, status = '활성', failed_count = 0, locked_until = NULL WHERE id = ?")
            .param(hash).param(id).update();
    }

    public void setTemp(long id, String tempHash, OffsetDateTime expires, String status) {
        db.sql("UPDATE users SET temp_hash = ?, temp_expires_at = ?, status = ? WHERE id = ?").param(tempHash).param(expires).param(status).param(id).update();
    }

    /** 로그인 아이디 바꾸기 (같은 회사 안에서 겹치지 않는지는 AccountService가 먼저 확인해요) */
    public void setLogin(long id, String login) {
        db.sql("UPDATE users SET login = ? WHERE id = ?").param(login).param(id).update();
    }

    /** 계정 이메일 바꾸기 (임시 비밀번호 안내 메일을 받는 주소, 비우면 null) */
    public void setEmail(long id, String email) {
        db.sql("UPDATE users SET email = ? WHERE id = ?").param(email).param(id).update();
    }

    public void setStatus(long id, String status) {
        db.sql("UPDATE users SET status = ? WHERE id = ?").param(status).param(id).update();
    }

    public void delete(long id) {
        db.sql("DELETE FROM users WHERE id = ?").param(id).update();
    }
}
