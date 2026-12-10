package kr.carnot.office;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/** Carnot office 백엔드 진입점. */
@SpringBootApplication
@org.springframework.scheduling.annotation.EnableScheduling
@ConfigurationPropertiesScan
public class CarnotOfficeApplication {
    public static void main(String[] args) {
        kr.carnot.office.common.DbUrl.applyFromEnv();
        SpringApplication.run(CarnotOfficeApplication.class, args);
    }
}
