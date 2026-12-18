package kr.carnot.office.account;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.OffsetDateTime;
import java.util.regex.Pattern;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.common.Ids;
import kr.carnot.office.security.CurrentUser;
import kr.carnot.office.store.Kind;
import kr.carnot.office.store.RecordRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 기관 관리자가 직원 계정을 만들고 · 멈추고 · 지워요. */
@Service
public class AccountService {
    public static final Pattern LOGIN = Pattern.compile("^[a-z0-9._-]{3,40}$");

    private final UserRepository users;
    private final RecordRepository records;
    private final PasswordEncoder enc;
    private final ObjectMapper om;
    private final Mailer mailer;
    private final kr.carnot.office.billing.SubscriptionService subs;
    private final kr.carnot.office.mail.MailAdmin mail;
    private final kr.carnot.office.mail.MailSignatureService signatures;

    public AccountService(UserRepository users, RecordRepository records, PasswordEncoder enc, ObjectMapper om, Mailer mailer, kr.carnot.office.billing.SubscriptionService subs,
                          kr.carnot.office.mail.MailAdmin mail, kr.carnot.office.mail.MailSignatureService signatures) {
        this.mail = mail;
        this.signatures = signatures;
        this.subs = subs;
        this.users = users;
        this.records = records;
        this.enc = enc;
        this.om = om;
        this.mailer = mailer;
    }

    static void requireAdmin(CurrentUser me) {
        if (!me.admin()) throw ApiException.forbidden("기관 관리자만 할 수 있어요.");
    }

    public record Created(ObjectNode person, String tempPassword) {}

    /** 관리자가 정해 주는 비밀번호: 6자 이상 (직원이 스스로 바꿀 때는 영문+숫자 8자 이상 규칙) */
    static String adminPassword(String pw) {
        if (pw == null || pw.isBlank()) return null;
        if (pw.length() < 6 || pw.length() > 100) throw ApiException.bad("비밀번호는 6자 이상으로 정해 주세요.");
        return pw;
    }

    /**
     * 직원 계정 만들기: 구성원 문서 + 계정.
     * 관리자가 비밀번호(password)를 정해 주면 바로 쓸 수 있는 계정, 비우면 임시 비밀번호(14일)로 첫 로그인 때 새로 정해요.
     */
    @Transactional
    public Created create(CurrentUser me, ObjectNode person) {
        requireAdmin(me);
        String name = text(person, "name");
        String login = text(person, "login").toLowerCase();
        if (name.isEmpty()) throw ApiException.bad("이름을 입력해 주세요.");
        if (!LOGIN.matcher(login).matches()) throw ApiException.bad("아이디는 영문 소문자·숫자·점(.)으로 3자 이상 입력해 주세요.");
        if (users.byLogin(me.orgId(), login).isPresent()) throw ApiException.bad("이미 쓰는 아이디예요.");
        String pw = adminPassword(text(person, "password"));
        subs.checkSeat(me.orgId());
        String id = text(person, "id");
        if (id.isEmpty() || records.find(Kind.PERSON, id).isPresent()) id = "p" + Ids.next();
        ObjectNode p = person.deepCopy();
        p.put("id", id);
        p.put("org", me.orgId());
        p.remove("acct");
        p.remove("login");
        p.remove("admin");
        p.remove("password");
        records.upsert(Kind.PERSON, id, me.orgId(), null, p, me.personId());
        String temp = pw == null ? Ids.tempPassword() : null;
        String email = text(person, "email");
        if (pw == null)
            users.insert(id, me.orgId(), login, email.isEmpty() ? null : email, null, enc.encode(temp), OffsetDateTime.now().plusDays(14), UserRow.INVITED, false);
        else
            users.insert(id, me.orgId(), login, email.isEmpty() ? null : email, enc.encode(pw), null, null, UserRow.ACTIVE, false);
        records.audit(me.personId(), me.orgId(), "account.create", "person", id, null);
        if (subs.has(me.orgId(), "mail")) mail.provisionQuietly(id, me.orgId());
        if (!email.isEmpty() && temp != null) mailer.send(email, "[Carnot office] 계정이 만들어졌어요",
            name + "님, 계정이 만들어졌어요.\n아이디: " + login + "\n임시 비밀번호: " + temp + "\n회사 주소에서 이 아이디와 임시 비밀번호로 로그인하면 새 비밀번호를 정해요. (14일 안에)");
        ObjectNode out = p.deepCopy();
        out.put("login", login);
        out.put("acct", pw == null ? UserRow.INVITED : UserRow.ACTIVE);
        return new Created(out, temp);
    }

    /** 계정 상태 바꾸기: 활성(승인·재개) · 중지 */
    @Transactional
    public void setStatus(CurrentUser me, String personId, String status) {
        requireAdmin(me);
        if (!UserRow.ACTIVE.equals(status) && !UserRow.STOPPED.equals(status)) throw ApiException.bad("바꿀 수 없는 상태예요.");
        var u = mine(me, personId);
        if (u.personId().equals(me.personId())) throw ApiException.bad("내 계정은 바꿀 수 없어요.");
        if (UserRow.INVITED.equals(u.status())) throw ApiException.bad("아직 첫 로그인을 하지 않은 계정이에요.");
        if (UserRow.ACTIVE.equals(status) && u.passwordHash() == null) throw ApiException.bad("비밀번호를 정하지 않은 계정이에요.");
        // 중지했던 계정을 다시 켜거나 가입 신청을 승인하면 계약 인원을 하나 더 써요
        if (UserRow.ACTIVE.equals(status) && UserRow.STOPPED.equals(u.status())) subs.checkSeat(me.orgId());
        if (UserRow.ACTIVE.equals(status) && UserRow.REQUESTED.equals(u.status())) subs.checkSeat(me.orgId());
        users.setStatus(u.id(), status);
        records.audit(me.personId(), me.orgId(), "account.status", "person", personId, om.createObjectNode().put("status", status));
    }

    /** 관리자가 직원 비밀번호를 다시 정해요 (잠김·임시 비밀번호도 풀리고 바로 쓸 수 있어요). */
    @Transactional
    public void setPassword(CurrentUser me, String personId, String password) {
        requireAdmin(me);
        String pw = adminPassword(password);
        if (pw == null) throw ApiException.bad("새 비밀번호를 넣어 주세요.");
        var u = mine(me, personId);
        if (u.admin() && !u.personId().equals(me.personId())) throw ApiException.bad("다른 관리자 계정의 비밀번호는 바꿀 수 없어요.");
        if (UserRow.REQUESTED.equals(u.status())) throw ApiException.bad("가입 신청을 먼저 승인해 주세요.");
        if (UserRow.STOPPED.equals(u.status())) throw ApiException.bad("사용 중지한 계정이에요. 먼저 다시 켜 주세요.");
        users.setPassword(u.id(), enc.encode(pw));
        records.audit(me.personId(), me.orgId(), "account.password", "person", personId, null);
    }

    /** 계정 정보 수정 결과: 바뀐 뒤의 아이디·이메일 */
    public record Updated(String login, String email) {}

    static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    /**
     * 관리자가 직원 계정 정보(로그인 아이디·이메일)를 고쳐요. null인 칸은 그대로 둬요.
     * - 아이디 규칙은 계정 만들 때와 같아요 (영문 소문자·숫자·점·밑줄·하이픈 3~40자, 회사 안에서 겹치지 않기).
     *   직원은 다음 로그인부터 새 아이디를 써요. 비밀번호·상태·회사 아이디는 그대로예요.
     * - 회사 메일 주소(아이디@도메인)는 바꾸지 않아요: 바깥 사람들이 이미 아는 주소라서요. 메일함은 사람(personId)에 묶여 그대로 열려요.
     * - 다른 관리자의 아이디는 바꿀 수 없어요 (내 아이디는 바꿀 수 있어요).
     * - 이름·부서·직위·직급 같은 구성원 정보는 /api/sync(구성원 문서)로 저장하고, 거기서도 관리자만 바꿀 수 있어요.
     */
    @Transactional
    public Updated update(CurrentUser me, String personId, String login, String email) {
        requireAdmin(me);
        var u = mine(me, personId);
        String nextLogin = u.login();
        if (login != null) {
            String next = login.trim().toLowerCase();
            if (!LOGIN.matcher(next).matches()) throw ApiException.bad("아이디는 영문 소문자·숫자·점(.)으로 3자 이상 입력해 주세요.");
            if (!next.equals(u.login())) {
                if (u.admin() && !u.personId().equals(me.personId())) throw ApiException.bad("다른 관리자 계정의 아이디는 바꿀 수 없어요.");
                if (users.byLogin(me.orgId(), next).isPresent()) throw ApiException.bad("이미 쓰는 아이디예요.");
                users.setLogin(u.id(), next);
                // 아이디는 비밀 정보가 아니라서 바꾸기 전·후를 기록해 두면 "누가 언제 바꿨는지" 찾기 쉬워요
                records.audit(me.personId(), me.orgId(), "account.login", "person", personId, om.createObjectNode().put("from", u.login()).put("to", next));
                nextLogin = next;
            }
        }
        String nextEmail = u.email();
        if (email != null) {
            String e = email.trim();
            if (!e.isEmpty() && (e.length() > 200 || !EMAIL.matcher(e).matches())) throw ApiException.bad("이메일 주소를 확인해 주세요.");
            String v = e.isEmpty() ? null : e;
            if (!java.util.Objects.equals(v, u.email())) {
                users.setEmail(u.id(), v);
                // 이메일은 개인정보라 기록에는 값 없이 "바뀌었다"만 남겨요
                records.audit(me.personId(), me.orgId(), "account.email", "person", personId, null);
                nextEmail = v;
            }
        }
        return new Updated(nextLogin, nextEmail);
    }

    /** 임시 비밀번호를 새로 만들어 초대 상태로 돌려요. */
    @Transactional
    public String reset(CurrentUser me, String personId) {
        requireAdmin(me);
        var u = mine(me, personId);
        if (u.admin() && !u.personId().equals(me.personId())) throw ApiException.bad("다른 관리자 계정은 초기화할 수 없어요.");
        String temp = Ids.tempPassword();
        users.setTemp(u.id(), enc.encode(temp), OffsetDateTime.now().plusDays(14), UserRow.INVITED);
        if (u.email() != null) mailer.send(u.email(), "[Carnot office] 임시 비밀번호", "임시 비밀번호: " + temp + "\n이 비밀번호로 로그인하면 새 비밀번호를 정해요.");
        records.audit(me.personId(), me.orgId(), "account.reset", "person", personId, null);
        return temp;
    }

    /** 계정과 구성원 문서를 지워요. (과제 참여 명단 정리는 화면이 같이 저장해요) */
    @Transactional
    public void delete(CurrentUser me, String personId) {
        requireAdmin(me);
        if (personId.equals(me.personId())) throw ApiException.bad("내 계정은 지울 수 없어요.");
        var rec = records.find(Kind.PERSON, personId).orElseThrow(() -> ApiException.notFound("구성원을 찾지 못했어요."));
        if (!me.orgId().equals(rec.orgId())) throw ApiException.forbidden("우리 기관 구성원만 지울 수 있어요.");
        users.byPerson(personId).ifPresent(u -> {
            if (u.admin()) throw ApiException.bad("관리자 계정은 지울 수 없어요.");
            users.delete(u.id());
        });
        records.delete(Kind.PERSON, personId);
        signatures.deleteOf(personId);
        records.audit(me.personId(), me.orgId(), "account.delete", "person", personId, null);
    }

    private UserRow mine(CurrentUser me, String personId) {
        var u = users.byPerson(personId).orElseThrow(() -> ApiException.notFound("계정을 찾지 못했어요."));
        if (!u.orgId().equals(me.orgId())) throw ApiException.forbidden("우리 기관 계정만 바꿀 수 있어요.");
        return u;
    }

    static String text(ObjectNode n, String f) {
        var v = n.get(f);
        return v == null || v.isNull() ? "" : v.asText("").trim();
    }
}
