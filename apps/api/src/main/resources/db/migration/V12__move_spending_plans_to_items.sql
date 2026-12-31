-- 옛 12칸 지출계획(tax_spending_plans)을 계획 항목(tax_plan_items)으로 옮긴다. 0원인 칸은 옮기지 않는다.
-- 옛 표는 지우지 않는다. 배포를 확인한 뒤 별도 작업에서 지운다(docs/backlog.md).

-- 옮기는 동안 옛 서버의 저장이 끼어들지 못하게 한다. 조회는 막지 않는다.
LOCK TABLE tax_spending_plans IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO tax_plan_items (record_id, category_major, description, deduction_category, payment_method, amount, planned_month)
SELECT p.record_id,
       '미분류',
       '기존 계획',
       -- 2027년 귀속부터는 대중교통 구분이 없고 일반과 똑같이 계산한다.
       CASE WHEN c.category = 'TRANSIT' AND r.tax_year >= 2027 THEN 'GENERAL' ELSE c.category END,
       c.method,
       c.amount,
       -- 12월, 근로 종료월이 더 이르면 그 달이다.
       r.work_end_month
FROM tax_spending_plans p
JOIN tax_year_records r ON r.id = p.record_id
CROSS JOIN LATERAL (VALUES
    (1, 'GENERAL', 'CREDIT', p.general_credit_fixed),
    (2, 'GENERAL', 'DEBIT_CASH', p.general_debit_fixed),
    (3, 'GENERAL', 'UNDECIDED', p.general_flexible),
    (4, 'MARKET', 'CREDIT', p.market_credit_fixed),
    (5, 'MARKET', 'DEBIT_CASH', p.market_debit_fixed),
    (6, 'MARKET', 'UNDECIDED', p.market_flexible),
    (7, 'TRANSIT', 'CREDIT', p.transit_credit_fixed),
    (8, 'TRANSIT', 'DEBIT_CASH', p.transit_debit_fixed),
    (9, 'TRANSIT', 'UNDECIDED', p.transit_flexible),
    (10, 'CULTURE', 'CREDIT', p.culture_credit_fixed),
    (11, 'CULTURE', 'DEBIT_CASH', p.culture_debit_fixed),
    (12, 'CULTURE', 'UNDECIDED', p.culture_flexible)
) AS c (ord, category, method, amount)
WHERE c.amount > 0
ORDER BY p.record_id, c.ord;

-- 새 서버로 바뀌는 동안 옛 서버가 옛 표에 저장하면 그 내용은 아무 데서도 보이지 않는다. 저장된 척하지 않고 실패하게 한다.
-- 삭제는 막지 않는다. 연도 기록이나 회원을 지우면 함께 지워져야 한다.
CREATE FUNCTION reject_tax_spending_plan_write() RETURNS trigger
    LANGUAGE plpgsql SET search_path = '' AS
$$
BEGIN
    RAISE EXCEPTION 'tax_spending_plans is read-only; use tax_plan_items';
END
$$;

CREATE TRIGGER tax_spending_plans_read_only
    BEFORE INSERT OR UPDATE ON tax_spending_plans
    FOR EACH ROW EXECUTE FUNCTION reject_tax_spending_plan_write();
