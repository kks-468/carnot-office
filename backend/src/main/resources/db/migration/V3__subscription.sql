-- 운영자(Carnot) 콘솔: 운영자 계정 · 요금제 · 고객사 구독 · 결제 기록

-- 운영자 계정 (고객사 계정과 따로예요)
CREATE TABLE operators (
    id              BIGSERIAL PRIMARY KEY,
    login           TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL,
    password_hash   TEXT NOT NULL,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    failed_count    INT NOT NULL DEFAULT 0,
    locked_until    TIMESTAMPTZ,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 요금제: 사용자 1명당 월 요금 + 1명당 기본 용량, 추가 용량은 10GB 단위
CREATE TABLE plans (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    price_per_user      INT NOT NULL,          -- 원/월 (부가세 별도)
    storage_per_user_mb INT NOT NULL,          -- 1명당 기본 용량
    extra_10gb_price    INT NOT NULL,          -- 추가 용량 10GB당 원/월
    min_users           INT NOT NULL DEFAULT 1,
    active              BOOLEAN NOT NULL DEFAULT TRUE,
    sort                INT NOT NULL DEFAULT 0,
    memo                TEXT
);
INSERT INTO plans (id, name, price_per_user, storage_per_user_mb, extra_10gb_price, min_users, sort, memo) VALUES
  ('trial',    '무료 체험',   0,     1024, 0,     1, 0, '가입 후 30일'),
  ('standard', '스탠다드',    8000,  5120, 10000, 5, 1, '예시 요금 (운영자 콘솔에서 바꿀 수 있어요)'),
  ('premium',  '프리미엄',    12000, 20480, 8000, 5, 2, '예시 요금 (운영자 콘솔에서 바꿀 수 있어요)');

-- 고객사 구독 (기관 하나에 하나)
CREATE TABLE subscriptions (
    org_id          TEXT PRIMARY KEY REFERENCES organizations (id),
    plan_id         TEXT NOT NULL REFERENCES plans (id),
    seats           INT NOT NULL,              -- 계약 인원 (계정 수 한도)
    extra_10gb      INT NOT NULL DEFAULT 0,    -- 추가 용량 (10GB 단위)
    status          TEXT NOT NULL,             -- 체험 · 사용 중 · 중지 · 해지
    started_on      DATE NOT NULL DEFAULT CURRENT_DATE,
    ends_on         DATE,                      -- 체험 끝 · 이번 결제 기간 끝
    memo            TEXT,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 결제 기록 (지금은 운영자가 직접 적어요. 나중에 자동 결제를 붙여요)
CREATE TABLE payments (
    id          BIGSERIAL PRIMARY KEY,
    org_id      TEXT NOT NULL REFERENCES organizations (id),
    paid_on     DATE NOT NULL,
    amount      BIGINT NOT NULL,
    period_from DATE,
    period_to   DATE,
    method      TEXT,                          -- 계좌이체 · 카드 · 세금계산서
    memo        TEXT,
    created_by  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payments_org_idx ON payments (org_id, paid_on DESC);

-- 이미 있는 기관은 체험으로 시작해요 (미가입 기관 자리는 빼요)
INSERT INTO subscriptions (org_id, plan_id, seats, status, ends_on)
SELECT o.id, 'trial', GREATEST(10, (SELECT count(*) FROM users u WHERE u.org_id = o.id)), '체험', CURRENT_DATE + 30
FROM organizations o WHERE o.code NOT LIKE 'pending-%';
