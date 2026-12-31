package com.saladbowl.api.tax.calc;

import com.saladbowl.api.tax.calc.PlanForecast.Advice;
import com.saladbowl.api.tax.calc.PlanForecast.ItemAdvice;
import com.saladbowl.api.tax.record.SpendingTotals;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod;
import com.saladbowl.api.tax.record.TaxPlanItemDtos.PlanItemView;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static com.saladbowl.api.tax.calc.DeductionCalculatorTest.LAW_2026;
import static com.saladbowl.api.tax.calc.DeductionCalculatorTest.LAW_2027;
import static com.saladbowl.api.tax.calc.DeductionCalculatorTest.totals;
import static com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory.CULTURE;
import static com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory.GENERAL;
import static com.saladbowl.api.tax.record.TaxPlanItemDtos.DeductionCategory.MARKET;
import static com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod.CREDIT;
import static com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod.DEBIT_CASH;
import static com.saladbowl.api.tax.record.TaxPlanItemDtos.PaymentMethod.UNDECIDED;
import static org.assertj.core.api.Assertions.assertThat;

/** 계획 반영 예상과 항목별 추천. 총급여 5,000만 원의 최저사용금액은 1,250만 원이다. 금액은 모두 합성값이다. */
class PlanForecastTest {

    private static final int YEAR = 2027;
    private static final long SALARY = 50_000_000L;
    private static final LocalDate MAY_31 = LocalDate.of(YEAR, 5, 31);
    private static final SpendingTotals NONE = totals(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    /** 시안의 누계: 신용 일반 920만, 체크 일반 60만, 문화체육 20만, 전통시장 30만. */
    private static final SpendingTotals MOCKUP = totals(9_200_000, 0, 0, 0, 600_000, 300_000, 0, 200_000, 0, 0, 0, 0);

    private static PlanItemView item(long id, DeductionCategory category, PaymentMethod method, long amount,
                                     int month, LocalDate completedOn) {
        return new PlanItemView(id, 0, "생활", null, null, category, method, amount, 2026, month, completedOn, List.of());
    }

    private static PlanForecast forecast(SpendingTotals totals, LocalDate asOf, PlanItemView... items) {
        return PlanForecast.of(YEAR, SALARY, 0, totals, List.of(items), asOf, LAW_2027);
    }

    /** 1,000원짜리 신용카드 일반 계획 하나가 예상에 들어갔는가. */
    private static boolean counted(LocalDate asOf, int month, LocalDate completedOn) {
        PlanForecast f = forecast(MOCKUP, asOf, item(1, GENERAL, CREDIT, 1_000, month, completedOn));
        if (f != null) {
            assertThat(f.deduction().credit()).isEqualTo(9_201_000L);
            assertThat(f.completedAmount()).isEqualTo(completedOn == null ? 0 : 1_000);
        }
        return f != null;
    }

    @Test
    void mockupExample() {
        PlanForecast f = forecast(MOCKUP, MAY_31,
                item(1, GENERAL, DEBIT_CASH, 300_000, 5, null),
                item(2, GENERAL, CREDIT, 1_200_000, 8, null),
                item(3, MARKET, UNDECIDED, 300_000, 9, null),
                item(4, GENERAL, UNDECIDED, 2_000_000, 10, null),
                item(5, GENERAL, UNDECIDED, 1_500_000, 11, null),
                item(6, CULTURE, UNDECIDED, 200_000, 12, null));

        // 신용 1,040만 × 15% + 체크 410만 × 30% + 문화 40만 × 30% + 시장 60만 × 40% = 315만, 차감 156만 + 210만 × 30% = 219만
        assertThat(f.deduction().amount()).isEqualTo(960_000L);
        assertThat(f.deduction().total()).isEqualTo(15_500_000L);
        assertThat(f.undecidedGeneral()).isEqualTo(3_500_000L);
        // 1,250만 − (920만 + 120만)
        assertThat(f.creditRoom()).isEqualTo(2_100_000L);
        // 비율대로면 체크 214,285원, 신용 3,285,715원이라 782,142원
        assertThat(f.difference()).isEqualTo(177_858L);
        // 5월 계획은 기준일 안에 지났으므로 추천에도 없다.
        assertThat(f.advice()).containsExactly(new ItemAdvice(2, Advice.DECIDED),
                new ItemAdvice(3, Advice.METHOD_NEUTRAL), new ItemAdvice(4, Advice.DEBIT_CASH),
                new ItemAdvice(5, Advice.DEBIT_CASH), new ItemAdvice(6, Advice.METHOD_NEUTRAL));
    }

    @Test
    void higherCreditRateAdvisesCredit() {
        TaxLawValues law = new TaxLawValues(1, 25, 70_000_000L, 30, 15, 30, 40, 40,
                List.of(3_000_000L, 3_500_000L, 4_000_000L), List.of(2_500_000L, 2_750_000L, 3_000_000L),
                3_000_000L, 2_000_000L);
        // 최저사용금액 1,000만은 신용에서 차감. 신용 300만 × 30% + 체크 1,200만 × 15% = 270만.
        PlanForecast f = PlanForecast.of(2026, 40_000_000L, 0, totals(12_000_000, 0, 0, 0, 12_000_000, 0, 0, 0, 0, 0, 0, 0),
                List.of(item(1, GENERAL, UNDECIDED, 1_000_000, 12, null)), LocalDate.of(2026, 6, 30), law);

        assertThat(f.advice()).containsExactly(new ItemAdvice(1, Advice.CREDIT));
        assertThat(f.deduction().amount()).isEqualTo(2_700_000L);
        assertThat(f.difference()).isEqualTo(75_000L);
        assertThat(f.creditRoom()).isEqualTo(1_000_000L);
    }

    @Test
    void remainingPlanCountsUntilItsMonthIsFullyCovered() {
        assertThat(counted(LocalDate.of(YEAR, 5, 30), 5, null)).isTrue();
        assertThat(counted(MAY_31, 5, null)).isFalse();
        assertThat(counted(MAY_31, 6, null)).isTrue();
        // 평년 2월의 말일
        assertThat(counted(LocalDate.of(YEAR, 2, 28), 2, null)).isFalse();

        PlanItemView may = item(1, GENERAL, CREDIT, 1_000, 5, null);
        assertThat(PlanForecast.overdue(may, YEAR, LocalDate.of(YEAR, 5, 30))).isFalse();
        assertThat(PlanForecast.overdue(may, YEAR, MAY_31)).isTrue();
        assertThat(PlanForecast.overdue(may, YEAR, null)).isFalse();
        assertThat(PlanForecast.overdue(item(1, GENERAL, CREDIT, 1_000, 5, MAY_31), YEAR, MAY_31)).isFalse();
    }

    @Test
    void completedPlanCountsUntilTheStatementsReachItsDate() {
        LocalDate asOf = LocalDate.of(YEAR, 6, 20);
        assertThat(counted(asOf, 8, LocalDate.of(YEAR, 6, 19))).isFalse();
        assertThat(counted(asOf, 8, asOf)).isFalse();
        assertThat(counted(asOf, 8, LocalDate.of(YEAR, 6, 21))).isTrue();
        // 5월 계획을 6월에 썼으면 5월 자료를 넣은 뒤에도 6월 지출로 남는다.
        assertThat(counted(MAY_31, 5, LocalDate.of(YEAR, 6, 10))).isTrue();
        assertThat(counted(LocalDate.of(YEAR, 12, 31), 12, LocalDate.of(YEAR, 12, 31))).isFalse();
    }

    @Test
    void withoutStatementsEveryPlanCountsFromZero() {
        PlanForecast f = forecast(NONE, null,
                item(1, GENERAL, DEBIT_CASH, 13_500_000, 1, null),
                item(2, GENERAL, CREDIT, 1_000_000, 2, LocalDate.of(YEAR, 2, 3)));
        // 신용 100만이 먼저 최저사용금액을 채우고, 체크 1,350만 중 1,150만이 나머지를 채운다. 200만 × 30%
        assertThat(f.deduction().amount()).isEqualTo(600_000L);
        assertThat(f.completedAmount()).isEqualTo(1_000_000L);
        assertThat(f.advice()).containsExactly(new ItemAdvice(1, Advice.DECIDED));
    }

    @Test
    void nothingToCountHasNoForecast() {
        assertThat(forecast(MOCKUP, MAY_31)).isNull();
        assertThat(forecast(MOCKUP, MAY_31, item(1, GENERAL, CREDIT, 1_000, 5, null))).isNull();
    }

    @Test
    void sameNowWhenTheMethodCannotChangeTheAmount() {
        // 신용카드로 다 써도 최저사용금액 안이다.
        PlanForecast below = forecast(NONE, null, item(1, GENERAL, UNDECIDED, 1_000_000, 7, null));
        assertThat(below.advice()).containsExactly(new ItemAdvice(1, Advice.SAME_NOW));
        assertThat(below.creditRoom()).isEqualTo(1_000_000L);
        // 이미 기본한도를 채워 어느 쪽으로 써도 늘지 않는다. 신용카드로 다 써도 줄지 않으므로 creditRoom은 전액이다.
        PlanForecast full = forecast(totals(13_000_000, 0, 0, 0, 20_000_000, 0, 0, 0, 0, 0, 0, 0), MAY_31,
                item(1, GENERAL, UNDECIDED, 1_000_000, 7, null));
        assertThat(full.advice()).containsExactly(new ItemAdvice(1, Advice.SAME_NOW));
        assertThat(full.difference()).isZero();
        assertThat(full.creditRoom()).isEqualTo(1_000_000L);
    }

    @Test
    void cultureDependsOnTheMethodOnlyAboveTheBoundaryUntil2026() {
        List<PlanItemView> culture = List.of(item(1, CULTURE, UNDECIDED, 1_000_000, 7, null));
        SpendingTotals credit = totals(25_000_000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        assertThat(PlanForecast.of(2026, 80_000_000L, 0, credit, culture, null, LAW_2026).advice())
                .containsExactly(new ItemAdvice(1, Advice.DEBIT_CASH));
        assertThat(PlanForecast.of(2027, 80_000_000L, 0, credit, culture, null, LAW_2027).advice())
                .containsExactly(new ItemAdvice(1, Advice.METHOD_NEUTRAL));
    }

    @Test
    void decidedItemsAreNeutralOnlyWhenTheMethodDoesNotMatter() {
        PlanForecast f = forecast(MOCKUP, MAY_31, item(1, MARKET, CREDIT, 1_000, 7, null),
                item(2, GENERAL, CREDIT, 1_000, 7, null));
        assertThat(f.advice()).containsExactly(new ItemAdvice(1, Advice.METHOD_NEUTRAL),
                new ItemAdvice(2, Advice.DECIDED));
    }

    /** 2026년 고소득은 문화체육도 결제수단에 따라 달라진다. 일반을 신용카드로 써도 되는 금액과 항목 추천은 따로 정한다. */
    @Test
    void generalAndCultureUndecidedAboveTheBoundaryIn2026() {
        PlanForecast f = PlanForecast.of(2026, 80_000_000L, 0, totals(15_000_000, 0, 0, 0, 5_000_000, 0, 0, 0, 0, 0, 0, 0),
                List.of(item(1, GENERAL, UNDECIDED, 3_000_000, 7, null), item(2, CULTURE, UNDECIDED, 4_000_000, 7, null)),
                null, LAW_2026);
        // 신용 1,500만 + 체크 1,200만에서 최저사용금액 2,000만을 뺀 700만 × 30%
        assertThat(f.deduction().amount()).isEqualTo(2_100_000L);
        assertThat(f.creditRoom()).isEqualTo(3_000_000L);
        assertThat(f.advice()).containsExactly(new ItemAdvice(1, Advice.DEBIT_CASH), new ItemAdvice(2, Advice.DEBIT_CASH));
    }

    /** 임의의 누계와 계획에서 예상은 미정 금액의 어떤 배분보다 작지 않고, creditRoom만큼 신용카드로 써도 줄지 않는다. */
    @Test
    void forecastIsTheBestSplitAndCreditRoomIsFree() {
        Random random = new Random(20261229);
        int partialRoom = 0;
        for (int i = 0; i < 5_000; i++) {
            long salary = random.nextLong(20_000_000, 120_000_000);
            long[] a = random.longs(12, 0, random.nextLong(1, 5_000_000)).toArray();
            a[0] = random.nextLong(0, 30_000_000);
            SpendingTotals t = totals(a);
            long undecided = random.nextLong(1, 10_000_000);
            List<PlanItemView> fixed = new ArrayList<>();
            fixed.add(item(1, GENERAL, CREDIT, random.nextLong(1, 3_000_000), 7, null));
            fixed.add(item(2, MARKET, DEBIT_CASH, random.nextLong(1, 1_000_000), 8, null));

            PlanForecast f = with(salary, t, fixed, 0, undecided, true);
            assertThat(f.undecidedGeneral()).isEqualTo(undecided);
            long split = random.nextLong(0, undecided + 1);
            assertThat(with(salary, t, fixed, split, undecided - split, false).deduction().amount())
                    .isLessThanOrEqualTo(f.deduction().amount());
            long room = f.creditRoom();
            assertThat(with(salary, t, fixed, room, undecided - room, false).deduction().amount())
                    .isEqualTo(f.deduction().amount());
            if (room > 0 && room < undecided) {
                partialRoom++;
            }
        }
        assertThat(partialRoom).isGreaterThan(100);
    }

    private static PlanForecast with(long salary, SpendingTotals t, List<PlanItemView> fixed, long credit, long rest,
                                     boolean undecided) {
        List<PlanItemView> items = new ArrayList<>(fixed);
        items.add(item(3, GENERAL, CREDIT, credit, 9, null));
        items.add(item(4, GENERAL, undecided ? UNDECIDED : DEBIT_CASH, rest, 9, null));
        return PlanForecast.of(YEAR, salary, 0, t, items, null, LAW_2027);
    }
}
