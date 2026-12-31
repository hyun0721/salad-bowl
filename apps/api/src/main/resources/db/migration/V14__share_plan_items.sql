-- 배포 중의 서버는 계획 행→연도 기록(새 경로)과 연도 기록→계획(옛 연도 경로) 두 순서로 잠근다.
-- 어느 순서로 기다려도 교착할 수 있어, 한 표를 쥔 채 기다리지 않고 둘 다 바로 얻을 때까지 다시 시도한다.
DO
$$
DECLARE
    deadline TIMESTAMPTZ := clock_timestamp() + INTERVAL '30 seconds';
BEGIN
    LOOP
        BEGIN
            LOCK TABLE tax_year_records, tax_plan_items IN ACCESS EXCLUSIVE MODE NOWAIT;
            EXIT;
        EXCEPTION WHEN lock_not_available THEN
            -- 블록이 롤백되며 먼저 얻은 잠금도 놓는다.
            IF clock_timestamp() > deadline THEN
                RAISE EXCEPTION 'V14: could not lock tax_year_records and tax_plan_items within 30 seconds; another transaction is using them';
            END IF;
        END;
        PERFORM pg_sleep(0.05);
    END LOOP;
END
$$;

-- V13이 남긴 호환 장치를 지운다. 배포돼 있는 서버는 record_id를 쓰지 않는다.
DROP TRIGGER tax_plan_items_compatibility ON tax_plan_items;
DROP TRIGGER tax_year_record_plan_compatibility ON tax_year_records;
DROP FUNCTION tax_plan_items_compatibility();
DROP FUNCTION tax_year_record_plan_compatibility();
-- 열의 FK와 인덱스도 함께 지워진다.
ALTER TABLE tax_plan_items DROP COLUMN record_id;

ALTER TABLE tax_plan_items ADD CONSTRAINT uq_tax_plan_items_id_owner UNIQUE (id, owner_id);

-- owner_id를 두 외래 키가 함께 써서 남의 계획과 속하지 않은 그룹에는 공유할 수 없고,
-- 탈퇴·추방·그룹 삭제·회원 삭제·계획 삭제 때 공유가 함께 지워진다.
CREATE TABLE plan_shares (
    plan_item_id BIGINT      NOT NULL,
    group_id     BIGINT      NOT NULL,
    owner_id     BIGINT      NOT NULL,
    shared_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (plan_item_id, group_id),
    FOREIGN KEY (plan_item_id, owner_id) REFERENCES tax_plan_items (id, owner_id) ON DELETE CASCADE,
    FOREIGN KEY (group_id, owner_id) REFERENCES group_members (group_id, user_id) ON DELETE CASCADE
);
CREATE INDEX idx_plan_shares_group_owner ON plan_shares (group_id, owner_id);

-- Supabase의 API 역할은 새 표에 권한이 자동으로 붙는다. 로컬·테스트 DB에는 이 역할이 없다.
DO
$$
DECLARE
    api_role TEXT;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
        EXECUTE format('REVOKE ALL ON TABLE plan_shares FROM %I', api_role);
    END LOOP;
END
$$;
