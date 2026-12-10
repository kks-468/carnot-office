package kr.carnot.office.state;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 화면이 가진 데이터가 아직 최신인지 알려 주는 짧은 표식.
 * 우리 기관·함께하는 연구단 기관의 문서, 기관 설정, 연구단 참여 상태가 바뀌면 값이 달라져요.
 * 화면은 1분마다 이 값만 물어보고, 달라졌을 때만 /api/state 전체를 다시 받아요.
 */
@Component
public class StateVersion {
    private final JdbcClient db;

    public StateVersion(JdbcClient db) {
        this.db = db;
    }

    public String of(String orgId) {
        return db.sql("""
            WITH p AS (SELECT project_id FROM project_orgs WHERE org_id = :me),
                 o AS (SELECT DISTINCT org_id FROM project_orgs WHERE project_id IN (SELECT project_id FROM p) UNION SELECT CAST(:me AS text))
            SELECT md5(concat_ws('|',
              (SELECT concat(max(updated_at), ':', count(*), ':', sum(version)) FROM records
                WHERE org_id IN (SELECT org_id FROM o) OR project_id IN (SELECT project_id FROM p)),
              (SELECT concat(max(updated_at), ':', count(*)) FROM org_docs WHERE org_id = :me),
              (SELECT string_agg(project_id || org_id || status, ',' ORDER BY project_id, org_id) FROM project_orgs
                WHERE project_id IN (SELECT project_id FROM p)),
              (SELECT string_agg(id || ':' || status || ':' || admin, ',' ORDER BY id) FROM users WHERE org_id = :me),
              (SELECT md5(CAST(s AS text)) FROM subscriptions s WHERE s.org_id = :me)))
            """).param("me", orgId).query(String.class).single();
    }
}
