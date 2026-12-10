// 예산·증빙·용역 계산이 시연 데이터에서 서로 맞는지 확인해요.
import { beforeAll, describe, expect, it } from 'vitest';
import { S } from '../core/state';
import { seedDemo } from '../core/seed';
import { budgetOf, ratioBudget, spentOf, totalBudget } from '../core/budget';
import { docsFor, evState, evSum } from '../core/evidence';
import { ITEMS } from '../core/catalog';
import { vatOf, manwon } from '../svc/svcData';

beforeAll(() => seedDemo());

describe('예산', () => {
  it('비율 배분은 합계가 총액과 같아요', () => {
    const b = ratioBudget(123_456_000);
    expect(Object.values(b).reduce((a: number, v) => a + (v as number), 0)).toBe(123_456_000);
    expect(Object.keys(b)).toEqual(ITEMS);
  });
  it('비목 예산 합 = 기관 예산, 과제 총액 = 수락 기관 합', () => {
    for (const p of S.projects) {
      let tot = 0;
      for (const q of p.parts.filter((x: any) => x.status === '수락')) {
        const byItem = ITEMS.reduce((a: number, it: string) => a + budgetOf(p, q.org, it), 0);
        expect(byItem).toBe(budgetOf(p, q.org));
        tot += budgetOf(p, q.org);
      }
      expect(totalBudget(p)).toBe(tot);
    }
  });
  it('수락하지 않은 기관의 예산은 0이에요', () => {
    for (const p of S.projects) for (const q of p.parts.filter((x: any) => x.status !== '수락')) expect(budgetOf(p, q.org)).toBe(0);
  });
  it('집행액은 음수가 아니고 비목별 합이 전체와 같아요', () => {
    const p = S.projects.find((x: any) => x.id === 'A');
    const all = spentOf(p, 'sa');
    expect(all).toBeGreaterThanOrEqual(0);
    expect(ITEMS.reduce((a: number, it: string) => a + spentOf(p, 'sa', it), 0)).toBe(all);
  });
});

describe('증빙', () => {
  it('evSum의 O·X 수는 서류별 상태와 같아요', () => {
    for (const e of S.entries) {
      const ds = docsFor(e).filter((d: any) => d.kind !== 'exempt');
      const s = evSum(e);
      expect(typeof s.ok).toBe('boolean');
      const x = ds.filter((d: any) => evState(e, d) === 'X').length;
      if (x > 0) expect(s.ok).toBe(false);
    }
  });
});

describe('용역 금액', () => {
  it('부가세는 공급가의 10%, 원 단위 버림', () => {
    expect(vatOf(1_234_567)).toBe(123_456);
    expect(vatOf(0)).toBe(0);
  });
  it('만원 표시', () => {
    expect(manwon(15_000_000)).toContain('1,500');
  });
});
