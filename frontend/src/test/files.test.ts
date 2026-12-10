// 첨부 도우미: 파일 내용을 문서에 넣지 않고 주소로만 다루는지 확인해요.
import { describe, expect, it } from 'vitest';
import { fileBlob, fileUrl, isLocalFile } from '../platform/files';

describe('첨부 주소', () => {
  it('서버 파일은 /api/files/{id}', () => {
    expect(fileUrl({ id: 'fl_abc', name: 'a.pdf', type: 'application/pdf', size: 3 })).toBe('/api/files/fl_abc');
  });
  it('예전 방식(data:)은 그대로', () => {
    expect(fileUrl({ name: 'a.txt', type: 'text/plain', size: 2, data: 'data:text/plain;base64,aGk=' })).toBe('data:text/plain;base64,aGk=');
  });
  it('없으면 빈 주소', () => {
    expect(fileUrl(null)).toBe('');
  });
  it('올리는 중인 File은 그대로 Blob으로 써요', async () => {
    const f = new File(['hello'], 'h.txt', { type: 'text/plain' });
    expect(isLocalFile(f)).toBe(true);
    expect(isLocalFile({ name: 'x', type: 't', size: 1 })).toBe(false);
    expect(await fileBlob(f)).toBe(f);
  });
});
