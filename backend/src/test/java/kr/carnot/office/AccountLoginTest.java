package kr.carnot.office;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
import org.springframework.test.web.servlet.ResultActions;

/** 기관 관리자가 직원 계정(아이디·이메일)을 고쳐요: 새 아이디로만 로그인되고, 겹치거나 규칙에 안 맞으면 막고, 직원은 못 바꿔요. */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AccountLoginTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;

    @BeforeAll
    static void cleanDb(@Autowired Flyway flyway, @Autowired kr.carnot.office.demo.DemoSeeder seeder) throws Exception {
        flyway.clean();
        flyway.migrate();
        seeder.run(null);
    }

    ResultActions tryLogin(String id) throws Exception {
        return mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"saesol\",\"login\":\"" + id + "\",\"password\":\"demo1234\"}"));
    }

    Cookie login(String id) throws Exception {
        return tryLogin(id).andExpect(status().isOk()).andReturn().getResponse().getCookie("SESSION");
    }

    String personId(Cookie s) throws Exception {
        return om.readTree(mvc.perform(get("/api/state").cookie(s)).andReturn().getResponse().getContentAsString()).path("me").path("personId").asText();
    }

    ResultActions rename(Cookie s, String pid, String next) throws Exception {
        return update(s, pid, "{\"login\":\"" + next + "\"}");
    }

    ResultActions update(Cookie s, String pid, String json) throws Exception {
        return mvc.perform(put("/api/accounts/" + pid).cookie(s).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void 관리자가_아이디를_바꾸면_새_아이디로만_로그인된다() throws Exception {
        Cookie admin = login("admin");
        Cookie staff = login("seoyun.kim");
        String pid = personId(staff);

        // 직원은 자기 아이디도 못 바꿔요 (관리자만)
        rename(staff, pid, "me.new").andExpect(status().isForbidden());
        // 규칙에 안 맞거나 이미 쓰는 아이디는 막아요
        rename(admin, pid, "Ab").andExpect(status().isBadRequest());
        rename(admin, pid, "admin").andExpect(status().isBadRequest());

        // 대문자는 소문자로 맞춰 저장해요
        rename(admin, pid, "SeoYun.K").andExpect(status().isOk()).andExpect(jsonPath("$.login").value("seoyun.k"));
        tryLogin("seoyun.kim").andExpect(status().is4xxClientError());
        login("seoyun.k");
        // 같은 회사 안에서 바뀐 아이디가 화면 상태에도 나와요
        mvc.perform(get("/api/state").cookie(admin)).andExpect(status().isOk())
            .andExpect(jsonPath("$.people[?(@.id == '" + pid + "')].login").value("seoyun.k"));
    }

    @Test
    void 관리자가_이메일을_고치고_잘못된_주소는_막는다() throws Exception {
        Cookie admin = login("admin");
        String pid = personId(login("harin.lee"));
        update(admin, pid, "{\"email\":\"not-an-email\"}").andExpect(status().isBadRequest());
        update(admin, pid, "{\"email\":\"harin@example.org\"}").andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("harin@example.org")).andExpect(jsonPath("$.login").value("harin.lee"));
    }
}
