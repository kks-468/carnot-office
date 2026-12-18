// 메일 서명을 본문에 넣는 규칙 (mail/signature.ts)
import { describe, expect, it } from 'vitest';
import { withSignature } from '../mail/signature';

const sig = { text: '홍길동 / 선임연구원\nT. 02-123-4567', onNew: true, onReply: false };

describe('withSignature', () => {
  it('새 메일은 빈 본문 아래 "-- " 구분선과 서명을 넣어요', () => {
    expect(withSignature('', sig, false)).toBe('\n\n-- \n홍길동 / 선임연구원\nT. 02-123-4567');
  });
  it('답장은 원문 인용보다 위에 넣어요 (켜 둔 경우)', () => {
    const q = '\n\n-----Original Message-----\n원문';
    expect(withSignature(q, { ...sig, onReply: true }, true)).toBe('\n\n-- \n홍길동 / 선임연구원\nT. 02-123-4567' + q);
  });
  it('꺼 두었거나 서명이 비면 그대로예요', () => {
    expect(withSignature('원문', sig, true)).toBe('원문');
    expect(withSignature('', { ...sig, text: '  ' }, false)).toBe('');
    expect(withSignature('', null, false)).toBe('');
  });
});
