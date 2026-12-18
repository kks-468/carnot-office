// 로그인 뒤의 전체 틀: 왼쪽 메뉴 + 본문 + 바닥글
import type { ReactNode } from 'react';
import { useS } from '../core/state';
import { MENUS, MENU_NAME } from '../core/catalog';
import { me, isLead } from '../core/org';
import { canPay, isOrgAdmin } from '../core/acl';
import { apvList } from '../core/approval';
import { Btn } from '../ui/primitives';
import { SideMenu, type MenuItem } from './SideMenu';
import { Footer } from './Footer';
import { MainBody } from './MainBody';
import { useMailUnread } from '../mail/MailPage';
import { menuAllowed } from '../platform/features';
import { canRevenue } from '../core/acl';

export function Shell() {
  const S = useS();
  const o = S.orgs[S.view];
  const m = me();
  const pend = apvList('wait').length;
  useMailUnread();
  const treqOf = (ph: string) =>
    S.projects
      .filter((p: any) => isLead(p) && !p.archived && p.consortium && (p.phase === '제안') === (ph === 'teamProp'))
      .reduce((n: number, p: any) => n + p.parts.filter((q: any) => q.status === '신청 중').length, 0);
  const allowed = (MENUS as [string, string][]).filter(
    (x) => x[0] === '-' || ((x[0] !== 'staff' || canPay()) && (!['acl', 'sub', 'mailset'].includes(x[0]) || isOrgAdmin()) && menuAllowed(x[0]) && (x[0] !== 'svcRev' || canRevenue())),
  );
  // 안에 남은 메뉴가 없는 묶음 이름(메일·연구단 관리 등)은 빼요
  const visible = allowed.filter((x, i) => x[0] !== '-' || (allowed[i + 1] && allowed[i + 1][0] !== '-'));
  // 메뉴마다 알림 수: 안 읽은 메일 · 결재 대기 · 연구단 참여 신청 (접힌 묶음에는 합계로 보여요)
  const badge = (k: string): number => (k === 'mail:inbox' ? S.mailUnread || 0 : k === 'approval' ? pend : k === 'team' || k === 'teamProp' ? treqOf(k) : 0);
  const menus: MenuItem[] = visible.map((x) => (x[0] === '-' ? x : [x[0], x[1], badge(x[0])]));
  return (
    <div className="app">
      <aside className="side">
        <div className="logo">
          {o.logo ? (
            <img src={o.logo} alt={o.name} className="orglogo" />
          ) : (
            <div className="orgmark">
              <b>{o.short || o.name}</b>
              <span>{o.name}</span>
            </div>
          )}
        </div>
        <div className="org">
          <div className="avatar" aria-hidden="true">
            {(m?.name || o.short)[0]}
          </div>
          <div>
            <strong>{m?.name || '담당자'}</strong>
            <span>
              {o.name} · {o.type}
            </span>
          </div>
        </div>
        <Btn a="logout" className="logout">
          {m?.login || ''}@{o.code || ''} · 로그아웃
        </Btn>
        <Btn a="myPwAsk" className="mypw">
          비밀번호 바꾸기
        </Btn>
        <nav className="menu" aria-label="주 메뉴">
          <SideMenu items={menus} cur={S.menu} />
        </nav>
      </aside>
      <main className="main">
        <MainBody />
        <Footer />
      </main>
    </div>
  );
}

/** 각 화면 맨 위 머리글 (기관 이름 · 메뉴 이름 · 탭) */
export function TopBar({ tabs }: { tabs?: ReactNode }) {
  const S = useS();
  return (
    <header className="top">
      <div className="crumb">{S.orgs[S.view].name}</div>
      <h1>{MENU_NAME[S.menu]}</h1>
      {tabs ? (
        <nav className="tabs" aria-label="업무 탭">
          {tabs}
        </nav>
      ) : (
        <div style={{ height: 14 }} />
      )}
    </header>
  );
}
