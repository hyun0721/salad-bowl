-- record_id, 두 호환 트리거와 함수는 배포 중 옛 서버의 조회·상한 검사와 INSERT를 위해 남긴다.
-- 새 서버 배포 확인 뒤 계획 공유 작업에서 record_id, 두 트리거와 함수를 제거한다(docs/backlog.md).
-- 옛 서버는 연도 기록→계획 순서로 잠그므로 V13의 계획→연도 기록 잠금과 교착하지 않게 먼저 두 표를 함께 잠근다.
LOCK TABLE tax_year_records, tax_plan_items IN ACCESS EXCLUSIVE MODE;

ALTER TABLE tax_plan_items ADD COLUMN owner_id BIGINT;
ALTER TABLE tax_plan_items ADD COLUMN planned_year INTEGER;

UPDATE tax_plan_items i SET owner_id = r.owner_id, planned_year = r.tax_year
FROM tax_year_records r WHERE i.record_id = r.id;

ALTER TABLE tax_plan_items ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE tax_plan_items ALTER COLUMN planned_year SET NOT NULL;
ALTER TABLE tax_plan_items ADD CONSTRAINT tax_plan_items_planned_year_check
    CHECK (planned_year BETWEEN 1000 AND 9999);
ALTER TABLE tax_plan_items ADD CONSTRAINT tax_plan_items_owner_id_fkey
    FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE;
CREATE INDEX idx_tax_plan_items_owner_year ON tax_plan_items (owner_id, planned_year);

ALTER TABLE tax_plan_items DROP CONSTRAINT tax_plan_items_record_id_fkey;
ALTER TABLE tax_plan_items ALTER COLUMN record_id DROP NOT NULL;
ALTER TABLE tax_plan_items ADD CONSTRAINT tax_plan_items_record_id_fkey
    FOREIGN KEY (record_id) REFERENCES tax_year_records (id) ON DELETE SET NULL;

CREATE FUNCTION tax_plan_items_compatibility() RETURNS trigger
    LANGUAGE plpgsql SET search_path = '' AS
$$
DECLARE
    record_owner BIGINT;
    record_year INTEGER;
    linked_record_id BIGINT;
BEGIN
    IF TG_OP = 'INSERT' AND (NEW.owner_id IS NULL OR NEW.planned_year IS NULL) AND NEW.record_id IS NOT NULL THEN
        EXECUTE format('SELECT owner_id, tax_year FROM %I.tax_year_records WHERE id = $1', TG_TABLE_SCHEMA)
            INTO record_owner, record_year USING NEW.record_id;
        NEW.owner_id := coalesce(NEW.owner_id, record_owner);
        NEW.planned_year := coalesce(NEW.planned_year, record_year);
    END IF;
    IF (TG_OP = 'INSERT' AND NEW.record_id IS NULL)
            OR (TG_OP = 'UPDATE' AND NEW.planned_year IS DISTINCT FROM OLD.planned_year) THEN
        EXECUTE format('SELECT id FROM %I.tax_year_records WHERE owner_id = $1 AND tax_year = $2', TG_TABLE_SCHEMA)
            INTO linked_record_id USING NEW.owner_id, NEW.planned_year;
        NEW.record_id := linked_record_id;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER tax_plan_items_compatibility
    BEFORE INSERT OR UPDATE ON tax_plan_items
    FOR EACH ROW EXECUTE FUNCTION tax_plan_items_compatibility();

CREATE FUNCTION tax_year_record_plan_compatibility() RETURNS trigger
    LANGUAGE plpgsql SET search_path = '' AS
$$
BEGIN
    -- 계획 쓰기와 같은 소유자 잠금으로 차례를 지켜, 커밋 전인 계획을 놓치지 않는다.
    EXECUTE format('SELECT 1 FROM %I.users WHERE id = $1 FOR NO KEY UPDATE', TG_TABLE_SCHEMA) USING NEW.owner_id;
    EXECUTE format('UPDATE %I.tax_plan_items SET record_id = $1 WHERE owner_id = $2 AND planned_year = $3 AND record_id IS DISTINCT FROM $1', TG_TABLE_SCHEMA)
        USING NEW.id, NEW.owner_id, NEW.tax_year;
    RETURN NEW;
END
$$;

CREATE TRIGGER tax_year_record_plan_compatibility
    AFTER INSERT ON tax_year_records
    FOR EACH ROW EXECUTE FUNCTION tax_year_record_plan_compatibility();
