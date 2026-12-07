package kr.carnot.office.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** application.yml의 carnot.* 설정. */
@ConfigurationProperties(prefix = "carnot")
public record CarnotProperties(Demo demo, String mailFrom, Ai ai, long maxSyncBytes, Operator operator, Mailsrv mailsrv) {
    /** 첫 운영자 계정 (운영자가 하나도 없을 때 한 번 만들어요) */
    public record Operator(String login, String password, String name) {}

    /** 자체 메일 서버(Stalwart). url이 비어 있으면 메일 기능을 끄고 안내만 해요. */
    public record Mailsrv(String url, String admin, String password, String key, String host) {
        public boolean enabled() {
            return url != null && !url.isBlank() && admin != null && !admin.isBlank() && key != null && key.length() >= 16;
        }
    }

    public record Demo(boolean enabled, String password) {}

    public record Ai(String apiKey, String model, String modelQuick) {
        public boolean enabled() {
            return apiKey != null && !apiKey.isBlank();
        }
    }
}
