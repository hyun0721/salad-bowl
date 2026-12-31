-- record_id와 호환 트리거는 옛 서버가 배포 중에도 항목을 넣을 수 있도록 남긴다.
-- 새 서버 배포 확인 뒤 계획 공유 작업에서 record_id와 트리거를 제거한다(docs/backlog.md).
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
BEGIN
    IF TG_OP = 'INSERT' AND (NEW.owner_id IS NULL OR NEW.planned_year IS NULL) AND NEW.record_id IS NOT NULL THEN
        EXECUTE format('SELECT owner_id, tax_year FROM %I.tax_year_records WHERE id = $1', TG_TABLE_SCHEMA)
            INTO record_owner, record_year USING NEW.record_id;
        NEW.owner_id := coalesce(NEW.owner_id, record_owner);
        NEW.planned_year := coalesce(NEW.planned_year, record_year);
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.planned_year IS DISTINCT FROM OLD.planned_year THEN
        NEW.record_id := NULL;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER tax_plan_items_compatibility
    BEFORE INSERT OR UPDATE ON tax_plan_items
    FOR EACH ROW EXECUTE FUNCTION tax_plan_items_compatibility();
