package kr.carnot.office.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** 로그인 중에 계정이 중지·삭제되거나 회사 구독이 멈추면 바로 로그아웃시켜요. */
@Component
public class AccountStatusFilter extends OncePerRequestFilter {
    private final JdbcClient db;
    private final kr.carnot.office.billing.SubscriptionService subs;

    public AccountStatusFilter(JdbcClient db, kr.carnot.office.billing.SubscriptionService subs) {
        this.db = db;
        this.subs = subs;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a != null && a.getPrincipal() instanceof CurrentUser u && req.getRequestURI().startsWith("/api/")) {
            String st = db.sql("SELECT status FROM users WHERE id = ?").param(u.userId()).query(String.class).optional().orElse(null);
            // 계정이 멈췄거나, 회사 구독이 중지·해지·체험 끝이면 바로 로그아웃
            if (!"활성".equals(st) || !subs.usable(u.orgId())) {
                SecurityContextHolder.clearContext();
                HttpSession s = req.getSession(false);
                if (s != null) s.invalidate();
            }
        }
        if (a != null && a.getPrincipal() instanceof kr.carnot.office.console.OperatorUser op && req.getRequestURI().startsWith("/api/")) {
            Boolean on = db.sql("SELECT active FROM operators WHERE id = ?").param(op.id()).query(Boolean.class).optional().orElse(false);
            if (!on) {
                SecurityContextHolder.clearContext();
                HttpSession s = req.getSession(false);
                if (s != null) s.invalidate();
            }
        }
        chain.doFilter(req, res);
    }
}
