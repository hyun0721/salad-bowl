package com.saladbowl.api.transaction;

import com.saladbowl.api.support.IntegrationTest;
import com.saladbowl.api.support.TestAuth;
import com.saladbowl.api.support.TestAuth.AuthedUser;
import com.saladbowl.api.support.TestGroups;
import com.saladbowl.api.support.TestLedger;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TransactionQueryApiTest extends IntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    LedgerTransactionRepository transactions;

    AuthedUser admin;
    AuthedUser member;
    long groupId;

    @BeforeEach
    void setUp() throws Exception {
        admin = TestAuth.signupAndLogin(mvc, "admin@test.com", "관리자");
        member = TestAuth.signupAndLogin(mvc, "member@test.com", "멤버");
        groupId = TestGroups.createGroup(mvc, admin, "우리집");
        TestGroups.join(mvc, admin, member, groupId);
    }

    private LedgerTransaction save(AuthedUser owner, String dateTime, String description, long amount) {
        return transactions.save(LedgerTransaction.manual(owner.id(),
                TestLedger.data(TransactionType.EXPENSE, dateTime, "식비", description, amount)));
    }

    private LedgerTransaction save(AuthedUser owner, TransactionType type, String dateTime, String major,
                                   String description, long amount) {
        return transactions.save(LedgerTransaction.manual(owner.id(),
                TestLedger.data(type, dateTime, major, description, amount)));
    }

    @Test
    void myTransactionsExcludeMajorsAndFilterType() throws Exception {
        save(member, TransactionType.EXPENSE, "2026-09-01T09:00:00", "식비", "점심", -8000);
        save(member, TransactionType.EXPENSE, "2026-09-02T09:00:00", "교통", "버스", -1500);
        save(member, TransactionType.EXPENSE, "2026-09-03T09:00:00", "쇼핑", "옷", -30000);
        save(member, TransactionType.INCOME, "2026-09-04T09:00:00", "식비", "환급", 2000);

        mvc.perform(get("/me/transactions").param("month", "2026-09")
                        .param("exclude", "EXPENSE\t식비", "EXPENSE\t교통").param("type", "EXPENSE")
                        .header("Authorization", member.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].description").value("옷"));
    }

    @Test
    void majorContainingCommaIsKeptWholeForMineAndGroup() throws Exception {
        save(member, TransactionType.EXPENSE, "2026-09-01T09:00:00", "식비,외식", "쉼표 분류", -8000);

        mvc.perform(get("/me/transactions").param("month", "2026-09").param("exclude", "EXPENSE\t식비,외식")
                        .header("Authorization", member.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/groups/{id}/transactions", groupId).param("month", "2026-09").param("exclude", "EXPENSE\t식비,외식")
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void myTransactionsFilterUncategorizedMinorWithEmptyValue() throws Exception {
        save(member, TransactionType.EXPENSE, "2026-09-01T09:00:00", "식비", "미분류 거래", -1000);
        LedgerTransaction categorized = save(member, TransactionType.EXPENSE, "2026-09-02T09:00:00", "식비", "분류 거래", -2000);
        categorized.setCategoryMinorOverride("외식");
        transactions.save(categorized);

        mvc.perform(get("/me/transactions").param("month", "2026-09").param("exclude", "EXPENSE\t식비\t")
                        .header("Authorization", member.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].description").value("분류 거래"));
    }

    @Test
    void myTransactionsSortByAbsoluteAmountThenNewest() throws Exception {
        save(member, TransactionType.EXPENSE, "2026-09-01T09:00:00", "식비", "작은", -1000);
        save(member, TransactionType.INCOME, "2026-09-02T09:00:00", "급여", "큰", 50000);
        save(member, TransactionType.EXPENSE, "2026-09-03T09:00:00", "식비", "중간-새", -5000);
        save(member, TransactionType.EXPENSE, "2026-09-01T10:00:00", "식비", "중간-옛", -5000);

        mvc.perform(get("/me/transactions").param("month", "2026-09").param("sort", "AMOUNT_DESC")
                        .header("Authorization", member.bearer()))
                .andExpect(jsonPath("$[*].description").value(org.hamcrest.Matchers.contains("큰", "중간-새", "중간-옛", "작은")));
        mvc.perform(get("/me/transactions").param("month", "2026-09").param("sort", "AMOUNT_ASC")
                        .header("Authorization", member.bearer()))
                .andExpect(jsonPath("$[*].description").value(org.hamcrest.Matchers.contains("작은", "중간-새", "중간-옛", "큰")));
        mvc.perform(get("/me/transactions").param("month", "2026-09").param("sort", "DATE_ASC")
                        .header("Authorization", member.bearer()))
                .andExpect(jsonPath("$[0].description").value("작은"));
    }

    @Test
    void invalidSortOrTypeIsRejected() throws Exception {
        mvc.perform(get("/me/transactions").param("month", "2026-09").param("sort", "price")
                        .header("Authorization", member.bearer()))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/me/transactions").param("month", "2026-09").param("type", "GIFT")
                        .header("Authorization", member.bearer()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void invalidExcludesAreRejectedForMineAndGroup() throws Exception {
        for (String path : new String[] {"/me/transactions", "/groups/" + groupId + "/transactions"}) {
            for (String exclude : new String[] {"EXPENSE", "EXPENSE\t식비\t외식\t추가", "GIFT\t식비"}) {
                mvc.perform(get(path).param("month", "2026-09").param("exclude", exclude)
                                .header("Authorization", member.bearer()))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
            }
        }
    }

    @Test
    void groupFilterDoesNotRevealHiddenTransactions() throws Exception {
        LedgerTransaction hidden = save(member, TransactionType.EXPENSE, "2026-09-01T09:00:00", "식비", "숨김", -1000);
        hidden.setHidden(true);
        transactions.save(hidden);

        mvc.perform(get("/groups/{id}/transactions", groupId).param("month", "2026-09").param("exclude", "EXPENSE\t식비")
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void myTransactionsListTheMonthNewestFirstIncludingHidden() throws Exception {
        save(member, "2026-09-01T09:00:00", "아침", -3000);
        LedgerTransaction hidden = save(member, "2026-09-10T12:00:00", "점심", -8000);
        hidden.setHidden(true);
        transactions.save(hidden);
        save(member, "2026-10-01T09:00:00", "다음달", -1000);

        mvc.perform(get("/me/transactions").param("month", "2026-09").header("Authorization", member.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].description").value("점심"))
                .andExpect(jsonPath("$[0].hidden").value(true))
                .andExpect(jsonPath("$[0].editable").value(true))
                .andExpect(jsonPath("$[0].occurredAt").value("2026-09-10T12:00:00"))
                .andExpect(jsonPath("$[1].description").value("아침"))
                .andExpect(jsonPath("$[1].amount").value(-3000.0))
                .andExpect(jsonPath("$[1].ownerNickname").value("멤버"));
    }

    @Test
    void groupTransactionsShowSharedMembersAndHideHiddenOnes() throws Exception {
        save(admin, "2026-09-01T09:00:00", "관리자 거래", -3000);
        save(member, "2026-09-02T09:00:00", "멤버 거래", -4000);
        LedgerTransaction hidden = save(member, "2026-09-03T09:00:00", "숨긴 거래", -5000);
        hidden.setHidden(true);
        transactions.save(hidden);

        mvc.perform(get("/groups/" + groupId + "/transactions").param("month", "2026-09")
                        .header("Authorization", member.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].description").value("멤버 거래"))
                .andExpect(jsonPath("$[0].editable").value(true))
                .andExpect(jsonPath("$[1].description").value("관리자 거래"))
                .andExpect(jsonPath("$[1].ownerNickname").value("관리자"))
                .andExpect(jsonPath("$[1].editable").value(false));
    }

    @Test
    void adminSeesMemberTransactionsAsEditable() throws Exception {
        save(member, "2026-09-02T09:00:00", "멤버 거래", -4000);

        mvc.perform(get("/groups/" + groupId + "/transactions").param("month", "2026-09")
                        .header("Authorization", admin.bearer()))
                .andExpect(jsonPath("$[0].editable").value(true));
    }

    @Test
    void membersWhoTurnedSharingOffAreExcluded() throws Exception {
        save(member, "2026-09-02T09:00:00", "멤버 거래", -4000);
        mvc.perform(put("/groups/" + groupId + "/share").header("Authorization", member.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"enabled":false}
                                """))
                .andExpect(status().isOk());

        mvc.perform(get("/groups/" + groupId + "/transactions").param("month", "2026-09")
                        .header("Authorization", admin.bearer()))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void memberFilterNarrowsTheList() throws Exception {
        save(admin, "2026-09-01T09:00:00", "관리자 거래", -3000);
        save(member, "2026-09-02T09:00:00", "멤버 거래", -4000);

        mvc.perform(get("/groups/" + groupId + "/transactions").param("month", "2026-09")
                        .param("memberId", Long.toString(admin.id()))
                        .header("Authorization", member.bearer()))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].description").value("관리자 거래"));
    }

    @Test
    void outsiderGets404() throws Exception {
        AuthedUser outsider = TestAuth.signupAndLogin(mvc, "out@test.com", "외부인");

        mvc.perform(get("/groups/" + groupId + "/transactions").param("month", "2026-09")
                        .header("Authorization", outsider.bearer()))
                .andExpect(status().isNotFound());
    }

    @Test
    void monthIsRequiredAndValidated() throws Exception {
        mvc.perform(get("/me/transactions").header("Authorization", member.bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mvc.perform(get("/me/transactions").param("month", "2026-13").header("Authorization", member.bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void monthOutsideSupportedRangeIsRejected() throws Exception {
        for (String month : new String[] {"0000-01", "+999999999-12"}) {
            mvc.perform(get("/me/transactions").param("month", month).header("Authorization", member.bearer()))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        mvc.perform(get("/groups/" + groupId + "/summary").param("month", "0000-01")
                        .header("Authorization", member.bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void manualTransactionIsCreated() throws Exception {
        mvc.perform(post("/me/transactions").header("Authorization", member.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"occurredAt":"2026-09-05T13:30:00","type":"EXPENSE","categoryMajor":"식비",
                                 "description":"현금 점심","amount":-6500,"paymentMethod":"현금","memo":"동료와"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("MANUAL"))
                .andExpect(jsonPath("$.categoryMinor").value(""))
                .andExpect(jsonPath("$.amount").value(-6500.0))
                .andExpect(jsonPath("$.currency").value("KRW"))
                .andExpect(jsonPath("$.memo").value("동료와"));

        mvc.perform(get("/me/transactions").param("month", "2026-09").header("Authorization", member.bearer()))
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void manualTransactionAcceptsMinutePrecisionOccurredAt() throws Exception {
        // 웹의 datetime-local 입력은 초 없이 `YYYY-MM-DDTHH:mm`을 보낸다.
        mvc.perform(post("/me/transactions").header("Authorization", member.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"occurredAt":"2026-09-05T13:30","type":"EXPENSE","categoryMajor":"식비",
                                 "description":"분 단위 시각","amount":-6500}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.occurredAt").value("2026-09-05T13:30:00"));

        mvc.perform(get("/me/transactions").param("month", "2026-09").header("Authorization", member.bearer()))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].occurredAt").value("2026-09-05T13:30:00"));
    }

    @Test
    void manualTransactionIsValidated() throws Exception {
        mvc.perform(post("/me/transactions").header("Authorization", member.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"occurredAt":"2026-09-05T13:30:00","type":"EXPENSE","categoryMajor":"",
                                 "description":"x","amount":-6500}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void rangeIncludesBothEndMonthsForMineAndGroup() throws Exception {
        save(member, "2025-11-30T23:59:59", "범위 앞", -1);
        save(member, "2025-12-01T00:00:00", "첫 순간", -2);
        save(member, "2026-01-15T12:00:00", "가운데", -3);
        save(member, "2026-02-28T23:59:59", "끝 순간", -4);
        save(member, "2026-03-01T00:00:00", "범위 뒤", -5);

        for (String path : listPaths()) {
            mvc.perform(get(path).param("from", "2025-12").param("to", "2026-02")
                            .header("Authorization", member.bearer()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[*].description").value(contains("끝 순간", "가운데", "첫 순간")));
            mvc.perform(get(path).param("from", "2026-01").param("to", "2026-01")
                            .header("Authorization", member.bearer()))
                    .andExpect(jsonPath("$[*].description").value(contains("가운데")));
        }
    }

    @Test
    void rangeAcceptsTwelveMonthsAndRejectsInvalidRangesForMineAndGroup() throws Exception {
        String[][] invalid = {
                {"from", "2026-01"}, {"to", "2026-01"},
                {"month", "2026-01", "from", "2026-01"}, {"month", "2026-01", "to", "2026-01"},
                {"month", "2026-01", "from", "2026-01", "to", "2026-01"},
                {"from", "2026-02", "to", "2026-01"}, {"from", "2025-01", "to", "2026-01"},
                {"from", "0000-12", "to", "0001-01"}, {"from", "9999-12", "to", "+10000-01"},
                {"from", "-999999999-01", "to", "+999999999-12"},
                {"from", "2026-13", "to", "2026-12"}, {"from", "", "to", ""}, {},
        };
        for (String path : listPaths()) {
            mvc.perform(get(path).param("from", "2025-02").param("to", "2026-01")
                            .header("Authorization", member.bearer()))
                    .andExpect(status().isOk());
            for (String[] params : invalid) {
                var request = get(path).header("Authorization", member.bearer());
                for (int i = 0; i < params.length; i += 2) {
                    request.param(params[i], params[i + 1]);
                }
                mvc.perform(request).andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
            }
        }
    }

    @Test
    void rangeKeepsGroupVisibilityRules() throws Exception {
        AuthedUser privateMember = TestAuth.signupAndLogin(mvc, "private@test.com", "비공개");
        TestGroups.join(mvc, admin, privateMember, groupId);
        setShare(privateMember, false);
        AuthedUser outsider = TestAuth.signupAndLogin(mvc, "out@test.com", "외부인");
        save(member, "2026-08-01T09:00:00", "공개 거래", -1000);
        LedgerTransaction hidden = save(member, "2026-09-01T09:00:00", "숨긴 거래", -2000);
        hidden.setHidden(true);
        transactions.save(hidden);
        save(privateMember, "2026-09-02T09:00:00", "비공개 멤버 거래", -3000);
        save(outsider, "2026-09-03T09:00:00", "외부인 거래", -4000);
        String path = "/groups/" + groupId + "/transactions";

        mvc.perform(get(path).param("from", "2026-08").param("to", "2026-09").header("Authorization", admin.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].description").value(contains("공개 거래")));
        for (AuthedUser target : new AuthedUser[] {privateMember, outsider}) {
            mvc.perform(get(path).param("from", "2026-08").param("to", "2026-09")
                            .param("memberId", Long.toString(target.id())).header("Authorization", admin.bearer()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(0)));
        }
        mvc.perform(get(path).param("from", "2026-08").param("to", "2026-09").header("Authorization", outsider.bearer()))
                .andExpect(status().isNotFound());
        mvc.perform(get(path).param("from", "2026-08").param("to", "2026-09"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/me/transactions").param("from", "2026-08").param("to", "2026-09")
                        .header("Authorization", admin.bearer()))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    /** 추이 표의 금액을 눌러 연 목록의 합계가 그 금액과 같아야 한다. 숨김·비공개·외화·이체·재정의·환불을 섞어 모든 칸을 대조한다. */
    @Test
    void categoryListsAddUpToEveryTrendCell() throws Exception {
        AuthedUser privateMember = TestAuth.signupAndLogin(mvc, "private@test.com", "비공개");
        TestGroups.join(mvc, admin, privateMember, groupId);
        setShare(privateMember, false);
        save(member, TransactionType.EXPENSE, "2026-07-31T23:59:59", "식비", "7월 끝", -1000);
        save(admin, TransactionType.EXPENSE, "2026-08-01T00:00:00", "식비", "8월 처음", -2000);
        save(member, TransactionType.EXPENSE, "2026-08-02T09:00:00", "식비", "환불", 700);
        save(member, TransactionType.EXPENSE, "2026-08-03T09:00:00", "식비,외식/간식", "쉼표와 빗금", -300);
        save(member, TransactionType.EXPENSE, "2026-08-04T09:00:00", "", "빈 분류", -400);
        save(member, TransactionType.EXPENSE, "2026-08-05T09:00:00", "미분류", "이름이 미분류", -50);
        save(member, TransactionType.INCOME, "2026-08-06T09:00:00", "식비", "수입", 9000);
        save(member, TransactionType.TRANSFER, "2026-08-07T09:00:00", "식비", "이체", -9000);
        save(privateMember, TransactionType.EXPENSE, "2026-08-08T09:00:00", "식비", "비공개 멤버", -9000);
        transactions.save(LedgerTransaction.manual(member.id(), new TransactionData(
                LocalDateTime.parse("2026-08-09T09:00:00"), TransactionType.EXPENSE, "식비", "", "외화",
                new BigDecimal("-90.00"), "USD", "카드", null)));
        LedgerTransaction hidden = save(member, "2026-08-10T09:00:00", "숨김", -9000);
        hidden.setHidden(true);
        transactions.save(hidden);
        LedgerTransaction toExpense = save(member, TransactionType.TRANSFER, "2026-08-11T09:00:00", "이체", "지출로 바꾼 이체", -600);
        toExpense.setTypeOverride(TransactionType.EXPENSE);
        toExpense.setCategoryMajorOverride("식비");
        toExpense.setCategoryMinorOverride("외식");
        transactions.save(toExpense);
        LedgerTransaction toTransfer = save(member, "2026-08-12T09:00:00", "이체로 바꾼 지출", -9000);
        toTransfer.setTypeOverride(TransactionType.TRANSFER);
        transactions.save(toTransfer);

        String trend = body(get("/groups/" + groupId + "/summary/trend").param("from", "2026-07").param("to", "2026-08"));
        List<String> categories = JsonPath.read(trend, "$.categories[*].category");
        assertThat(categories).containsExactlyInAnyOrder("식비", "식비,외식/간식", "미분류");
        for (int c = 0; c < categories.size(); c++) {
            assertThat(listTotal("2026-07", "2026-08", categories.get(c), null)).isEqualByComparingTo(amount(trend, "$.categories[" + c + "].total"));
            for (int m = 0; m < 2; m++) {
                String month = m == 0 ? "2026-07" : "2026-08";
                assertThat(listTotal(month, month, categories.get(c), null)).isEqualByComparingTo(amount(trend, "$.categories[" + c + "].expenses[" + m + "]"));
            }
        }
        assertThat(listTotal("2026-07", "2026-08", "식비", null)).isEqualByComparingTo("2900");

        String subcategories = body(get("/groups/" + groupId + "/summary/subcategories").param("from", "2026-07").param("month", "2026-08"));
        List<Map<String, Object>> rows = JsonPath.read(subcategories, "$");
        assertThat(rows).extracting(row -> row.get("minor")).contains("미분류", "외식");
        for (Map<String, Object> row : rows) {
            String month = (String) row.get("month");
            assertThat(listTotal(month, month, (String) row.get("major"), (String) row.get("minor")))
                    .isEqualByComparingTo(row.get("expense").toString());
        }
    }

    @Test
    void categoryAppliesToMyListAndCombinesWithOtherConditions() throws Exception {
        save(member, "2026-09-01T09:00:00", "내 식비", -1000);
        LedgerTransaction hidden = save(member, "2026-09-02T09:00:00", "내 숨긴 식비", -2000);
        hidden.setHidden(true);
        transactions.save(hidden);
        save(admin, "2026-09-03T09:00:00", "관리자 식비", -3000);

        mvc.perform(get("/me/transactions").param("month", "2026-09").param("category", "식비")
                        .header("Authorization", member.bearer()))
                .andExpect(jsonPath("$[*].description").value(contains("내 숨긴 식비", "내 식비")));
        String path = "/groups/" + groupId + "/transactions";
        mvc.perform(get(path).param("month", "2026-09").param("category", "식비").param("memberId", Long.toString(member.id()))
                        .header("Authorization", admin.bearer()))
                .andExpect(jsonPath("$[*].description").value(contains("내 식비")));
        mvc.perform(get(path).param("month", "2026-09").param("category", "식비").param("type", "INCOME")
                        .header("Authorization", admin.bearer()))
                .andExpect(jsonPath("$", hasSize(0)));
        for (String list : listPaths()) {
            mvc.perform(get(list).param("month", "2026-09").param("minor", "외식").header("Authorization", member.bearer()))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        AuthedUser outsider = TestAuth.signupAndLogin(mvc, "out@test.com", "외부인");
        mvc.perform(get(path).param("month", "2026-09").param("category", "식비").header("Authorization", outsider.bearer()))
                .andExpect(status().isNotFound());
    }

    private String body(MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.header("Authorization", admin.bearer())).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private static BigDecimal amount(String json, String path) {
        return new BigDecimal(JsonPath.read(json, path).toString());
    }

    /** 목록 금액은 부호가 있으므로 뒤집어 지출 합계로 비교한다. */
    private BigDecimal listTotal(String from, String to, String category, String minor) throws Exception {
        MockHttpServletRequestBuilder request = get("/groups/" + groupId + "/transactions")
                .param("from", from).param("to", to).param("category", category);
        if (minor != null) request.param("minor", minor);
        List<Object> amounts = JsonPath.read(body(request), "$[*].amount");
        return amounts.stream().map(value -> new BigDecimal(value.toString())).reduce(BigDecimal.ZERO, BigDecimal::add).negate();
    }

    private String[] listPaths() {
        return new String[] {"/me/transactions", "/groups/" + groupId + "/transactions"};
    }

    private void setShare(AuthedUser user, boolean enabled) throws Exception {
        mvc.perform(put("/groups/" + groupId + "/share").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":" + enabled + "}"))
                .andExpect(status().isOk());
    }
}
