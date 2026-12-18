package kr.carnot.office.mail;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.security.CurrentUser;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** 메일 API. 직원은 자기 메일함만, 도메인 등록은 기관 관리자만 해요. */
@RestController
@RequestMapping("/api/mail")
public class MailController {
    private final MailService mail;
    private final MailAdmin admin;
    private final kr.carnot.office.billing.SubscriptionService subs;

    /** 메일을 구독한 회사만 */
    private CurrentUser need(CurrentUser u) {
        subs.checkFeature(u.orgId(), "mail");
        return u;
    }

    private final MailSignatureService sig;

    public MailController(MailService mail, MailAdmin admin, kr.carnot.office.billing.SubscriptionService subs, MailSignatureService sig) {
        this.sig = sig;
        this.subs = subs;
        this.mail = mail;
        this.admin = admin;
    }

    @GetMapping("/status")
    public Map<String, Object> status(@AuthenticationPrincipal CurrentUser u) {
        if (!subs.has(u.orgId(), "mail")) return Map.of("enabled", admin.enabled(), "feature", false);
        return mail.status(u);
    }

    @GetMapping("/unread")
    public Map<String, Object> unread(@AuthenticationPrincipal CurrentUser u) {
        return Map.of("count", subs.has(u.orgId(), "mail") ? mail.unread(u) : 0);
    }

    @GetMapping("/folders")
    public List<Map<String, Object>> folders(@AuthenticationPrincipal CurrentUser u) {
        return mail.folders(need(u));
    }

    @GetMapping("/messages")
    public Map<String, Object> list(@AuthenticationPrincipal CurrentUser u, @RequestParam(required = false) String folder,
                                    @RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page) {
        return mail.list(need(u), folder, q, page);
    }

    @GetMapping("/messages/{id}")
    public Map<String, Object> get(@AuthenticationPrincipal CurrentUser u, @PathVariable String id) {
        return mail.get(need(u), id);
    }

    record SeenReq(boolean seen) {}

    @PostMapping("/messages/{id}/seen")
    public ResponseEntity<Void> seen(@AuthenticationPrincipal CurrentUser u, @PathVariable String id, @RequestBody SeenReq r) {
        mail.seen(need(u), id, r.seen());
        return ResponseEntity.noContent().build();
    }

    record IdsReq(List<String> ids) {}

    @PostMapping("/trash")
    public ResponseEntity<Void> trash(@AuthenticationPrincipal CurrentUser u, @RequestBody IdsReq r) {
        if (r.ids() == null || r.ids().isEmpty()) throw ApiException.bad("지울 메일을 골라 주세요.");
        mail.trash(need(u), r.ids());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/send")
    public Map<String, Object> send(@AuthenticationPrincipal CurrentUser u, @RequestBody MailService.SendReq r) {
        return mail.send(need(u), r);
    }

    @GetMapping("/blob/{blobId}")
    public ResponseEntity<byte[]> blob(@AuthenticationPrincipal CurrentUser u, @PathVariable String blobId,
                                       @RequestParam(defaultValue = "file") String name, @RequestParam(defaultValue = "application/octet-stream") String type) {
        byte[] b = mail.blob(need(u), blobId, name, type);
        MediaType mt;
        try {
            mt = MediaType.parseMediaType(type);
        } catch (Exception e) {
            mt = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok().contentType(mt)
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name, StandardCharsets.UTF_8).build().toString())
            .header("X-Content-Type-Options", "nosniff").body(b);
    }

    /** 내 메일 서명 (본인 것만) */
    @GetMapping("/signature")
    public MailSignatureService.Signature signature(@AuthenticationPrincipal CurrentUser u) {
        return sig.get(need(u));
    }

    /** 내 메일 서명 저장 (빈 글이면 지워요) */
    @PutMapping("/signature")
    public MailSignatureService.Signature saveSignature(@AuthenticationPrincipal CurrentUser u, @RequestBody MailSignatureService.Signature r) {
        return sig.save(need(u), r);
    }

    /** 우리 회사 주소록 */
    @GetMapping("/directory")
    public List<Map<String, String>> directory(@AuthenticationPrincipal CurrentUser u) {
        return admin.directory(need(u).orgId());
    }

    // ── 기관 관리자: 회사 도메인 ─────────────────────────────

    @GetMapping("/domain")
    public Map<String, Object> domain(@AuthenticationPrincipal CurrentUser u) {
        mustAdmin(need(u));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", admin.enabled());
        if (!admin.enabled()) return m;
        m.put("host", admin.host());
        var d = admin.domainOf(u.orgId());
        m.put("domain", d.map(MailAdmin.Domain::domain).orElse(null));
        m.put("records", d.map(admin::dns).orElse(List.of()));
        return m;
    }

    record DomainReq(String domain) {}

    @PutMapping("/domain")
    public Map<String, Object> setDomain(@AuthenticationPrincipal CurrentUser u, @RequestBody DomainReq r) {
        throw ApiException.forbidden("회사 메일 도메인은 Carnot office가 연결해 드려요. 고객센터로 요청해 주세요.");
    }

    private static void mustAdmin(CurrentUser u) {
        if (!u.admin()) throw ApiException.forbidden("기관 관리자만 할 수 있어요.");
    }
}
