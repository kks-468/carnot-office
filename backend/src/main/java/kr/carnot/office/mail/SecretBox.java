package kr.carnot.office.mail;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.spec.SecretKeySpec;
import kr.carnot.office.common.crypto.Aes256Gcm;

/** 메일함 비밀번호처럼 다시 꺼내 써야 하는 값을 AES-256-GCM으로 암호화해요. 열쇠는 MAILSRV_KEY에서 만들어요. */
public final class SecretBox {
    private static final SecureRandom RND = new SecureRandom();
    private final SecretKeySpec key;

    public SecretBox(String secret) {
        this.key = Aes256Gcm.key("carnot-mail", secret);
    }

    /** 잠그기 → "v1:" + base64(IV+암호문) */
    public String seal(String plain) {
        return "v1:" + Base64.getEncoder().encodeToString(Aes256Gcm.seal(key, plain.getBytes(StandardCharsets.UTF_8)));
    }

    public String open(String sealed) {
        try {
            return new String(Aes256Gcm.open(key, Base64.getDecoder().decode(sealed.substring(3))), StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("메일함 비밀번호를 풀지 못했어요. MAILSRV_KEY가 바뀌었는지 확인해 주세요.", e);
        }
    }

    /** 사람이 쓸 일 없는 긴 임의 비밀번호 */
    public static String randomPassword() {
        String abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
        StringBuilder b = new StringBuilder("Cm-");
        for (int i = 0; i < 28; i++) b.append(abc.charAt(RND.nextInt(abc.length())));
        return b.toString();
    }
}
