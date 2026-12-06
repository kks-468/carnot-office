package kr.carnot.office.common;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

/**
 * DB_URL을 너그럽게 받아요. Neon 등이 주는 주소를 그대로 붙여넣어도 동작하게요.
 *  - postgresql://사용자:비밀번호@호스트/db?sslmode=require  → jdbc 주소 + 사용자·비밀번호로 나눠요
 *  - psql 'postgresql://…' 처럼 명령어째 붙여넣은 것, 앞뒤 따옴표·빈칸도 걷어내요
 *  - 이미 jdbc:postgresql:// 로 시작하면 그대로 써요
 */
public final class DbUrl {
    private DbUrl() {}

    public record Parsed(String jdbcUrl, String user, String password) {}

    public static Parsed parse(String raw) {
        if (raw == null) return null;
        String s = raw.trim();
        if (s.startsWith("psql")) s = s.substring(4).trim();
        s = s.replaceAll("^[\"']+|[\"']+$", "").trim();
        if (s.startsWith("jdbc:")) return new Parsed(s, null, null);
        if (!s.startsWith("postgres://") && !s.startsWith("postgresql://")) return null;
        URI u = URI.create(s.replaceFirst("^postgres(ql)?://", "http://"));
        String user = null, pw = null;
        if (u.getRawUserInfo() != null) {
            String[] up = u.getRawUserInfo().split(":", 2);
            user = URLDecoder.decode(up[0], StandardCharsets.UTF_8);
            if (up.length > 1) pw = URLDecoder.decode(up[1], StandardCharsets.UTF_8);
        }
        String query = u.getRawQuery();
        if (query != null) query = query.replaceAll("(^|&)channel_binding=[^&]*", "").replaceAll("^&", "");
        String jdbc = "jdbc:postgresql://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "") + (u.getRawPath() == null ? "" : u.getRawPath())
            + (query == null || query.isEmpty() ? "" : "?" + query);
        return new Parsed(jdbc, user, pw);
    }

    /** 시작할 때 DB_URL을 고쳐서 스프링 설정으로 넘겨요 (주소 안의 사용자·비밀번호가 DB_USER·DB_PASSWORD보다 우선). */
    public static void applyFromEnv() {
        Parsed p = parse(System.getenv("DB_URL"));
        if (p == null) return;
        System.setProperty("spring.datasource.url", p.jdbcUrl());
        if (p.user() != null) System.setProperty("spring.datasource.username", p.user());
        if (p.password() != null) System.setProperty("spring.datasource.password", p.password());
    }
}
