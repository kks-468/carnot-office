-- 도입문의: 사업자등록번호와 사업자등록증 파일
ALTER TABLE inquiries ADD COLUMN biz_number TEXT;
ALTER TABLE inquiries ADD COLUMN biz_file_name TEXT;
ALTER TABLE inquiries ADD COLUMN biz_file_type TEXT;
ALTER TABLE inquiries ADD COLUMN biz_file BYTEA;
