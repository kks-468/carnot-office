// 왼쪽 주 메뉴: 묶음(메일·업무지원·연구단 관리 …)마다 접고 펴는 드롭다운.
// - 묶음 이름을 누르면 접히고 펴져요 (A.menuGrp, core/act/nav.js). 이 브라우저에 기억해요.
// - 처음(기억한 값이 없을 때)은 지금 보고 있는 메뉴가 든 묶음만 펴서 목록을 짧게 보여줘요.
// - 접힌 묶음에도 새 알림 수(안 읽은 메일·결재 대기·참여 신청)를 합쳐 보여줘서 놓치지 않게 해요.
import { loadMenuFold } from '../core/act/nav';
import { useS } from '../core/state';

/** 메뉴 한 줄: [메뉴 키, 이름, 알림 수]. 키가 '-'이면 묶음 이름이에요. */
export type MenuItem = [string, string, number?];

type Group = { name: string | null; items: MenuItem[] };

/** '-' 줄을 기준으로 묶음을 나눠요. 첫 '-' 앞의 메뉴(홈)는 묶음 없이 늘 보여요. */
export function groupMenus(items: MenuItem[]): Group[] {
  const out: Group[] = [{ name: null, items: [] }];
  for (const it of items) {
    if (it[0] === '-') out.push({ name: it[1], items: [] });
    else out[out.length - 1].items.push(it);
  }
  return out.filter((g) => g.items.length);
}

/** 묶음이 펴져 있는지: 기억한 값이 있으면 그 값, 없으면 지금 메뉴가 든 묶음만 펴요. */
export function groupOpen(g: Group, cur: string, fold: Record<string, boolean> | null): boolean {
  if (!g.name) return true;
  const saved = fold?.[g.name];
  if (saved !== undefined) return !saved;
  return g.items.some((x) => x[0] === cur);
}

/** 알림 수 표시 (0이면 안 보여요) */
function Badge({ n }: { n?: number }) {
  return n ? <span className="soon">{n}</span> : null;
}

export function SideMenu({ items, cur }: { items: MenuItem[]; cur: string }) {
  const S = useS();
  const fold: Record<string, boolean> | null = S.menuFold || loadMenuFold();
  return (
    <>
      {groupMenus(items).map((g, gi) => {
        const open = groupOpen(g, cur, fold);
        const total = g.items.reduce((n, x) => n + (x[2] || 0), 0);
        const has = g.items.some((x) => x[0] === cur);
        const list = g.items.map(([k, l, n]) => (
          <button key={k} type="button" data-a="menu" data-x={k} aria-current={k === cur}>
            {l}
            <Badge n={n} />
          </button>
        ));
        if (!g.name) return <div key={'g' + gi} className="grp-items">{list}</div>;
        const id = 'mg-' + gi;
        return (
          <div key={'g' + gi} className={`grp${open ? ' open' : ''}${has ? ' has-cur' : ''}`}>
            <button type="button" className="lab" data-a="menuGrp" data-x={`${g.name}|${open ? 1 : 0}`} aria-expanded={open} aria-controls={id}>
              <span className="caret" aria-hidden="true" />
              {g.name}
              {open ? null : <Badge n={total} />}
            </button>
            <div id={id} className="grp-items" hidden={!open}>
              {list}
            </div>
          </div>
        );
      })}
    </>
  );
}
