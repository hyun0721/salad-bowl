package com.saladbowl.api.tax.calc;

/**
 * 지출계획 없이 현재 누계와 세법만으로 정하는 결제수단 추천(TAX-50). 앞으로 쓸 금액을 가정하지 않는다.
 * 결제수단에 따라 공제액이 달라지는 소비구분(일반과, 일반으로 계산하는 문화체육·대중교통)에만 해당한다.
 * 나머지 소비구분은 결제수단과 무관하게 공제율이 같다.
 *
 * @param creditRoom CREDIT_ROOM_THEN_DEBIT_CASH일 때만 있다. 신용카드로 더 써도 체크카드·현금영수증과 공제액이 같은 금액
 */
public record CurrentGuide(Code code, Long creditRoom) {

    public enum Code {
        /** 신용카드 사용액이 최저사용금액 이상이라 체크카드·현금영수증이 유리하다. */
        DEBIT_CASH,
        /** creditRoom까지는 결제수단에 따른 차이가 없고, 그 뒤로는 체크카드·현금영수증이 유리하다. */
        CREDIT_ROOM_THEN_DEBIT_CASH,
        /** 신용카드 공제율이 더 높게 설정된 세법이라 신용카드가 불리하지 않다. */
        CREDIT,
        /** 두 공제율이 같다. */
        SAME_RATE,
        /** 이 소비구분에 더 써도 공제액이 늘지 않는다. 추가한도는 남아 있을 수 있다. */
        LIMIT_REACHED
    }

    public static CurrentGuide of(DeductionResult d, TaxLawValues law) {
        if (d.thresholdReached() && d.amount() == d.maxAmount()) {
            return new CurrentGuide(Code.LIMIT_REACHED, null);
        }
        if (law.rateDebitCashPct() == law.rateCreditPct()) {
            return new CurrentGuide(Code.SAME_RATE, null);
        }
        if (law.rateCreditPct() > law.rateDebitCashPct()) {
            return new CurrentGuide(Code.CREDIT, null);
        }
        // 최저사용금액은 신용카드부터 채운다. 신용카드가 그 안에 있는 동안에는 무엇으로 내도 넘는 부분의 공제율이 같다.
        long creditRoom = d.threshold() - d.credit();
        return creditRoom > 0
                ? new CurrentGuide(Code.CREDIT_ROOM_THEN_DEBIT_CASH, creditRoom)
                : new CurrentGuide(Code.DEBIT_CASH, null);
    }
}
