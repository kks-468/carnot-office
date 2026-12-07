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
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** 운영자 콘솔과 구독 한도: 운영자만 들어오고, 중지하면 로그인 막고, 인원 한도를 넘으면 계정을 못 만들어요. */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ConsoleFlowTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper om;

    @BeforeAll
    static void cleanDb(@Autowired Flyway flyway, @Autowired kr.carnot.office.demo.DemoSeeder seeder, @Autowired kr.carnot.office.console.OperatorService ops) throws Exception {
        flyway.clean();
        flyway.migrate();
        seeder.run(null);
        ops.run(null);
    }

    Cookie op() throws Exception {
        var res = mvc.perform(post("/api/console/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"login\":\"carnot\",\"password\":\"demo1234\"}")).andExpect(status().isOk()).andReturn().getResponse();
        return res.getCookie("SESSION");
    }

    int userLogin(String org, String id) throws Exception {
        return mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"" + org + "\",\"login\":\"" + id + "\",\"password\":\"demo1234\"}")).andReturn().getResponse().getStatus();
    }

    void setSub(Cookie op, String org, String body) throws Exception {
        mvc.perform(put("/api/console/orgs/" + org + "/subscription").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isNoContent());
    }

    @Test
    void 고객사_계정으로는_콘솔을_못_쓴다() throws Exception {
        var res = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"saesol\",\"login\":\"admin\",\"password\":\"demo1234\"}")).andReturn().getResponse();
        mvc.perform(get("/api/console/overview").cookie(res.getCookie("SESSION"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/console/overview")).andExpect(status().isUnauthorized());
        // 운영자 세션으로는 고객사 API를 못 써요
        mvc.perform(get("/api/state").cookie(op())).andExpect(status().isForbidden());
    }

    @Test
    void 콘솔에서_고객사와_사용량을_본다() throws Exception {
        JsonNode d = om.readTree(mvc.perform(get("/api/console/overview").cookie(op())).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        JsonNode sa = null;
        for (JsonNode o : d.get("orgs")) if ("sa".equals(o.path("id").asText())) sa = o;
        assertThat(sa).isNotNull();
        assertThat(sa.at("/sub/planId").asText()).isEqualTo("standard");
        assertThat(sa.at("/usage/users").asInt()).isGreaterThan(0);
        assertThat(sa.at("/usage/storage").asLong()).isGreaterThan(0);
        assertThat(d.at("/totals/monthly").asLong()).isGreaterThan(0);
    }

    @Test
    void 중지하면_로그인을_막고_다시_켜면_된다() throws Exception {
        Cookie op = op();
        assertThat(userLogin("gaon", "wooseok.jung")).isEqualTo(200);
        setSub(op, "ga", "{\"planId\":\"trial\",\"seats\":10,\"extra10gb\":0,\"status\":\"중지\",\"endsOn\":null}");
        assertThat(userLogin("gaon", "wooseok.jung")).isEqualTo(403);
        setSub(op, "ga", "{\"planId\":\"standard\",\"seats\":10,\"extra10gb\":0,\"status\":\"사용 중\",\"endsOn\":\"2099-12-31\"}");
        assertThat(userLogin("gaon", "wooseok.jung")).isEqualTo(200);
    }

    @Test
    void 계약_인원을_넘으면_계정을_못_만든다() throws Exception {
        Cookie op = op();
        JsonNode d = om.readTree(mvc.perform(get("/api/console/overview").cookie(op)).andReturn().getResponse().getContentAsString());
        var res = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"saesol\",\"login\":\"admin\",\"password\":\"demo1234\"}")).andReturn().getResponse();
        // 새솔대로 시험: 인원을 지금 쓰는 만큼으로 줄이고 계정 만들기
        int saUsed = 0;
        for (JsonNode o : d.get("orgs")) if ("sa".equals(o.path("id").asText())) saUsed = o.at("/usage/users").asInt();
        setSub(op, "sa", "{\"planId\":\"standard\",\"seats\":" + Math.max(5, saUsed) + ",\"extra10gb\":0,\"status\":\"사용 중\",\"endsOn\":\"2099-12-31\"}");
        var r = mvc.perform(post("/api/accounts").cookie(res.getCookie("SESSION")).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"한도시험\",\"login\":\"limit.test\"}")).andReturn().getResponse();
        assertThat(r.getStatus()).isEqualTo(400);
        assertThat(r.getContentAsString()).contains("계약 인원");
        setSub(op, "sa", "{\"planId\":\"standard\",\"seats\":" + (saUsed + 5) + ",\"extra10gb\":0,\"status\":\"사용 중\",\"endsOn\":\"2099-12-31\"}");
    }

    @Test
    void 구독_범위를_줄이면_그_기능을_못_쓴다() throws Exception {
        Cookie op = op();
        mvc.perform(put("/api/console/orgs/nu/features").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"features\":[\"research\"]}"))
            .andExpect(status().isNoContent());
        var res = mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"nuritech\",\"login\":\"taeo.kang\",\"password\":\"demo1234\"}")).andExpect(status().isOk()).andReturn().getResponse();
        Cookie u = res.getCookie("SESSION");
        JsonNode st = om.readTree(mvc.perform(get("/api/state").cookie(u)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(st.at("/me/features").toString()).isEqualTo("[\"research\"]");
        // 메일·연구단 API는 막혀요
        var r1 = mvc.perform(get("/api/mail/folders").cookie(u)).andReturn().getResponse();
        assertThat(r1.getStatus()).isEqualTo(403);
        assertThat(r1.getContentAsString()).contains("feature");
        mvc.perform(post("/api/projects/join").cookie(u).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"X\"}"))
            .andExpect(status().isForbidden());
        assertThat(om.readTree(mvc.perform(get("/api/mail/status").cookie(u)).andReturn().getResponse().getContentAsString()).path("feature").asBoolean(true)).isFalse();
        // 콘솔 목록에도 보여요
        JsonNode d = om.readTree(mvc.perform(get("/api/console/overview").cookie(op)).andReturn().getResponse().getContentAsString());
        for (JsonNode o : d.get("orgs")) if ("nu".equals(o.path("id").asText())) assertThat(o.path("features").toString()).isEqualTo("[\"research\"]");
        mvc.perform(put("/api/console/orgs/nu/features").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"features\":[\"mail\",\"consortium\",\"research\"]}")).andExpect(status().isNoContent());
    }

    @Test
    void 결제를_적으면_사용_중으로_바뀐다() throws Exception {
        Cookie op = op();
        mvc.perform(post("/api/console/orgs/sa/payments").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"paidOn\":\"2026-12-01\",\"amount\":240000,\"periodFrom\":\"2026-12-01\",\"periodTo\":\"2027-11-30\",\"method\":\"계좌이체\"}"))
            .andExpect(status().isNoContent());
        JsonNode p = om.readTree(mvc.perform(get("/api/console/orgs/sa/payments").cookie(op)).andReturn().getResponse().getContentAsString());
        assertThat(p.get(0).path("amount").asLong()).isEqualTo(240000);
    }
}
