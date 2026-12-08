package kr.carnot.office.security;

import java.io.Serializable;
import java.security.Principal;

/**
 * 로그인한 사람. 세션에 저장돼요.
 * 세션 표(SPRING_SESSION.PRINCIPAL_NAME, 100자)에는 getName()이 들어가요 — 짧게 유지해야 해요.
 * (예전에는 toString()이 들어가서, 아이디가 긴 회사는 로그인할 때 저장 오류가 났어요)
 */
public record CurrentUser(long userId, String personId, String orgId, String login, boolean admin) implements Serializable, Principal {
    @Override
    public String getName() {
        return "u:" + userId;
    }
}
