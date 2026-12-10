-- 첨부 파일은 문서(JSON)와 따로 저장해요.
-- 문서에는 {id,name,type,size}만 남기고, 내용은 /api/files/{id}로 받아요.
CREATE TABLE files (
    id          TEXT PRIMARY KEY,              -- fl_ + 20자
    org_id      TEXT NOT NULL,                 -- 올린 기관
    project_id  TEXT,                          -- 연구단 과제 첨부면 참여 기관도 받을 수 있어요
    name        TEXT NOT NULL,
    type        TEXT NOT NULL,
    size        BIGINT NOT NULL,
    data        BYTEA NOT NULL,
    created_by  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX files_org_idx ON files (org_id);

-- 저장 용량을 셀 때 문서 내용을 다시 읽지 않도록 크기를 저장할 때 같이 적어 둬요.
ALTER TABLE records  ADD COLUMN bytes INT GENERATED ALWAYS AS (octet_length(data::text)) STORED;
ALTER TABLE org_docs ADD COLUMN bytes INT GENERATED ALWAYS AS (octet_length(data::text)) STORED;
