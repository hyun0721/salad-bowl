package com.saladbowl.api.tax.record;

import com.saladbowl.api.support.IntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** V12: 옛 12칸 지출계획을 계획 항목으로 옮긴다. 따로 만든 스키마에서 V11까지 올리고 합성 자료를 넣은 뒤 V12를 실행한다. */
class SpendingPlanMigrationTest extends IntegrationTest {

    private static final String SCHEMA = "plan_migration";

    @Autowired
    DataSource dataSource;
    @Autowired
    JdbcTemplate jdbc;

    private FluentConfiguration flyway() {
        return Flyway.configure().dataSource(dataSource).schemas(SCHEMA).cleanDisabled(false);
    }

    @BeforeEach
    void migrateToV11() {
        flyway().target("11").load().migrate();
        jdbc.update("INSERT INTO plan_migration.users (id, email, password_hash, nickname) VALUES (1, 'a@example.test', '-', '가'), (2, 'b@example.test', '-', '나')");
        record(10, 1, 2026, 12);
        record(11, 1, 2027, 12);
        record(12, 2, 2026, 8);
        record(13, 2, 2027, 12);
        plan(10, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 9_999_999_999_999L);
        plan(11, 100, 0, 200, 0, 0, 0, 30, 40, 50, 0, 0, 0);
        plan(12, 0, 0, 700, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        plan(13, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        // 이미 있던 항목은 그대로 둔다.
        jdbc.update("""
                INSERT INTO plan_migration.tax_plan_items
                    (record_id, category_major, deduction_category, payment_method, amount, planned_month)
                VALUES (12, '생활', 'MARKET', 'CREDIT', 5, 3)""");
    }

    @AfterEach
    void dropSchema() {
        flyway().load().clean();
    }

    /** V14가 record_id를 지우므로 V12·V13의 동작은 V13까지만 올려 확인한다. */
    private void migrateToV13() {
        flyway().target("13").load().migrate();
    }

    private void record(long id, long owner, int year, int endMonth) {
        jdbc.update("""
                INSERT INTO plan_migration.tax_year_records
                    (id, owner_id, tax_year, total_salary, work_start_month, work_end_month, row_version)
                VALUES (?, ?, ?, 50000000, 1, ?, 1)""", id, owner, year, endMonth);
    }

    private void plan(long recordId, long... c) {
        jdbc.update("INSERT INTO plan_migration.tax_spending_plans VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
                recordId, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10], c[11]);
    }

    private List<Map<String, Object>> sums(String sql) {
        return jdbc.queryForList(sql);
    }

    @Test
    void movesEveryNonZeroCellWithoutChangingTheSums() {
        migrateToV13();

        // 구분별·결제수단별 합계가 같다. 2027년의 대중교통만 일반으로 센다.
        String before = """
                SELECT record_id, category, method, sum(amount) AS amount FROM (
                    SELECT p.record_id, CASE WHEN c.category = 'TRANSIT' AND p.record_id IN (11, 13)
                                             THEN 'GENERAL' ELSE c.category END AS category, c.method, c.amount
                    FROM plan_migration.tax_spending_plans p, LATERAL (VALUES
                        ('GENERAL', 'CREDIT', general_credit_fixed), ('GENERAL', 'DEBIT_CASH', general_debit_fixed),
                        ('GENERAL', 'UNDECIDED', general_flexible), ('MARKET', 'CREDIT', market_credit_fixed),
                        ('MARKET', 'DEBIT_CASH', market_debit_fixed), ('MARKET', 'UNDECIDED', market_flexible),
                        ('TRANSIT', 'CREDIT', transit_credit_fixed), ('TRANSIT', 'DEBIT_CASH', transit_debit_fixed),
                        ('TRANSIT', 'UNDECIDED', transit_flexible), ('CULTURE', 'CREDIT', culture_credit_fixed),
                        ('CULTURE', 'DEBIT_CASH', culture_debit_fixed), ('CULTURE', 'UNDECIDED', culture_flexible)
                    ) c (category, method, amount)) cells
                WHERE amount > 0 GROUP BY 1, 2, 3 ORDER BY 1, 2, 3""";
        String after = """
                SELECT record_id, deduction_category AS category, payment_method AS method, sum(amount) AS amount
                FROM plan_migration.tax_plan_items WHERE description = '기존 계획' GROUP BY 1, 2, 3 ORDER BY 1, 2, 3""";
        assertThat(sums(after)).hasSize(16).isEqualTo(sums(before));
        // 손으로 센 값: 2027년 일반 신용 = 일반 100 + 대중교통 30
        assertThat(jdbc.queryForObject("SELECT sum(amount) FROM plan_migration.tax_plan_items "
                + "WHERE record_id = 11 AND deduction_category = 'GENERAL' AND payment_method = 'CREDIT'", Long.class))
                .isEqualTo(130L);

        assertThat(sums("""
                SELECT category_major, category_minor, planned_month, completed_on, row_version
                FROM plan_migration.tax_plan_items WHERE record_id = 12 ORDER BY id""")).satisfiesExactly(
                kept -> assertThat(kept).containsEntry("category_major", "생활").containsEntry("planned_month", 3),
                moved -> assertThat(moved).containsEntry("category_major", "미분류").containsEntry("category_minor", null)
                        .containsEntry("planned_month", 8).containsEntry("completed_on", null).containsEntry("row_version", 0L));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM plan_migration.tax_spending_plans", Integer.class)).isEqualTo(4);
    }

    @Test
    void oldTableRefusesWritesButStillCascades() {
        migrateToV13();

        assertThatThrownBy(() -> jdbc.update("UPDATE plan_migration.tax_spending_plans SET general_flexible = 1"))
                .isInstanceOf(DataAccessException.class).hasMessageContaining("read-only");
        record(14, 2, 2025, 12);
        assertThatThrownBy(() -> plan(14, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))
                .isInstanceOf(DataAccessException.class).hasMessageContaining("read-only");

        jdbc.update("DELETE FROM plan_migration.users WHERE id = 1");
        assertThat(jdbc.queryForList("SELECT record_id FROM plan_migration.tax_spending_plans ORDER BY 1", Long.class))
                .containsExactly(12L, 13L);
        assertThat(jdbc.queryForList("SELECT DISTINCT record_id FROM plan_migration.tax_plan_items", Long.class))
                .containsExactly(12L);
    }

    @Test
    void v13RetainsPlansWhenARecordIsDeletedAndSupportsOldInserts() {
        migrateToV13();
        assertThat(jdbc.queryForMap("SELECT owner_id, planned_year FROM plan_migration.tax_plan_items WHERE record_id = 12 AND category_major = '생활'"))
                .containsEntry("owner_id", 2L).containsEntry("planned_year", 2026);
        jdbc.update("""
                INSERT INTO plan_migration.tax_plan_items
                    (record_id, category_major, deduction_category, payment_method, amount, planned_month)
                VALUES (12, '옛서버', 'GENERAL', 'CREDIT', 100, 9)""");
        assertThat(jdbc.queryForMap("SELECT owner_id, planned_year FROM plan_migration.tax_plan_items WHERE category_major = '옛서버'"))
                .containsEntry("owner_id", 2L).containsEntry("planned_year", 2026);
        jdbc.update("UPDATE plan_migration.tax_plan_items SET planned_year = 2027 WHERE category_major = '옛서버'");
        assertThat(jdbc.queryForObject("SELECT record_id FROM plan_migration.tax_plan_items WHERE category_major = '옛서버'", Long.class))
                .isEqualTo(13L);
        jdbc.update("DELETE FROM plan_migration.tax_year_records WHERE id = 12");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM plan_migration.tax_plan_items WHERE owner_id = 2", Integer.class))
                .isGreaterThan(0);
        jdbc.update("DELETE FROM plan_migration.users WHERE id = 2");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM plan_migration.tax_plan_items WHERE owner_id = 2", Integer.class))
                .isZero();
    }

    @Test
    void v13KeepsCompatibilityRecordLinksForNewPlansAndRecreatedYears() {
        migrateToV13();
        jdbc.update("""
                INSERT INTO plan_migration.tax_plan_items
                    (owner_id, planned_year, category_major, deduction_category, payment_method, amount, planned_month)
                VALUES (2, 2026, '새형태', 'GENERAL', 'CREDIT', 10, 9),
                       (2, 2025, '기록없음', 'GENERAL', 'CREDIT', 10, 9)
                """);
        assertThat(jdbc.queryForObject("SELECT record_id FROM plan_migration.tax_plan_items WHERE category_major = '새형태'", Long.class))
                .isEqualTo(12L);
        assertThat(jdbc.queryForObject("SELECT record_id FROM plan_migration.tax_plan_items WHERE category_major = '기록없음'", Long.class))
                .isNull();

        jdbc.update("UPDATE plan_migration.tax_plan_items SET planned_year = 2027 WHERE category_major = '새형태'");
        assertThat(jdbc.queryForObject("SELECT record_id FROM plan_migration.tax_plan_items WHERE category_major = '새형태'", Long.class))
                .isEqualTo(13L);
        jdbc.update("UPDATE plan_migration.tax_plan_items SET planned_year = 2025 WHERE category_major = '새형태'");
        assertThat(jdbc.queryForObject("SELECT record_id FROM plan_migration.tax_plan_items WHERE category_major = '새형태'", Long.class))
                .isNull();
        record(14, 2, 2025, 12);
        assertRecordAndOwnerCountsMatch(2, 2025, 14);

        jdbc.update("DELETE FROM plan_migration.tax_year_records WHERE id = 12");
        assertThat(jdbc.queryForObject("SELECT record_id FROM plan_migration.tax_plan_items WHERE category_major = '생활'", Long.class))
                .isNull();
        record(15, 2, 2026, 12);
        assertRecordAndOwnerCountsMatch(2, 2026, 15);
    }

    private void assertRecordAndOwnerCountsMatch(long owner, int year, long recordId) {
        Integer byRecord = jdbc.queryForObject("SELECT count(*) FROM plan_migration.tax_plan_items WHERE record_id = ?", Integer.class, recordId);
        Integer byOwnerYear = jdbc.queryForObject("""
                SELECT count(*) FROM plan_migration.tax_plan_items WHERE owner_id = ? AND planned_year = ?
                """, Integer.class, owner, year);
        assertThat(byRecord).isEqualTo(byOwnerYear);
    }
}
