package kr.carnot.office.common.crypto;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * AES-256-GCM 암호화 공통 도구. 결과 = IV(12바이트) + 암호문 + 인증 태그(16바이트).
 * GCM은 내용이 조금이라도 바뀌면 풀 때 실패해서, 몰래 고친 데이터도 알아챌 수 있어요.
 * 메일함 비밀번호(SecretBox)와 첨부 파일(DataCipher)이 같이 써요.
 */
public final class Aes256Gcm {
    private static final SecureRandom RND = new SecureRandom();
    private static final int IV = 12, TAG_BITS = 128;

    private Aes256Gcm() {}

    /** 글자 열쇠 → 32바이트 AES 열쇠. label로 용도를 나눠서, 같은 글자를 써도 용도마다 다른 열쇠가 돼요. */
    public static SecretKeySpec key(String label, String secret) {
        try {
            byte[] k = MessageDigest.getInstance("SHA-256").digest((label + ":" + secret).getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(k, "AES");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** 잠그기: 매번 새 IV를 써요 */
    public static byte[] seal(SecretKeySpec key, byte[] plain) {
        try {
            byte[] iv = new byte[IV];
            RND.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] ct = c.doFinal(plain);
            byte[] out = new byte[IV + ct.length];
            System.arraycopy(iv, 0, out, 0, IV);
            System.arraycopy(ct, 0, out, IV, ct.length);
            return out;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** 풀기: 열쇠가 다르거나 내용이 바뀌었으면 예외 */
    public static byte[] open(SecretKeySpec key, byte[] sealed) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, sealed, 0, IV));
        return c.doFinal(sealed, IV, sealed.length - IV);
    }
}
