-- 자체 메일: 회사 도메인과 직원 메일함
-- 메일 본문은 메일 서버(Stalwart)에 있고, 여기에는 연결 정보만 둬요.
CREATE TABLE mail_domains (
    org_id       TEXT PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    domain       TEXT NOT NULL UNIQUE,
    srv_id       TEXT NOT NULL,                -- 메일 서버의 x:Domain id
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE mailboxes (
    person_id    TEXT PRIMARY KEY,
    org_id       TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    address      TEXT NOT NULL UNIQUE,
    srv_id       TEXT NOT NULL,                -- 메일 서버의 x:Account id
    jmap_account TEXT NOT NULL,                -- 메일을 읽을 때 쓰는 JMAP accountId
    secret_enc   TEXT NOT NULL,                -- 메일함 비밀번호 (AES-GCM으로 암호화)
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX mailboxes_org ON mailboxes(org_id);
