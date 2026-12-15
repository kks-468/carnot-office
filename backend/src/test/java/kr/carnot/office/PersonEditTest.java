package kr.carnot.office;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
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

/** 직급·직위·부서는 기관 관리자만 바꾸고, 직원은 자기 정보를 고쳐도 그 칸은 그대로예요. */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PersonEditTest {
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

    JsonNode state(Cookie s) throws Exception {
        return om.readTree(mvc.perform(get("/api/state").cookie(s)).andReturn().getResponse().getContentAsString());
    }

    JsonNode personOf(JsonNode st, String id) {
        for (JsonNode p : st.get("people")) if (id.equals(p.path("id").asText())) return p;
        return null;
    }

    void save(Cookie s, JsonNode person) throws Exception {
        mvc.perform(post("/api/sync").cookie(s).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"upserts\":[{\"kind\":\"person\",\"id\":\"" + person.path("id").asText() + "\",\"data\":" + person + "}]}"))
            .andExpect(status().isOk());
    }

    @Test
    void 관리자는_직급을_바꾸고_직원은_자기_직급을_못_바꾼다() throws Exception {
        Cookie admin = login("admin");
        Cookie staff = login("seoyun.kim");
        String pid = state(staff).path("me").path("personId").asText();
        ObjectNode p = (ObjectNode) personOf(state(admin), pid).deepCopy();
        String level = p.path("level").asText();

        p.put("role", "책임연구원");
        save(admin, p);
        assertThat(personOf(state(admin), pid).path("role").asText()).isEqualTo("책임연구원");

        ObjectNode mine = (ObjectNode) personOf(state(staff), pid).deepCopy();
        mine.put("role", "원장");
        mine.put("level", "top");
        mine.put("phone", "010-1234-5678");
        save(staff, mine);
        JsonNode after = personOf(state(admin), pid);
        assertThat(after.path("role").asText()).isEqualTo("책임연구원");
        assertThat(after.path("level").asText()).isEqualTo(level);
        assertThat(after.path("phone").asText()).isEqualTo("010-1234-5678");
    }
}
