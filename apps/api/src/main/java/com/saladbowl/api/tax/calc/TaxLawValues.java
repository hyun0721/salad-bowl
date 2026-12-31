package com.saladbowl.api.tax.calc;

import com.saladbowl.api.tax.law.TaxLawVersion;

import java.util.List;

/**
 * 계산에 쓰는 세법 수치. 금액은 원, 비율은 정수 퍼센트다.
 * basicLimitLow·basicLimitHigh는 자녀등 0명 / 1명 / 2명 이상 순서의 3칸이다.
 *
 * @param algorithmVersion 계산 규칙 버전. 1은 2026년 귀속까지, 2는 2027년 귀속부터다(법률 제22152호, 부칙 제68조).
 * @param rateTransitPct   버전 2에는 대중교통 구분이 없어 null이다
 */
public record TaxLawValues(
        int algorithmVersion,
        int minSpendRatePct,
        long bracketBoundary,
        int rateCreditPct,
        int rateDebitCashPct,
        int rateCulturePct,
        int rateMarketPct,
        Integer rateTransitPct,
        List<Long> basicLimitLow,
        List<Long> basicLimitHigh,
        long extraLimitLow,
        long extraLimitHigh) {

    /** 적용된 세법 버전만 넘긴다. 적용본은 검증(TaxLawValidator)을 거쳐 빈 값이 없다. */
    public static TaxLawValues from(TaxLawVersion v) {
        if (v.getAlgorithmVersion() != 1 && v.getAlgorithmVersion() != 2) {
            throw new IllegalStateException("unsupported tax algorithm version: " + v.getAlgorithmVersion());
        }
        return new TaxLawValues(v.getAlgorithmVersion(), v.getMinSpendRatePct(), v.getBracketBoundary(),
                v.getRateCreditPct(),
                v.getRateDebitCashPct(), v.getRateCulturePct(), v.getRateMarketPct(), v.getRateTransitPct(),
                List.of(v.getBasicLimitLow0(), v.getBasicLimitLow1(), v.getBasicLimitLow2()),
                List.of(v.getBasicLimitHigh0(), v.getBasicLimitHigh1(), v.getBasicLimitHigh2()),
                v.getExtraLimitLow(), v.getExtraLimitHigh());
    }

    /** 문화체육을 원래 결제수단의 일반 사용분으로 보는가. 버전 1에서 총급여가 경계를 넘을 때뿐이다(TAX-41). */
    public boolean cultureByMethod(long totalSalary) {
        return algorithmVersion == 1 && totalSalary > bracketBoundary;
    }

    /** 대중교통을 원래 결제수단의 일반 사용분으로 보는가. */
    public boolean transitByMethod() {
        return algorithmVersion == 2;
    }

    /** 자녀등 단계별 기본한도가 서로 다른가. 같으면(2025 값) 자녀등 수는 계산에 쓰지 않는다. */
    public boolean childTiersApply() {
        return basicLimitLow.stream().distinct().count() > 1 || basicLimitHigh.stream().distinct().count() > 1;
    }
}
