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

    public ConsoleController(OperatorService operators, ConsoleService console, Sessions sessions) {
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
