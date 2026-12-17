-- 첨부 파일·사업자등록증 암호화. enc = 열쇠 번호 (0 = 암호화 안 됨, 1 = DATA_KEY)
-- 서버가 켜질 때 DATA_KEY가 있으면 enc = 0 인 것을 암호화해요 (FileMaintenance).
ALTER TABLE files ADD COLUMN enc SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE inquiries ADD COLUMN biz_file_enc SMALLINT NOT NULL DEFAULT 0;
