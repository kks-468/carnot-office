package kr.carnot.office;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.Base64;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * 실제 메일 서버(Stalwart)로 주고받기. MAILSRV_TEST_URL·MAILSRV_TEST_ADMIN·MAILSRV_TEST_PASSWORD가 있을 때만 돌아요.
 * 예: docker run -p 8088:8080 stalwartlabs/stalwart 후 초기 설정
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@EnabledIfEnvironmentVariable(named = "MAILSRV_TEST_URL", matches = ".+")
class MailFlowTest {
    static final String DOMAIN = System.getenv().getOrDefault("MAILSRV_TEST_DOMAIN", "saesol.test");

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("carnot.mailsrv.url", () -> System.getenv("MAILSRV_TEST_URL"));
        r.add("carnot.mailsrv.admin", () -> System.getenv("MAILSRV_TEST_ADMIN"));
        r.add("carnot.mailsrv.password", () -> System.getenv("MAILSRV_TEST_PASSWORD"));
        r.add("carnot.mailsrv.key", () -> "test-key-0123456789abcdef");
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;

    @BeforeAll
    static void cleanDb(@Autowired Flyway flyway, @Autowired kr.carnot.office.demo.DemoSeeder seeder, @Autowired kr.carnot.office.console.OperatorService ops) throws Exception {
        flyway.clean();
        flyway.migrate();
        seeder.run(null);
        ops.run(null);
    }

    Cookie login(String org, String id) throws Exception {
        return mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"" + org + "\",\"login\":\"" + id + "\",\"password\":\"demo1234\"}")).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");
    }

    JsonNode json(org.springframework.test.web.servlet.ResultActions r) throws Exception {
        return om.readTree(r.andReturn().getResponse().getContentAsString());
    }

    @Test
    void 도메인을_등록하고_메일을_주고받는다() throws Exception {
        Cookie admin = login("saesol", "admin");
        Cookie seoyun = login("saesol", "seoyun.kim");

        // 회사 관리자도 도메인을 못 정하고, 운영자 콘솔에서만 해요
        mvc.perform(put("/api/mail/domain").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"domain\":\"" + DOMAIN + "\"}"))
            .andExpect(status().isForbidden());
        Cookie op = mvc.perform(post("/api/console/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"login\":\"carnot\",\"password\":\"demo1234\"}")).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");
        JsonNode d = json(mvc.perform(put("/api/console/orgs/sa/mail-domain").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"domain\":\"" + DOMAIN + "\"}")).andExpect(status().isOk()));
        // 회사 관리자는 볼 수 있어요
        assertThat(json(mvc.perform(get("/api/mail/domain").cookie(admin)).andExpect(status().isOk())).path("domain").asText()).isEqualTo(DOMAIN);
        assertThat(d.path("domain").asText()).isEqualTo(DOMAIN);
        boolean mx = false;
        for (JsonNode r : d.path("records")) if ("MX".equals(r.path("type").asText())) mx = true;
        assertThat(mx).isTrue();

        // 보내기 (첨부 포함)
        String file = Base64.getEncoder().encodeToString("첨부 내용".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        String subject = "회의 자료 " + System.nanoTime();
        mvc.perform(post("/api/mail/send").cookie(seoyun).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"to":[{"name":"관리자","email":"admin@%s"}],"subject":"%s","text":"자료 보내요.","files":[{"name":"자료.txt","type":"text/plain","data":"%s"}]}
            """.formatted(DOMAIN, subject, file))).andExpect(status().isOk());

        // 받는 쪽: 받은메일함에 와 있고, 안 읽은 수가 늘어요
        JsonNode m = null;
        for (int i = 0; i < 30 && m == null; i++) {
            JsonNode inbox = json(mvc.perform(get("/api/mail/messages?folder=inbox").cookie(admin)).andExpect(status().isOk()));
            for (JsonNode x : inbox.path("items")) if (subject.equals(x.path("subject").asText())) m = x;
            if (m == null) Thread.sleep(300);
        }
        assertThat(m).as("받은메일함에 도착").isNotNull();
        assertThat(m.path("subject").asText()).isEqualTo(subject);
        assertThat(m.path("seen").asBoolean()).isFalse();
        assertThat(json(mvc.perform(get("/api/mail/unread").cookie(admin))).path("count").asInt()).isGreaterThan(0);

        // 읽기: 본문·첨부, 읽음 표시
        JsonNode full = json(mvc.perform(get("/api/mail/messages/" + m.path("id").asText()).cookie(admin)).andExpect(status().isOk()));
        assertThat(full.path("text").asText()).contains("자료 보내요");
        JsonNode at = full.path("attachments").path(0);
        assertThat(at.path("name").asText()).isEqualTo("자료.txt");
        byte[] got = mvc.perform(get("/api/mail/blob/" + at.path("blobId").asText() + "?name=a.txt&type=text/plain").cookie(admin)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(got, java.nio.charset.StandardCharsets.UTF_8)).isEqualTo("첨부 내용");

        // 답장 → 보낸 사람 받은메일함에 Re: 로
        mvc.perform(post("/api/mail/send").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"to":[{"email":"seoyun.kim@%s"}],"subject":"Re: %s","text":"잘 받았어요.","replyOf":"%s"}
            """.formatted(DOMAIN, subject, m.path("id").asText()))).andExpect(status().isOk());
        JsonNode sent = json(mvc.perform(get("/api/mail/messages?folder=sent").cookie(admin)));
        assertThat(sent.path("items").path(0).path("subject").asText()).isEqualTo("Re: " + subject);
        // 검색 (색인은 조금 늦게 만들어질 수 있어요)
        int found = 0;
        for (int i = 0; i < 40 && found == 0; i++) {
            found = json(mvc.perform(get("/api/mail/messages?folder=inbox&q=" + java.net.URLEncoder.encode(subject.split(" ")[2], "UTF-8")).cookie(admin))).path("items").size();
            if (found == 0) Thread.sleep(500);
        }
        System.out.println("SEARCH FOUND " + found);

        // 지우기 → 휴지통
        mvc.perform(post("/api/mail/trash").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"ids\":[\"" + m.path("id").asText() + "\"]}"))
            .andExpect(status().isNoContent());
        JsonNode trash = json(mvc.perform(get("/api/mail/messages?folder=trash").cookie(admin)));
        boolean inTrash = false;
        for (JsonNode x : trash.path("items")) if (x.path("id").asText().equals(m.path("id").asText())) inTrash = true;
        assertThat(inTrash).isTrue();

        // 잘못된 주소는 거절
        mvc.perform(post("/api/mail/send").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"to\":[{\"email\":\"nope\"}],\"subject\":\"x\",\"text\":\"x\"}"))
            .andExpect(status().isBadRequest());
    }
}
