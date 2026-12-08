package kr.carnot.office.console;

import java.time.LocalDate;
import java.util.List;
import kr.carnot.office.account.OrgRepository;
import kr.carnot.office.billing.SubscriptionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * 우리 회사(Carnot) 계정을 서버 설정으로 처음 한 번 만들어요.
 * HOME_ORG_CODE·HOME_ADMIN_LOGIN·HOME_ADMIN_PASSWORD가 있고 그 회사 아이디가 아직 없을 때만 만들고, 이미 있으면 아무것도 안 해요.
 * 비밀번호는 코드나 GitHub에 두지 않고 서버 환경 변수로만 받아요.
 */
@Component
@Order(30)
public class HomeOrgSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(HomeOrgSeeder.class);

    private final OnboardService onboard;
    private final OrgRepository orgs;
    @Value("${HOME_ORG_CODE:}") String code;
    @Value("${HOME_ORG_NAME:카르노}") String name;
    @Value("${HOME_ADMIN_LOGIN:}") String login;
    @Value("${HOME_ADMIN_PASSWORD:}") String password;
    @Value("${HOME_ADMIN_NAME:관리자}") String adminName;

    public HomeOrgSeeder(OnboardService onboard, OrgRepository orgs) {
        this.onboard = onboard;
        this.orgs = orgs;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (code.isBlank() || login.isBlank() || password.isBlank()) return;
        String c = code.trim().toLowerCase();
        if (orgs.byCode(c).isPresent()) return;
        var r = new OnboardService.OpenReq(name, c, "기업", null, adminName, login.trim().toLowerCase(), null, null,
            "premium", 50, LocalDate.now().plusYears(10), SubscriptionService.FEATURES, null, null);
        onboard.create("system", r, password);
        log.warn("우리 회사 계정을 만들었어요: 회사 아이디 {} / 관리자 아이디 {}", c, login);
    }
}
