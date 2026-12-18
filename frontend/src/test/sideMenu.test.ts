// 왼쪽 메뉴 묶음 나누기·펴짐 규칙 (layout/SideMenu.tsx)
import { describe, expect, it } from 'vitest';
import { groupMenus, groupOpen, type MenuItem } from '../layout/SideMenu';

const items: MenuItem[] = [
  ['home', '홈'],
  ['-', '메일'],
  ['mail:inbox', '받은메일함', 3],
  ['-', '연구단 관리'],
  ['teamProp', '연구단 제안관리'],
  ['team', '연구단 연구관리'],
];

describe('groupMenus', () => {
  it('홈은 묶음 없이, 나머지는 묶음 이름별로 나눠요', () => {
    const g = groupMenus(items);
    expect(g.map((x) => x.name)).toEqual([null, '메일', '연구단 관리']);
    expect(g[2].items.map((x) => x[0])).toEqual(['teamProp', 'team']);
  });
});

describe('groupOpen', () => {
  const [, mail, team] = groupMenus(items);
  it('기억한 값이 없으면 지금 메뉴가 든 묶음만 펴요', () => {
    expect(groupOpen(team, 'team', null)).toBe(true);
    expect(groupOpen(mail, 'team', null)).toBe(false);
  });
  it('기억한 값이 있으면 그대로 따라요', () => {
    expect(groupOpen(team, 'team', { '연구단 관리': true })).toBe(false);
    expect(groupOpen(mail, 'team', { 메일: false })).toBe(true);
  });
});
