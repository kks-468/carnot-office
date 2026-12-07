-- 구독 범위: 고객사가 쓰는 기능 (mail = 메일, consortium = 연구단 관리, research = 연구 관리)
-- 업무지원·기관설정은 언제나 써요. 지금 고객사는 모두 켜 둬요.
ALTER TABLE subscriptions ADD COLUMN features TEXT NOT NULL DEFAULT 'mail,consortium,research';
