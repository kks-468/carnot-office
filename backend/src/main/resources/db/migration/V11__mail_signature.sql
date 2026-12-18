-- 메일 서명: 직원마다 하나씩, 스스로 정해요 (GET/PUT /api/mail/signature).
-- 서명에는 전화번호 같은 개인정보가 들어가서 본문은 암호화해 둬요. enc = 열쇠 번호 (0 = 암호화 안 됨, 1 = DATA_KEY)
CREATE TABLE mail_signatures (
    person_id  TEXT PRIMARY KEY,
    org_id     TEXT NOT NULL,
    body       BYTEA NOT NULL,
    enc        SMALLINT NOT NULL DEFAULT 0,
    on_new     BOOLEAN NOT NULL DEFAULT TRUE,
    on_reply   BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX mail_signatures_org ON mail_signatures (org_id);
