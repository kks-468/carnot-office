// 동작 모음 A를 파일로 나눈 뒤에도 빠진 동작이 없는지 확인해요.
import { describe, expect, it } from 'vitest';
import { A, CHANGE } from '../core/actions';

describe('동작 모음', () => {
  it('버튼 동작 294개와 바뀜 동작이 모두 있어요', () => {
    expect(Object.keys(A).length).toBe(294);
    for (const k of ['menu', 'saveProject', 'apvSubmit', 'saveEntry', 'login', 'saveStaff', 'fmNew', 'saveWr', 'closeModal']) expect(typeof (A as any)[k]).toBe('function');
    expect(Object.keys(CHANGE).length).toBe(14);
  });
});
