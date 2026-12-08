package kr.carnot.office.console;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import java.util.Map;
import kr.carnot.office.security.Sessions;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** /api/console: Carnot 운영자 콘솔 (운영자 계정만) */
@RestController
@RequestMapping("/api/console")
public class ConsoleController {
    private final OperatorService operators;
    private final ConsoleService console;
    private final Sessions sessions;
    private final OnboardService onboard;
    private final OrgDeleteService orgDelete;
    private final kr.carnot.office.inquiry.InquiryService inquiries;

    public ConsoleController(OperatorService operators, ConsoleService console, Sessions sessions, OnboardService onboard, kr.carnot.office.inquiry.InquiryService inquiries,
                             OrgDeleteService orgDelete) {
        this.orgDelete = orgDelete;
        this.onboard = onboard;
        this.inquiries = inquiries;
        this.operators = operators;
        this.console = console;
        this.sessions = sessions;
    }

    record LoginReq(String login, String password) {}
    record PwReq(String current, String next) {}

    @GetMapping("/auth/me")
    public Map<String, Object> me() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a != null && a.getPrincipal() instanceof OperatorUser op) return Map.of("login", op.login(), "name", op.name());
        return Map.of();
    }

    @PostMapping("/auth/login")
    public Map<String, Object> login(@RequestBody LoginReq r, HttpServletRequest req, HttpServletResponse res) {
        OperatorUser op = operators.login(r.login(), r.password());
        sessions.signInOperator(op, req, res);
        return Map.of("login", op.login(), "name", op.name());
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<Void> logout(HttpServletRequest req) {
        sessions.signOut(req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/password")
    public ResponseEntity<Void> password(@AuthenticationPrincipal OperatorUser op, @RequestBody PwReq r) {
        operators.changePassword(op, r.current(), r.next());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/overview")
    public Map<String, Object> overview() {
        return console.overview();
    }

    @PutMapping("/orgs/{id}/subscription")
    public ResponseEntity<Void> sub(@AuthenticationPrincipal OperatorUser op, @PathVariable String id, @RequestBody ConsoleService.SubReq r) {
        console.updateSub(op, id, r);
        return ResponseEntity.noContent().build();
    }

    // ── 도입문의 · 고객사 개설 · 메일 도메인 ─────────────────────────────

    @GetMapping("/inquiries")
    public List<kr.carnot.office.inquiry.InquiryService.Row> inquiries() {
        return inquiries.list();
    }

    @GetMapping("/inquiries/{id}/biz-file")
    public ResponseEntity<byte[]> bizFile(@PathVariable long id) {
        var f = inquiries.bizFile(id);
        return ResponseEntity.ok().contentType(org.springframework.http.MediaType.parseMediaType(f.type()))
            .header("Content-Disposition", org.springframework.http.ContentDisposition.inline().filename(f.name(), java.nio.charset.StandardCharsets.UTF_8).build().toString())
            .header("X-Content-Type-Options", "nosniff").body(f.data());
    }

    record InquiryUpd(String status, String memo) {}

    @PutMapping("/inquiries/{id}")
    public ResponseEntity<Void> inquiry(@PathVariable long id, @RequestBody InquiryUpd r) {
        inquiries.update(id, r.status(), r.memo());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/orgs")
    public Map<String, Object> open(@AuthenticationPrincipal OperatorUser op, @RequestBody OnboardService.OpenReq r) {
        return onboard.open(op, r);
    }

    /** 고객사 지우기: 미리 확인 / 지우기 (회사 아이디를 한 번 더 입력) */
    @GetMapping("/orgs/{id}/delete-check")
    public Map<String, Object> deleteCheck(@PathVariable String id) {
        return orgDelete.check(id);
    }

    record DeleteReq(String confirm) {}

    @PostMapping("/orgs/{id}/delete")
    public ResponseEntity<Void> deleteOrg(@AuthenticationPrincipal OperatorUser op, @PathVariable String id, @RequestBody DeleteReq r) {
        orgDelete.delete(op, id, r.confirm());
        return ResponseEntity.noContent().build();
    }

    record AdminPwReq(String login, String password) {}

    @PutMapping("/orgs/{id}/admin-password")
    public Map<String, Object> adminPassword(@AuthenticationPrincipal OperatorUser op, @PathVariable String id, @RequestBody AdminPwReq r) {
        return onboard.setAdminPassword(op, id, r.login(), r.password());
    }

    @GetMapping("/orgs/{id}/mail-domain")
    public Map<String, Object> mailDomain(@PathVariable String id) {
        return onboard.mailDomain(id);
    }

    record DomainReq(String domain) {}

    @PutMapping("/orgs/{id}/mail-domain")
    public Map<String, Object> setMailDomain(@AuthenticationPrincipal OperatorUser op, @PathVariable String id, @RequestBody DomainReq r) {
        return onboard.setMailDomain(op, id, r.domain());
    }

    record FeaturesReq(List<String> features) {}

    @PutMapping("/orgs/{id}/features")
    public ResponseEntity<Void> features(@AuthenticationPrincipal OperatorUser op, @PathVariable String id, @RequestBody FeaturesReq r) {
        console.setFeatures(op, id, r.features());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/orgs/{id}/payments")
    public List<Map<String, Object>> payments(@PathVariable String id) {
        return console.payments(id);
    }

    @PostMapping("/orgs/{id}/payments")
    public ResponseEntity<Void> addPayment(@AuthenticationPrincipal OperatorUser op, @PathVariable String id, @RequestBody ConsoleService.PaymentReq r) {
        console.addPayment(op, id, r);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/orgs/{id}/audit")
    public List<Map<String, Object>> audit(@PathVariable String id) {
        return console.audit(id);
    }

    @PostMapping("/plans")
    public ResponseEntity<Void> createPlan(@AuthenticationPrincipal OperatorUser op, @RequestBody ConsoleService.PlanReq r) {
        console.savePlan(op, null, r, true);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/plans/{id}")
    public ResponseEntity<Void> updatePlan(@AuthenticationPrincipal OperatorUser op, @PathVariable String id, @RequestBody ConsoleService.PlanReq r) {
        console.savePlan(op, id, r, false);
        return ResponseEntity.noContent().build();
    }
}
