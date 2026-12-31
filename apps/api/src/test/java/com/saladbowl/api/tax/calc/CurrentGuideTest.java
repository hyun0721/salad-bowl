package com.saladbowl.api.tax.calc;

import com.saladbowl.api.tax.calc.CurrentGuide.Code;
import com.saladbowl.api.tax.record.SpendingTotals;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Random;

import static com.saladbowl.api.tax.calc.DeductionCalculatorTest.LAW_2026;
import static com.saladbowl.api.tax.calc.DeductionCalculatorTest.LAW_2027;
import static com.saladbowl.api.tax.calc.DeductionCalculatorTest.totals;
import static org.assertj.core.api.Assertions.assertThat;

/** 지출계획 없는 추천. 총급여 5,000만 원의 최저사용금액은 1,250만 원이다. */
class CurrentGuideTest {

    private static final long SALARY = 50_000_000L;

    private static TaxLawValues law(int creditPct, int debitCashPct) {
        return new TaxLawValues(1, 25, 70_000_000L, creditPct, debitCashPct, 30, 40, 40,
                List.of(3_000_000L, 3_500_000L, 4_000_000L), List.of(2_500_000L, 2_750_000L, 3_000_000L),
                3_000_000L, 2_000_000L);
    }

    private static SpendingTotals general(long credit, long debit) {
        return totals(credit, 0, 0, 0, debit, 0, 0, 0, 0, 0, 0, 0);
    }

    private static long amount(long salary, SpendingTotals totals, TaxLawValues law) {
        return DeductionCalculator.calculate(salary, 0, totals, law).amount();
    }

    private static CurrentGuide guide(long salary, SpendingTotals totals, TaxLawValues law) {
        return CurrentGuide.of(DeductionCalculator.calculate(salary, 0, totals, law), law);
    }

    @Test
    void creditAtOrOverTheThresholdRecommendsDebitAndCash() {
        assertThat(guide(SALARY, general(14_000_000, 0), LAW_2026)).isEqualTo(new CurrentGuide(Code.DEBIT_CASH, null));
        assertThat(guide(SALARY, general(12_500_000, 0), LAW_2026)).isEqualTo(new CurrentGuide(Code.DEBIT_CASH, null));
    }

    @Test
    void creditUnderTheThresholdLeavesRoomWhetherOrNotTheTotalPassedIt() {
        assertThat(guide(SALARY, general(12_499_999, 0), LAW_2026))
                .isEqualTo(new CurrentGuide(Code.CREDIT_ROOM_THEN_DEBIT_CASH, 1L));
        assertThat(guide(SALARY, general(9_000_000, 6_000_000), LAW_2026))
                .isEqualTo(new CurrentGuide(Code.CREDIT_ROOM_THEN_DEBIT_CASH, 3_500_000L));
        assertThat(guide(SALARY, general(0, 0), LAW_2026))
                .isEqualTo(new CurrentGuide(Code.CREDIT_ROOM_THEN_DEBIT_CASH, 12_500_000L));
    }

    @Test
    void highBracketCountsCreditCultureAsCredit() {
        // 총급여 8,000만 원의 최저사용금액 2,000만 원 − 신용카드(일반 1,500만 + 문화체육 100만)
        assertThat(guide(80_000_000L, totals(15_000_000, 0, 0, 1_000_000, 0, 0, 0, 0, 0, 0, 0, 0), LAW_2026))
                .isEqualTo(new CurrentGuide(Code.CREDIT_ROOM_THEN_DEBIT_CASH, 4_000_000L));
    }

    @Test
    void reachedLimitAndLawRatesDecideTheOtherCodes() {
        // 체크카드 (4,000만 − 1,250만) × 30% = 825만 > 기본한도 300만
        assertThat(guide(SALARY, general(0, 40_000_000), LAW_2026)).isEqualTo(new CurrentGuide(Code.LIMIT_REACHED, null));
        assertThat(guide(SALARY, general(14_000_000, 0), law(30, 30))).isEqualTo(new CurrentGuide(Code.SAME_RATE, null));
        assertThat(guide(SALARY, general(14_000_000, 0), law(30, 15))).isEqualTo(new CurrentGuide(Code.CREDIT, null));
    }

    /** 한도 도달은 일반 지출에 대한 말이다. 전통시장 지출은 남은 추가한도에서 공제액을 늘린다. */
    @Test
    void reachedLimitIsAboutGeneralSpendingOnly() {
        SpendingTotals now = general(0, 40_000_000);
        assertThat(amount(SALARY, now, LAW_2026)).isEqualTo(3_000_000L);
        assertThat(amount(SALARY, plusGeneral(now, 0, 1_000_000), LAW_2026)).isEqualTo(3_000_000L);
        assertThat(amount(SALARY, totals(0, 0, 0, 0, 40_000_000, 1_000_000, 0, 0, 0, 0, 0, 0), LAW_2026)).isEqualTo(3_400_000L);
    }

    /** 추천이 계산기와 어긋나지 않는지 임의의 누계에 일반 지출을 더해 본다. 한도 전에는 유리하다는 쪽이 실제로 더 커야 한다. */
    @Test
    void guideAgreesWithTheCalculator() {
        Random random = new Random(20261227);
        int strict = 0;
        for (TaxLawValues law : List.of(LAW_2026, law(30, 30), law(30, 15), LAW_2027)) {
            for (int i = 0; i < 5_000; i++) {
                long salary = random.nextLong(20_000_000, 120_000_000);
                // 절반은 한도에 닿지 않을 만큼 작은 누계에 신용카드만 크게 두어, 결제수단 차이가 드러나는 구간을 본다.
                boolean underLimit = i % 2 == 0;
                long[] a = random.longs(12, 0, random.nextLong(1, underLimit ? 1_000_000 : 12_000_000)).toArray();
                if (underLimit) {
                    a[0] = random.nextLong(0, 30_000_000);
                }
                SpendingTotals now = totals(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11]);
                CurrentGuide guide = guide(salary, now, law);
                long spend = random.nextLong(100, underLimit ? 5_000_000 : 20_000_000);
                long byCredit = amount(salary, plusGeneral(now, spend, 0), law);
                long byDebit = amount(salary, plusGeneral(now, 0, spend), law);
                DeductionResult current = DeductionCalculator.calculate(salary, 0, now, law);
                if (current.transitByMethod()) {
                    assertThat(amount(salary, plusTransit(now, spend, 0), law)).isEqualTo(byCredit);
                    assertThat(amount(salary, plusTransit(now, 0, spend), law)).isEqualTo(byDebit);
                }
                if (current.cultureByMethod()) {
                    assertThat(amount(salary, plusCulture(now, spend, 0), law)).isEqualTo(byCredit);
                    assertThat(amount(salary, plusCulture(now, 0, spend), law)).isEqualTo(byDebit);
                }
                switch (guide.code()) {
                    case DEBIT_CASH -> {
                        if (byCredit < current.maxAmount()) {
                            strict++;
                            assertThat(byDebit).isGreaterThan(byCredit);
                        } else {
                            assertThat(byDebit).isEqualTo(byCredit);
                        }
                    }
                    case CREDIT -> {
                        assertThat(byCredit).isGreaterThanOrEqualTo(byDebit);
                        if (current.credit() >= current.threshold() && byDebit < current.maxAmount()) {
                            strict++;
                            assertThat(byCredit).isGreaterThan(byDebit);
                        }
                    }
                    case SAME_RATE -> assertThat(byCredit).isEqualTo(byDebit);
                    case LIMIT_REACHED -> assertThat(List.of(byCredit, byDebit)).containsOnly(amount(salary, now, law));
                    case CREDIT_ROOM_THEN_DEBIT_CASH -> {
                        long room = Math.min(spend, guide.creditRoom());
                        assertThat(amount(salary, plusGeneral(now, room, spend - room), law)).isEqualTo(byDebit);
                        assertThat(byDebit).isGreaterThanOrEqualTo(byCredit);
                        if (spend - room >= 100 && byCredit < current.maxAmount()) {
                            strict++;
                            assertThat(byDebit).isGreaterThan(byCredit);
                        }
                    }
                }
            }
        }
        assertThat(strict).isGreaterThan(1_000);
    }

    private static SpendingTotals plusCulture(SpendingTotals t, long credit, long debit) {
        return new SpendingTotals(t.creditGeneral(), t.creditMarket(), t.creditTransit(), t.creditCulture() + credit,
                t.debitGeneral(), t.debitMarket(), t.debitTransit(), t.debitCulture() + debit,
                t.cashGeneral(), t.cashMarket(), t.cashTransit(), t.cashCulture());
    }

    private static SpendingTotals plusTransit(SpendingTotals t, long credit, long debit) {
        return new SpendingTotals(t.creditGeneral(), t.creditMarket(), t.creditTransit() + credit, t.creditCulture(),
                t.debitGeneral(), t.debitMarket(), t.debitTransit() + debit, t.debitCulture(),
                t.cashGeneral(), t.cashMarket(), t.cashTransit(), t.cashCulture());
    }

    private static SpendingTotals plusGeneral(SpendingTotals t, long credit, long debit) {
        return new SpendingTotals(t.creditGeneral() + credit, t.creditMarket(), t.creditTransit(), t.creditCulture(),
                t.debitGeneral() + debit, t.debitMarket(), t.debitTransit(), t.debitCulture(),
                t.cashGeneral(), t.cashMarket(), t.cashTransit(), t.cashCulture());
    }
}
