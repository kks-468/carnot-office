// 탭 제목 규칙 (layout/pageTitle.ts)
import { describe, expect, it } from 'vitest';
import { pageTitle } from '../layout/pageTitle';

describe('pageTitle', () => {
  const orgs = { sa: { name: '새솔대학교 산학협력단', short: '새솔대학교' } };
  it('로그인 뒤: 메뉴 · 회사 | 카르노오피스', () => {
    expect(pageTitle({ auth: 'p1', menu: 'mail:inbox', view: 'sa', orgs })).toBe('받은메일함 · 새솔대학교 | 카르노오피스');
  });
  it('모르는 메뉴는 홈으로, 회사가 없으면 빼요', () => {
    expect(pageTitle({ auth: 'p1', menu: 'zzz' })).toBe('홈 | 카르노오피스');
  });
  it('로그인 전·가입·도입 문의', () => {
    expect(pageTitle({})).toBe('카르노오피스 — 연구행정 그룹웨어');
    expect(pageTitle({ signup: true })).toBe('기관 가입 | 카르노오피스');
    expect(pageTitle({ inquiry: true })).toBe('도입 문의 | 카르노오피스');
  });
});
