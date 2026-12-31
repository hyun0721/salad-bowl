package com.saladbowl.api.tax.record;

import com.jayway.jsonpath.JsonPath;
import com.saladbowl.api.common.ApiException;
import com.saladbowl.api.support.IntegrationTest;
import com.saladbowl.api.support.TestAuth;
import com.saladbowl.api.support.TestAuth.AuthedUser;
import com.saladbowl.api.support.TestClock;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemRequest;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.OwnedPlanItemRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static com.saladbowl.api.support.TestTaxRecords.URL;
import static com.saladbowl.api.support.TestTaxRecords.putCash;
import static com.saladbowl.api.support.TestTaxRecords.cashBody;
import static com.saladbowl.api.support.TestTaxRecords.cardBody;
import static com.saladbowl.api.support.TestTaxRecords.postCard;
import static com.saladbowl.api.support.TestTaxRecords.createYear;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 지출계획 항목의 저장·완료·되돌리기와 소유자 확인. 금액과 내용은 모두 합성값이고 테스트의 오늘은 한국 시각 2026-06-15다. */
@Import(TestClock.Config.class)
class TaxPlanItemApiTest extends IntegrationTest {

    private static final long MAX = 9_999_999_999_999L;

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    TestClock clock;
    @Autowired
    TaxPlanItemService service;

    AuthedUser owner;
    long yearVersion;

    @BeforeEach
    void createOwnerYear() throws Exception {
        owner = TestAuth.signupAndLogin(mvc, "owner@example.test", "소유자");
        yearVersion = createYear(mvc, owner, 2026);
    }

    @AfterEach
    void resetClock() {
        clock.reset();
    }

    private static String body(String category, String method, Object amount, Object month, Long rowVersion) {
        return """
                {"categoryMajor": "생활", "categoryMinor": "가구/가전", "description": "세탁기 교체",
                 "deductionCategory": "%s", "paymentMethod": "%s", "amount": %s, "plannedMonth": %s, "rowVersion": %s}
                """.formatted(category, method, amount, month, rowVersion);
    }

    private static final String WASHER = body("GENERAL", "UNDECIDED", 2_000_000, 10, null);

    private ResultActions send(MockHttpServletRequestBuilder request, AuthedUser user, String json) throws Exception {
        return mvc.perform(request.header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions add(AuthedUser user, int year, String json) throws Exception {
        return send(post(URL + "/" + year + "/plan-items"), user, json);
    }

    private long addId(AuthedUser user, int year, String json) throws Exception {
        String response = add(user, year, json).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        List<Number> ids = JsonPath.read(response, "$.planItems[*].id");
        return ids.stream().mapToLong(Number::longValue).max().orElseThrow();
    }

    private static String item(int year, long id) {
        return URL + "/" + year + "/plan-items/" + id;
    }

    private static String ownedBody(int year, int month, String category, long amount, Long version) {
        return body(category, "CREDIT", amount, month, version)
                .replace("\"plannedMonth\"", "\"plannedYear\": " + year + ", \"plannedMonth\"");
    }

    private long addOwnedId(int year, int month, String category, long amount) throws Exception {
        String response = send(post("/plan-items"), owner, ownedBody(year, month, category, amount, null))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(response, "$.id")).longValue();
    }

    private ResultActions complete(long id, String json) throws Exception {
        return send(post(item(2026, id) + "/complete"), owner, json);
    }

    private ResultActions read(int year) throws Exception {
        return mvc.perform(get(URL + "/" + year).header("Authorization", owner.bearer())).andExpect(status().isOk());
    }

    private int count() {
        return jdbc.queryForObject("SELECT count(*) FROM tax_plan_items", Integer.class);
    }

    @Test
    void savesEditsAndDeletesItems() throws Exception {
        read(2026).andExpect(jsonPath("$.planItems", hasSize(0)));
        long washer = addId(owner, 2026, WASHER);
        add(owner, 2026, """
                {"categoryMajor": "  문화/여가 ", "categoryMinor": " ", "deductionCategory": "CULTURE",
                 "paymentMethod": "CREDIT", "amount": 200000, "plannedMonth": 7}
                """)
                .andExpect(status().isCreated())
                // 예정한 달 순서다.
                .andExpect(jsonPath("$.planItems[*].plannedMonth", contains(7, 10)))
                .andExpect(jsonPath("$.planItems[0].categoryMajor").value("문화/여가"))
                .andExpect(jsonPath("$.planItems[0].categoryMinor").value(nullValue()))
                .andExpect(jsonPath("$.planItems[0].description").value(nullValue()))
                .andExpect(jsonPath("$.planItems[1].description").value("세탁기 교체"))
                .andExpect(jsonPath("$.planItems[1].paymentMethod").value("UNDECIDED"))
                .andExpect(jsonPath("$.planItems[1].amount").value(2_000_000))
                .andExpect(jsonPath("$.planItems[1].completedOn").value(nullValue()))
                .andExpect(jsonPath("$.rowVersion").value(yearVersion))
                .andExpect(jsonPath("$.totals.creditCulture").value(0));

        send(put(item(2026, washer)), owner, body("MARKET", "DEBIT_CASH", 1, 1, 0L))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].id").value(washer))
                .andExpect(jsonPath("$.planItems[0].rowVersion").value(1))
                .andExpect(jsonPath("$.planItems[0].deductionCategory").value("MARKET"))
                .andExpect(jsonPath("$.planItems[0].amount").value(1));

        mvc.perform(delete(item(2026, washer)).param("rowVersion", "1").header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
        read(2026).andExpect(jsonPath("$.planItems", hasSize(1)));
    }

    @Test
    void staleVersionIsConflictForEveryWrite() throws Exception {
        long id = addId(owner, 2026, WASHER);
        send(put(item(2026, id)), owner, body("GENERAL", "CREDIT", 500_000, 9, 0L)).andExpect(status().isOk());

        for (Long stale : new Long[]{0L, null}) {
            send(put(item(2026, id)), owner, body("GENERAL", "CREDIT", 1, 1, stale)).andExpect(status().isConflict());
        }
        complete(id, "{\"rowVersion\": 0}").andExpect(status().isConflict());
        send(post(item(2026, id) + "/reopen"), owner, "{\"rowVersion\": 0}").andExpect(status().isConflict());
        mvc.perform(delete(item(2026, id)).param("rowVersion", "0").header("Authorization", owner.bearer()))
                .andExpect(status().isConflict());
        read(2026).andExpect(jsonPath("$.planItems[0].amount").value(500_000))
                .andExpect(jsonPath("$.planItems[0].completedOn").value(nullValue()));
    }

    @Test
    void completingSetsTheKoreanDateAndCanBeUndone() throws Exception {
        long id = addId(owner, 2026, WASHER);
        // UTC로는 6월 30일, 한국 시각으로는 7월 1일이다.
        clock.set(Instant.parse("2026-06-30T15:30:00Z"));

        // 미정이던 일반 지출은 결제수단을 정해야 완료된다.
        complete(id, "{\"rowVersion\": 0}").andExpect(status().isBadRequest());
        complete(id, "{\"rowVersion\": 0, \"paymentMethod\": \"UNDECIDED\"}").andExpect(status().isBadRequest());
        // 요청에 날짜를 넣어도 쓰지 않는다.
        complete(id, "{\"rowVersion\": 0, \"paymentMethod\": \"CREDIT\", \"completedOn\": \"2026-01-01\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].completedOn").value("2026-07-01"))
                .andExpect(jsonPath("$.planItems[0].paymentMethod").value("CREDIT"))
                .andExpect(jsonPath("$.planItems[0].rowVersion").value(1));

        // 완료한 계획은 다시 완료하거나 고칠 수 없다.
        complete(id, "{\"rowVersion\": 1}").andExpect(status().isBadRequest());
        send(put(item(2026, id)), owner, body("GENERAL", "CREDIT", 1, 1, 1L)).andExpect(status().isBadRequest());

        send(post(item(2026, id) + "/reopen"), owner, "{\"rowVersion\": 1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].completedOn").value(nullValue()))
                .andExpect(jsonPath("$.planItems[0].paymentMethod").value("CREDIT"));
    }

    @Test
    void methodNeutralItemsCompleteWithoutAMethod() throws Exception {
        long id = addId(owner, 2026, body("MARKET", "UNDECIDED", 300_000, 9, null));
        complete(id, "{\"rowVersion\": 0}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].completedOn").value("2026-06-15"))
                .andExpect(jsonPath("$.planItems[0].paymentMethod").value("UNDECIDED"));
    }

    @Test
    void completingKeepsADecidedMethodAndCompletedItemsCanBeDeleted() throws Exception {
        long id = addId(owner, 2026, body("GENERAL", "CREDIT", 300_000, 9, null));
        complete(id, "{\"rowVersion\": 0, \"paymentMethod\": \"DEBIT_CASH\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].paymentMethod").value("CREDIT"));
        mvc.perform(delete(item(2026, id)).param("rowVersion", "1").header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
        assertThat(count()).isZero();
    }

    @Test
    void completionDateStaysInsideTheTaxYear() throws Exception {
        createYear(mvc, owner, 2027);
        long next = addId(owner, 2027, WASHER);
        send(post(item(2027, next) + "/complete"), owner, "{\"rowVersion\": 0, \"paymentMethod\": \"CREDIT\"}")
                .andExpect(status().isBadRequest());

        long id = addId(owner, 2026, WASHER);
        // 한국 시각 2027-01-01 00:30
        clock.set(Instant.parse("2026-12-31T15:30:00Z"));
        complete(id, "{\"rowVersion\": 0, \"paymentMethod\": \"CREDIT\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].completedOn").value("2026-12-31"));
        send(post(item(2027, next) + "/complete"), owner, "{\"rowVersion\": 0, \"paymentMethod\": \"CREDIT\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[0].completedOn").value("2027-01-01"));
    }

    /** 예정한 달이 자료에 다 들어온 뒤 체크한 계획만 그 달 말일에 쓴 것으로 둔다. 오늘은 6월 15일이다. */
    @Test
    void completingAPlanWhoseMonthIsAlreadyInTheStatementsUsesThatMonthsEnd() throws Exception {
        long before = addId(owner, 2026, body("GENERAL", "CREDIT", 1_000, 5, null));
        long after = addId(owner, 2026, body("GENERAL", "CREDIT", 1_000, 5, null));
        long june = addId(owner, 2026, body("GENERAL", "CREDIT", 1_000, 6, null));
        postCard(mvc, owner, 2026, cardBody("가나카드", "2026-05-30", null, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L))
                .andExpect(status().isCreated());
        complete(before, "{\"rowVersion\": 0}").andExpect(status().isOk());
        putCash(mvc, owner, 2026, cashBody("2026-05-31", null, 0L, 0L, 0L, 0L)).andExpect(status().isOk());
        complete(after, "{\"rowVersion\": 0}").andExpect(status().isOk());
        complete(june, "{\"rowVersion\": 0}").andExpect(status().isOk())
                .andExpect(jsonPath("$.planItems[*].completedOn", contains("2026-06-15", "2026-05-31", "2026-06-15")));
    }

    @Test
    void transitIsOnlyForYearsThatHaveIt() throws Exception {
        createYear(mvc, owner, 2027);
        String transit = body("TRANSIT", "CREDIT", 50_000, 8, null);
        add(owner, 2026, transit).andExpect(status().isCreated());
        add(owner, 2027, transit).andExpect(status().isBadRequest());
        long id = addId(owner, 2027, WASHER);
        send(put(item(2027, id)), owner, body("TRANSIT", "CREDIT", 50_000, 8, 0L)).andExpect(status().isBadRequest());
    }

    @Test
    void rejectsInvalidItems() throws Exception {
        List<String> invalid = List.of(
                body("GENERAL", "CREDIT", 0, 7, null),
                body("GENERAL", "CREDIT", -1, 7, null),
                body("GENERAL", "CREDIT", MAX + 1, 7, null),
                body("GENERAL", "CREDIT", 1000.5, 7, null),
                body("GENERAL", "CREDIT", null, 7, null),
                body("GENERAL", "CREDIT", 1000, 0, null),
                body("GENERAL", "CREDIT", 1000, 13, null),
                body("GENERAL", "CREDIT", 1000, 7.5, null),
                body("INSURANCE", "CREDIT", 1000, 7, null),
                body("GENERAL", "CASH", 1000, 7, null),
                WASHER.replace("\"생활\"", "\"  \""),
                WASHER.replace("\"생활\"", "null"),
                WASHER.replace("생활", "가".repeat(101)),
                WASHER.replace("가구/가전", "가".repeat(101)),
                WASHER.replace("세탁기 교체", "가".repeat(51)),
                WASHER.replace("세탁기 교체", "세탁기\\u0000"),
                "{}");
        for (String json : invalid) {
            add(owner, 2026, json)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        assertThat(count()).isZero();

        add(owner, 2026, WASHER.replace("세탁기 교체", "가".repeat(50))).andExpect(status().isCreated());
    }

    @Test
    void totalOfTheYearIsCapped() throws Exception {
        long big = addId(owner, 2026, body("GENERAL", "CREDIT", MAX - 1, 7, null));
        long small = addId(owner, 2026, body("GENERAL", "CREDIT", 1, 8, null));
        add(owner, 2026, body("GENERAL", "CREDIT", 1, 8, null)).andExpect(status().isBadRequest());
        send(put(item(2026, small)), owner, body("GENERAL", "CREDIT", 2, 8, 0L)).andExpect(status().isBadRequest());

        // 완료한 계획도 합계에 들어간다.
        complete(big, "{\"rowVersion\": 0}").andExpect(status().isOk());
        add(owner, 2026, body("GENERAL", "CREDIT", 1, 8, null)).andExpect(status().isBadRequest());
        read(2026).andExpect(jsonPath("$.planItems", hasSize(2)))
                .andExpect(jsonPath("$.planItems[1].amount").value(1));
    }

    @Test
    void concurrentAddsNeverExceedTheItemLimit() throws Exception {
        long ownerId = jdbc.queryForObject("SELECT owner_id FROM tax_year_records", Long.class);
        jdbc.update("""
                INSERT INTO tax_plan_items (owner_id, planned_year, category_major, deduction_category, payment_method, amount, planned_month)
                SELECT r.owner_id, r.tax_year, '생활', 'GENERAL', 'CREDIT', 1000, 7 FROM tax_year_records r, generate_series(1, 97)
                """);
        PlanItemRequest request = new PlanItemRequest("생활", null, null, DeductionCategory.GENERAL,
                PaymentMethod.CREDIT, 1000L, 7, null);
        int threads = 8;
        CountDownLatch start = new CountDownLatch(1);
        List<String> results = new ArrayList<>();
        try (var pool = Executors.newFixedThreadPool(threads)) {
            Callable<String> call = () -> {
                start.await();
                try {
                    service.add(ownerId, 2026, request);
                    return "OK";
                } catch (ApiException e) {
                    return e.code().name();
                }
            };
            List<Future<String>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(call));
            }
            start.countDown();
            for (Future<String> future : futures) {
                results.add(future.get());
            }
        }

        assertThat(results).filteredOn("OK"::equals).hasSize(3);
        assertThat(results).filteredOn("VALIDATION_FAILED"::equals).hasSize(threads - 3);
        assertThat(count()).isEqualTo(TaxPlanItemDtos.MAX_ITEMS);
    }

    @Test
    void anotherMembersItemAndAnotherYearsItemAreNotFound() throws Exception {
        long mine = addId(owner, 2026, WASHER);
        AuthedUser stranger = TestAuth.signupAndLogin(mvc, "stranger@example.test", "남");
        // 연도 기록이 없는 회원도, 자기 연도 기록이 있는 회원도 같은 404다. 없는 번호와 응답이 같다.
        assertAllNotFound(stranger, 2026, mine);
        createYear(mvc, stranger, 2026);
        String othersItem = assertAllNotFound(stranger, 2026, mine);
        assertThat(assertAllNotFound(stranger, 2026, 999_999_999L)).isEqualTo(othersItem);
        // 내 항목이라도 다른 연도의 경로로는 닿지 않는다.
        createYear(mvc, owner, 2025);
        assertAllNotFound(owner, 2025, mine);

        read(2026).andExpect(jsonPath("$.planItems", hasSize(1)))
                .andExpect(jsonPath("$.planItems[0].rowVersion").value(0))
                .andExpect(jsonPath("$.planItems[0].completedOn").value(nullValue()));
        mvc.perform(get(URL + "/2026").header("Authorization", stranger.bearer()))
                .andExpect(jsonPath("$.planItems", hasSize(0)));
    }

    private String assertAllNotFound(AuthedUser user, int year, long id) throws Exception {
        String response = send(put(item(year, id)), user, body("GENERAL", "CREDIT", 1, 1, 0L))
                .andExpect(status().isNotFound()).andReturn().getResponse().getContentAsString();
        send(post(item(year, id) + "/complete"), user, "{\"rowVersion\": 0, \"paymentMethod\": \"CREDIT\"}")
                .andExpect(status().isNotFound());
        send(post(item(year, id) + "/reopen"), user, "{\"rowVersion\": 0}").andExpect(status().isNotFound());
        mvc.perform(delete(item(year, id)).param("rowVersion", "0").header("Authorization", user.bearer()))
                .andExpect(status().isNotFound());
        return response;
    }

    @Test
    void deletingTheYearKeepsItsItemsAndRecreatedRecordShowsThem() throws Exception {
        createYear(mvc, owner, 2025);
        addId(owner, 2025, WASHER);
        addId(owner, 2026, WASHER);

        mvc.perform(delete(URL + "/2026").param("rowVersion", Long.toString(yearVersion))
                .header("Authorization", owner.bearer())).andExpect(status().isNoContent());

        assertThat(count()).isEqualTo(2);
        read(2025).andExpect(jsonPath("$.planItems", hasSize(1)));
        createYear(mvc, owner, 2026);
        read(2026).andExpect(jsonPath("$.planItems", hasSize(1)));
    }

    @Test
    void newApiWorksWithoutARecordAndMovesPlansAcrossYears() throws Exception {
        String next = WASHER.replace("\"plannedMonth\"", "\"plannedYear\": 2027, \"plannedMonth\"");
        String response = send(post("/plan-items"), owner, next).andExpect(status().isCreated())
                .andExpect(jsonPath("$.plannedYear").value(2027))
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(response, "$.id")).longValue();
        mvc.perform(get("/plan-items?year=2027").header("Authorization", owner.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(1)));
        String moved = next.replace("2027", "2026").replace("\"rowVersion\": null", "\"rowVersion\": 0");
        send(put("/plan-items/" + id), owner, moved).andExpect(status().isOk())
                .andExpect(jsonPath("$.plannedYear").value(2026));
        mvc.perform(get("/plan-items?year=2027").header("Authorization", owner.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void newApiValidatesMonthRangeAndAllowsEditingAnOldMonth() throws Exception {
        send(post("/plan-items"), owner, ownedBody(2026, 5, "GENERAL", 100, null))
                .andExpect(status().isBadRequest());
        addOwnedId(2026, 6, "GENERAL", 100);
        addOwnedId(2027, 12, "GENERAL", 100);
        send(post("/plan-items"), owner, ownedBody(2028, 1, "GENERAL", 100, null))
                .andExpect(status().isBadRequest());
        long ownerId = jdbc.queryForObject("SELECT owner_id FROM tax_year_records WHERE tax_year = 2026", Long.class);
        long oldId = jdbc.queryForObject("""
                INSERT INTO tax_plan_items (owner_id, planned_year, category_major, deduction_category,
                    payment_method, amount, planned_month)
                VALUES (?, 2026, '생활', 'GENERAL', 'CREDIT', 100, 5) RETURNING id
                """, Long.class, ownerId);
        send(put("/plan-items/" + oldId), owner, ownedBody(2026, 5, "GENERAL", 200, 0L))
                .andExpect(status().isOk()).andExpect(jsonPath("$.amount").value(200));
        send(put("/plan-items/" + oldId), owner, ownedBody(2026, 4, "GENERAL", 200, 1L))
                .andExpect(status().isBadRequest());
    }

    @Test
    void newApiConvertsTransitAndChecksOwnershipAndVersions() throws Exception {
        long id = addOwnedId(2027, 8, "TRANSIT", 100);
        mvc.perform(get("/plan-items?year=2027").header("Authorization", owner.bearer()))
                .andExpect(jsonPath("$[0].deductionCategory").value("GENERAL"));
        send(put("/plan-items/" + id), owner, ownedBody(2027, 8, "TRANSIT", 200, 0L))
                .andExpect(status().isOk()).andExpect(jsonPath("$.deductionCategory").value("GENERAL"));
        send(put("/plan-items/" + id), owner, ownedBody(2027, 8, "GENERAL", 300, 0L))
                .andExpect(status().isConflict());
        send(post("/plan-items/" + id + "/complete"), owner, "{\"rowVersion\": 0}")
                .andExpect(status().isConflict());
        send(post("/plan-items/" + id + "/complete"), owner, "{\"rowVersion\": 1}")
                .andExpect(status().isBadRequest());

        AuthedUser stranger = TestAuth.signupAndLogin(mvc, "other-owned@example.test", "다른 회원");
        String other = send(put("/plan-items/" + id), stranger, ownedBody(2027, 8, "GENERAL", 1, 1L))
                .andExpect(status().isNotFound()).andReturn().getResponse().getContentAsString();
        assertThat(send(put("/plan-items/999999999"), stranger, ownedBody(2027, 8, "GENERAL", 1, 1L))
                .andExpect(status().isNotFound()).andReturn().getResponse().getContentAsString()).isEqualTo(other);
        send(post("/plan-items/" + id + "/complete"), stranger, "{\"rowVersion\": 1}")
                .andExpect(status().isNotFound());
        send(post("/plan-items/" + id + "/reopen"), stranger, "{\"rowVersion\": 1}")
                .andExpect(status().isNotFound());
        mvc.perform(delete("/plan-items/" + id).param("rowVersion", "1").header("Authorization", stranger.bearer()))
                .andExpect(status().isNotFound());
        mvc.perform(get("/plan-items?year=2027").header("Authorization", stranger.bearer()))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void newApiCompletesReopensAndDeletesWithoutARecord() throws Exception {
        mvc.perform(delete(URL + "/2026").param("rowVersion", Long.toString(yearVersion))
                .header("Authorization", owner.bearer())).andExpect(status().isNoContent());
        long id = addOwnedId(2026, 6, "GENERAL", 100);
        send(post("/plan-items/" + id + "/complete"), owner, "{\"rowVersion\": 0}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.completedOn").value("2026-06-15"));
        send(post("/plan-items/" + id + "/reopen"), owner, "{\"rowVersion\": 0}")
                .andExpect(status().isConflict());
        send(post("/plan-items/" + id + "/reopen"), owner, "{\"rowVersion\": 1}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.completedOn").value(nullValue()));
        mvc.perform(delete("/plan-items/" + id).param("rowVersion", "1").header("Authorization", owner.bearer()))
                .andExpect(status().isConflict());
        mvc.perform(delete("/plan-items/" + id).param("rowVersion", "2").header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
    }

    @Test
    void newApiCompletionUsesCoveredPlannedMonthsEnd() throws Exception {
        long id = addOwnedId(2026, 6, "GENERAL", 1_000);
        postCard(mvc, owner, 2026, cardBody("합성카드", "2026-06-30", null,
                0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L)).andExpect(status().isCreated());
        clock.set(Instant.parse("2026-07-15T03:00:00Z"));
        send(post("/plan-items/" + id + "/complete"), owner, "{\"rowVersion\": 0}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.completedOn").value("2026-06-30"));
    }

    @Test
    void movingTransitTo2027ConvertsItToGeneral() throws Exception {
        long id = addOwnedId(2026, 8, "TRANSIT", 1_000);
        send(put("/plan-items/" + id), owner, ownedBody(2027, 8, "TRANSIT", 1_000, 0L))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plannedYear").value(2027))
                .andExpect(jsonPath("$.deductionCategory").value("GENERAL"));
    }

    @Test
    void concurrentPlanInputAndYearDeletionDoNotDeadlockOrReturn500() throws Exception {
        for (int round = 0; round < 6; round++) {
            long version = round == 0 ? yearVersion : createYear(mvc, owner, 2026);
            CountDownLatch start = new CountDownLatch(1);
            try (var pool = Executors.newFixedThreadPool(3)) {
                Future<Integer> plan = pool.submit(() -> {
                    start.await();
                    return send(post("/plan-items"), owner, ownedBody(2026, 8, "GENERAL", 1, null))
                            .andReturn().getResponse().getStatus();
                });
                Future<Integer> card = pool.submit(() -> {
                    start.await();
                    return postCard(mvc, owner, 2026, cardBody("합성카드", "2026-06-30", null,
                            0L, 0L, 0L, 0L, 0L, 0L, 0L, 0L)).andReturn().getResponse().getStatus();
                });
                Future<Integer> deletion = pool.submit(() -> {
                    start.await();
                    return mvc.perform(delete(URL + "/2026").param("rowVersion", Long.toString(version))
                            .header("Authorization", owner.bearer())).andReturn().getResponse().getStatus();
                });
                start.countDown();
                assertThat(plan.get(20, TimeUnit.SECONDS)).as("round %d plan", round).isEqualTo(201);
                assertThat(card.get(20, TimeUnit.SECONDS)).as("round %d card", round).isIn(201, 404);
                assertThat(deletion.get(20, TimeUnit.SECONDS)).as("round %d delete", round).isEqualTo(204);
            }
        }
    }

    @Test
    void movingChecksDestinationLimitsAndAllowsEditingAFullYear() throws Exception {
        long id = addOwnedId(2026, 8, "GENERAL", 1);
        long ownerId = jdbc.queryForObject("SELECT owner_id FROM tax_year_records WHERE tax_year = 2026", Long.class);
        jdbc.update("""
                INSERT INTO tax_plan_items (owner_id, planned_year, category_major, deduction_category,
                    payment_method, amount, planned_month)
                SELECT ?, 2027, '생활', 'GENERAL', 'CREDIT', 1, 8 FROM generate_series(1, 100)
                """, ownerId);
        send(put("/plan-items/" + id), owner, ownedBody(2027, 8, "GENERAL", 1, 0L))
                .andExpect(status().isBadRequest());
        long target = jdbc.queryForObject("SELECT min(id) FROM tax_plan_items WHERE planned_year = 2027", Long.class);
        send(put("/plan-items/" + target), owner, ownedBody(2027, 8, "GENERAL", 2, 0L))
                .andExpect(status().isOk());
        jdbc.update("""
                INSERT INTO tax_plan_items (owner_id, planned_year, category_major, deduction_category,
                    payment_method, amount, planned_month)
                VALUES (?, 2027, '생활', 'GENERAL', 'CREDIT', 1, 8)
                """, ownerId);
        send(put("/plan-items/" + target), owner, ownedBody(2027, 8, "GENERAL", 3, 1L))
                .andExpect(status().isOk());
        jdbc.update("DELETE FROM tax_plan_items WHERE planned_year = 2027");
        jdbc.update("""
                INSERT INTO tax_plan_items (owner_id, planned_year, category_major, deduction_category,
                    payment_method, amount, planned_month)
                VALUES (?, 2027, '생활', 'GENERAL', 'CREDIT', ?, 8)
                """, ownerId, MAX);
        send(put("/plan-items/" + id), owner, ownedBody(2027, 8, "GENERAL", 1, 0L))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/plan-items?year=2026").header("Authorization", owner.bearer()))
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void concurrentMoveAndAddRespectTheDestinationLimit() throws Exception {
        long ownerId = jdbc.queryForObject("SELECT owner_id FROM tax_year_records WHERE tax_year = 2026", Long.class);
        long id = addOwnedId(2026, 8, "GENERAL", 1);
        jdbc.update("""
                INSERT INTO tax_plan_items (owner_id, planned_year, category_major, deduction_category,
                    payment_method, amount, planned_month)
                SELECT ?, 2027, '생활', 'GENERAL', 'CREDIT', 1, 8 FROM generate_series(1, 99)
                """, ownerId);
        OwnedPlanItemRequest moved = new OwnedPlanItemRequest("생활", null, null, DeductionCategory.GENERAL,
                PaymentMethod.CREDIT, 1L, 2027, 8, 0L, null);
        OwnedPlanItemRequest added = new OwnedPlanItemRequest("생활", null, null, DeductionCategory.GENERAL,
                PaymentMethod.CREDIT, 1L, 2027, 8, null, null);
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Future<String> move = pool.submit(() -> {
                start.await();
                try { service.updateOwned(ownerId, id, moved); return "OK"; }
                catch (ApiException e) { return e.code().name(); }
            });
            Future<String> add = pool.submit(() -> {
                start.await();
                try { service.addOwned(ownerId, added); return "OK"; }
                catch (ApiException e) { return e.code().name(); }
            });
            start.countDown();
            assertThat(List.of(move.get(), add.get())).containsExactlyInAnyOrder("OK", "VALIDATION_FAILED");
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tax_plan_items WHERE planned_year = 2027", Integer.class))
                .isEqualTo(100);
    }

    @Test
    void concurrentUpdatesWithOneVersionHaveOneWinner() throws Exception {
        long ownerId = jdbc.queryForObject("SELECT owner_id FROM tax_year_records WHERE tax_year = 2026", Long.class);
        long id = addOwnedId(2026, 8, "GENERAL", 1);
        OwnedPlanItemRequest change = new OwnedPlanItemRequest("생활", null, null, DeductionCategory.GENERAL,
                PaymentMethod.CREDIT, 2L, 2026, 8, 0L, null);
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<String> call = () -> {
                start.await();
                try { service.updateOwned(ownerId, id, change); return "OK"; }
                catch (ApiException e) { return e.code().name(); }
            };
            Future<String> first = pool.submit(call);
            Future<String> second = pool.submit(call);
            start.countDown();
            assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder("OK", "CONFLICT");
        }
    }

    @Test
    void deletingTheMemberDeletesTheirItems() throws Exception {
        addId(owner, 2026, WASHER);
        jdbc.update("DELETE FROM users");
        assertThat(count()).isZero();
    }

    @Test
    void aDeletedMembersRemainingTokenDoesNotCause500() throws Exception {
        long ownerId = jdbc.queryForObject("SELECT owner_id FROM tax_year_records WHERE tax_year = 2026", Long.class);
        jdbc.update("DELETE FROM users WHERE id = ?", ownerId);
        OwnedPlanItemRequest request = new OwnedPlanItemRequest("생활", null, null, DeductionCategory.GENERAL,
                PaymentMethod.CREDIT, 1L, 2026, 8, null, null);
        assertThatThrownBy(() -> service.addOwned(ownerId, request))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code().name()).isEqualTo("NOT_FOUND"));
    }

    /** 옛 화면의 저장은 조용히 사라지지 않고, 옛 화면이 새로고침 안내로 보여 주는 코드를 받는다. */
    @Test
    void oldPlanSaveIsRefusedWithAReloadCode() throws Exception {
        send(put(URL + "/2026/plan"), owner, "{\"general\": {\"creditFixed\": 1, \"debitFixed\": 0, \"flexible\": 0}}")
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("FORBIDDEN_ORIGIN"));
        assertThat(count()).isZero();
        mvc.perform(put(URL + "/2026/plan")).andExpect(status().isUnauthorized());
    }

    @Test
    void requiresLogin() throws Exception {
        for (MockHttpServletRequestBuilder request : List.of(post(URL + "/2026/plan-items"), put(item(2026, 1)),
                post(item(2026, 1) + "/complete"), post(item(2026, 1) + "/reopen"))) {
            mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(WASHER))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(delete(item(2026, 1)).param("rowVersion", "0")).andExpect(status().isUnauthorized());
        mvc.perform(get("/plan-items?year=2026")).andExpect(status().isUnauthorized());
        for (MockHttpServletRequestBuilder request : List.of(post("/plan-items"), put("/plan-items/1"),
                post("/plan-items/1/complete"), post("/plan-items/1/reopen"))) {
            mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(ownedBody(2026, 6, "GENERAL", 1, null)))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(delete("/plan-items/1").param("rowVersion", "0")).andExpect(status().isUnauthorized());
    }
}
