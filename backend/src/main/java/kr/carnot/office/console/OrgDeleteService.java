package kr.carnot.office.console;

import java.util.List;
import java.util.Map;
import kr.carnot.office.account.OrgRepository;
import kr.carnot.office.billing.SubscriptionService;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.mail.MailAdmin;
import kr.carnot.office.store.RecordRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 구독하지 않은 고객사 지우기 (운영자만). 되돌릴 수 없어요.
 * - 구독 상태가 해지·중지·체험 끝일 때만 (쓰는 중인 회사는 먼저 상태를 바꿔야 해요)
 * - 회사 아이디를 그대로 한 번 더 입력해야 해요
 * - 다른 기관과 함께하는 연구단 과제가 있으면 막아요 (다른 기관 자료가 망가지지 않게)
 * 지우는 것: 회사·직원 계정·모든 업무 자료·구독·결제 기록·메일 도메인과 메일함. 작업 기록(audit_log)은 남겨요.
 */
@Service
public class OrgDeleteService {
    static final List<String> DELETABLE = List.of("해지", "중지", "체험 끝");

    private final JdbcClient db;
    private final OrgRepository orgs;
    private final SubscriptionService subs;
    private final MailAdmin mail;
    private final RecordRepository records;

    public OrgDeleteService(JdbcClient db, OrgRepository orgs, SubscriptionService subs, MailAdmin mail, RecordRepository records) {
        this.db = db;
        this.orgs = orgs;
        this.subs = subs;
        this.mail = mail;
        this.records = records;
    }

    /** 지울 수 있는지 미리 확인 (콘솔 화면 안내용) */
    public Map<String, Object> check(String orgId) {
        var o = orgs.byId(orgId).orElseThrow(() -> ApiException.notFound("고객사를 찾지 못했어요."));
        String st = subs.get(orgId).map(SubscriptionService.Sub::effective).orElse("해지");
        String why = !DELETABLE.contains(st) ? "구독 상태가 '" + st + "'이에요. 해지·중지·체험 끝인 회사만 지울 수 있어요." : blocker(orgId);
        long users = db.sql("SELECT count(*) FROM users WHERE org_id = ?").param(orgId).query(Long.class).single();
        long docs = db.sql("SELECT count(*) FROM records WHERE org_id = ?").param(orgId).query(Long.class).single();
        return Map.of("code", o.code(), "status", st, "ok", why == null, "reason", why == null ? "" : why, "users", users, "records", docs);
    }

    /** 다른 기관과 엮인 연구단 과제 */
    private String blocker(String orgId) {
        long lead = db.sql("""
            SELECT count(*) FROM project_orgs po JOIN records r ON r.kind = 'project' AND r.id = po.project_id
            WHERE r.org_id = ? AND po.org_id <> ? AND po.status = '수락'""").param(orgId).param(orgId).query(Long.class).single();
        if (lead > 0) return "다른 기관이 참여 중인 연구단 과제(총괄)가 있어요. 참여기관을 먼저 정리해야 지울 수 있어요.";
        long part = db.sql("""
            SELECT count(*) FROM project_orgs po JOIN records r ON r.kind = 'project' AND r.id = po.project_id
            WHERE po.org_id = ? AND r.org_id <> ? AND po.status = '수락'""").param(orgId).param(orgId).query(Long.class).single();
        if (part > 0) return "다른 기관의 연구단 과제에 참여기관으로 들어가 있어요. 총괄기관이 참여기관에서 빼야 지울 수 있어요.";
        return null;
    }

    @Transactional
    public void delete(OperatorUser op, String orgId, String confirm) {
        var o = orgs.byId(orgId).orElseThrow(() -> ApiException.notFound("고객사를 찾지 못했어요."));
        if (confirm == null || !confirm.trim().equals(o.code())) throw ApiException.bad("확인을 위해 회사 아이디(" + o.code() + ")를 그대로 입력해 주세요.");
        var c = check(orgId);
        if (!(Boolean) c.get("ok")) throw ApiException.bad((String) c.get("reason"));
        String name = o.name();

        mail.removeOrg(orgId);
        // 이 회사의 과제에 걸린 참여·초대, 이 회사가 받은 초대·신청
        db.sql("DELETE FROM project_orgs WHERE org_id = ? OR project_id IN (SELECT id FROM records WHERE kind = 'project' AND org_id = ?)")
            .param(orgId).param(orgId).update();
        db.sql("DELETE FROM records WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM files WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM org_docs WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM mailboxes WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM mail_signatures WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM mail_domains WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM users WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM payments WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM subscriptions WHERE org_id = ?").param(orgId).update();
        db.sql("UPDATE inquiries SET org_id = NULL WHERE org_id = ?").param(orgId).update();
        db.sql("DELETE FROM organizations WHERE id = ?").param(orgId).update();
        records.audit("op:" + op.login(), orgId, "console.delete_org", "org", orgId,
            com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode().put("code", o.code()).put("name", name));
    }
}
