// 왼쪽 메뉴 묶음 접기·펴기. 버튼의 data-a="이름"이 A.이름을 불러요 (core/actions.js에서 A로 합쳐요).
// 접힌 묶음은 이 브라우저에만 기억해요(localStorage). 서버 문서(S의 저장 대상)가 아니라서 다른 기기·직원에게 영향이 없어요.
import { S, render } from '../state';

const KEY = 'carnot.menuFold';

/** 저장해 둔 접힘 상태 읽기: { '묶음 이름': true(접힘) }. 저장소를 못 쓰는 브라우저면 빈 값. */
export function loadMenuFold() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

/** 접힘 상태를 S.menuFold에 두고 이 브라우저에 저장해요. */
function saveMenuFold(fold) {
  S.menuFold = fold;
  try {
    localStorage.setItem(KEY, JSON.stringify(fold));
  } catch {
    /* 저장소를 못 써도 이번 화면에서는 그대로 동작해요 */
  }
}

export const NAV = {
  /** 메뉴 묶음 이름을 누르면 접거나 펴요 (data-x = '묶음 이름|지금 펴져 있으면 1'). 처음엔 기억한 값이 없어서 화면의 상태를 받아 뒤집어요. */
  menuGrp(x) {
    const [name, open] = String(x).split('|');
    const fold = { ...(S.menuFold || loadMenuFold() || {}) };
    fold[name] = open === '1';
    saveMenuFold(fold);
    render();
  },
};
