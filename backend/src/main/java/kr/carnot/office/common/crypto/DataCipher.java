package kr.carnot.office.common.crypto;

import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 저장하는 데이터(첨부 파일·사업자등록증)를 암호화해요. 열쇠는 환경 변수 DATA_KEY (32자 이상).
 *
 * - 저장할 때 seal() → 돌려받은 Sealed의 enc(열쇠 번호)를 데이터와 같이 저장해요. 0 = 암호화 안 함.
 * - 꺼낼 때 open(enc, 바이트) → enc가 0이면 그대로, 1이면 DATA_KEY로 풀어요.
 * - DATA_KEY가 없으면 평문으로 저장하고 경고만 남겨요 (서비스는 멈추지 않게). 열쇠를 넣고 다시 켜면 FileMaintenance가 기존 데이터를 암호화해요.
 * - 🔴 DATA_KEY는 한 번 정하면 바꾸면 안 돼요. 바꾸면 암호화된 데이터를 못 열어요.
 *   나중에 열쇠를 교체하려면 새 열쇠를 enc=2로 추가하고 옛 열쇠로 풀어 다시 잠그는 작업을 만들어요 (그래서 열쇠 번호를 같이 저장해요).
 */
@Component
public class DataCipher {
    private static final Logger log = LoggerFactory.getLogger(DataCipher.class);
    /** 지금 쓰는 열쇠 번호 */
    public static final int CURRENT = 1;
    private final SecretKeySpec key;

    public DataCipher(@Value("${carnot.data-key:}") String secret) {
        if (secret == null || secret.isBlank()) {
            key = null;
            log.warn("DATA_KEY가 없어요. 첨부 파일이 암호화되지 않은 채 저장돼요. Render 환경 변수에 DATA_KEY를 넣어 주세요.");
        } else if (secret.length() < 32) {
            throw new IllegalStateException("DATA_KEY는 32자 이상이어야 해요.");
        } else {
            key = Aes256Gcm.key("carnot-data", secret);
        }
    }

    /** 암호화 열쇠가 있는지 (운영자 콘솔에 표시) */
    public boolean enabled() {
        return key != null;
    }

    /** 잠근 결과: enc = 열쇠 번호(0이면 평문), data = 저장할 바이트 */
    public record Sealed(int enc, byte[] data) {}

    public Sealed seal(byte[] plain) {
        return key == null ? new Sealed(0, plain) : new Sealed(CURRENT, Aes256Gcm.seal(key, plain));
    }

    public byte[] open(int enc, byte[] stored) {
        if (enc == 0 || stored == null) return stored;
        if (enc != CURRENT || key == null) throw new IllegalStateException("암호화된 파일을 열 열쇠가 없어요 (DATA_KEY 확인, 열쇠 번호 " + enc + ").");
        try {
            return Aes256Gcm.open(key, stored);
        } catch (Exception e) {
            throw new IllegalStateException("파일을 풀지 못했어요. DATA_KEY가 바뀌었는지 확인해 주세요.", e);
        }
    }
}
