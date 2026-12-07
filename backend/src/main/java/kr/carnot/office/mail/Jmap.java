package kr.carnot.office.mail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import kr.carnot.office.common.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 메일 서버(Stalwart)와 JMAP(HTTPS)으로만 이야기해요.
 * SMTP·IMAP 포트를 쓰지 않아서 Render 무료 서버처럼 메일 포트가 막힌 곳에서도 돼요.
 */
public class Jmap {
    public static final String[] MAIL = {"urn:ietf:params:jmap:core", "urn:ietf:params:jmap:mail", "urn:ietf:params:jmap:submission"};
    public static final String[] ADMIN = {"urn:ietf:params:jmap:core", "urn:stalwart:jmap"};

    private final String base;
    private final ObjectMapper om;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public Jmap(String url, ObjectMapper om) {
        this.base = url.replaceAll("/+$", "");
        this.om = om;
    }

    public ObjectMapper om() {
        return om;
    }

    static String basic(String user, String pw) {
        return "Basic " + Base64.getEncoder().encodeToString((user + ":" + pw).getBytes(StandardCharsets.UTF_8));
    }

    private HttpResponse<byte[]> send(HttpRequest r) {
        try {
            HttpResponse<byte[]> res = http.send(r, HttpResponse.BodyHandlers.ofByteArray());
            if (res.statusCode() == 401) throw new ApiException(HttpStatus.BAD_GATEWAY, "mail_auth", "메일 서버 로그인에 실패했어요. 관리자에게 문의해 주세요.");
            if (res.statusCode() >= 400) throw new ApiException(HttpStatus.BAD_GATEWAY, "mail_server", "메일 서버가 요청을 거절했어요 (" + res.statusCode() + ").");
            return res;
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unreachable();
        } catch (Exception e) {
            throw unreachable();
        }
    }

    static ApiException unreachable() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "mail_down", "메일 서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.");
    }

    /** 세션: 이 계정의 accountId 등 */
    public JsonNode session(String auth) {
        var r = HttpRequest.newBuilder(URI.create(base + "/jmap/session")).timeout(Duration.ofSeconds(20)).header("Authorization", auth).GET().build();
        return read(send(r).body());
    }

    /** 메일 계정의 accountId */
    public String mailAccountId(String auth) {
        return session(auth).path("primaryAccounts").path("urn:ietf:params:jmap:mail").asText();
    }

    /** 메서드 여러 개를 한 번에 보내고 응답 목록을 돌려줘요. 메서드 오류는 ApiException으로 바꿔요. */
    public ArrayNode call(String auth, String[] using, ArrayNode calls) {
        ObjectNode req = om.createObjectNode();
        ArrayNode u = req.putArray("using");
        for (String s : using) u.add(s);
        req.set("methodCalls", calls);
        var r = HttpRequest.newBuilder(URI.create(base + "/jmap/")).timeout(Duration.ofSeconds(30)).header("Authorization", auth)
            .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofByteArray(write(req))).build();
        JsonNode res = read(send(r).body());
        ArrayNode out = (ArrayNode) res.path("methodResponses");
        for (JsonNode m : out) {
            if ("error".equals(m.path(0).asText()))
                throw new ApiException(HttpStatus.BAD_GATEWAY, "mail_error", "메일 서버 오류: " + m.path(1).path("type").asText() + " " + m.path(1).path("description").asText(""));
        }
        return out;
    }

    /** 응답 목록에서 이 이름의 결과 */
    public static JsonNode result(ArrayNode res, String callId) {
        for (JsonNode m : res) if (callId.equals(m.path(2).asText())) return m.path(1);
        return om0().createObjectNode();
    }

    private static ObjectMapper om0() {
        return new ObjectMapper();
    }

    /** [메서드, 인자, 번호] 하나 만들기 */
    public ArrayNode calls() {
        return om.createArrayNode();
    }

    public ObjectNode add(ArrayNode calls, String method, String id) {
        ArrayNode c = calls.addArray();
        c.add(method);
        ObjectNode args = c.addObject();
        c.add(id);
        return args;
    }

    public String upload(String auth, String accountId, byte[] data, String type) {
        var r = HttpRequest.newBuilder(URI.create(base + "/jmap/upload/" + enc(accountId) + "/")).timeout(Duration.ofSeconds(60)).header("Authorization", auth)
            .header("Content-Type", type == null || type.isBlank() ? "application/octet-stream" : type).POST(HttpRequest.BodyPublishers.ofByteArray(data)).build();
        return read(send(r).body()).path("blobId").asText();
    }

    public byte[] download(String auth, String accountId, String blobId, String name, String type) {
        String url = base + "/jmap/download/" + enc(accountId) + "/" + enc(blobId) + "/" + enc(name == null || name.isBlank() ? "file" : name)
            + "?accept=" + enc(type == null || type.isBlank() ? "application/octet-stream" : type);
        var r = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(60)).header("Authorization", auth).GET().build();
        return send(r).body();
    }

    static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private JsonNode read(byte[] b) {
        try {
            return om.readTree(b);
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "mail_server", "메일 서버의 답을 읽지 못했어요.");
        }
    }

    private byte[] write(JsonNode n) {
        try {
            return om.writeValueAsBytes(n);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
