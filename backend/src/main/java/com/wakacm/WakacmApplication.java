package com.wakacm;

import com.wakacm.configuration.WakacmProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@EnableConfigurationProperties({WakacmProperties.class, com.wakacm.proof.kifaa.KifaaLinkProperties.class})
@EnableScheduling
public class WakacmApplication {
    public static void main(String[] args) {
        SpringApplication.run(WakacmApplication.class, args);
    }
}
