-- 용역관리(service)를 구독 범위에 추가: 지금 고객사는 켜 둬요
UPDATE subscriptions SET features = features || ',service' WHERE (',' || features || ',') NOT LIKE '%,service,%';
ALTER TABLE subscriptions ALTER COLUMN features SET DEFAULT 'mail,consortium,research,service';
