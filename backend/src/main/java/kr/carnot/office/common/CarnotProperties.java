package kr.carnot.office.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** application.yml의 carnot.* 설정. */
@ConfigurationProperties(prefix = "carnot")
public record CarnotProperties(Demo demo, String mailFrom, Ai ai, long maxSyncBytes, Operator operator) {
    /** 첫 운영자 계정 (운영자가 하나도 없을 때 한 번 만들어요) */
    public record Operator(String login, String password, String name) {}

    public record Demo(boolean enabled, String password) {}

    public record Ai(String apiKey, String model, String modelQuick) {
        public boolean enabled() {
            return apiKey != null && !apiKey.isBlank();
        }
    }
}
