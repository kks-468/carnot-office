package kr.carnot.office.console;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import kr.carnot.office.account.AccountService;
import kr.carnot.office.account.Mailer;
import kr.carnot.office.account.OrgRepository;
import kr.carnot.office.account.UserRepository;
import kr.carnot.office.account.UserRow;
import kr.carnot.office.billing.SubscriptionService;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.common.Ids;
import kr.carnot.office.inquiry.InquiryService;
import kr.carnot.office.mail.MailAdmin;
import kr.carnot.office.signup.SignupService;
import kr.carnot.office.store.Kind;
import kr.carnot.office.store.RecordRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 운영자가 고객사를 직접 열어요 (도입문의 → 개설). 메일 도메인도 운영자만 등록해요. */
@Service
public class OnboardService {
    static final Pattern MAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    static final List<String> TYPES = List.of("대학", "기업", "연구소", "기타");

    private final OrgRepository orgs;
    private final UserRepository users;
    private final RecordRepository records;
    private final SignupService signup;
    private final SubscriptionService subs;
    private final InquiryService inquiries;
    private final MailAdmin mail;
    private final PasswordEncoder enc;
    private final Mailer mailer;
    private final ObjectMapper om;

    public OnboardService(OrgRepository orgs, UserRepository users, RecordRepository records, SignupService signup, SubscriptionService subs,
                          InquiryService inquiries, MailAdmin mail, PasswordEncoder enc, Mailer mailer, ObjectMapper om) {
        this.orgs = orgs;
        this.users = users;
        this.records = records;
        this.signup = signup;
        this.subs = subs;
        this.inquiries = inquiries;
        this.mail = mail;
        this.enc = enc;
        this.mailer = mailer;
        this.om = om;
    }

    public record OpenReq(String name, String code, String type, String number, String adminName, String adminLogin, String adminEmail, String adminPhone,
                          String planId, Integer seats, LocalDate endsOn, List<String> features, Long inquiryId, String password) {}

    /** 운영자가 직접 정하는 비밀번호: 6자 이상 (회사 사람이 바꿀 때는 원래 규칙을 따라요) */
    static String opPassword(String pw) {
        if (pw == null || pw.isBlank()) return null;
        if (pw.length() < 6 || pw.length() > 100) throw ApiException.bad("비밀번호는 6자 이상으로 정해 주세요.");
        return pw;
    }

    private static String t(String s) {
        return s == null ? "" : s.trim();
    }

    /** 회사 + 관리자 계정(임시 비밀번호) + 구독을 한 번에 만들어요. 임시 비밀번호는 이 응답에서 한 번만 보여요. */
    @Transactional
    public Map<String, Object> open(OperatorUser op, OpenReq r) {
        return create("op:" + op.login(), r, opPassword(r.password()));
    }

    /**
     * 회사를 만들어요. password가 있으면 관리자 계정을 그 비밀번호로 바로 '활성'으로 만들고(서버 설정으로 처음 한 번 만들 때),
     * 없으면 임시 비밀번호로 만들어 처음 로그인할 때 새 비밀번호를 정하게 해요.
     */
    @Transactional
    public Map<String, Object> create(String actor, OpenReq r, String password) {
        String name = t(r.name());
        String code = t(r.code()).toLowerCase();
        String type = TYPES.contains(t(r.type())) ? t(r.type()) : "기업";
        String number = t(r.number()).replaceAll("[^0-9]", "");
        String admin = t(r.adminName());
        String login = t(r.adminLogin()).toLowerCase();
        String email = t(r.adminEmail());
        if (name.isEmpty()) throw ApiException.bad("회사 이름을 입력해 주세요.");
        if (!signup.codeFree(code)) throw ApiException.bad("회사 아이디를 확인해 주세요. 영문 소문자·숫자 3~20자이고, 이미 쓰는 아이디는 안 돼요.");
        if (!number.isEmpty() && number.length() != 10) throw ApiException.bad("사업자등록번호는 숫자 10자리예요.");
        if (!number.isEmpty() && orgs.byNumber(number).filter(o -> !OrgRepository.placeholder(o)).isPresent()) throw ApiException.conflict("이미 가입한 사업자등록번호예요.");
        if (admin.isEmpty()) throw ApiException.bad("관리자 이름을 입력해 주세요.");
        if (!AccountService.LOGIN.matcher(login).matches()) throw ApiException.bad("관리자 아이디는 영문 소문자·숫자·점(.)으로 3자 이상이에요.");
        if (!email.isEmpty() && !MAIL.matcher(email).matches()) throw ApiException.bad("관리자 이메일을 확인해 주세요.");

        // 다른 기관이 연구단에 초대해 둔 '미가입 기관' 자리가 있으면 이어 써요
        var existing = number.isEmpty() ? java.util.Optional.<OrgRepository.OrgRow>empty() : orgs.byNumber(number);
        String orgId;
        if (existing.isPresent()) {
            orgId = existing.get().id();
            orgs.update(orgId, code, name);
        } else {
            orgId = "o" + Ids.next();
            orgs.insert(orgId, code, number.isEmpty() ? null : number, name);
        }
        ObjectNode o = om.createObjectNode();
        o.put("code", code).put("name", name).put("short", name.replaceAll("\\(주\\)|㈜", "").trim()).put("type", type);
        if ("기업".equals(type)) o.put("size", "중소기업");
        o.put("numType", "사업자등록번호").put("number", number).put("ceo", "").put("addr", "").put("limit", 50000);
        o.putArray("subs");
        o.putArray("units").addObject().put("name", name).put("parent", "");
        records.upsert(Kind.ORG, orgId, orgId, null, o, null);

        String pid = "p" + Ids.next();
        ObjectNode p = om.createObjectNode();
        p.put("id", pid).put("name", admin).put("org", orgId).put("role", "기관 관리자").put("unit", name).put("email", email).put("phone", t(r.adminPhone()));
        records.upsert(Kind.PERSON, pid, orgId, null, p, pid);
        String temp = password == null ? Ids.tempPassword() : null;
        if (password == null)
            users.insert(pid, orgId, login, email.isEmpty() ? null : email, null, enc.encode(temp), OffsetDateTime.now().plusDays(14), UserRow.INVITED, true);
        else
            users.insert(pid, orgId, login, email.isEmpty() ? null : email, enc.encode(password), null, null, UserRow.ACTIVE, true);
        records.putOrgDoc(orgId, "rates", om.createObjectNode().set(pid, om.createObjectNode()));

        subs.startTrial(orgId);
        String plan = t(r.planId()).isEmpty() ? "trial" : t(r.planId());
        int seats = r.seats() == null ? 10 : r.seats();
        String status = "trial".equals(plan) ? SubscriptionService.TRIAL : SubscriptionService.ACTIVE;
        LocalDate ends = r.endsOn() != null ? r.endsOn() : LocalDate.now().plusDays("trial".equals(plan) ? 30 : 365);
        subs.put(orgId, plan, seats, 0, status, ends, null);
        subs.setFeatures(orgId, r.features() == null ? SubscriptionService.FEATURES : r.features());
        if (r.inquiryId() != null) inquiries.opened(r.inquiryId(), orgId);
        records.audit(actor, orgId, "console.open", "org", orgId, null);

        if (!email.isEmpty() && temp != null)
            mailer.send(email, "[Carnot office] " + name + " 개설 안내",
                admin + "님, Carnot office에 " + name + "이(가) 열렸어요.\n회사 주소: /" + code + "\n아이디: " + login + "\n임시 비밀번호: " + temp
                    + "\n이 아이디와 임시 비밀번호로 로그인하면 새 비밀번호를 정해요. (14일 안에)");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("orgId", orgId);
        out.put("code", code);
        out.put("adminLogin", login);
        out.put("tempPassword", temp);
        out.put("mailed", !email.isEmpty());
        return out;
    }

    /** 고객사 관리자 비밀번호를 운영자가 직접 정해요 (잠김·임시 비밀번호도 풀려요) */
    @Transactional
    public Map<String, Object> setAdminPassword(OperatorUser op, String orgId, String login, String password) {
        String pw = opPassword(password);
        if (pw == null) throw ApiException.bad("새 비밀번호를 넣어 주세요.");
        var list = users.byOrg(orgId).stream().filter(UserRow::admin).toList();
        if (list.isEmpty()) throw ApiException.notFound("이 회사에 관리자 계정이 없어요.");
        var u = (login == null || login.isBlank()) ? list.get(0)
            : list.stream().filter(x -> x.login().equals(login.trim().toLowerCase())).findFirst()
                .orElseThrow(() -> ApiException.notFound("그 아이디의 관리자 계정이 없어요."));
        users.setPassword(u.id(), enc.encode(pw));
        records.audit("op:" + op.login(), orgId, "console.admin_pw", "person", u.personId(), null);
        return Map.of("login", u.login());
    }

    // ── 메일 도메인 (운영자만) ─────────────────────────────

    public Map<String, Object> mailDomain(String orgId) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", mail.enabled());
        if (!mail.enabled()) return m;
        m.put("host", mail.host());
        var d = mail.domainOf(orgId);
        m.put("domain", d.map(MailAdmin.Domain::domain).orElse(null));
        m.put("records", d.map(mail::dns).orElse(List.of()));
        return m;
    }

    public Map<String, Object> setMailDomain(OperatorUser op, String orgId, String domain) {
        if (orgs.byId(orgId).isEmpty()) throw ApiException.notFound("고객사를 찾지 못했어요.");
        subs.checkFeature(orgId, "mail");
        mail.setDomain(orgId, domain);
        records.audit("op:" + op.login(), orgId, "console.mail_domain", "org", orgId, null);
        return mailDomain(orgId);
    }
}
