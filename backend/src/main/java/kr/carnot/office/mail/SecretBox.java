package kr.carnot.office.mail;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** 메일함 비밀번호처럼 다시 꺼내 써야 하는 값을 AES-256-GCM으로 암호화해요. 열쇠는 MAILSRV_KEY에서 만들어요. */
public final class SecretBox {
    private static final SecureRandom RND = new SecureRandom();
    private final SecretKeySpec key;

    public SecretBox(String secret) {
        try {
            byte[] k = MessageDigest.getInstance("SHA-256").digest(("carnot-mail:" + secret).getBytes(StandardCharsets.UTF_8));
            this.key = new SecretKeySpec(k, "AES");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String seal(String plain) {
        try {
            byte[] iv = new byte[12];
            RND.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] ct = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(ct, 0, out, iv.length, ct.length);
            return "v1:" + Base64.getEncoder().encodeToString(out);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String open(String sealed) {
        try {
            byte[] all = Base64.getDecoder().decode(sealed.substring(3));
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, all, 0, 12));
            return new String(c.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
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
