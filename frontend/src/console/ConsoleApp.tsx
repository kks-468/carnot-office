// Carnot 운영자 콘솔 (/console): 고객사 전체의 구독·인원·용량·결제를 관리해요.
// 고객사 화면(S·A 구조)과 따로 도는 보통 React 화면이에요.
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { api, probe, type ApiError } from '../platform/api';
import BRAND from '../assets/brand-office.webp';
import { AdminPwCard, DeleteOrgCard, Inquiries, MailDomainCard, OpenOrg, type Inquiry } from './Onboard';
import { FEATURES, bytes, dday, limitOf, monthlyOf, pctOf, statusChip, won, type Plan, type Sub, type Usage } from '../billing/format';

type Org = {
  id: string;
  code: string;
  name: string;
  type?: string;
  createdAt?: string;
  adminName?: string;
  adminEmail?: string;
  adminLogin?: string;
  lastLogin?: string;
  usage: Usage;
  sub?: Sub;
  features?: string[];
};

type Overview = { orgs: Org[]; plans: Plan[]; newInquiries?: number; dataEncryption?: boolean; totals: { orgs: number; active: number; trial: number; blocked: number; monthly: number; users: number; storage: number } };
type Payment = { id: number; paidOn: string; amount: number; periodFrom?: string; periodTo?: string; method?: string; memo?: string; createdBy?: string };
type Audit = { at: string; by: string; action: string; kind?: string; id?: string };

const STATUSES = ['체험', '사용 중', '중지', '해지'];
const msg = (e: unknown) => (e as ApiError)?.message || '잠시 뒤 다시 해 주세요.';
const day = (s?: string) => (s ? s.slice(0, 10) : '-');
const ACTION: Record<string, string> = {
  'console.subscription': '구독 변경 (운영자)',
  'console.payment': '결제 기록 (운영자)',
  'console.features': '구독 범위 변경 (운영자)',
  'console.open': '회사 개설 (운영자)',
  'console.mail_domain': '메일 도메인 연결 (운영자)',
  'console.admin_pw': '관리자 비밀번호 변경 (운영자)',
  'console.delete_org': '고객사 삭제 (운영자)',
  'mail.box': '메일함 만들기',
  'signup.org': '기관 가입',
  'signup.join': '직원 가입 신청',
  'account.create': '직원 계정 만들기',
  'account.status': '계정 상태 변경',
  'account.reset': '임시 비밀번호 발급',
  'account.delete': '계정 삭제',
  'project.join': '연구단 참여',
  delete: '문서 삭제',
};

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint ? <small className="muted">{hint}</small> : null}
    </label>
  );
}

// ---------------- 로그인 ----------------
function Login({ onIn }: { onIn: (n: string) => void }) {
  const [login, setLogin] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await api('/api/console/auth/login', { body: { login, password: pw } });
      onIn(r.name);
    } catch (x) {
      setErr(msg(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="signup">
      <div className="brandmark onbrand">
        <img src={BRAND} alt="Carnot office" />
      </div>
      <form className="signbox auth" onSubmit={submit}>
        <h1>운영자 콘솔</h1>
        <p className="muted" style={{ margin: '-8px 0 0' }}>
          Carnot office 운영자만 들어올 수 있어요. 고객사 계정으로는 로그인할 수 없어요.
        </p>
        <Field label="운영자 아이디">
          <input type="text" id="op-login" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" />
        </Field>
        <Field label="비밀번호">
          <input id="op-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
        </Field>
        {err ? <p className="err">{err}</p> : null}
        <button className="btn primary full" disabled={busy}>
          {busy ? '확인 중…' : '로그인'}
        </button>
      </form>
    </div>
  );
}

// ---------------- 고객사 상세 (구독 · 결제 · 기록) ----------------
function OrgPanel({ org, plans, onClose, onSaved }: { org: Org; plans: Plan[]; onClose: () => void; onSaved: () => void }) {
  const s = org.sub;
  const [f, setF] = useState({
    planId: s?.planId || 'trial',
    seats: s?.seats ?? 10,
    extra10gb: s?.extra10gb ?? 0,
    status: s?.status || '체험',
    endsOn: s?.endsOn || '',
    memo: s?.memo || '',
  });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [feat, setFeat] = useState<string[]>(org.features || FEATURES.map((x) => x[0]));
  const saveFeat = async () => {
    setErr('');
    setOk('');
    try {
      await api(`/api/console/orgs/${org.id}/features`, { method: 'PUT', body: { features: feat } });
      setOk('구독 범위를 저장했어요. 그 회사 직원은 다음에 화면을 열 때부터 고른 기능만 보여요.');
      onSaved();
      load();
    } catch (x) {
      setErr(msg(x));
    }
  };
  const [pays, setPays] = useState<Payment[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const today = new Date().toISOString().slice(0, 10);
  const [pf, setPf] = useState({ paidOn: today, amount: '', periodFrom: '', periodTo: '', method: '계좌이체', memo: '' });
  const plan = plans.find((p) => p.id === f.planId);
  const load = useCallback(() => {
    api<Payment[]>(`/api/console/orgs/${org.id}/payments`).then(setPays, () => {});
    api<Audit[]>(`/api/console/orgs/${org.id}/audit`).then(setAudit, () => {});
  }, [org.id]);
  useEffect(load, [load]);
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setOk('');
    try {
      await api(`/api/console/orgs/${org.id}/subscription`, { method: 'PUT', body: { ...f, seats: +f.seats, extra10gb: +f.extra10gb, endsOn: f.endsOn || null } });
      setOk('구독을 저장했어요.');
      onSaved();
      load();
    } catch (x) {
      setErr(msg(x));
    }
  };
  const addPay = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setOk('');
    try {
      await api(`/api/console/orgs/${org.id}/payments`, {
        body: { ...pf, amount: +String(pf.amount).replace(/,/g, ''), periodFrom: pf.periodFrom || null, periodTo: pf.periodTo || null },
      });
      setOk(pf.periodTo ? `결제를 적고 이용 기간을 ${pf.periodTo}까지로 늘렸어요.` : '결제를 적었어요.');
      setPf({ ...pf, amount: '', memo: '' });
      onSaved();
      load();
    } catch (x) {
      setErr(msg(x));
    }
  };
  // 결제 기간: 다음 달 같은 날 - 1 일까지 자동 제안
  const fillMonth = (months: number) => {
    const from = s?.endsOn && s.endsOn >= today ? new Date(new Date(s.endsOn).getTime() + 86400000) : new Date(today);
    const to = new Date(from);
    to.setMonth(to.getMonth() + months);
    to.setDate(to.getDate() - 1);
    setPf({ ...pf, periodFrom: from.toISOString().slice(0, 10), periodTo: to.toISOString().slice(0, 10), amount: String(monthlyOf(plan, +f.seats, +f.extra10gb) * months) });
  };

  return (
    <div className="opanel-bg" onClick={onClose}>
      <aside className="opanel" onClick={(e) => e.stopPropagation()} aria-label={`${org.name} 관리`}>
        <div className="row between">
          <div>
            <h2 style={{ margin: 0 }}>{org.name}</h2>
            <p className="small muted" style={{ margin: '2px 0 0' }}>
              회사 주소 /{org.code} · {org.type || '-'} · 가입 {day(org.createdAt)}
            </p>
          </div>
          <button className="btn sm" onClick={onClose}>
            닫기
          </button>
        </div>
        <div className="stats" style={{ marginTop: 12 }}>
          <div>
            <span>계정</span>
            <strong className="num">
              {org.usage.users} / {s?.seats ?? '-'}명
            </strong>
          </div>
          <div>
            <span>저장 공간</span>
            <strong className="num">{bytes(org.usage.storage)}</strong>
            <span className="small muted">/ {bytes(s?.storageLimit || 0)}</span>
          </div>
          <div>
            <span>관리자</span>
            <strong style={{ fontSize: 15 }}>{org.adminName || '-'}</strong>
            <span className="small muted">{org.adminEmail || ''}</span>
          </div>
        </div>
        {err ? <div className="notice warn">{err}</div> : null}
        {ok ? <div className="notice">{ok}</div> : null}

        <section className="card">
          <h3 className="h3">구독 범위</h3>
          <p className="small muted" style={{ margin: '0 0 8px' }}>
            고른 기능만 그 회사 메뉴에 보여요. 업무지원(전자결재·업무보고·회사일정)과 기관설정은 언제나 들어가요.
          </p>
          <div className="featpick">
            {FEATURES.map(([k, n, d]) => (
              <label key={k} className={'featopt' + (feat.includes(k) ? ' on' : '')}>
                <input type="checkbox" checked={feat.includes(k)} onChange={() => setFeat(feat.includes(k) ? feat.filter((x) => x !== k) : [...feat, k])} />
                <span>
                  <b>{n}</b>
                  <span className="small muted">{d}</span>
                </span>
              </label>
            ))}
          </div>
          <button type="button" className="btn primary" style={{ marginTop: 10 }} onClick={saveFeat} disabled={!s}>
            구독 범위 저장
          </button>
          {!s ? <span className="small muted"> 구독을 먼저 저장해 주세요.</span> : null}
        </section>

        <form className="card" onSubmit={save}>
          <h3 className="h3">구독</h3>
          <div className="grid2">
            <Field label="요금제">
              <select value={f.planId} onChange={(e) => set('planId', e.target.value)}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.active && p.id !== s?.planId}>
                    {p.name} · 1명 {won(p.pricePerUser)}
                    {p.active ? '' : ' (판매 중지)'}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="상태" hint="중지·해지·체험 끝이면 그 회사는 로그인할 수 없어요">
              <select value={f.status} onChange={(e) => set('status', e.target.value)}>
                {STATUSES.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="계약 인원 (명)" hint={plan ? `최소 ${plan.minUsers}명` : ''}>
              <input type="number" min={1} value={f.seats} onChange={(e) => set('seats', e.target.value)} />
            </Field>
            <Field label="추가 용량 (10GB 단위)" hint={plan ? `10GB당 ${won(plan.extra10gbPrice)}` : ''}>
              <input type="number" min={0} value={f.extra10gb} onChange={(e) => set('extra10gb', e.target.value)} />
            </Field>
            <Field label={f.status === '체험' ? '체험 끝나는 날' : '이용 기간 끝'}>
              <input type="date" value={f.endsOn} onChange={(e) => set('endsOn', e.target.value)} />
            </Field>
            <Field label="메모 (운영자만 봐요)">
              <input type="text" value={f.memo} onChange={(e) => set('memo', e.target.value)} placeholder="예: 세금계산서 매월 5일 발행" />
            </Field>
          </div>
          <p className="small" style={{ margin: '10px 0' }}>
            월 요금 <b>{won(monthlyOf(plan, +f.seats, +f.extra10gb))}</b> · 저장 공간 <b>{bytes(limitOf(plan, +f.seats, +f.extra10gb))}</b>
            <span className="muted"> (부가세 별도)</span>
          </p>
          <button className="btn primary">구독 저장</button>
        </form>

        <AdminPwCard key={'pw' + org.id} orgId={org.id} adminLogin={org.adminLogin} />

        <MailDomainCard orgId={org.id} hasMail={(org.features || []).includes('mail')} />

        <section className="card">
          <h3 className="h3">결제 기록</h3>
          <form onSubmit={addPay}>
            <div className="grid2">
              <Field label="결제일">
                <input type="date" value={pf.paidOn} onChange={(e) => setPf({ ...pf, paidOn: e.target.value })} />
              </Field>
              <Field label="금액 (원)">
                <input type="text" inputMode="numeric" value={pf.amount} onChange={(e) => setPf({ ...pf, amount: e.target.value })} placeholder="0" />
              </Field>
              <Field label="이용 기간 시작">
                <input type="date" value={pf.periodFrom} onChange={(e) => setPf({ ...pf, periodFrom: e.target.value })} />
              </Field>
              <Field label="이용 기간 끝" hint="넣으면 구독을 '사용 중'으로 바꾸고 끝나는 날을 맞춰요">
                <input type="date" value={pf.periodTo} onChange={(e) => setPf({ ...pf, periodTo: e.target.value })} />
              </Field>
              <Field label="방법">
                <select value={pf.method} onChange={(e) => setPf({ ...pf, method: e.target.value })}>
                  {['계좌이체', '카드', '세금계산서', '기타'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="메모">
                <input type="text" value={pf.memo} onChange={(e) => setPf({ ...pf, memo: e.target.value })} />
              </Field>
            </div>
            <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => fillMonth(1)}>
                1개월 채우기
              </button>
              <button type="button" className="btn sm" onClick={() => fillMonth(12)}>
                12개월 채우기
              </button>
              <button className="btn primary sm">결제 적기</button>
            </div>
          </form>
          <div className="tw" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>결제일</th>
                  <th className="r">금액</th>
                  <th>이용 기간</th>
                  <th>방법</th>
                  <th>메모</th>
                  <th>적은 사람</th>
                </tr>
              </thead>
              <tbody>
                {pays.length ? (
                  pays.map((p) => (
                    <tr key={p.id}>
                      <td className="num">{p.paidOn}</td>
                      <td className="r num">{won(p.amount)}</td>
                      <td className="num small">{p.periodFrom || p.periodTo ? `${p.periodFrom || ''} ~ ${p.periodTo || ''}` : '-'}</td>
                      <td>{p.method || '-'}</td>
                      <td className="small">{p.memo || ''}</td>
                      <td className="small muted">{p.createdBy}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="muted">
                      결제 기록이 없어요.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h3 className="h3">최근 기록</h3>
          {audit.length ? (
            <ul className="oplog">
              {audit.map((a, i) => (
                <li key={i}>
                  <span className="num small muted">{a.at?.slice(0, 16).replace('T', ' ')}</span> {ACTION[a.action] || a.action}
                  <span className="small muted"> · {a.by?.startsWith('op:') ? a.by.slice(3) : a.by}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">기록이 없어요.</p>
          )}
        </section>

        <DeleteOrgCard orgId={org.id} name={org.name} statusKey={s?.effective || ''} onDeleted={() => { onSaved(); onClose(); }} />
      </aside>
    </div>
  );
}

// ---------------- 요금제 ----------------
function Plans({ plans, onSaved }: { plans: Plan[]; onSaved: () => void }) {
  const blank: Plan = { id: '', name: '', pricePerUser: 0, storagePerUserMb: 5120, extra10gbPrice: 10000, minUsers: 1, active: true, sort: plans.length, memo: '' };
  const [rows, setRows] = useState<Plan[]>(plans);
  const [add, setAdd] = useState<Plan | null>(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => setRows(plans), [plans]);
  const upd = (i: number, k: keyof Plan, v: unknown) => setRows((r) => r.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const save = async (p: Plan, create = false) => {
    setErr('');
    setOk('');
    try {
      const body = { ...p, pricePerUser: +p.pricePerUser, storagePerUserMb: +p.storagePerUserMb, extra10gbPrice: +p.extra10gbPrice, minUsers: +p.minUsers, sort: +p.sort };
      if (create) await api('/api/console/plans', { body });
      else await api(`/api/console/plans/${p.id}`, { method: 'PUT', body });
      setOk(`${p.name} 요금제를 저장했어요.`);
      setAdd(null);
      onSaved();
    } catch (x) {
      setErr(msg(x));
    }
  };
  const cells = (p: Plan, on: (k: keyof Plan, v: unknown) => void, idEditable = false) => (
    <>
      <td>{idEditable ? <input type="text" value={p.id} onChange={(e) => on('id', e.target.value)} placeholder="basic" style={{ width: 90 }} /> : <code>{p.id}</code>}</td>
      <td>
        <input type="text" value={p.name} onChange={(e) => on('name', e.target.value)} style={{ width: 110 }} />
      </td>
      <td className="r">
        <input type="number" value={p.pricePerUser} onChange={(e) => on('pricePerUser', e.target.value)} style={{ width: 90, textAlign: 'right' }} />
      </td>
      <td className="r">
        <input type="number" value={Math.round(p.storagePerUserMb / 1024)} onChange={(e) => on('storagePerUserMb', Math.max(1, Math.round(+e.target.value * 1024)))} style={{ width: 70, textAlign: 'right' }} />
      </td>
      <td className="r">
        <input type="number" value={p.extra10gbPrice} onChange={(e) => on('extra10gbPrice', e.target.value)} style={{ width: 90, textAlign: 'right' }} />
      </td>
      <td className="r">
        <input type="number" value={p.minUsers} onChange={(e) => on('minUsers', e.target.value)} style={{ width: 60, textAlign: 'right' }} />
      </td>
      <td>
        <label className="check">
          <input type="checkbox" checked={p.active} onChange={(e) => on('active', e.target.checked)} />
          <span>판매</span>
        </label>
      </td>
      <td>
        <input type="text" value={p.memo || ''} onChange={(e) => on('memo', e.target.value)} style={{ width: 180 }} />
      </td>
    </>
  );
  return (
    <section className="card">
      <div className="row between" style={{ marginBottom: 8 }}>
        <div>
          <h3 className="h3" style={{ margin: 0 }}>
            요금제
          </h3>
          <p className="small muted" style={{ margin: '2px 0 0' }}>
            월 요금 = 계약 인원 × 1명당 요금 + 추가 용량. 저장 공간 = 계약 인원 × 1명당 용량 + 추가 용량. 요금을 바꾸면 그 요금제를 쓰는 모든 고객사의 다음 계산부터 반영돼요.
          </p>
        </div>
        {add ? null : (
          <button className="btn sm primary" onClick={() => setAdd({ ...blank })}>
            + 요금제
          </button>
        )}
      </div>
      {err ? <div className="notice warn">{err}</div> : null}
      {ok ? <div className="notice">{ok}</div> : null}
      <div className="tw">
        <table style={{ whiteSpace: 'nowrap' }}>
          <thead>
            <tr>
              <th>아이디</th>
              <th>이름</th>
              <th className="r">1명당 월 (원)</th>
              <th className="r">1명당 용량 (GB)</th>
              <th className="r">추가 10GB (원)</th>
              <th className="r">최소 인원</th>
              <th>판매</th>
              <th>메모</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={p.id}>
                {cells(p, (k, v) => upd(i, k, v))}
                <td>
                  <button className="btn sm" onClick={() => save(rows[i])}>
                    저장
                  </button>
                </td>
              </tr>
            ))}
            {add ? (
              <tr>
                {cells(add, (k, v) => setAdd({ ...add, [k]: v }), true)}
                <td style={{ display: 'flex', gap: 4 }}>
                  <button className="btn sm primary" onClick={() => save(add, true)}>
                    추가
                  </button>
                  <button className="btn sm" onClick={() => setAdd(null)}>
                    취소
                  </button>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------- 고객사 목록 ----------------
function Orgs({ data, onOpen }: { data: Overview; onOpen: (o: Org) => void }) {
  const [q, setQ] = useState('');
  const [st, setSt] = useState('all');
  const list = useMemo(
    () =>
      data.orgs.filter((o) => {
        const e = o.sub?.effective || '';
        const okSt = st === 'all' || (st === 'blocked' ? !!o.sub?.blocked : e === st);
        const t = `${o.name} ${o.code} ${o.adminName || ''} ${o.adminEmail || ''}`.toLowerCase();
        return okSt && (!q || t.includes(q.toLowerCase()));
      }),
    [data, q, st],
  );
  const T = data.totals;
  return (
    <>
      <div className="stats">
        <div>
          <span>고객사</span>
          <strong className="num">{T.orgs}곳</strong>
          <span className="small muted">
            사용 중 {T.active} · 체험 {T.trial} · 막힘 {T.blocked}
          </span>
        </div>
        <div>
          <span>월 예상 매출 (사용 중)</span>
          <strong className="num">{won(T.monthly)}</strong>
          <span className="small muted">부가세 별도</span>
        </div>
        <div>
          <span>전체 계정</span>
          <strong className="num">{T.users.toLocaleString()}명</strong>
        </div>
        <div>
          <span>전체 저장 공간</span>
          <strong className="num">{bytes(T.storage)}</strong>
        </div>
      </div>
      <section className="card">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <input type="text" id="op-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="회사 이름 · 아이디 · 관리자 검색" style={{ flex: '1 1 220px', minWidth: 0 }} />
          <div className="seg" role="group" aria-label="상태">
            {[
              ['all', '전체'],
              ['사용 중', '사용 중'],
              ['체험', '체험'],
              ['결제 지남', '결제 지남'],
              ['blocked', '막힘'],
            ].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={st === k} onClick={() => setSt(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>고객사</th>
                <th>관리자</th>
                <th>요금제 · 상태</th>
                <th>계정</th>
                <th>저장 공간</th>
                <th className="r">월 요금</th>
                <th>기간 끝</th>
                <th>마지막 로그인</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const s = o.sub;
                const up = pctOf(o.usage.users, s?.seats || 0);
                const sp = pctOf(o.usage.storage, s?.storageLimit || 0);
                return (
                  <tr key={o.id} className="click" onClick={() => onOpen(o)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(o)}>
                    <td>
                      <b>{o.name}</b>
                      <br />
                      <span className="small muted">/{o.code}</span>
                    </td>
                    <td className="small">
                      {o.adminName || '-'}
                      <br />
                      <span className="muted">{o.adminEmail || ''}</span>
                    </td>
                    <td>
                      {s ? (
                        <>
                          {s.planName} <span className={`chip ${statusChip(s.effective)}`}>{s.effective}</span>
                          <div className="featchips">
                            {FEATURES.filter(([k]) => (o.features || []).includes(k)).map(([k, n]) => (
                              <span key={k} className="fchip">{n}</span>
                            ))}
                            {(o.features || []).length === 0 ? <span className="fchip off">업무지원만</span> : null}
                          </div>
                        </>
                      ) : (
                        <span className="chip bad">구독 없음</span>
                      )}
                    </td>
                    <td style={{ minWidth: 110 }}>
                      <span className="num small">
                        {o.usage.users} / {s?.seats ?? '-'}
                      </span>
                      <div className="meter" style={{ marginTop: 3 }}>
                        <i style={{ width: `${up}%`, ...(up >= 100 ? { background: 'var(--bad)' } : {}) }} />
                      </div>
                    </td>
                    <td style={{ minWidth: 130 }}>
                      <span className="num small">
                        {bytes(o.usage.storage)} / {bytes(s?.storageLimit || 0)}
                      </span>
                      <div className="meter" style={{ marginTop: 3 }}>
                        <i style={{ width: `${sp}%`, ...(sp >= 90 ? { background: 'var(--bad)' } : {}) }} />
                      </div>
                    </td>
                    <td className="r num">{s ? won(s.monthly) : '-'}</td>
                    <td className="num small">
                      {s?.endsOn || '-'}
                      <br />
                      <span className="muted">{dday(s?.endsOn)}</span>
                    </td>
                    <td className="num small">{o.lastLogin ? o.lastLogin.slice(0, 16).replace('T', ' ') : '-'}</td>
                  </tr>
                );
              })}
              {list.length ? null : (
                <tr>
                  <td colSpan={8} className="muted">
                    맞는 고객사가 없어요.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// ---------------- 비밀번호 변경 ----------------
function PwChange({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ current: '', next: '', next2: '' });
  const [err, setErr] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.next !== f.next2) return setErr('새 비밀번호가 서로 달라요.');
    try {
      await api('/api/console/password', { body: { current: f.current, next: f.next } });
      onClose();
    } catch (x) {
      setErr(msg(x));
    }
  };
  return (
    <div className="opanel-bg" onClick={onClose}>
      <form className="opanel" style={{ maxWidth: 420 }} onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>비밀번호 변경</h2>
        <Field label="지금 비밀번호">
          <input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
        </Field>
        <Field label="새 비밀번호" hint="영문과 숫자를 섞어 8자 이상">
          <input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
        </Field>
        <Field label="새 비밀번호 확인">
          <input type="password" value={f.next2} onChange={(e) => setF({ ...f, next2: e.target.value })} />
        </Field>
        {err ? <p className="err">{err}</p> : null}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button className="btn primary">바꾸기</button>
        </div>
      </form>
    </div>
  );
}

// ---------------- 콘솔 ----------------
export default function ConsoleApp() {
  const [state, setState] = useState<'loading' | 'noserver' | 'login' | 'in'>('loading');
  const [name, setName] = useState('');
  const [tab, setTab] = useState<'orgs' | 'inq' | 'plans'>('orgs');
  const [opening, setOpening] = useState<{ from: Inquiry | null } | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [pw, setPw] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    api<Overview>('/api/console/overview').then(
      (d) => {
        setData(d);
        setErr('');
      },
      (e: ApiError) => {
        if (e.status === 401 || e.status === 403) setState('login');
        else setErr(e.message);
      },
    );
  }, []);

  useEffect(() => {
    document.title = '운영자 콘솔 · Carnot office';
    (async () => {
      // 서버가 없으면(시연 페이지) 콘솔을 쓸 수 없어요
      if (!(await probe())) return setState('noserver');
      try {
        const me = await api('/api/console/auth/me');
        if (me?.name) {
          setName(me.name);
          setState('in');
        } else setState('login');
      } catch {
        setState('login');
      }
    })();
  }, []);
  useEffect(() => {
    if (state === 'in') load();
  }, [state, load]);

  if (state === 'loading') return <p style={{ padding: 24 }}>불러오는 중…</p>;
  if (state === 'noserver')
    return (
      <div className="signup">
        <div className="signbox auth">
          <h1>운영자 콘솔</h1>
          <p className="muted">운영자 콘솔은 서버에 올린 주소(예: carnot-office.onrender.com/console)에서만 쓸 수 있어요.</p>
        </div>
      </div>
    );
  if (state === 'login')
    return (
      <Login
        onIn={(n) => {
          setName(n);
          setState('in');
        }}
      />
    );

  const org = data?.orgs.find((o) => o.id === open) || null;
  return (
    <div className="console">
      <header className="ophead">
        <div className="row" style={{ gap: 10 }}>
          <img src={BRAND} alt="Carnot office" style={{ height: 26 }} />
          <b>운영자 콘솔</b>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span className="small">{name}</span>
          <button className="btn sm" onClick={() => setPw(true)}>
            비밀번호
          </button>
          <button
            className="btn sm"
            onClick={async () => {
              await api('/api/console/auth/logout', { method: 'POST' }).catch(() => {});
              setState('login');
            }}
          >
            로그아웃
          </button>
        </div>
      </header>
      <main className="opbody">
        {/* 첨부 암호화 열쇠가 없으면 운영자에게 알려요 (서버 환경 변수 DATA_KEY) */}
        {data && data.dataEncryption === false && (
          <p className="notice bad" style={{ marginBottom: 12 }}>
            첨부 파일이 암호화되지 않은 채 저장되고 있어요. Render 환경 변수에 <b>DATA_KEY</b>(32자 이상)를 넣어 주세요. 넣고 나면 기존 파일도 자동으로 암호화돼요.
          </p>
        )}
        <div className="row between" style={{ marginBottom: 14 }}>
        <div className="seg" role="tablist">
          <button aria-pressed={tab === 'orgs'} onClick={() => setTab('orgs')}>
            고객사
          </button>
          <button aria-pressed={tab === 'inq'} onClick={() => setTab('inq')}>
            도입문의 {data?.newInquiries ? <span className="badge-new">{data.newInquiries}</span> : null}
          </button>
          <button aria-pressed={tab === 'plans'} onClick={() => setTab('plans')}>
            요금제
          </button>
        </div>
          <button className="btn primary sm" onClick={() => setOpening({ from: null })}>
            + 고객사 열기
          </button>
        </div>
        {err ? <div className="notice warn">{err}</div> : null}
        {!data ? (
          <p className="muted">불러오는 중…</p>
        ) : tab === 'orgs' ? (
          <Orgs data={data} onOpen={(o) => setOpen(o.id)} />
        ) : tab === 'inq' ? (
          <Inquiries key={opening ? 'o' : 'c'} onOpenOrg={(q) => setOpening({ from: q })} onChanged={load} />
        ) : (
          <Plans plans={data.plans} onSaved={load} />
        )}
      </main>
      {org && data ? <OrgPanel key={org.id} org={org} plans={data.plans} onClose={() => setOpen(null)} onSaved={load} /> : null}
      {pw ? <PwChange onClose={() => setPw(false)} /> : null}
      {opening && data ? <OpenOrg plans={data.plans} from={opening.from} onClose={() => setOpening(null)} onDone={load} /> : null}
    </div>
  );
}
