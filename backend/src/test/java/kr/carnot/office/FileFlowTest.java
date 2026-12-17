package kr.carnot.office;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import kr.carnot.office.billing.SubscriptionService;
import kr.carnot.office.file.FileMaintenance;
import kr.carnot.office.file.FileService;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

/** 첨부 파일 저장소(암호화 포함), 예전 첨부 옮기기, 바뀜 표식(version)을 확인해요. */
@SpringBootTest(properties = "carnot.data-key=test-data-key-0123456789abcdefghijklmnop")
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class FileFlowTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;
    @Autowired JdbcClient db;
    @Autowired FileMaintenance maintenance;
    @Autowired FileService files;
    @Autowired SubscriptionService subs;
    @Autowired kr.carnot.office.inquiry.InquiryService inquiries;

    @BeforeAll
    static void cleanDb(@Autowired Flyway flyway, @Autowired kr.carnot.office.demo.DemoSeeder seeder) throws Exception {
        flyway.clean();
        flyway.migrate();
        seeder.run(null);
    }

    Cookie login(String org, String id) throws Exception {
        var res = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"" + org + "\",\"login\":\"" + id + "\",\"password\":\"demo1234\"}")).andExpect(status().isOk()).andReturn().getResponse();
        return res.getCookie("SESSION");
    }

    JsonNode json(String s) throws Exception {
        return om.readTree(s);
    }

    JsonNode upload(Cookie s, String name, String type, byte[] data, String proj) throws Exception {
        var req = multipart("/api/files").file(new MockMultipartFile("file", name, type, data)).cookie(s).with(csrf());
        if (proj != null) req.param("proj", proj);
        return json(mvc.perform(req).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    JsonNode sync(Cookie s, String body) throws Exception {
        return json(mvc.perform(post("/api/sync").cookie(s).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    @Test
    void 올린_파일은_우리_기관만_받는다() throws Exception {
        Cookie sa = login("saesol", "admin");
        Cookie ga = login("gaon", "wooseok.jung");
        JsonNode m = upload(sa, "거래명세서.pdf", "application/pdf", "%PDF-1.4 hi".getBytes(), null);
        String id = m.path("id").asText();
        assertThat(id).matches(FileService.ID_PATTERN);
        assertThat(m.path("size").asLong()).isEqualTo(11);
        var r = mvc.perform(get("/api/files/" + id).cookie(sa)).andExpect(status().isOk()).andReturn().getResponse();
        assertThat(r.getContentAsByteArray()).isEqualTo("%PDF-1.4 hi".getBytes());
        assertThat(r.getContentType()).isEqualTo("application/pdf");
        mvc.perform(get("/api/files/" + id).cookie(ga)).andExpect(status().isNotFound());
        mvc.perform(get("/api/files/" + id)).andExpect(status().isUnauthorized());
    }

    @Test
    void 연구단_과제_첨부는_수락한_참여기관도_받는다() throws Exception {
        Cookie sa = login("saesol", "admin");
        Cookie ga = login("gaon", "wooseok.jung");
        Cookie nu = login("nuritech", "taeo.kang");
        String proj = db.sql("SELECT p.project_id FROM project_orgs p JOIN project_orgs q ON q.project_id = p.project_id "
            + "WHERE p.org_id = 'sa' AND q.org_id = 'ga' AND p.status = '수락' AND q.status = '수락' LIMIT 1").query(String.class).single();
        String id = upload(sa, "양식.hwp", "application/x-hwp", "hwp".getBytes(), proj).path("id").asText();
        mvc.perform(get("/api/files/" + id).cookie(ga)).andExpect(status().isOk());
        boolean nuIn = db.sql("SELECT count(*) FROM project_orgs WHERE project_id = ? AND org_id = 'nu' AND status = '수락'").param(proj).query(Integer.class).single() > 0;
        if (!nuIn) mvc.perform(get("/api/files/" + id).cookie(nu)).andExpect(status().isNotFound());
    }

    @Test
    void HTML_같은_파일은_내려받기로만_보낸다() throws Exception {
        Cookie sa = login("saesol", "admin");
        String id = upload(sa, "x.html", "text/html", "<script>alert(1)</script>".getBytes(), null).path("id").asText();
        var r = mvc.perform(get("/api/files/" + id).cookie(sa)).andExpect(status().isOk()).andReturn().getResponse();
        assertThat(r.getContentType()).isEqualTo("application/octet-stream");
        assertThat(r.getHeader("Content-Disposition")).startsWith("attachment");
        assertThat(r.getHeader("Content-Security-Policy")).contains("sandbox");
    }

    @Test
    void 문서_안의_예전_첨부를_파일로_옮긴다() throws Exception {
        Cookie sa = login("saesol", "admin");
        String png = "data:image/png;base64," + Base64.getEncoder().encodeToString(new byte[] {(byte) 0x89, 'P', 'N', 'G'});
        String txt = "data:text/plain;base64," + Base64.getEncoder().encodeToString("보고서".getBytes(StandardCharsets.UTF_8));
        sync(sa, "{\"upserts\":[{\"kind\":\"receipt\",\"id\":\"r-old\",\"data\":{\"id\":\"r-old\",\"date\":\"2026-12-01\",\"vendor\":\"가게\",\"amount\":1000,\"img\":\"" + png + "\"}},"
            + "{\"kind\":\"file\",\"id\":\"svc|s1|r1\",\"data\":{\"name\":\"보고서.txt\",\"type\":\"text/plain\",\"size\":9,\"data\":\"" + txt + "\"}}]}");
        maintenance.migrate();
        JsonNode st = json(mvc.perform(get("/api/state").cookie(sa)).andReturn().getResponse().getContentAsString());
        String img = null;
        for (JsonNode r : st.get("receipts")) {
            assertThat(r.path("img").asText()).doesNotStartWith("data:");
            if ("r-old".equals(r.path("id").asText())) img = r.path("img").asText();
        }
        assertThat(img).startsWith("/api/files/fl_");
        assertThat(mvc.perform(get(img).cookie(sa)).andReturn().getResponse().getContentAsByteArray()).hasSize(4);
        JsonNode f = st.get("files").get("svc|s1|r1");
        assertThat(f.has("data")).isFalse();
        assertThat(f.path("name").asText()).isEqualTo("보고서.txt");
        assertThat(new String(mvc.perform(get("/api/files/" + f.path("id").asText()).cookie(sa)).andReturn().getResponse().getContentAsByteArray(), StandardCharsets.UTF_8)).isEqualTo("보고서");
    }

    @Test
    void 표식은_바뀔_때만_달라지고_내_저장이면_그대로_따라온다() throws Exception {
        Cookie sa = login("saesol", "admin");
        String v0 = json(mvc.perform(get("/api/state/version").cookie(sa)).andReturn().getResponse().getContentAsString()).path("version").asText();
        String v1 = json(mvc.perform(get("/api/state/version").cookie(sa)).andReturn().getResponse().getContentAsString()).path("version").asText();
        assertThat(v1).isEqualTo(v0);
        JsonNode r = sync(sa, "{\"upserts\":[{\"kind\":\"notice\",\"id\":\"n-ver\",\"data\":{\"id\":\"n-ver\",\"title\":\"표식 시험\"}}]}");
        assertThat(r.path("prev").asText()).isEqualTo(v0);
        assertThat(r.path("version").asText()).isNotEqualTo(v0);
        String v2 = json(mvc.perform(get("/api/state/version").cookie(sa)).andReturn().getResponse().getContentAsString()).path("version").asText();
        assertThat(v2).isEqualTo(r.path("version").asText());
    }

    @Test
    void 첨부도_저장_용량에_들어가고_안_쓰는_파일은_지운다() throws Exception {
        Cookie sa = login("saesol", "admin");
        long before = subs.usage("sa").storage();
        String keep = upload(sa, "a.pdf", "application/pdf", new byte[5000], null).path("id").asText();
        String drop = upload(sa, "b.pdf", "application/pdf", new byte[3000], null).path("id").asText();
        assertThat(subs.usage("sa").storage()).isEqualTo(before + 8000);
        sync(sa, "{\"upserts\":[{\"kind\":\"file\",\"id\":\"9|keep\",\"data\":{\"id\":\"" + keep + "\",\"name\":\"a.pdf\",\"type\":\"application/pdf\",\"size\":5000}}]}");
        db.sql("UPDATE files SET created_at = now() - interval '2 days' WHERE id IN (?, ?)").param(keep).param(drop).update();
        files.removeOrphans("sa");
        assertThat(db.sql("SELECT count(*) FROM files WHERE id = ?").param(keep).query(Integer.class).single()).isEqualTo(1);
        assertThat(db.sql("SELECT count(*) FROM files WHERE id = ?").param(drop).query(Integer.class).single()).isZero();
    }

    @Test
    void 첨부는_DB에_암호화돼_저장되고_받을_때는_원래_내용이다() throws Exception {
        Cookie sa = login("saesol", "admin");
        byte[] plain = "통장사본 홍길동 123-456-789".getBytes(StandardCharsets.UTF_8);
        String id = upload(sa, "통장사본.pdf", "application/pdf", plain, null).path("id").asText();
        record Row(byte[] data, int enc, long size) {}
        Row r = db.sql("SELECT data, enc, size FROM files WHERE id = ?").param(id).query((rs, i) -> new Row(rs.getBytes(1), rs.getInt(2), rs.getLong(3))).single();
        assertThat(r.enc()).isEqualTo(1);
        assertThat(r.size()).isEqualTo(plain.length);
        assertThat(new String(r.data(), StandardCharsets.ISO_8859_1)).doesNotContain("123-456-789");
        assertThat(mvc.perform(get("/api/files/" + id).cookie(sa)).andReturn().getResponse().getContentAsByteArray()).isEqualTo(plain);
    }

    @Test
    void 암호화_전에_저장된_첨부와_사업자등록증도_켜질_때_암호화한다() throws Exception {
        Cookie sa = login("saesol", "admin");
        byte[] plain = "예전 파일".getBytes(StandardCharsets.UTF_8);
        String id = FileService.newId();
        db.sql("INSERT INTO files (id, org_id, name, type, size, data, enc) VALUES (?, 'sa', 'old.txt', 'text/plain', ?, ?, 0)")
            .param(id).param((long) plain.length).param(plain).update();
        long inq = db.sql("INSERT INTO inquiries (org_name, contact_name, email, ip, biz_number, biz_file_name, biz_file_type, biz_file, biz_file_enc) "
            + "VALUES ('테스트기관', '담당', 'a@b.kr', '127.0.0.1', '1234567890', 'biz.pdf', 'application/pdf', ?, 0) RETURNING id").param(plain).query(Long.class).single();
        maintenance.encryptExisting();
        assertThat(db.sql("SELECT enc FROM files WHERE id = ?").param(id).query(Integer.class).single()).isEqualTo(1);
        assertThat(db.sql("SELECT biz_file_enc FROM inquiries WHERE id = ?").param(inq).query(Integer.class).single()).isEqualTo(1);
        assertThat(mvc.perform(get("/api/files/" + id).cookie(sa)).andReturn().getResponse().getContentAsByteArray()).isEqualTo(plain);
        assertThat(inquiries.bizFile(inq).data()).isEqualTo(plain);
    }
}
