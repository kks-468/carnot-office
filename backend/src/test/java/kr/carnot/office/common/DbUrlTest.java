package kr.carnot.office.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class DbUrlTest {
    @Test
    void Neon_주소를_그대로_붙여넣어도_된다() {
        var p = DbUrl.parse("  psql 'postgresql://neondb_owner:npg_Ab%40C1@ep-x-1.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require' ");
        assertThat(p.jdbcUrl()).isEqualTo("jdbc:postgresql://ep-x-1.ap-southeast-1.aws.neon.tech/neondb?sslmode=require");
        assertThat(p.user()).isEqualTo("neondb_owner");
        assertThat(p.password()).isEqualTo("npg_Ab@C1");
    }

    @Test
    void jdbc_주소는_그대로() {
        assertThat(DbUrl.parse("jdbc:postgresql://h/db").jdbcUrl()).isEqualTo("jdbc:postgresql://h/db");
        assertThat(DbUrl.parse("jdbc:postgresql://h/db").user()).isNull();
    }
}
