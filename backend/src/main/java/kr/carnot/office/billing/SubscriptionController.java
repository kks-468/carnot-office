package kr.carnot.office.billing;

import java.util.LinkedHashMap;
import java.util.Map;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.console.ConsoleService;
import kr.carnot.office.security.CurrentUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** 고객사 관리자가 보는 우리 회사 구독·사용량 (기관설정 → 구독·용량) */
@RestController
public class SubscriptionController {
    private final SubscriptionService subs;

    public SubscriptionController(SubscriptionService subs) {
        this.subs = subs;
    }

    @GetMapping("/api/subscription")
    public Map<String, Object> mine(@AuthenticationPrincipal CurrentUser u) {
        if (!u.admin()) throw ApiException.forbidden("기관 관리자만 볼 수 있어요.");
        Map<String, Object> out = new LinkedHashMap<>();
        subs.get(u.orgId()).ifPresent(s -> out.put("sub", ConsoleService.subMapPublic(s)));
        var us = subs.usage(u.orgId());
        out.put("usage", Map.of("users", us.users(), "storage", us.storage()));
        out.put("features", subs.features(u.orgId()));
        out.put("plans", subs.plans().stream().filter(SubscriptionService.Plan::active).toList());
        return out;
    }
}
