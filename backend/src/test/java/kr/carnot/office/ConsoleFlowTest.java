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
    void 도입문의를_받아_콘솔에서_회사를_연다() throws Exception {
        // 스스로 가입은 닫혀 있어요
        mvc.perform(post("/api/signup/org").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
        // 누구나 도입문의를 남겨요 (로그인 없이)
        mvc.perform(post("/api/public/inquiries").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"orgName":"한빛연구소","orgType":"연구소","contactName":"박담당","phone":"010-1234-5678","email":"park@hanbit.kr","usersEst":25,
             "features":["mail","research"],"message":"메일과 연구행정을 쓰고 싶어요.","agree":true,
             "bizNumber":"123-45-67890","bizFile":{"name":"사업자등록증.pdf","type":"application/pdf","data":"JVBERi0xLjQK"}}
            """)).andExpect(status().isNoContent());
        mvc.perform(post("/api/public/inquiries").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"orgName\":\"x\",\"contactName\":\"y\",\"email\":\"a@b.kr\",\"agree\":false}"))
            .andExpect(status().isBadRequest());
        // 사업자등록증이 없으면 안 받아요
        var nofile = mvc.perform(post("/api/public/inquiries").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgName\":\"x\",\"contactName\":\"y\",\"email\":\"a@b.kr\",\"agree\":true,\"bizNumber\":\"1234567890\"}")).andReturn().getResponse();
        assertThat(nofile.getStatus()).isEqualTo(400);
        assertThat(nofile.getContentAsString()).contains("사업자등록증");
        Cookie op = op();
        JsonNode list = om.readTree(mvc.perform(get("/api/console/inquiries").cookie(op)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        JsonNode q = list.get(0);
        assertThat(q.path("orgName").asText()).isEqualTo("한빛연구소");
        assertThat(q.path("status").asText()).isEqualTo("새 문의");
        assertThat(q.path("bizNumber").asText()).isEqualTo("1234567890");
        byte[] f = mvc.perform(get("/api/console/inquiries/" + q.path("id").asLong() + "/biz-file").cookie(op)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(f)).startsWith("%PDF");
        // 고객사 계정으로는 못 받아요
        mvc.perform(get("/api/console/inquiries/" + q.path("id").asLong() + "/biz-file")).andExpect(status().isUnauthorized());
        // 콘솔에서 회사 열기 → 관리자 임시 비밀번호
        JsonNode opened = om.readTree(mvc.perform(post("/api/console/orgs").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"name":"한빛연구소","code":"hanbit","type":"연구소","adminName":"박담당","adminLogin":"park","adminEmail":"park@hanbit.kr",
             "planId":"trial","seats":25,"features":["mail","research"],"inquiryId":%d}
            """.formatted(q.path("id").asLong()))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        String temp = opened.path("tempPassword").asText();
        assertThat(temp).isNotBlank();
        // 같은 회사 아이디는 다시 못 써요
        mvc.perform(post("/api/console/orgs").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"x\",\"code\":\"hanbit\",\"adminName\":\"a\",\"adminLogin\":\"aaa\"}")).andExpect(status().isBadRequest());
        // 관리자가 임시 비밀번호로 들어오면 새 비밀번호 단계
        JsonNode lr = om.readTree(mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"hanbit\",\"login\":\"park\",\"password\":\"" + temp + "\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(lr.path("needNewPassword").asBoolean()).isTrue();
        // 문의는 '개설함', 구독 범위는 고른 대로
        list = om.readTree(mvc.perform(get("/api/console/inquiries").cookie(op)).andReturn().getResponse().getContentAsString());
        assertThat(list.get(0).path("status").asText()).isEqualTo("개설함");
        JsonNode d = om.readTree(mvc.perform(get("/api/console/overview").cookie(op)).andReturn().getResponse().getContentAsString());
        for (JsonNode o : d.get("orgs")) if ("hanbit".equals(o.path("code").asText())) {
            assertThat(o.path("features").toString()).isEqualTo("[\"mail\",\"research\"]");
            assertThat(o.at("/sub/seats").asInt()).isEqualTo(25);
        }
    }

    @Test
    void 콘솔에서_비밀번호를_직접_정해_회사를_열고_바꾼다() throws Exception {
        Cookie op = op();
        JsonNode r = om.readTree(mvc.perform(post("/api/console/orgs").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"name":"카르노","code":"carnot","type":"기업","adminName":"관리자","adminLogin":"carnot","password":"261201","planId":"premium","seats":50}
            """)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(r.path("tempPassword").asText("")).isEmpty();
        // 바로 로그인돼요 (새 비밀번호 단계 없이)
        JsonNode lr = om.readTree(mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"carnot\",\"login\":\"carnot\",\"password\":\"261201\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(lr.path("needNewPassword").asBoolean(false)).isFalse();
        // 너무 짧으면 안 돼요
        mvc.perform(put("/api/console/orgs/" + r.path("orgId").asText() + "/admin-password").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"password\":\"123\"}")).andExpect(status().isBadRequest());
        // 운영자가 관리자 비밀번호를 다시 정해요
        mvc.perform(put("/api/console/orgs/" + r.path("orgId").asText() + "/admin-password").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"login\":\"carnot\",\"password\":\"Carnot-2026\"}")).andExpect(status().isOk());
        assertThat(userLogin("carnot", "carnot")).isEqualTo(400);
        mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"orgCode\":\"carnot\",\"login\":\"carnot\",\"password\":\"Carnot-2026\"}")).andExpect(status().isOk());
    }

    @Test
    void 구독하지_않은_고객사를_지운다() throws Exception {
        Cookie op = op();
        JsonNode o = om.readTree(mvc.perform(post("/api/console/orgs").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
            {"name":"지울회사","code":"deltest","adminName":"관리자","adminLogin":"boss","password":"123456"}
            """)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        String id = o.path("orgId").asText();
        // 체험 중이면 못 지워요
        JsonNode c = om.readTree(mvc.perform(get("/api/console/orgs/" + id + "/delete-check").cookie(op)).andReturn().getResponse().getContentAsString());
        assertThat(c.path("ok").asBoolean()).isFalse();
        mvc.perform(post("/api/console/orgs/" + id + "/delete").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"confirm\":\"deltest\"}"))
            .andExpect(status().isBadRequest());
        setSub(op, id, "{\"planId\":\"trial\",\"seats\":10,\"extra10gb\":0,\"status\":\"해지\",\"endsOn\":null}");
        // 회사 아이디가 다르면 안 돼요
        mvc.perform(post("/api/console/orgs/" + id + "/delete").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"confirm\":\"nope\"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/console/orgs/" + id + "/delete").cookie(op).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"confirm\":\"deltest\"}"))
            .andExpect(status().isNoContent());
        assertThat(userLogin("deltest", "boss")).isNotEqualTo(200);
        JsonNode d = om.readTree(mvc.perform(get("/api/console/overview").cookie(op)).andReturn().getResponse().getContentAsString());
        for (JsonNode x : d.get("orgs")) assertThat(x.path("code").asText()).isNotEqualTo("deltest");
        // 다른 기관과 연구단 과제를 함께하는 회사는 막아요
        setSub(op, "sa", "{\"planId\":\"standard\",\"seats\":40,\"extra10gb\":0,\"status\":\"해지\",\"endsOn\":null}");
        c = om.readTree(mvc.perform(get("/api/console/orgs/sa/delete-check").cookie(op)).andReturn().getResponse().getContentAsString());
        assertThat(c.path("ok").asBoolean()).isFalse();
        assertThat(c.path("reason").asText()).contains("연구단");
        setSub(op, "sa", "{\"planId\":\"standard\",\"seats\":40,\"extra10gb\":0,\"status\":\"사용 중\",\"endsOn\":\"2099-12-31\"}");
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
