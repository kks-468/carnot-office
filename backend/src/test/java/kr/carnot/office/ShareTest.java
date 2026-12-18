package kr.carnot.office;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** 파일공유: 같은 기관 모두 보고, 올린 사람은 서버가 정하고, 고치기·지우기는 올린 사람·관리자만, 빈 폴더만 지워요. */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ShareTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;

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

    /** /api/sync 결과에서 거절된 항목 수 */
    int sync(Cookie s, String body) throws Exception {
        String r = mvc.perform(post("/api/sync").cookie(s).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return om.readTree(r).path("rejected").size();
    }

    JsonNode share(Cookie s, String id) throws Exception {
        JsonNode st = om.readTree(mvc.perform(get("/api/state").cookie(s)).andReturn().getResponse().getContentAsString());
        for (JsonNode x : st.path("shares")) if (id.equals(x.path("id").asText())) return x;
        return null;
    }

    String up(String id, String json) {
        return "{\"upserts\":[{\"kind\":\"share\",\"id\":\"" + id + "\",\"data\":" + json + "}]}";
    }

    String del(String id) {
        return "{\"deletes\":[{\"kind\":\"share\",\"id\":\"" + id + "\"}]}";
    }

    @Test
    void 올린_사람과_관리자만_고치고_빈_폴더만_지운다() throws Exception {
        Cookie a = login("seoyun.kim");
        Cookie b = login("harin.lee");
        Cookie admin = login("admin");

        // 폴더와 파일 (올린 사람을 남으로 적어 보내도 서버가 본인으로 바꿔요)
        assertThat(sync(a, up("sh1", "{\"id\":\"sh1\",\"type\":\"folder\",\"name\":\"양식\",\"by\":\"someone\"}"))).isZero();
        assertThat(sync(a, up("sh2", "{\"id\":\"sh2\",\"type\":\"file\",\"folder\":\"sh1\",\"name\":\"출장신청서.hwp\"}"))).isZero();
        String byA = share(a, "sh2").path("by").asText();
        assertThat(byA).isNotEqualTo("someone").isNotBlank();
        // 같은 기관 다른 직원도 보여요
        assertThat(share(b, "sh2")).isNotNull();

        // 다른 직원은 고치거나 지우지 못해요
        assertThat(sync(b, up("sh2", "{\"id\":\"sh2\",\"type\":\"file\",\"folder\":\"sh1\",\"name\":\"바꿈.hwp\"}"))).isEqualTo(1);
        assertThat(sync(b, del("sh2"))).isEqualTo(1);
        // 파일이 든 폴더는 못 지워요
        assertThat(sync(a, del("sh1"))).isEqualTo(1);

        // 관리자는 지울 수 있고, 비면 폴더도 지워져요
        assertThat(sync(admin, del("sh2"))).isZero();
        assertThat(sync(a, del("sh1"))).isZero();
        assertThat(share(a, "sh1")).isNull();
    }
}
