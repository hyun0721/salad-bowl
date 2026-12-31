-- 지출계획 항목. 연도 기록 하나에 여러 건이고 앞으로 한 번 크게 쓸 일을 적는다.
-- 금액 상한은 다른 소득공제 자료와 같은 9,999,999,999,999원이다. 연도당 건수와 합계 상한은 서버가 연도 기록 행을 잠그고 지킨다.
CREATE TABLE tax_plan_items (
    id                 BIGSERIAL PRIMARY KEY,
    record_id          BIGINT       NOT NULL REFERENCES tax_year_records (id) ON DELETE CASCADE,
    -- 거래의 분류와 연결하지 않고 이름만 저장한다.
    category_major     VARCHAR(100) NOT NULL,
    category_minor     VARCHAR(100),
    description        VARCHAR(50),
    deduction_category VARCHAR(10)  NOT NULL CHECK (deduction_category IN ('GENERAL', 'MARKET', 'TRANSIT', 'CULTURE')),
    payment_method     VARCHAR(10)  NOT NULL CHECK (payment_method IN ('UNDECIDED', 'CREDIT', 'DEBIT_CASH')),
    amount             BIGINT       NOT NULL CHECK (amount BETWEEN 1 AND 9999999999999),
    planned_month      INTEGER      NOT NULL CHECK (planned_month BETWEEN 1 AND 12),
    -- NULL이면 남은 계획이다. 완료하면 서버가 한국 시각의 날짜를 넣는다.
    completed_on       DATE,
    row_version        BIGINT       NOT NULL DEFAULT 0
);

CREATE INDEX idx_tax_plan_items_record ON tax_plan_items (record_id);
