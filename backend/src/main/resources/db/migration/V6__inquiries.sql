-- 도입문의: 첫 화면에서 받아 운영자 콘솔에서 처리해요 (기관이 스스로 가입하지 않아요)
CREATE TABLE inquiries (
    id            BIGSERIAL PRIMARY KEY,
    org_name      TEXT NOT NULL,
    org_type      TEXT,
    contact_name  TEXT NOT NULL,
    phone         TEXT,
    email         TEXT NOT NULL,
    users_est     INT,
    features      TEXT,
    message       TEXT,
    status        TEXT NOT NULL DEFAULT '새 문의',   -- 새 문의 · 연락함 · 개설함 · 보류
    op_memo       TEXT,
    org_id        TEXT REFERENCES organizations(id) ON DELETE SET NULL,
    ip            TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX inquiries_created ON inquiries (created_at DESC);
