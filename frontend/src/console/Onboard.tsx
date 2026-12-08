// 운영자 콘솔: 도입문의 목록, 고객사 열기, 메일 도메인 연결
import { useEffect, useState, type FormEvent } from 'react';
import { api, type ApiError } from '../platform/api';
import { FEATURES, won, type Plan } from '../billing/format';

const msg = (e: unknown) => (e as ApiError)?.message || '잠시 뒤 다시 해 주세요.';
const FNAME: Record<string, string> = Object.fromEntries(FEATURES.map(([k, n]) => [k, n]));

export type Inquiry = {
  id: number; orgName: string; orgType?: string; contactName: string; phone?: string; email: string; usersEst?: number; features?: string;
  message?: string; status: string; opMemo?: string; orgId?: string; createdAt: string; bizNumber?: string; bizFileName?: string;
};
const when = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const bizFmt = (d: string) => (d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : d);
const ISTATUS = ['새 문의', '연락함', '개설함', '보류'];
const ichip = (s: string) => (s === '새 문의' ? 'warn' : s === '개설함' ? 'good' : s === '보류' ? '' : 'info');

async function copy(v: string) {
  try {
    await navigator.clipboard.writeText(v);
  } catch {
    /* 직접 선택해 복사 */
  }
}

export function Inquiries({ onOpenOrg, onChanged }: { onOpenOrg: (q: Inquiry) => void; onChanged: () => void }) {
  const [list, setList] = useState<Inquiry[] | null>(null);
  const [st, setSt] = useState('all');
  const [sel, setSel] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const load = () => api<Inquiry[]>('/api/console/inquiries').then(setList, (e) => setErr(msg(e)));
  useEffect(() => {
    load();
  }, []);
  const upd = async (id: number, body: { status?: string; memo?: string }) => {
    try {
      await api(`/api/console/inquiries/${id}`, { method: 'PUT', body });
      await load();
      onChanged();
    } catch (e) {
      setErr(msg(e));
    }
  };
  if (!list) return <p className="muted">{err || '불러오는 중…'}</p>;
  const shown = list.filter((q) => st === 'all' || q.status === st);
  return (
    <>
      <div className="row between" style={{ marginBottom: 10 }}>
        <div className="seg" role="tablist">
          {['all', ...ISTATUS].map((x) => (
            <button key={x} aria-pressed={st === x} onClick={() => setSt(x)}>
              {x === 'all' ? '전체' : x} <span className="muted small">{x === 'all' ? list.length : list.filter((q) => q.status === x).length}</span>
            </button>
          ))}
        </div>
        <span className="small muted">첫 화면의 ‘도입문의’로 들어온 문의예요.</span>
      </div>
      {err ? <div className="notice warn">{err}</div> : null}
      <div className="tablewrap card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>받은 날</th><th>기관</th><th>담당자</th><th>인원</th><th>관심 기능</th><th>상태</th><th></th></tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={7} className="muted">문의가 없어요.</td></tr>
            ) : null}
            {shown.map((q) => (
              <>
                <tr key={q.id} className="click" onClick={() => setSel(sel === q.id ? null : q.id)}>
                  <td className="num small">{when(q.createdAt)}</td>
                  <td><b>{q.orgName}</b><br /><span className="small muted">{q.orgType || '-'}{q.bizNumber ? ` · ${bizFmt(q.bizNumber)}` : ''}</span></td>
                  <td>{q.contactName}<br /><span className="small muted">{q.email} · {q.phone || '-'}</span></td>
                  <td className="num">{q.usersEst ? `${q.usersEst}명` : '-'}</td>
                  <td>
                    <div className="featchips">
                      {(q.features || '').split(',').filter(Boolean).map((f) => <span key={f} className="fchip">{FNAME[f] || f}</span>)}
                    </div>
                  </td>
                  <td><span className={`chip ${ichip(q.status)}`}>{q.status}</span></td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {q.status !== '개설함' ? <button className="btn sm primary" onClick={() => onOpenOrg(q)}>회사 열기</button> : <span className="small muted">열었어요</span>}
                  </td>
                </tr>
                {sel === q.id ? (
                  <tr key={q.id + 'd'} className="inqdetail">
                    <td colSpan={7}>
                      <div className="grid2">
                        <div>
                          {q.bizFileName ? (
                            <p className="small" style={{ margin: '0 0 10px' }}>
                              <b>사업자등록증</b>{' '}
                              <a href={`/api/console/inquiries/${q.id}/biz-file`} target="_blank" rel="noopener noreferrer">{q.bizFileName} 열기</a>
                            </p>
                          ) : null}
                          <b className="small">문의 내용</b>
                          <p className="mtext small" style={{ marginTop: 4 }}>{q.message || '(내용 없음)'}</p>
                        </div>
                        <div>
                          <label className="small"><b>상태</b>{' '}
                            <select value={q.status} onChange={(e) => upd(q.id, { status: e.target.value })}>
                              {ISTATUS.map((x) => <option key={x}>{x}</option>)}
                            </select>
                          </label>
                          <MemoBox q={q} onSave={(memo) => upd(q.id, { memo })} />
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function MemoBox({ q, onSave }: { q: Inquiry; onSave: (m: string) => void }) {
  const [m, setM] = useState(q.opMemo || '');
  return (
    <div style={{ marginTop: 8 }}>
      <b className="small">운영자 메모</b>
      <textarea value={m} onChange={(e) => setM(e.target.value)} rows={3} style={{ width: '100%', marginTop: 4 }} placeholder="예: 12/8 전화 상담, 견적 보냄" />
      <button className="btn sm" onClick={() => onSave(m)}>메모 저장</button>
    </div>
  );
}

type Opened = { orgId: string; code: string; adminLogin: string; tempPassword?: string; mailed: boolean };

export function OpenOrg({ plans, from, onClose, onDone }: { plans: Plan[]; from?: Inquiry | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    name: from?.orgName || '', code: '', type: ['대학', '기업', '연구소', '기타'].includes(from?.orgType || '') ? from!.orgType! : from?.orgType?.includes('대학') ? '대학' : '기업',
    number: from?.bizNumber || '', adminName: from?.contactName || '', adminLogin: 'admin', adminEmail: from?.email || '', adminPhone: from?.phone || '',
    planId: 'trial', seats: String(Math.max(10, from?.usersEst || 10)), features: from?.features ? from.features.split(',').filter(Boolean) : FEATURES.map((x) => x[0]),
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Opened | null>(null);
  const [pwMode, setPwMode] = useState<'temp' | 'set'>('temp');
  const [pw, setPw] = useState('');
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (pwMode === 'set' && pw.length < 6) {
        setErr('비밀번호는 6자 이상으로 정해 주세요.');
        setBusy(false);
        return;
      }
      const r = await api<Opened>('/api/console/orgs', { body: { ...f, seats: +f.seats, number: f.number || null, inquiryId: from?.id ?? null, password: pwMode === 'set' ? pw : null } });
      setDone(r);
      onDone();
    } catch (x) {
      setErr(msg(x));
    }
    setBusy(false);
  };
  const base = location.origin;
  return (
    <div className="opanel-bg" onClick={onClose}>
      <form className="opanel" onSubmit={submit} onClick={(e) => e.stopPropagation()} aria-label="고객사 열기">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{done ? '회사를 열었어요' : '고객사 열기'}</h2>
          <button type="button" className="btn sm" onClick={onClose}>닫기</button>
        </div>
        {done ? (
          <div className="card" style={{ marginTop: 14 }}>
            <p>아래 정보를 고객 담당자에게 전해 주세요.{done.tempPassword ? <b> 임시 비밀번호는 지금만 보여요.</b> : null}</p>
            <dl className="mhead" style={{ gridTemplateColumns: '110px 1fr' }}>
              <dt>회사 주소</dt><dd><code>{base}/{done.code}</code></dd>
              <dt>관리자 아이디</dt><dd><code>{done.adminLogin}</code></dd>
              <dt>{done.tempPassword ? '임시 비밀번호' : '비밀번호'}</dt><dd>{done.tempPassword ? <code>{done.tempPassword}</code> : '직접 정한 비밀번호 (바로 로그인돼요)'}</dd>
            </dl>
            {done.tempPassword ? (
              <>
                <button type="button" className="btn" onClick={() => copy(`Carnot office 개설 안내\n회사 주소: ${base}/${done.code}\n아이디: ${done.adminLogin}\n임시 비밀번호: ${done.tempPassword}\n처음 로그인하면 새 비밀번호를 정해요 (14일 안에).`)}>
                  안내문 복사
                </button>
                <p className="small muted" style={{ marginTop: 10 }}>
                  {done.mailed ? '관리자 이메일로도 같은 안내를 보냈어요. ' : ''}관리자가 처음 로그인하면 새 비밀번호를 정해요 (14일 안에).
                </p>
              </>
            ) : null}
          </div>
        ) : (
          <>
            {from ? <div className="notice" style={{ marginTop: 12 }}>‘{from.orgName}’ 도입문의로 열어요. 열면 문의가 ‘개설함’으로 바뀌어요.</div> : null}
            <section className="card" style={{ marginTop: 12 }}>
              <h3 className="h3">회사</h3>
              <div className="grid2">
                <label className="fld"><span>회사 이름</span><input type="text" value={f.name} onChange={(e) => set('name', e.target.value)} required /></label>
                <label className="fld"><span>회사 아이디 (주소)</span><input type="text" value={f.code} onChange={(e) => set('code', e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} placeholder="예: hanbit" required />
                  <span className="small muted">{base}/{f.code || '회사아이디'}</span></label>
                <label className="fld"><span>종류</span><select value={f.type} onChange={(e) => set('type', e.target.value)}>{['대학', '기업', '연구소', '기타'].map((x) => <option key={x}>{x}</option>)}</select></label>
                <label className="fld"><span>사업자등록번호 (선택)</span><input type="text" value={f.number} onChange={(e) => set('number', e.target.value)} placeholder="숫자 10자리" /></label>
              </div>
            </section>
            <section className="card">
              <h3 className="h3">기관 관리자</h3>
              <div className="grid2">
                <label className="fld"><span>이름</span><input type="text" value={f.adminName} onChange={(e) => set('adminName', e.target.value)} required /></label>
                <label className="fld"><span>아이디</span><input type="text" value={f.adminLogin} onChange={(e) => set('adminLogin', e.target.value.toLowerCase())} required /></label>
                <label className="fld"><span>이메일 (안내 메일을 보내요)</span><input type="email" value={f.adminEmail} onChange={(e) => set('adminEmail', e.target.value)} /></label>
                <label className="fld"><span>연락처</span><input type="text" value={f.adminPhone} onChange={(e) => set('adminPhone', e.target.value)} /></label>
              </div>
              <div className="fld" style={{ marginTop: 10 }}>
                <span>처음 비밀번호</span>
                <label className="check"><input type="radio" name="pwmode" checked={pwMode === 'temp'} onChange={() => setPwMode('temp')} /><span className="small">임시 비밀번호 만들기 (추천: 처음 로그인할 때 관리자가 새로 정해요)</span></label>
                <label className="check"><input type="radio" name="pwmode" checked={pwMode === 'set'} onChange={() => setPwMode('set')} /><span className="small">비밀번호 직접 정하기 (바로 로그인돼요)</span></label>
                {pwMode === 'set' ? <input type="text" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="6자 이상" aria-label="관리자 비밀번호" style={{ maxWidth: 240 }} autoComplete="off" /> : null}
              </div>
            </section>
            <section className="card">
              <h3 className="h3">구독</h3>
              <div className="grid2">
                <label className="fld"><span>요금제</span>
                  <select value={f.planId} onChange={(e) => set('planId', e.target.value)}>
                    {plans.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name} · 1명 {won(p.pricePerUser)}</option>)}
                  </select>
                  <span className="small muted">{f.planId === 'trial' ? '30일 체험으로 열어요' : '1년 사용 중으로 열어요 (나중에 바꿀 수 있어요)'}</span>
                </label>
                <label className="fld"><span>계약 인원 (명)</span><input type="number" min={1} value={f.seats} onChange={(e) => set('seats', e.target.value)} /></label>
              </div>
              <div className="featpick" style={{ marginTop: 10 }}>
                {FEATURES.map(([k, n, d]) => (
                  <label key={k} className={'featopt' + (f.features.includes(k) ? ' on' : '')}>
                    <input type="checkbox" checked={f.features.includes(k)} onChange={() => set('features', f.features.includes(k) ? f.features.filter((x) => x !== k) : [...f.features, k])} />
                    <span><b>{n}</b><span className="small muted">{d}</span></span>
                  </label>
                ))}
              </div>
            </section>
            {err ? <div className="notice warn">{err}</div> : null}
            <button className="btn primary" disabled={busy}>{busy ? '여는 중…' : '회사 열기'}</button>
          </>
        )}
      </form>
    </div>
  );
}

type DnsRecord = { name: string; type: string; value: string };
type MailDomain = { enabled: boolean; host?: string; domain?: string | null; records?: DnsRecord[] };

export function MailDomainCard({ orgId, hasMail }: { orgId: string; hasMail: boolean }) {
  const [d, setD] = useState<MailDomain | null>(null);
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<MailDomain>(`/api/console/orgs/${orgId}/mail-domain`).then(setD, (e) => setErr(msg(e)));
  }, [orgId]);
  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      setD(await api<MailDomain>(`/api/console/orgs/${orgId}/mail-domain`, { method: 'PUT', body: { domain: v } }));
    } catch (e) {
      setErr(msg(e));
    }
    setBusy(false);
  };
  const rank = (r: DnsRecord) => (r.type === 'MX' ? 0 : /spf1/.test(r.value) ? 1 : /DKIM1/.test(r.value) ? 2 : /DMARC1/.test(r.value) ? 3 : 4);
  const recs = [...(d?.records || [])].sort((a, b) => rank(a) - rank(b)).filter((r) => rank(r) < 4);
  return (
    <section className="card">
      <h3 className="h3">메일 도메인</h3>
      {!hasMail ? (
        <p className="small muted">이 회사는 메일 기능을 구독하지 않았어요. 구독 범위에서 메일을 켜면 연결할 수 있어요.</p>
      ) : !d ? (
        <p className="small muted">{err || '불러오는 중…'}</p>
      ) : !d.enabled ? (
        <p className="small muted">메일 서버가 연결되지 않았어요 (MAILSRV_* 환경 변수).</p>
      ) : !d.domain ? (
        <>
          <p className="small muted" style={{ margin: '0 0 8px' }}>회사가 가진 도메인을 넣으면 직원 모두에게 아이디@도메인 메일함이 생겨요. 등록한 뒤에는 바꿀 수 없어요.</p>
          <div className="row">
            <input type="text" value={v} onChange={(e) => setV(e.target.value)} placeholder="예: hanbit.re.kr" aria-label="메일 도메인" style={{ maxWidth: 280 }} />
            <button type="button" className="btn primary" disabled={busy || !v.trim()} onClick={save}>{busy ? '연결하는 중…' : '도메인 연결'}</button>
          </div>
          {err ? <div className="notice warn" style={{ marginTop: 8 }}>{err}</div> : null}
        </>
      ) : (
        <>
          <p className="small" style={{ margin: '0 0 8px' }}><b>{d.domain}</b> · 메일 서버 {d.host}. 고객의 도메인 업체 DNS에 아래 값을 넣어야 바깥 메일을 주고받아요.</p>
          <div className="tablewrap">
            <table>
              <thead><tr><th>종류</th><th>이름</th><th>값</th><th></th></tr></thead>
              <tbody>
                {recs.map((r, i) => (
                  <tr key={i}>
                    <td><b>{r.type}</b></td>
                    <td className="mono small">{r.name}</td>
                    <td className="mono small dnsval">{r.value}</td>
                    <td><button type="button" className="btn sm" onClick={() => copy(r.value)}>복사</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** 고객사 관리자 비밀번호를 운영자가 다시 정해요 (잠김·임시 비밀번호도 풀려요) */
export function AdminPwCard({ orgId, adminLogin }: { orgId: string; adminLogin?: string }) {
  const [login, setLogin] = useState(adminLogin || '');
  const [pw, setPw] = useState('');
  const [msg2, setMsg2] = useState('');
  const [err, setErr] = useState('');
  const save = async () => {
    setErr('');
    setMsg2('');
    if (pw.length < 6) return setErr('비밀번호는 6자 이상으로 정해 주세요.');
    try {
      const r = await api<{ login: string }>(`/api/console/orgs/${orgId}/admin-password`, { method: 'PUT', body: { login, password: pw } });
      setMsg2(`${r.login} 계정의 비밀번호를 바꿨어요. 바로 로그인할 수 있어요.`);
      setPw('');
    } catch (e) {
      setErr(msg(e));
    }
  };
  return (
    <section className="card">
      <h3 className="h3">관리자 계정</h3>
      <p className="small muted" style={{ margin: '0 0 8px' }}>관리자가 비밀번호를 잊었거나 잠겼을 때 새 비밀번호를 정해요.</p>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <input type="text" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="관리자 아이디" aria-label="관리자 아이디" style={{ maxWidth: 160 }} />
        <input type="text" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="새 비밀번호 (6자 이상)" aria-label="새 비밀번호" style={{ maxWidth: 200 }} autoComplete="off" />
        <button type="button" className="btn primary sm" onClick={save}>비밀번호 정하기</button>
      </div>
      {msg2 ? <div className="notice" style={{ marginTop: 8 }}>{msg2}</div> : null}
      {err ? <div className="notice warn" style={{ marginTop: 8 }}>{err}</div> : null}
    </section>
  );
}

type DelCheck = { code: string; status: string; ok: boolean; reason: string; users: number; records: number };

/** 구독하지 않은 고객사 지우기: 해지·중지·체험 끝일 때만, 회사 아이디를 한 번 더 입력해요 (되돌릴 수 없어요) */
export function DeleteOrgCard({ orgId, name, onDeleted, statusKey }: { orgId: string; name: string; onDeleted: () => void; statusKey: string }) {
  const [c, setC] = useState<DelCheck | null>(null);
  const [open, setOpen] = useState(false);
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<DelCheck>(`/api/console/orgs/${orgId}/delete-check`).then(setC, () => setC(null));
  }, [orgId, statusKey]);
  const go = async () => {
    setErr('');
    setBusy(true);
    try {
      await api(`/api/console/orgs/${orgId}/delete`, { body: { confirm: v.trim() } });
      onDeleted();
    } catch (e) {
      setErr(msg(e));
      setBusy(false);
    }
  };
  return (
    <section className="card dangerzone">
      <h3 className="h3">고객사 삭제</h3>
      <p className="small muted" style={{ margin: '0 0 8px' }}>
        구독하지 않기로 한 회사를 지워요. 직원 계정, 모든 업무 자료, 구독·결제 기록, 메일 도메인과 메일함이 함께 지워지고 <b>되돌릴 수 없어요.</b> 작업 기록만 남아요.
      </p>
      {!c ? (
        <p className="small muted">확인하는 중…</p>
      ) : !c.ok ? (
        <div className="notice">{c.reason}{c.status !== '해지' && c.status !== '중지' && c.status !== '체험 끝' ? ' 위 구독 칸에서 상태를 ‘해지’로 저장한 뒤 지울 수 있어요.' : ''}</div>
      ) : !open ? (
        <button type="button" className="btn danger sm" onClick={() => setOpen(true)}>
          이 회사 지우기
        </button>
      ) : (
        <div>
          <p className="small" style={{ margin: '0 0 6px' }}>
            <b>{name}</b> — 직원 계정 {c.users}개, 업무 자료 {c.records}건이 지워져요. 확인을 위해 회사 아이디 <code>{c.code}</code>를 그대로 입력해 주세요.
          </p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <input type="text" value={v} onChange={(e) => setV(e.target.value)} placeholder={c.code} aria-label="회사 아이디 확인" style={{ maxWidth: 200 }} autoComplete="off" />
            <button type="button" className="btn danger sm" disabled={busy || v.trim() !== c.code} onClick={go}>
              {busy ? '지우는 중…' : '영구 삭제'}
            </button>
            <button type="button" className="btn sm" onClick={() => { setOpen(false); setV(''); }}>취소</button>
          </div>
          {err ? <div className="notice warn" style={{ marginTop: 8 }}>{err}</div> : null}
        </div>
      )}
    </section>
  );
}
