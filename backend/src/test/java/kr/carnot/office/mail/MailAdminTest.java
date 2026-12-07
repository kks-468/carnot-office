package kr.carnot.office.mail;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class MailAdminTest {
    @Test
    void DNS_영역_파일을_읽는다() {
        String zone = """
            v1-rsa-20261207._domainkey.saesol.kr. IN TXT (
                "v=DKIM1; k=rsa; p=AAA"
                "BBB"
            )
            saesol.kr. IN MX 10 mail.carnot.kr.
            saesol.kr. IN TXT "v=spf1 mx -all"
            """;
        var r = MailAdmin.parseZone(zone);
        assertThat(r).hasSize(3);
        assertThat(r.get(0).value()).isEqualTo("v=DKIM1; k=rsa; p=AAABBB");
        assertThat(r.get(1).type()).isEqualTo("MX");
        assertThat(r.get(1).value()).isEqualTo("10 mail.carnot.kr");
        assertThat(r.get(2).name()).isEqualTo("saesol.kr");
    }

    @Test
    void 메일함_비밀번호를_암호화하고_푼다() {
        var b = new SecretBox("0123456789abcdef");
        String s = b.seal("hello-비밀");
        assertThat(s).startsWith("v1:").doesNotContain("hello");
        assertThat(b.open(s)).isEqualTo("hello-비밀");
    }
}
