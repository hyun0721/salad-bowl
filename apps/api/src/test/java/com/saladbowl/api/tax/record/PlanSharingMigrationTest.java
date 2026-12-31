package com.saladbowl.api.tax.record;

import com.saladbowl.api.support.IntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** V14: V13의 호환 장치를 지우고 계획 공유 표를 만든다. 따로 만든 스키마에서 V13까지 올리고 합성 자료를 넣은 뒤 실행한다. */
class PlanSharingMigrationTest extends IntegrationTest {

    private static final String SCHEMA = "plan_sharing";

    @Autowired
    DataSource dataSource;
    @Autowired
    JdbcTemplate jdbc;

    private FluentConfiguration flyway() {
        return Flyway.configure().dataSource(dataSource).schemas(SCHEMA).cleanDisabled(false);
    }

    @BeforeEach
    void migrateToV13() {
        flyway().target("13").load().migrate();
        jdbc.update("INSERT INTO plan_sharing.users (id, email, password_hash, nickname) VALUES (1, 'a@example.test', '-', '가'), (2, 'b@example.test', '-', '나')");
        jdbc.update("INSERT INTO plan_sharing.user_groups (id, name, created_by) VALUES (1, '가의 그룹', 1), (2, '나의 그룹', 2)");
        jdbc.update("INSERT INTO plan_sharing.group_members (group_id, user_id, role) VALUES (1, 1, 'ADMIN'), (2, 2, 'ADMIN')");
        record(10, 1);
        jdbc.update("""
                INSERT INTO plan_sharing.tax_plan_items
                    (id, record_id, owner_id, planned_year, category_major, deduction_category, payment_method, amount, planned_month)
                VALUES (100, 10, 1, 2026, '생활', 'GENERAL', 'CREDIT', 1000, 3),
                       (200, NULL, 2, 2027, '생활', 'GENERAL', 'CREDIT', 2000, 4)
                """);
    }

    @AfterEach
    void dropSchema() {
        flyway().load().clean();
    }

    private void record(long id, long owner) {
        jdbc.update("""
                INSERT INTO plan_sharing.tax_year_records
                    (id, owner_id, tax_year, total_salary, work_start_month, work_end_month, row_version)
                VALUES (?, ?, 2026, 50000000, 1, 12, 1)""", id, owner);
    }

    private int count(String sql) {
        return jdbc.queryForObject(sql, Integer.class);
    }

    private void share(long item, long group, long owner) {
        jdbc.update("INSERT INTO plan_sharing.plan_shares (plan_item_id, group_id, owner_id) VALUES (?, ?, ?)", item, group, owner);
    }

    @Test
    void keepsPlansAndRemovesTheCompatibilityObjects() {
        String plans = """
                SELECT id, owner_id, planned_year, category_major, amount, planned_month, row_version
                FROM plan_sharing.tax_plan_items ORDER BY id""";
        var before = jdbc.queryForList(plans);

        flyway().load().migrate();

        assertThat(jdbc.queryForList(plans)).hasSize(2).isEqualTo(before);
        assertThat(count("SELECT count(*) FROM information_schema.columns WHERE table_schema = 'plan_sharing' "
                + "AND table_name = 'tax_plan_items' AND column_name = 'record_id'")).isZero();
        assertThat(count("SELECT count(*) FROM pg_proc WHERE pronamespace = 'plan_sharing'::regnamespace "
                + "AND proname IN ('tax_plan_items_compatibility', 'tax_year_record_plan_compatibility')")).isZero();
        assertThat(count("SELECT count(*) FROM information_schema.triggers WHERE trigger_schema = 'plan_sharing' "
                + "AND trigger_name IN ('tax_plan_items_compatibility', 'tax_year_record_plan_compatibility')")).isZero();
    }

    @Test
    void refusesSharingOthersPlansAndForeignGroups() {
        flyway().load().migrate();

        share(100, 1, 1);
        // 남의 계획
        assertThatThrownBy(() -> share(200, 1, 1)).isInstanceOf(DataIntegrityViolationException.class);
        // 속하지 않은 그룹
        assertThatThrownBy(() -> share(100, 2, 1)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> share(100, 2, 2)).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(count("SELECT count(*) FROM plan_sharing.plan_shares WHERE shared_at IS NOT NULL")).isEqualTo(1);
    }

    /** 배포 중에는 #148 서버가 새 DB에 붙는다. 그 서버가 쓰는 모양의 쓰기가 그대로 동작해야 한다. */
    @Test
    void previousServerWritesStillWork() {
        flyway().load().migrate();

        jdbc.update("""
                INSERT INTO plan_sharing.tax_plan_items
                    (amount, category_major, category_minor, completed_on, deduction_category, description,
                     owner_id, payment_method, planned_month, planned_year, row_version)
                VALUES (10, '옛서버', NULL, NULL, 'GENERAL', NULL, 2, 'CREDIT', 9, 2026, 0)""");
        record(11, 2);
        assertThat(jdbc.update("""
                UPDATE plan_sharing.tax_plan_items SET amount = 20, planned_year = 2027, row_version = 1
                WHERE category_major = '옛서버' AND row_version = 0""")).isEqualTo(1);
        jdbc.update("DELETE FROM plan_sharing.tax_year_records WHERE id = 11");
        assertThat(jdbc.update("DELETE FROM plan_sharing.tax_plan_items WHERE category_major = '옛서버' AND row_version = 1"))
                .isEqualTo(1);
    }

    /** #148 서버의 새 경로는 계획 행을 먼저, 옛 연도 경로는 연도 기록을 먼저 잠근다. 어느 쪽이 걸쳐 있어도 교착하지 않아야 한다. */
    @Test
    void doesNotDeadlockWithAWriterThatLockedThePlanFirst() throws Exception {
        migrateWhileWriting("tax_plan_items WHERE id = 100", "tax_year_records WHERE id = 10");
    }

    @Test
    void doesNotDeadlockWithAWriterThatLockedTheYearFirst() throws Exception {
        migrateWhileWriting("tax_year_records WHERE id = 10", "tax_plan_items WHERE id = 100");
    }

    private void migrateWhileWriting(String first, String second) throws Exception {
        // 풀을 먼저 닫아야 실패했을 때 쓰기 쪽 트랜잭션이 풀려 마이그레이션 스레드가 끝난다.
        try (var pool = Executors.newSingleThreadExecutor(); Connection writer = dataSource.getConnection()) {
            writer.setAutoCommit(false);
            lockRow(writer, first);
            Future<?> migration = pool.submit(() -> flyway().load().migrate());
            awaitMigrationLocking(migration);
            lockRow(writer, second);
            writer.commit();
            migration.get(60, TimeUnit.SECONDS);
        }
        assertThat(count("SELECT count(*) FROM plan_sharing.flyway_schema_history WHERE version = '14' AND success")).isEqualTo(1);
    }

    private void lockRow(Connection connection, String row) throws SQLException {
        try (var statement = connection.createStatement()) {
            statement.execute("SELECT 1 FROM plan_sharing." + row + " FOR UPDATE");
        }
    }

    /** 마이그레이션이 표 잠금에서 기다리거나 다시 시도하려고 쉬는 상태가 보일 때까지 기다린다. */
    private void awaitMigrationLocking(Future<?> migration) throws InterruptedException {
        long deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
        while (count("""
                SELECT count(*) FROM pg_stat_activity
                WHERE pid <> pg_backend_pid() AND query LIKE '%LOCK TABLE tax_year_records, tax_plan_items%'
                  AND (wait_event_type = 'Lock' OR wait_event = 'PgSleep')""") == 0) {
            assertThat(migration.isDone()).as("migration finished before waiting").isFalse();
            assertThat(System.nanoTime()).as("migration never tried to lock").isLessThan(deadline);
            Thread.onSpinWait();
        }
    }

    @Test
    void revokesSupabaseRolesFromTheShareTable() {
        jdbc.execute("CREATE ROLE anon");
        jdbc.execute("CREATE ROLE authenticated");
        try {
            // Supabase처럼 새 표에 권한이 자동으로 붙는 상태
            jdbc.execute("ALTER DEFAULT PRIVILEGES IN SCHEMA plan_sharing GRANT ALL ON TABLES TO anon, authenticated");

            flyway().load().migrate();

            for (String role : new String[]{"anon", "authenticated"}) {
                assertThat(jdbc.queryForObject("SELECT has_table_privilege(?, 'plan_sharing.plan_shares', "
                        + "'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')", Boolean.class, role)).isFalse();
            }
        } finally {
            for (String role : new String[]{"anon", "authenticated"}) {
                jdbc.execute("DROP OWNED BY " + role);
                jdbc.execute("DROP ROLE " + role);
            }
        }
    }
}
