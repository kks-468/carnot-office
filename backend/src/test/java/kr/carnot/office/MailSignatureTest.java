package kr.carnot.office;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/** 메일 서명은 직원마다 따로, 본인 것만 보이고, DB에는 암호화돼 저장돼요. */
@SpringBootTest(properties = "carnot.data-key=test-data-key-0123456789abcdefghijklmnop")
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class MailSignatureTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcClient db;

    @BeforeAll
    static void cleanDb(@Autowired Flyway flyway, @Autowired kr.carnot.office.demo.DemoSeeder seeder) throws Exception {
        flyway.clean();
        flyway.migrate();
        seeder.run(null);
    }

    Cookie login(String id) throws Exception {
        return mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"saesol\",\"login\":\"" + id + "\",\"password\":\"demo1234\"}")).andExpect(status().isOk())
            .andReturn().getResponse().getCookie("SESSION");
    }

    @Test
    void 서명은_사람마다_따로_저장되고_암호화된다() throws Exception {
        Cookie a = login("seoyun.kim");
        Cookie b = login("harin.lee");
        String sig = "김서윤 / 수석연구원\\n010-1234-5678";
        mvc.perform(put("/api/mail/signature").cookie(a).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"text\":\"" + sig + "\",\"onNew\":true,\"onReply\":false}")).andExpect(status().isOk());

        mvc.perform(get("/api/mail/signature").cookie(a)).andExpect(status().isOk())
            .andExpect(jsonPath("$.text").value("김서윤 / 수석연구원\n010-1234-5678"))
            .andExpect(jsonPath("$.onReply").value(false));
        // 다른 직원에게는 자기(빈) 서명만 보여요
        mvc.perform(get("/api/mail/signature").cookie(b)).andExpect(status().isOk()).andExpect(jsonPath("$.text").value(""));

        // DB에는 평문이 아니라 암호문으로 있어요
        byte[] raw = db.sql("SELECT body FROM mail_signatures").query(byte[].class).single();
        assertThat(new String(raw, java.nio.charset.StandardCharsets.UTF_8)).doesNotContain("010-1234-5678");

        // 너무 긴 서명은 막아요
        mvc.perform(put("/api/mail/signature").cookie(a).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"text\":\"" + "가".repeat(2001) + "\",\"onNew\":true,\"onReply\":true}")).andExpect(status().isBadRequest());
    }
}
