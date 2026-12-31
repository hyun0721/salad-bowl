package com.saladbowl.api.tax.record;

import com.jayway.jsonpath.JsonPath;
import com.saladbowl.api.support.IntegrationTest;
import com.saladbowl.api.support.TestAuth;
import com.saladbowl.api.support.TestAuth.AuthedUser;
import com.saladbowl.api.support.TestClock;
import com.saladbowl.api.support.TestGroups;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.LongStream;

import static com.saladbowl.api.support.TestTaxRecords.URL;
import static com.saladbowl.api.support.TestTaxRecords.createYear;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 지출계획의 그룹 공유. 계획 주인은 두 그룹의 일반 멤버이고 테스트의 오늘은 한국 시각 2026-06-15다. */
@Import(TestClock.Config.class)
class PlanSharingApiTest extends IntegrationTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    DataSource dataSource;

    AuthedUser admin;
    AuthedUser owner;
    long first;
    long second;
    long notMine;

    @BeforeEach
    void setUp() throws Exception {
        admin = TestAuth.signupAndLogin(mvc, "admin@example.test", "관리자");
        owner = TestAuth.signupAndLogin(mvc, "owner@example.test", "주인");
        first = TestGroups.createGroup(mvc, admin, "첫째");
        second = TestGroups.createGroup(mvc, admin, "둘째");
        notMine = TestGroups.createGroup(mvc, admin, "남의 그룹");
        TestGroups.join(mvc, admin, owner, first);
        TestGroups.join(mvc, admin, owner, second);
    }

    private static String body(long amount, Long version, String sharedGroupIds) {
        return """
                {"categoryMajor": "생활", "deductionCategory": "GENERAL", "paymentMethod": "CREDIT",
                 "amount": %d, "plannedYear": 2026, "plannedMonth": 8, "rowVersion": %s%s}
                """.formatted(amount, version, sharedGroupIds == null ? "" : ", \"sharedGroupIds\": " + sharedGroupIds);
    }

    private ResultActions send(MockHttpServletRequestBuilder request, AuthedUser user, String json) throws Exception {
        return mvc.perform(request.header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions add(String sharedGroupIds) throws Exception {
        return send(post("/plan-items"), owner, body(100, null, sharedGroupIds));
    }

    private long addId(String sharedGroupIds) throws Exception {
        String response = add(sharedGroupIds).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(response, "$.id")).longValue();
    }

    private ResultActions update(long id, long version, String sharedGroupIds) throws Exception {
        return send(put("/plan-items/" + id), owner, body(100, version, sharedGroupIds));
    }

    private List<Long> shared(long id) {
        return jdbc.queryForList("SELECT group_id FROM plan_shares WHERE plan_item_id = ? ORDER BY 1", Long.class, id);
    }

    private long storedVersion(long id) {
        return jdbc.queryForObject("SELECT row_version FROM tax_plan_items WHERE id = ?", Long.class, id);
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class);
    }

    private static List<Integer> ids(long... ids) {
        return LongStream.of(ids).mapToObj(Math::toIntExact).toList();
    }

    private ResultActions list() throws Exception {
        return mvc.perform(get("/plan-items?year=2026").header("Authorization", owner.bearer())).andExpect(status().isOk());
    }

    @Test
    void sharesWhenAddingAndIsPrivateByDefault() throws Exception {
        add(null).andExpect(status().isCreated()).andExpect(jsonPath("$.sharedGroupIds", empty()));
        add("null").andExpect(status().isCreated()).andExpect(jsonPath("$.sharedGroupIds", empty()));
        // 중복은 하나로 보고 오름차순으로 돌려준다. 거래 공개를 꺼도 계획은 공유된다.
        send(put("/groups/" + first + "/share"), owner, "{\"enabled\": false}").andExpect(status().isOk());
        add("[%d, %d, %d]".formatted(second, first, second)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.rowVersion").value(0))
                .andExpect(jsonPath("$.sharedGroupIds", contains(ids(first, second).toArray())));
        assertThat(count("plan_shares")).isEqualTo(2);
        list().andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[2].sharedGroupIds", contains(ids(first, second).toArray())));
    }

    @Test
    void replacingSharesRaisesTheVersionOnceAndKeepsUnchangedRows() throws Exception {
        long id = addId("[" + first + "]");
        String sharedAt = "SELECT shared_at::text FROM plan_shares WHERE plan_item_id = ? AND group_id = ?";
        String before = jdbc.queryForObject(sharedAt, String.class, id, first);

        update(id, 0, "[%d, %d]".formatted(first, second)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rowVersion").value(1))
                .andExpect(jsonPath("$.sharedGroupIds", contains(ids(first, second).toArray())));
        assertThat(storedVersion(id)).isEqualTo(1);
        assertThat(jdbc.queryForObject(sharedAt, String.class, id, first)).isEqualTo(before);
        update(id, 0, "[]").andExpect(status().isConflict());

        // 같은 목록, null, 생략은 버전을 올리지 않는다.
        for (String same : new String[]{"[%d, %d]".formatted(second, first), "null", null}) {
            update(id, 1, same).andExpect(status().isOk())
                    .andExpect(jsonPath("$.rowVersion").value(1))
                    .andExpect(jsonPath("$.sharedGroupIds", contains(ids(first, second).toArray())));
        }
        // 값과 공유를 함께 바꿔도 한 번만 오른다.
        send(put("/plan-items/" + id), owner, body(200, 1L, "[" + second + "]")).andExpect(status().isOk())
                .andExpect(jsonPath("$.rowVersion").value(2))
                .andExpect(jsonPath("$.sharedGroupIds", contains(ids(second).toArray())));
        assertThat(storedVersion(id)).isEqualTo(2);
        send(put("/plan-items/" + id), owner, body(200, 2L, "[]")).andExpect(status().isOk())
                .andExpect(jsonPath("$.rowVersion").value(3))
                .andExpect(jsonPath("$.sharedGroupIds", empty()));
        assertThat(storedVersion(id)).isEqualTo(3);
        assertThat(shared(id)).isEmpty();
    }

    @Test
    void rejectsInvalidGroupLists() throws Exception {
        long id = addId("[" + first + "]");
        String tooMany = LongStream.rangeClosed(1, 101).mapToObj(Long::toString).toList().toString();
        for (String invalid : new String[]{"[null]", "[\"" + first + "\"]", "[1.5]", "[true]", "[{}]", "1", "\"\"",
                "[99999999999999999999]", tooMany}) {
            add(invalid).andExpect(status().isBadRequest());
            update(id, 0, invalid).andExpect(status().isBadRequest());
        }
        // 상한인 100개는 길이 검사를 지나 멤버십 검사에서 걸린다.
        add(LongStream.rangeClosed(1001, 1100).boxed().toList().toString()).andExpect(status().isNotFound());
        assertThat(count("tax_plan_items")).isEqualTo(1);
        assertThat(shared(id)).containsExactly(first);
    }

    @Test
    void foreignGroupsAndOthersPlansAreNotFoundAndNothingIsSaved() throws Exception {
        long id = addId("[" + first + "]");
        String foreign = add("[%d, %d]".formatted(second, notMine)).andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();
        assertThat(add("[999999]").andExpect(status().isNotFound()).andReturn().getResponse().getContentAsString())
                .isEqualTo(foreign);
        send(put("/plan-items/" + id), owner, body(999, 0L, "[%d, %d]".formatted(second, notMine)))
                .andExpect(status().isNotFound());
        send(put("/plan-items/" + id), admin, body(999, 0L, "[" + first + "]")).andExpect(status().isNotFound());

        assertThat(count("tax_plan_items")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT amount FROM tax_plan_items WHERE id = ?", Long.class, id)).isEqualTo(100);
        assertThat(storedVersion(id)).isZero();
        assertThat(shared(id)).containsExactly(first);
        // 그룹 멤버의 조회와 그룹 응답에는 계획이 없다.
        mvc.perform(get("/plan-items?year=2026").header("Authorization", admin.bearer()))
                .andExpect(jsonPath("$", empty()));
        String detail = mvc.perform(get("/groups/" + first).header("Authorization", admin.bearer()))
                .andReturn().getResponse().getContentAsString();
        assertThat(detail).doesNotContain("생활", "plan", "shared");
    }

    @Test
    void otherWritesKeepTheShares() throws Exception {
        createYear(mvc, owner, 2026);
        long id = addId("[" + first + "]");

        send(post("/plan-items/" + id + "/complete"), owner, "{\"rowVersion\": 0}").andExpect(status().isOk())
                .andExpect(jsonPath("$.sharedGroupIds", contains(ids(first).toArray())));
        update(id, 1, "[]").andExpect(status().isBadRequest());
        send(post("/plan-items/" + id + "/reopen"), owner, "{\"rowVersion\": 1}").andExpect(status().isOk())
                .andExpect(jsonPath("$.sharedGroupIds", contains(ids(first).toArray())));
        mvc.perform(get(URL + "/2026").header("Authorization", owner.bearer()))
                .andExpect(jsonPath("$.planItems[0].sharedGroupIds", contains(ids(first).toArray())));

        // 옛 연도 경로는 sharedGroupIds를 받지 않는다.
        send(put(URL + "/2026/plan-items/" + id), owner, body(300, 2L, "[]")).andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].sharedGroupIds", contains(ids(first).toArray())));
        String legacy = URL + "/2026/plan-items/" + id;
        send(post(legacy + "/complete"), owner, "{\"rowVersion\": 3}").andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].sharedGroupIds", contains(ids(first).toArray())));
        send(post(legacy + "/reopen"), owner, "{\"rowVersion\": 4}").andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].sharedGroupIds", contains(ids(first).toArray())));
        send(put("/plan-items/" + id), owner, body(300, 5L, null).replace("2026", "2027"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sharedGroupIds", contains(ids(first).toArray())));
        assertThat(shared(id)).containsExactly(first);
    }

    @Test
    void leavingOrBeingRemovedDropsSharesAndRejoiningDoesNotRestoreThem() throws Exception {
        long id = addId("[%d, %d]".formatted(first, second));

        mvc.perform(delete("/groups/" + first + "/members/me").header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
        assertThat(shared(id)).containsExactly(second);
        mvc.perform(delete("/groups/" + second + "/members/" + owner.id()).header("Authorization", admin.bearer()))
                .andExpect(status().isNoContent());
        assertThat(shared(id)).isEmpty();

        TestGroups.join(mvc, admin, owner, first);
        list().andExpect(jsonPath("$[0].id").value(id)).andExpect(jsonPath("$[0].sharedGroupIds", empty()));
    }

    /** 그룹 삭제와 회원 삭제는 앱 API가 없어 운영 절차(docs/deploy.md)처럼 SQL로 한다. */
    @Test
    void deletingTheGroupPlanOrMemberDropsShares() throws Exception {
        long kept = addId("[%d, %d]".formatted(first, second));
        long deleted = addId("[%d, %d]".formatted(first, second));

        mvc.perform(delete("/plan-items/" + deleted).param("rowVersion", "0").header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
        assertThat(count("plan_shares")).isEqualTo(2);
        jdbc.update("DELETE FROM user_groups WHERE id = ?", first);
        assertThat(shared(kept)).containsExactly(second);
        assertThat(count("tax_plan_items")).isEqualTo(1);
        jdbc.update("DELETE FROM users WHERE id = ?", owner.id());
        assertThat(count("plan_shares")).isZero();
        assertThat(count("tax_plan_items")).isZero();
    }

    @Test
    void concurrentShareChangesWithOneVersionHaveOneWinner() throws Exception {
        for (int round = 0; round < 5; round++) {
            long id = addId(null);
            List<Integer> statuses = race(
                    () -> update(id, 0, "[" + first + "]").andReturn().getResponse().getStatus(),
                    () -> update(id, 0, "[" + second + "]").andReturn().getResponse().getStatus());
            assertThat(statuses).containsExactlyInAnyOrder(200, 409);
            assertThat(shared(id)).hasSize(1);
            assertThat(storedVersion(id)).isEqualTo(1);
        }
    }

    @Test
    void savingWaitsForAnUncommittedRemovalAndThenReturnsNotFound() throws Exception {
        long id = addId(null);
        try (var pool = Executors.newSingleThreadExecutor(); Connection removal = dataSource.getConnection()) {
            removal.setAutoCommit(false);
            int removerPid;
            try (var statement = removal.createStatement()) {
                statement.executeUpdate("DELETE FROM group_members WHERE group_id = " + first + " AND user_id = " + owner.id());
                var rs = statement.executeQuery("SELECT pg_backend_pid()");
                rs.next();
                removerPid = rs.getInt(1);
            }
            Future<Integer> save = pool.submit(() -> update(id, 0, "[" + first + "]").andReturn().getResponse().getStatus());
            long deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
            while (jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE ? = ANY(pg_blocking_pids(pid))",
                    Integer.class, removerPid) == 0) {
                assertThat(save.isDone()).as("save finished without waiting").isFalse();
                assertThat(System.nanoTime()).as("save never waited for the removal").isLessThan(deadline);
                Thread.onSpinWait();
            }
            removal.commit();
            assertThat(save.get(20, TimeUnit.SECONDS)).isEqualTo(404);
        }
        assertThat(shared(id)).isEmpty();
        assertThat(storedVersion(id)).isZero();
    }

    @Test
    void savingSharesWhileLeavingNeverDeadlocksOrReturns500() throws Exception {
        for (int round = 0; round < 10; round++) {
            // 짝수 회차는 새 공유를 넣고, 홀수 회차는 탈퇴로 지워지는 공유를 저장이 함께 지운다.
            long id = addId(round % 2 == 0 ? null : "[" + first + "]");
            String next = round % 2 == 0 ? "[" + first + "]" : "[]";
            List<Integer> statuses = race(
                    () -> update(id, 0, next).andReturn().getResponse().getStatus(),
                    () -> mvc.perform(delete("/groups/" + first + "/members/me").header("Authorization", owner.bearer()))
                            .andReturn().getResponse().getStatus());
            assertThat(statuses.get(0)).as("round %d save", round).isIn(round % 2 == 0 ? List.of(200, 404) : List.of(200));
            assertThat(statuses.get(1)).as("round %d leave", round).isEqualTo(204);
            assertThat(shared(id)).isEmpty();
            TestGroups.join(mvc, admin, owner, first);
        }
    }

    private interface Call {
        int run() throws Exception;
    }

    private static List<Integer> race(Call a, Call b) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Future<Integer> x = pool.submit(() -> {
                start.await();
                return a.run();
            });
            Future<Integer> y = pool.submit(() -> {
                start.await();
                return b.run();
            });
            start.countDown();
            return List.of(x.get(20, TimeUnit.SECONDS), y.get(20, TimeUnit.SECONDS));
        }
    }
}
