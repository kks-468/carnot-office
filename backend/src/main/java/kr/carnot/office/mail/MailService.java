package kr.carnot.office.mail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import kr.carnot.office.common.ApiException;
import kr.carnot.office.security.CurrentUser;
import org.springframework.stereotype.Service;

/** 직원 한 사람의 메일함: 목록·읽기·보내기·답장·전달·첨부·지우기. 모두 그 사람의 메일함 계정으로 해요. */
@Service
public class MailService {
    static final Pattern EMAIL = Pattern.compile("^[^\\s@<>\"]{1,64}@[a-z0-9.-]+\\.[a-z]{2,24}$", Pattern.CASE_INSENSITIVE);
    static final int PAGE = 30;
    static final long MAX_ATTACH = 20L * 1024 * 1024;
    static final Map<String, String> LABEL = Map.of("inbox", "받은메일함", "sent", "보낸메일함", "drafts", "임시보관함", "trash", "휴지통", "junk", "스팸메일함", "archive", "보관함");
    static final List<String> ORDER = List.of("inbox", "sent", "drafts", "archive", "junk", "trash");
    static final String[] LIST_PROPS = {"threadId", "mailboxIds", "keywords", "from", "to", "cc", "subject", "preview", "receivedAt", "sentAt", "hasAttachment", "size"};

    private final MailAdmin admin;
    /** 사람별 메일함 역할 → id, 보내는 사람(Identity) id */
    private final Map<String, Map<String, String>> roles = new ConcurrentHashMap<>();
    private final Map<String, String> identity = new ConcurrentHashMap<>();

    public MailService(MailAdmin admin) {
        this.admin = admin;
    }

    record Ctx(MailAdmin.Box box, String auth, Jmap j) {
        String acc() {
            return box.jmapAccount();
        }
    }

    private Ctx ctx(CurrentUser u) {
        var b = admin.ensureBox(u.personId(), u.orgId());
        return new Ctx(b, admin.auth(b), admin.jmap());
    }

    public Map<String, Object> status(CurrentUser u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", admin.enabled());
        if (!admin.enabled()) return m;
        var d = admin.domainOf(u.orgId());
        m.put("domain", d.map(MailAdmin.Domain::domain).orElse(null));
        m.put("address", admin.boxOf(u.personId()).map(MailAdmin.Box::address).orElse(null));
        return m;
    }

    // ── 메일함 ─────────────────────────────

    private ArrayNode mailboxes(Ctx c) {
        var calls = c.j().calls();
        ObjectNode a = c.j().add(calls, "Mailbox/get", "0").put("accountId", c.acc());
        ArrayNode p = a.putArray("properties");
        for (String s : new String[] {"name", "role", "unreadEmails", "totalEmails", "sortOrder"}) p.add(s);
        ArrayNode list = (ArrayNode) Jmap.result(c.j().call(c.auth(), Jmap.MAIL, calls), "0").path("list");
        Map<String, String> r = new ConcurrentHashMap<>();
        for (JsonNode x : list) if (!x.path("role").isNull() && !x.path("role").asText("").isEmpty()) r.put(x.path("role").asText(), x.path("id").asText());
        roles.put(c.box().personId(), r);
        return list;
    }

    private String roleId(Ctx c, String role) {
        var r = roles.get(c.box().personId());
        if (r == null || !r.containsKey(role)) {
            mailboxes(c);
            r = roles.get(c.box().personId());
        }
        String id = r == null ? null : r.get(role);
        if (id == null) throw ApiException.notFound("메일함을 찾지 못했어요: " + LABEL.getOrDefault(role, role));
        return id;
    }

    public List<Map<String, Object>> folders(CurrentUser u) {
        Ctx c = ctx(u);
        List<Map<String, Object>> out = new ArrayList<>();
        for (JsonNode x : mailboxes(c)) {
            String role = x.path("role").asText("");
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", x.path("id").asText());
            m.put("role", role);
            m.put("name", LABEL.getOrDefault(role, x.path("name").asText()));
            m.put("unread", x.path("unreadEmails").asInt());
            m.put("total", x.path("totalEmails").asInt());
            out.add(m);
        }
        out.sort((a, b) -> Integer.compare(rank((String) a.get("role")), rank((String) b.get("role"))));
        return out;
    }

    private static int rank(String role) {
        int i = ORDER.indexOf(role);
        return i < 0 ? 99 : i;
    }

    public int unread(CurrentUser u) {
        if (!admin.enabled() || admin.domainOf(u.orgId()).isEmpty()) return 0;
        Ctx c = ctx(u);
        for (JsonNode x : mailboxes(c)) if ("inbox".equals(x.path("role").asText())) return x.path("unreadEmails").asInt();
        return 0;
    }

    // ── 목록·읽기 ─────────────────────────────

    public Map<String, Object> list(CurrentUser u, String folder, String q, int page) {
        Ctx c = ctx(u);
        String mbox = folder == null || folder.isBlank() ? roleId(c, "inbox") : LABEL.containsKey(folder) ? roleId(c, folder) : folder;
        var calls = c.j().calls();
        ObjectNode qa = c.j().add(calls, "Email/query", "0").put("accountId", c.acc());
        ObjectNode f = qa.putObject("filter").put("inMailbox", mbox);
        if (q != null && !q.isBlank()) f.put("text", q.trim());
        qa.putArray("sort").addObject().put("property", "receivedAt").put("isAscending", false);
        qa.put("position", Math.max(0, page) * PAGE).put("limit", PAGE).put("calculateTotal", true);
        ObjectNode ga = c.j().add(calls, "Email/get", "1").put("accountId", c.acc());
        ga.putObject("#ids").put("resultOf", "0").put("name", "Email/query").put("path", "/ids");
        ArrayNode p = ga.putArray("properties");
        for (String s : LIST_PROPS) p.add(s);
        var res = c.j().call(c.auth(), Jmap.MAIL, calls);
        List<Map<String, Object>> items = new ArrayList<>();
        for (JsonNode e : Jmap.result(res, "1").path("list")) items.add(summary(e));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("folder", mbox);
        m.put("total", Jmap.result(res, "0").path("total").asInt());
        m.put("page", page);
        m.put("pageSize", PAGE);
        m.put("items", items);
        return m;
    }

    static Map<String, Object> summary(JsonNode e) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", e.path("id").asText());
        m.put("from", addrs(e.path("from")));
        m.put("to", addrs(e.path("to")));
        m.put("cc", addrs(e.path("cc")));
        m.put("subject", e.path("subject").asText(""));
        m.put("preview", e.path("preview").asText(""));
        m.put("receivedAt", e.path("receivedAt").asText(""));
        m.put("seen", e.path("keywords").has("$seen"));
        m.put("flagged", e.path("keywords").has("$flagged"));
        m.put("answered", e.path("keywords").has("$answered"));
        m.put("hasAttachment", e.path("hasAttachment").asBoolean());
        m.put("size", e.path("size").asLong());
        return m;
    }

    static List<Map<String, String>> addrs(JsonNode a) {
        List<Map<String, String>> out = new ArrayList<>();
        if (a.isArray()) for (JsonNode x : a) out.add(Map.of("name", x.path("name").asText(""), "email", x.path("email").asText("")));
        return out;
    }

    public Map<String, Object> get(CurrentUser u, String id) {
        Ctx c = ctx(u);
        var calls = c.j().calls();
        ObjectNode ga = c.j().add(calls, "Email/get", "0").put("accountId", c.acc());
        ga.putArray("ids").add(id);
        ArrayNode p = ga.putArray("properties");
        for (String s : LIST_PROPS) p.add(s);
        for (String s : new String[] {"messageId", "references", "replyTo", "htmlBody", "textBody", "attachments", "bodyValues"}) p.add(s);
        ga.put("fetchHTMLBodyValues", true).put("fetchTextBodyValues", true).put("maxBodyValueBytes", 2_000_000);
        JsonNode e = Jmap.result(c.j().call(c.auth(), Jmap.MAIL, calls), "0").path("list").path(0);
        if (e.isMissingNode()) throw ApiException.notFound("메일을 찾지 못했어요.");
        Map<String, Object> m = summary(e);
        m.put("html", join(e, "htmlBody"));
        m.put("text", join(e, "textBody"));
        m.put("replyTo", addrs(e.path("replyTo")));
        m.put("messageId", e.path("messageId").path(0).asText(""));
        List<String> refs = new ArrayList<>();
        for (JsonNode r : e.path("references")) refs.add(r.asText());
        m.put("references", refs);
        List<Map<String, Object>> at = new ArrayList<>();
        for (JsonNode a : e.path("attachments")) {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("blobId", a.path("blobId").asText());
            x.put("name", a.path("name").asText("첨부"));
            x.put("type", a.path("type").asText("application/octet-stream"));
            x.put("size", a.path("size").asLong());
            at.add(x);
        }
        m.put("attachments", at);
        if (!e.path("keywords").has("$seen")) setSeen(c, id, true);
        m.put("seen", true);
        return m;
    }

    /** html/text 본문 조각을 이어 붙여요. text/plain만 있는 메일이면 html은 빈 칸 */
    private static String join(JsonNode e, String which) {
        StringBuilder b = new StringBuilder();
        for (JsonNode part : e.path(which)) {
            String pid = part.path("partId").asText("");
            if ("htmlBody".equals(which) && !"text/html".equals(part.path("type").asText())) continue;
            b.append(e.path("bodyValues").path(pid).path("value").asText(""));
        }
        return b.toString();
    }

    private void setSeen(Ctx c, String id, boolean seen) {
        var calls = c.j().calls();
        ObjectNode up = c.j().add(calls, "Email/set", "0").put("accountId", c.acc()).putObject("update").putObject(id);
        if (seen) up.put("keywords/$seen", true);
        else up.putNull("keywords/$seen");
        c.j().call(c.auth(), Jmap.MAIL, calls);
    }

    public void seen(CurrentUser u, String id, boolean seen) {
        setSeen(ctx(u), id, seen);
    }

    /** 지우기: 휴지통으로 옮기고, 휴지통에 있던 메일이면 완전히 지워요 */
    public void trash(CurrentUser u, List<String> ids) {
        Ctx c = ctx(u);
        String trash = roleId(c, "trash");
        var calls0 = c.j().calls();
        ObjectNode ga = c.j().add(calls0, "Email/get", "0").put("accountId", c.acc());
        ArrayNode idn = ga.putArray("ids");
        ids.forEach(idn::add);
        ga.putArray("properties").add("mailboxIds");
        JsonNode list = Jmap.result(c.j().call(c.auth(), Jmap.MAIL, calls0), "0").path("list");
        var calls = c.j().calls();
        ObjectNode set = c.j().add(calls, "Email/set", "0").put("accountId", c.acc());
        ObjectNode upd = set.putObject("update");
        ArrayNode destroy = set.putArray("destroy");
        for (JsonNode e : list) {
            if (e.path("mailboxIds").has(trash)) destroy.add(e.path("id").asText());
            else upd.putObject(e.path("id").asText()).putObject("mailboxIds").put(trash, true);
        }
        c.j().call(c.auth(), Jmap.MAIL, calls);
    }

    public record Addr(String name, String email) {}

    public record NewFile(String name, String type, String data) {}

    public record Fwd(String blobId, String name, String type) {}

    public record SendReq(List<Addr> to, List<Addr> cc, String subject, String text, String replyOf, List<NewFile> files, List<Fwd> forward) {}

    /** 보내기 (답장이면 replyOf에 원래 메일 id) */
    public Map<String, Object> send(CurrentUser u, SendReq r) {
        List<Addr> to = clean(r.to());
        List<Addr> cc = clean(r.cc());
        if (to.isEmpty() && cc.isEmpty()) throw ApiException.bad("받는 사람을 넣어 주세요.");
        if (to.size() + cc.size() > 100) throw ApiException.bad("받는 사람은 100명까지 넣을 수 있어요.");
        String subject = r.subject() == null ? "" : r.subject().trim();
        if (subject.length() > 300) throw ApiException.bad("제목이 너무 길어요.");
        Ctx c = ctx(u);
        String drafts = roleId(c, "drafts");
        String sent = roleId(c, "sent");
        String ident = identity(c);

        // 첨부: 새 파일은 메일 서버에 올리고, 전달하는 첨부는 그 blob을 그대로 써요
        List<ObjectNode> atts = new ArrayList<>();
        long total = 0;
        for (NewFile f : r.files() == null ? List.<NewFile>of() : r.files()) {
            byte[] data;
            try {
                data = Base64.getDecoder().decode(f.data() == null ? "" : f.data().replaceFirst("^data:[^,]*,", ""));
            } catch (IllegalArgumentException e) {
                throw ApiException.bad("첨부 파일을 읽지 못했어요: " + f.name());
            }
            total += data.length;
            if (total > MAX_ATTACH) throw ApiException.bad("첨부 파일은 합쳐서 20MB까지 보낼 수 있어요.");
            String blob = c.j().upload(c.auth(), c.acc(), data, f.type());
            atts.add(att(c, blob, f.name(), f.type()));
        }
        for (Fwd f : r.forward() == null ? List.<Fwd>of() : r.forward()) atts.add(att(c, f.blobId(), f.name(), f.type()));

        ObjectNode email = c.j().om().createObjectNode();
        email.putObject("mailboxIds").put(drafts, true);
        email.putObject("keywords").put("$draft", true).put("$seen", true);
        email.putArray("from").addObject().put("name", fromName(c)).put("email", c.box().address());
        put(email.putArray("to"), to);
        if (!cc.isEmpty()) put(email.putArray("cc"), cc);
        email.put("subject", subject);
        if (r.replyOf() != null && !r.replyOf().isBlank()) {
            var orig = get(u, r.replyOf());
            String mid = (String) orig.get("messageId");
            if (mid != null && !mid.isBlank()) {
                email.putArray("inReplyTo").add(mid);
                ArrayNode refs = email.putArray("references");
                @SuppressWarnings("unchecked")
                List<String> old = (List<String>) orig.get("references");
                old.forEach(refs::add);
                refs.add(mid);
            }
        }
        email.putObject("bodyValues").putObject("t").put("value", r.text() == null ? "" : r.text());
        email.putArray("textBody").addObject().put("partId", "t").put("type", "text/plain");
        if (!atts.isEmpty()) {
            ArrayNode a = email.putArray("attachments");
            atts.forEach(a::add);
        }

        var calls = c.j().calls();
        c.j().add(calls, "Email/set", "0").put("accountId", c.acc()).putObject("create").set("m", email);
        ObjectNode sub = c.j().add(calls, "EmailSubmission/set", "1").put("accountId", c.acc());
        sub.putObject("create").putObject("s").put("identityId", ident).put("emailId", "#m");
        ObjectNode after = sub.putObject("onSuccessUpdateEmail").putObject("#s");
        after.putNull("mailboxIds/" + drafts);
        after.put("mailboxIds/" + sent, true);
        after.putNull("keywords/$draft");
        if (r.replyOf() != null && !r.replyOf().isBlank())
            c.j().add(calls, "Email/set", "2").put("accountId", c.acc()).putObject("update").putObject(r.replyOf()).put("keywords/$answered", true);
        var res = c.j().call(c.auth(), Jmap.MAIL, calls);
        JsonNode made = Jmap.result(res, "0");
        if (made.path("created").path("m").isMissingNode())
            throw ApiException.bad("메일을 만들지 못했어요: " + made.path("notCreated").path("m").path("description").asText(made.path("notCreated").path("m").path("type").asText()));
        JsonNode s = Jmap.result(res, "1");
        if (s.path("created").path("s").isMissingNode())
            throw ApiException.bad("메일을 보내지 못했어요: " + s.path("notCreated").path("s").path("description").asText(s.path("notCreated").path("s").path("type").asText()));
        return Map.of("id", made.path("created").path("m").path("id").asText());
    }

    private ObjectNode att(Ctx c, String blob, String name, String type) {
        ObjectNode a = c.j().om().createObjectNode();
        a.put("blobId", blob).put("type", type == null || type.isBlank() ? "application/octet-stream" : type)
            .put("name", name == null || name.isBlank() ? "첨부" : name).put("disposition", "attachment");
        return a;
    }

    private static void put(ArrayNode arr, List<Addr> list) {
        for (Addr a : list) {
            ObjectNode o = arr.addObject();
            if (a.name() != null && !a.name().isBlank()) o.put("name", a.name().trim());
            o.put("email", a.email().trim().toLowerCase());
        }
    }

    static List<Addr> clean(List<Addr> in) {
        List<Addr> out = new ArrayList<>();
        if (in == null) return out;
        for (Addr a : in) {
            if (a == null || a.email() == null || a.email().isBlank()) continue;
            if (!EMAIL.matcher(a.email().trim()).matches()) throw ApiException.bad("메일 주소가 맞지 않아요: " + a.email());
            out.add(a);
        }
        return out;
    }

    private String identity(Ctx c) {
        return identity.computeIfAbsent(c.box().personId(), k -> {
            var calls = c.j().calls();
            c.j().add(calls, "Identity/get", "0").put("accountId", c.acc());
            JsonNode list = Jmap.result(c.j().call(c.auth(), Jmap.MAIL, calls), "0").path("list");
            for (JsonNode x : list) if (c.box().address().equalsIgnoreCase(x.path("email").asText())) return x.path("id").asText();
            if (list.size() > 0) return list.path(0).path("id").asText();
            // 보내는 사람 정보가 없으면 만들어요
            var mk = c.j().calls();
            c.j().add(mk, "Identity/set", "0").put("accountId", c.acc()).putObject("create").putObject("i").put("name", fromName(c)).put("email", c.box().address());
            return Jmap.result(c.j().call(c.auth(), Jmap.MAIL, mk), "0").path("created").path("i").path("id").asText();
        });
    }

    private String fromName(Ctx c) {
        return admin.personName(c.box().personId());
    }

    public byte[] blob(CurrentUser u, String blobId, String name, String type) {
        Ctx c = ctx(u);
        return c.j().download(c.auth(), c.acc(), blobId, name, type);
    }
}
