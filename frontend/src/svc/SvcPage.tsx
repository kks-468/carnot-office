// 용역 현황: 용역 목록 → 한 건 열면 개요·일정·보고서·행정서류·청구·입금
import { useState } from 'react';
import { S, useS } from '../core/state';
import { TODAY } from '../core/catalog';
import { person } from '../core/org';
import { save, toast } from '../core/runtime';
import { PageHead, Stats } from '../ui/primitives';
import { canRevenue } from '../core/acl';
import { SVC_DOC_KINDS, SVC_DOC_MUST, SVC_STATUS, delSvc, fileKey, manwon, money, newSvc, saveSvc, svcById, svcs, uid, vatOf, won, type Svc, type SvcDoc, type SvcStatus } from './svcData';
import { attachFile, fileBlob } from '../platform/files';

const stChip = (s: string) => (s === '진행 중' ? 'info' : s === '완료' ? 'good' : s === '중단' ? 'bad' : '');
const dday = (d: string) => {
  if (!d) return '';
  const n = Math.round((new Date(d).getTime() - new Date(TODAY).getTime()) / 864e5);
  return n === 0 ? 'D-day' : n > 0 ? `D-${n}` : `D+${-n}`;
};
const num = (v: string) => Math.max(0, Math.round(+String(v).replace(/[^0-9]/g, '') || 0));
const fmtNum = (n: number) => (n ? n.toLocaleString('ko-KR') : '');

/** 금액 입력칸: 숫자만, 세 자리마다 쉼표 */
function MoneyIn({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return <input type="text" inputMode="numeric" className="num" aria-label={label} value={fmtNum(value)} onChange={(e) => onChange(num(e.target.value))} placeholder="0" />;
}

/** 다음 할 일: 가장 가까운 미완료 일정이나 미제출 보고서 */
function nextTodo(x: Svc): { date: string; text: string } | null {
  const c = [
    ...(x.sched || []).filter((s) => !s.done).map((s) => ({ date: s.date, text: s.title })),
    ...(x.reports || []).filter((r) => !r.submitted).map((r) => ({ date: r.due, text: `${r.title} 마감` })),
  ].filter((t) => t.date);
  c.sort((a, b) => a.date.localeCompare(b.date));
  return c[0] || null;
}

export function SvcPage() {
  useS();
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<Svc | null>(null);
  if (edit) return <SvcForm init={edit} onClose={(id) => { setEdit(null); if (id) setOpen(id); }} />;
  const cur = open && svcById(open);
  if (cur) return <SvcDetail x={cur} onBack={() => setOpen(null)} onEdit={() => setEdit(structuredClone(cur))} />;
  return <SvcList onOpen={setOpen} onNew={() => setEdit(newSvc())} />;
}

function SvcList({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const [st, setSt] = useState<'all' | SvcStatus>('all');
  const [q, setQ] = useState('');
  const all = svcs();
  const list = all
    .filter((x) => st === 'all' || x.status === st)
    .filter((x) => !q.trim() || (x.name + x.client).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  const live = all.filter((x) => x.status === '진행 중');
  const sum = all.reduce(
    (a, x) => {
      const m = money(x);
      if (x.status !== '중단') a.contract += m.contract.supply;
      a.unpaid += m.unpaid;
      a.unbilled += x.status === '중단' ? 0 : m.unbilled;
      return a;
    },
    { contract: 0, unpaid: 0, unbilled: 0 },
  );
  const rev = canRevenue();
  const soon = all
    .flatMap((x) => (x.reports || []).filter((r) => !r.submitted && r.due).map((r) => ({ x, r })))
    .filter(({ r }) => r.due >= TODAY)
    .sort((a, b) => a.r.due.localeCompare(b.r.due))
    .slice(0, 3);
  return (
    <>
      <PageHead title="용역 현황" sub={rev ? '용역마다 발주처·담당자, 일정, 보고서, 청구·입금을 관리해요. 금액은 공급가와 부가세로 나눠 적어요.' : '용역마다 발주처·담당자, 일정, 보고서를 관리해요. 금액은 매출 정보 권한이 있는 사람만 봐요.'}>
        <button className="btn primary" onClick={onNew}>+ 용역 등록</button>
      </PageHead>
      <Stats
        items={rev ? [
          ['진행 중', `${live.length}건`],
          ['계약 공급가 (중단 제외)', manwon(sum.contract)],
          ['미수금 (청구했는데 안 들어온 돈)', <b className={sum.unpaid ? 'bad-t' : ''}>{won(sum.unpaid)}</b>],
          ['아직 청구 안 한 계약금', won(sum.unbilled)],
        ] : [
          ['진행 중', `${live.length}건`],
          ['예정', `${all.filter((x) => x.status === '예정').length}건`],
          ['완료', `${all.filter((x) => x.status === '완료').length}건`],
        ]}
      />
      {soon.length ? (
        <div className="notice" style={{ marginTop: 12 }}>
          <b>다가오는 보고서 마감</b>{' '}
          {soon.map(({ x, r }, i) => (
            <span key={r.id}>
              {i ? ' · ' : ''}
              <button className="linkbtn" onClick={() => onOpen(x.id)}>{x.name} {r.title}</button> <span className="num">{r.due.slice(5).replace('-', '/')} ({dday(r.due)})</span>
            </span>
          ))}
        </div>
      ) : null}
      <div className="row between" style={{ margin: '16px 0 10px' }}>
        <div className="seg" role="tablist">
          {(['all', ...SVC_STATUS] as const).map((s) => (
            <button key={s} aria-pressed={st === s} onClick={() => setSt(s)}>
              {s === 'all' ? '전체' : s} <span className="muted small">{s === 'all' ? all.length : all.filter((x) => x.status === s).length}</span>
            </button>
          ))}
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="용역명·발주처 검색" aria-label="용역 검색" style={{ maxWidth: 240 }} />
      </div>
      <div className="tablewrap card" style={{ padding: 0 }}>
        <table className="svctable">
          <thead>
            <tr>
              <th>용역명 · 발주처</th><th>기간</th><th>담당</th>
              {rev ? <><th className="r">계약 공급가</th><th className="r">부가세</th><th>청구 · 입금</th></> : null}
              <th>다음 할 일</th><th>상태</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? <tr><td colSpan={rev ? 8 : 5} className="muted">용역이 없어요.</td></tr> : null}
            {list.map((x) => {
              const m = money(x);
              const t = nextTodo(x);
              const pb = m.contract.total ? Math.round((m.billed.total / m.contract.total) * 100) : 0;
              const pp = m.contract.total ? Math.round((m.paid.total / m.contract.total) * 100) : 0;
              return (
                <tr key={x.id} className="click" onClick={() => onOpen(x.id)}>
                  <td><b>{x.name}</b><br /><span className="small muted">{x.client}</span></td>
                  <td className="num small">{x.start?.replace(/-/g, '.')}<br />~ {x.end?.replace(/-/g, '.') || '-'}</td>
                  <td className="small">{person(x.owner || '')?.name || '-'}</td>
                  {rev ? <>
                  <td className="num r">{fmtNum(x.supply) || '0'}</td>
                  <td className="num r small muted">{fmtNum(x.vat) || '0'}</td>
                  <td style={{ minWidth: 130 }}>
                    <div className="svcbar" title={`청구 ${pb}% · 입금 ${pp}%`}>
                      <i className="b" style={{ width: `${Math.min(100, pb)}%` }} />
                      <i className="p" style={{ width: `${Math.min(100, pp)}%` }} />
                    </div>
                    <span className="small muted">청구 {pb}% · 입금 {pp}%{m.unpaid ? <b className="bad-t"> · 미수 {manwon(m.unpaid)}</b> : null}</span>
                  </td>
                  </> : null}
                  <td className="small">{t ? <>{t.text}<br /><span className="muted num">{t.date.replace(/-/g, '.')} {dday(t.date)}</span></> : <span className="muted">-</span>}</td>
                  <td><span className={`chip ${stChip(x.status)}`}>{x.status}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function SvcDetail({ x, onBack, onEdit }: { x: Svc; onBack: () => void; onEdit: () => void }) {
  const [tab, setTab] = useState<'sum' | 'sched' | 'rep' | 'doc' | 'bill'>('sum');
  const [confirm, setConfirm] = useState(false);
  const m = money(x);
  const rev = canRevenue();
  const upd = (p: Partial<Svc>) => saveSvc({ ...x, ...p });
  return (
    <>
      <div className="row between" style={{ marginBottom: 10 }}>
        <button className="btn sm" onClick={onBack}>← 용역 목록</button>
        <div className="row">
          <button className="btn sm" onClick={onEdit}>수정</button>
          {confirm ? (
            <>
              <span className="small">이 용역과 일정·보고서·행정서류·청구 기록을 모두 지울까요?</span>
              <button className="btn sm danger" onClick={() => { delSvc(x.id); toast('용역을 지웠어요.'); onBack(); }}>지우기</button>
              <button className="btn sm" onClick={() => setConfirm(false)}>취소</button>
            </>
          ) : (
            <button className="btn sm" onClick={() => setConfirm(true)}>삭제</button>
          )}
        </div>
      </div>
      <div className="card">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ margin: 0 }}>{x.name || '(이름 없음)'} <span className={`chip ${stChip(x.status)}`}>{x.status}</span></h2>
            <p className="small muted" style={{ margin: '6px 0 0' }}>
              {x.client} · {x.start?.replace(/-/g, '.')} ~ {x.end?.replace(/-/g, '.') || '-'} · 담당 {person(x.owner || '')?.name || '-'}
            </p>
          </div>
          {rev ? <div className="r">
            <div className="small muted">계약금액 (공급가 + 부가세)</div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800 }}>{won(m.contract.total)}</div>
            <div className="small muted num">{won(m.contract.supply)} + {won(m.contract.vat)}</div>
          </div> : null}
        </div>
        <div className="seg" role="tablist" style={{ marginTop: 14 }}>
          {([['sum', '개요'], ['sched', `일정 ${(x.sched || []).length}`], ['rep', `보고서 ${(x.reports || []).length}`], ['doc', `행정서류 ${(x.docs || []).length}`], ...(rev ? [['bill', `청구·입금 ${(x.bills || []).length}`]] : [])] as [string, string][]).map(([k, n]) => (
            <button key={k} aria-pressed={tab === k} onClick={() => setTab(k as any)}>{n}</button>
          ))}
        </div>
      </div>
      {tab === 'sum' ? <Summary x={x} rev={rev} /> : tab === 'sched' ? <Sched x={x} upd={upd} /> : tab === 'rep' ? <Reports x={x} upd={upd} /> : tab === 'doc' ? <Docs x={x} upd={upd} /> : rev ? <Bills x={x} upd={upd} /> : null}
    </>
  );
}

function Summary({ x, rev }: { x: Svc; rev: boolean }) {
  const m = money(x);
  const row = (k: string, v: { supply: number; vat: number; total: number }, cls = '') => (
    <tr className={cls}><td>{k}</td><td className="num r">{won(v.supply)}</td><td className="num r">{won(v.vat)}</td><td className="num r"><b>{won(v.total)}</b></td></tr>
  );
  return (
    <div className="grid2" style={{ marginTop: 12, alignItems: 'start' }}>
      {rev ? <section className="card">
        <h3 className="h3">금액</h3>
        <div className="tablewrap">
          <table>
            <thead><tr><th></th><th className="r">공급가</th><th className="r">부가세</th><th className="r">합계</th></tr></thead>
            <tbody>
              {row('계약', m.contract)}
              {row('청구', m.billed)}
              {row('입금', m.paid)}
            </tbody>
          </table>
        </div>
        <div className="stats" style={{ marginTop: 10 }}>
          <div><span>미수금</span><strong className={m.unpaid ? 'bad-t' : ''}>{won(m.unpaid)}</strong></div>
          <div><span>아직 청구 안 한 금액</span><strong>{won(m.unbilled)}</strong></div>
        </div>
      </section> : null}
      <section className="card">
        <h3 className="h3">발주처 · 담당자</h3>
        <dl className="mhead" style={{ gridTemplateColumns: '96px 1fr' }}>
          <dt>발주처</dt><dd>{x.client || '-'}</dd>
          <dt>발주처 담당</dt><dd>{x.clientContact?.name || '-'}</dd>
          <dt>연락처</dt><dd>{x.clientContact?.phone || '-'}</dd>
          <dt>이메일</dt><dd>{x.clientContact?.email || '-'}</dd>
          <dt>우리 담당</dt><dd>{person(x.owner || '')?.name || '-'}{person(x.owner || '')?.phone ? ` · ${person(x.owner || '').phone}` : ''}</dd>
          <dt>계약일</dt><dd className="num">{x.contractDate?.replace(/-/g, '.') || '-'}</dd>
        </dl>
        {x.memo ? <p className="mtext small" style={{ marginTop: 8 }}>{x.memo}</p> : null}
      </section>
    </div>
  );
}

function Sched({ x, upd }: { x: Svc; upd: (p: Partial<Svc>) => void }) {
  const [d, setD] = useState({ date: TODAY, title: '', kind: '회의' as '회의' | '과업' | '기타' });
  const list = [...x.sched].sort((a, b) => a.date.localeCompare(b.date));
  const add = () => {
    if (!d.title.trim() || !d.date) return toast('날짜와 내용을 넣어 주세요.');
    upd({ sched: [...x.sched, { id: uid('ss'), ...d, title: d.title.trim() }] });
    setD({ ...d, title: '' });
  };
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <h3 className="h3">일정 <span className="small muted">회사일정 달력에도 ‘[용역]’으로 보여요</span></h3>
      <div className="tablewrap">
        <table>
          <thead><tr><th style={{ width: 60 }}>완료</th><th>날짜</th><th>종류</th><th>내용</th><th></th></tr></thead>
          <tbody>
            {list.length === 0 ? <tr><td colSpan={5} className="muted">일정이 없어요.</td></tr> : null}
            {list.map((s) => (
              <tr key={s.id} className={s.done ? 'muted' : ''}>
                <td><input type="checkbox" checked={!!s.done} aria-label="완료" onChange={() => upd({ sched: x.sched.map((y) => (y.id === s.id ? { ...y, done: !y.done } : y)) })} /></td>
                <td className="num">{s.date.replace(/-/g, '.')} <span className="small muted">{s.done ? '' : dday(s.date)}</span></td>
                <td><span className="chip">{s.kind}</span></td>
                <td>{s.title}</td>
                <td className="r"><button className="btn sm" onClick={() => upd({ sched: x.sched.filter((y) => y.id !== s.id) })}>지우기</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row addrow">
        <input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} aria-label="날짜" />
        <select value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as any })} aria-label="종류">
          {['회의', '과업', '기타'].map((k) => <option key={k}>{k}</option>)}
        </select>
        <input type="text" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="예: 중간 보고회" aria-label="내용" style={{ flex: 1, minWidth: 180 }} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn primary sm" onClick={add}>+ 일정 추가</button>
      </div>
    </section>
  );
}

function Reports({ x, upd }: { x: Svc; upd: (p: Partial<Svc>) => void }) {
  useS();
  const [d, setD] = useState({ title: '', due: '' });
  const list = [...x.reports].sort((a, b) => (a.due || '').localeCompare(b.due || ''));
  const set = (id: string, p: any) => upd({ reports: x.reports.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const add = () => {
    if (!d.title.trim() || !d.due) return toast('보고서 이름과 제출 기한을 넣어 주세요.');
    upd({ reports: [...x.reports, { id: uid('sr'), title: d.title.trim(), due: d.due }] });
    setD({ title: '', due: '' });
  };
  // 보고서 파일 붙이기: 서버 모드에서는 파일 저장소에 올리고 문서에는 이름·크기·id만 남겨요 (platform/files.ts)
  const attach = async (rid: string, f?: File) => {
    if (!f) return;
    if (await attachFile(fileKey(x.id, rid), f, undefined, toast)) toast('파일을 붙였어요.');
  };
  const down = async (rid: string) => {
    const f = S.files[fileKey(x.id, rid)];
    try {
      const blob = await fileBlob(f);
      if (blob) await save(f.name, blob);
    } catch {
      toast('파일을 받지 못했어요.');
    }
  };
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <h3 className="h3">보고서</h3>
      <div className="tablewrap">
        <table>
          <thead><tr><th>보고서</th><th>제출 기한</th><th>제출일</th><th>파일</th><th></th></tr></thead>
          <tbody>
            {list.length === 0 ? <tr><td colSpan={5} className="muted">보고서가 없어요.</td></tr> : null}
            {list.map((r) => {
              const f = S.files[fileKey(x.id, r.id)];
              const late = !r.submitted && r.due < TODAY;
              return (
                <tr key={r.id}>
                  <td><b>{r.title}</b></td>
                  <td className="num">{r.due.replace(/-/g, '.')} {!r.submitted ? <span className={`small ${late ? 'bad-t' : 'muted'}`}>{late ? `${dday(r.due)} 지남` : dday(r.due)}</span> : null}</td>
                  <td>
                    <input type="date" value={r.submitted || ''} onChange={(e) => set(r.id, { submitted: e.target.value })} aria-label={`${r.title} 제출일`} />
                    {r.submitted ? <span className="chip good" style={{ marginLeft: 6 }}>제출</span> : null}
                  </td>
                  <td>
                    {f ? <button className="linkbtn small" onClick={() => down(r.id)}>📎 {f.name}</button> : null}
                    <label className="btn sm filebtn" style={{ marginLeft: 6 }}>
                      {f ? '바꾸기' : '파일 첨부'}
                      <input type="file" onChange={(e) => { attach(r.id, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  </td>
                  <td className="r"><button className="btn sm" onClick={() => { delete S.files[fileKey(x.id, r.id)]; upd({ reports: x.reports.filter((y) => y.id !== r.id) }); }}>지우기</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row addrow">
        <input type="text" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="예: 중간보고서" aria-label="보고서 이름" style={{ flex: 1, minWidth: 180 }} />
        <label className="small muted">제출 기한 <input type="date" value={d.due} onChange={(e) => setD({ ...d, due: e.target.value })} aria-label="제출 기한" /></label>
        <button className="btn primary sm" onClick={add}>+ 보고서 추가</button>
      </div>
    </section>
  );
}

function Bills({ x, upd }: { x: Svc; upd: (p: Partial<Svc>) => void }) {
  const m = money(x);
  const [d, setD] = useState({ billDate: TODAY, supply: 0, vat: 0, vatEdited: false, memo: '' });
  const list = [...x.bills].sort((a, b) => a.billDate.localeCompare(b.billDate));
  const set = (id: string, p: any) => upd({ bills: x.bills.map((b) => (b.id === id ? { ...b, ...p } : b)) });
  const add = () => {
    if (!d.billDate || !d.supply) return toast('청구일과 공급가를 넣어 주세요.');
    upd({ bills: [...x.bills, { id: uid('sb'), billDate: d.billDate, supply: d.supply, vat: d.vat, invoice: true, memo: d.memo.trim() }] });
    setD({ billDate: TODAY, supply: 0, vat: 0, vatEdited: false, memo: '' });
  };
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <h3 className="h3">청구 · 입금</h3>
      <p className="small muted" style={{ margin: '-4px 0 10px' }}>청구(세금계산서)를 적고, 돈이 들어오면 입금일을 넣어요. 부가세는 공급가의 10%로 채워지고 고칠 수 있어요.</p>
      <div className="tablewrap">
        <table>
          <thead><tr><th>청구일</th><th className="r">공급가</th><th className="r">부가세</th><th className="r">합계</th><th>세금계산서</th><th>입금일</th><th>메모</th><th></th></tr></thead>
          <tbody>
            {list.length === 0 ? <tr><td colSpan={8} className="muted">청구 기록이 없어요.</td></tr> : null}
            {list.map((b) => (
              <tr key={b.id}>
                <td className="num">{b.billDate.replace(/-/g, '.')}</td>
                <td className="num r">{won(b.supply)}</td>
                <td className="num r">{won(b.vat)}</td>
                <td className="num r"><b>{won(b.supply + b.vat)}</b></td>
                <td><label className="check"><input type="checkbox" checked={!!b.invoice} onChange={() => set(b.id, { invoice: !b.invoice })} /><span className="small">발행</span></label></td>
                <td>
                  <input type="date" value={b.paidDate || ''} onChange={(e) => set(b.id, { paidDate: e.target.value })} aria-label="입금일" />
                  {b.paidDate ? <span className="chip good" style={{ marginLeft: 6 }}>입금</span> : <span className="chip warn" style={{ marginLeft: 6 }}>미수</span>}
                </td>
                <td className="small">{b.memo}</td>
                <td className="r"><button className="btn sm" onClick={() => upd({ bills: x.bills.filter((y) => y.id !== b.id) })}>지우기</button></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th>청구 합계</th><th className="num r">{won(m.billed.supply)}</th><th className="num r">{won(m.billed.vat)}</th><th className="num r">{won(m.billed.total)}</th><th colSpan={4} className="small">입금 {won(m.paid.total)} · <span className={m.unpaid ? 'bad-t' : ''}>미수 {won(m.unpaid)}</span> · 남은 계약금 {won(m.unbilled)}</th></tr>
          </tfoot>
        </table>
      </div>
      <div className="row addrow">
        <label className="small muted">청구일 <input type="date" value={d.billDate} onChange={(e) => setD({ ...d, billDate: e.target.value })} /></label>
        <label className="small muted">공급가 <MoneyIn label="청구 공급가" value={d.supply} onChange={(n) => setD({ ...d, supply: n, vat: d.vatEdited ? d.vat : vatOf(n) })} /></label>
        <label className="small muted">부가세 <MoneyIn label="청구 부가세" value={d.vat} onChange={(n) => setD({ ...d, vat: n, vatEdited: true })} /></label>
        <input type="text" value={d.memo} onChange={(e) => setD({ ...d, memo: e.target.value })} placeholder="메모 (예: 선금 30%)" aria-label="메모" style={{ flex: 1, minWidth: 140 }} />
        <button className="btn primary sm" onClick={add}>+ 청구 추가</button>
      </div>
      {m.unbilled > 0 ? (
        <button className="linkbtn small" onClick={() => { const left = Math.max(0, x.supply - m.billed.supply); setD({ ...d, supply: left, vat: Math.max(0, x.vat - m.billed.vat), vatEdited: true, memo: '잔금' }); }}>
          남은 계약금({won(m.unbilled)})으로 채우기
        </button>
      ) : null}
    </section>
  );
}

function SvcForm({ init, onClose }: { init: Svc; onClose: (id?: string) => void }) {
  const [f, setF] = useState<Svc>(init);
  const [vatEdited, setVatEdited] = useState(init.vat !== vatOf(init.supply));
  const [err, setErr] = useState('');
  const isNew = !svcById(init.id);
  const rev = canRevenue();
  const set = (p: Partial<Svc>) => setF((x) => ({ ...x, ...p }));
  const cc = (p: any) => setF((x) => ({ ...x, clientContact: { ...(x.clientContact || {}), ...p } }));
  const staff = S.people.filter((p: any) => p.org === S.view && p.acct !== '중지');
  const submit = () => {
    if (!f.name.trim()) return setErr('용역명을 넣어 주세요.');
    if (!f.client.trim()) return setErr('발주처를 넣어 주세요.');
    if (!f.start) return setErr('시작일을 넣어 주세요.');
    if (f.end && f.end < f.start) return setErr('종료일이 시작일보다 빨라요.');
    saveSvc({ ...f, name: f.name.trim(), client: f.client.trim() });
    toast(isNew ? '용역을 등록했어요.' : '저장했어요.');
    onClose(f.id);
  };
  return (
    <>
      <PageHead title={isNew ? '용역 등록' : '용역 수정'} sub="참여율·행정집행 없이, 계약 정보와 금액(공급가·부가세)만 적어요." />
      <div className="card svcform">
        <h3 className="h3">계약</h3>
        <div className="grid2">
          <label className="fld"><span>용역명 *</span><input type="text" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="예: 스마트공장 수준진단 컨설팅" /></label>
          <label className="fld"><span>상태</span><select value={f.status} onChange={(e) => set({ status: e.target.value as SvcStatus })}>{SVC_STATUS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="fld"><span>계약일</span><input type="date" value={f.contractDate || ''} onChange={(e) => set({ contractDate: e.target.value })} /></label>
          <div className="grid2" style={{ gap: 8 }}>
            <label className="fld"><span>시작일 *</span><input type="date" value={f.start} onChange={(e) => set({ start: e.target.value })} /></label>
            <label className="fld"><span>종료일</span><input type="date" value={f.end} onChange={(e) => set({ end: e.target.value })} /></label>
          </div>
          {rev ? <>
          <label className="fld"><span>계약 공급가 (원)</span><MoneyIn label="계약 공급가" value={f.supply} onChange={(n) => set({ supply: n, vat: vatEdited ? f.vat : vatOf(n) })} /></label>
          <label className="fld"><span>부가세 (원) <span className="muted">공급가의 10%로 채워져요</span></span><MoneyIn label="계약 부가세" value={f.vat} onChange={(n) => { set({ vat: n }); setVatEdited(true); }} /></label>
          </> : null}
        </div>
        {rev ? <p className="small" style={{ margin: '8px 0 0' }}>계약금액 합계 <b className="num">{won(f.supply + f.vat)}</b></p> : <p className="small muted" style={{ margin: '8px 0 0' }}>금액은 매출 정보를 볼 수 있는 사람만 적어요.</p>}
        <h3 className="h3" style={{ marginTop: 18 }}>발주처 · 담당자</h3>
        <div className="grid2">
          <label className="fld"><span>발주처 *</span><input type="text" value={f.client} onChange={(e) => set({ client: e.target.value })} placeholder="예: (재)경기테크노파크" /></label>
          <label className="fld"><span>우리 담당자</span>
            <select value={f.owner || ''} onChange={(e) => set({ owner: e.target.value })}>
              <option value="">-</option>
              {staff.map((p: any) => <option key={p.id} value={p.id}>{p.name} · {p.unit || p.role || ''}</option>)}
            </select>
          </label>
          <label className="fld"><span>발주처 담당자</span><input type="text" value={f.clientContact?.name || ''} onChange={(e) => cc({ name: e.target.value })} placeholder="이름 · 직위" /></label>
          <label className="fld"><span>발주처 연락처</span><input type="tel" value={f.clientContact?.phone || ''} onChange={(e) => cc({ phone: e.target.value })} /></label>
          <label className="fld"><span>발주처 이메일</span><input type="email" value={f.clientContact?.email || ''} onChange={(e) => cc({ email: e.target.value })} /></label>
        </div>
        <label className="fld" style={{ marginTop: 12 }}><span>메모</span><textarea rows={3} value={f.memo || ''} onChange={(e) => set({ memo: e.target.value })} /></label>
        {err ? <div className="notice warn" style={{ marginTop: 10 }}>{err}</div> : null}
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" onClick={submit}>{isNew ? '등록' : '저장'}</button>
          <button className="btn" onClick={() => onClose(isNew ? undefined : f.id)}>취소</button>
        </div>
      </div>
    </>
  );
}

/**
 * 행정서류: 계약서·착수계·준공계처럼 용역에 딸린 서류 파일을 구분별로 올려 둬요.
 * - 파일은 보고서 첨부와 같은 방식(platform/files.ts attachFile)으로 저장해요: 서버 모드에서는 /api/files에 올리고 문서에는 FileRef만 남아요.
 * - 구분은 직접 적어요 (추천 목록: 자주 쓰는 구분 + 다른 용역에서 쓴 구분). 위쪽 '필수 서류'는 계약서·착수계·준공계를 올렸는지 보여줘요.
 */
function Docs({ x, upd }: { x: Svc; upd: (p: Partial<Svc>) => void }) {
  useS();
  const [kind, setKind] = useState('');
  // 구분은 직접 적어요. 입력칸 아래 추천 목록 = 자주 쓰는 구분 + 우리 기관 다른 용역에서 이미 쓴 구분
  const kindHints = [...new Set([...SVC_DOC_KINDS, ...svcs().flatMap((v) => (v.docs || []).map((d) => d.kind))])].filter(Boolean);
  const [del, setDel] = useState('');
  const docs: SvcDoc[] = x.docs || [];
  // 정렬: 자주 쓰는 구분 순서 → 직접 적은 구분(가나다) → 최근에 올린 것부터
  const order = (k: string) => { const i = (SVC_DOC_KINDS as readonly string[]).indexOf(k); return i < 0 ? 99 : i; };
  const list = [...docs].sort((a, b) => order(a.kind) - order(b.kind) || a.kind.localeCompare(b.kind, 'ko') || (b.at || '').localeCompare(a.at || ''));
  // 파일 여러 개를 한 번에 올려요: 서류 한 줄을 먼저 만들고 파일을 붙여요 (실패한 파일은 줄을 지워요)
  const upload = async (files: File[]) => {
    const k = kind.trim();
    if (!k) return toast('서류 구분을 먼저 적어 주세요. (예: 착수계)');
    let cur = [...docs];
    let ok = 0;
    for (const f of files) {
      const d: SvcDoc = { id: uid('sd'), kind: k, name: f.name, at: TODAY, by: S.me };
      cur = [...cur, d];
      upd({ docs: cur });
      if (await attachFile(fileKey(x.id, d.id), f, undefined, toast)) ok++;
      else {
        cur = cur.filter((y) => y.id !== d.id);
        upd({ docs: cur });
      }
    }
    if (ok) toast(ok === 1 ? `${k} 파일을 올렸어요.` : `${k} 파일 ${ok}개를 올렸어요.`);
  };
  const down = async (d: SvcDoc) => {
    const f = S.files[fileKey(x.id, d.id)];
    try {
      const blob = await fileBlob(f);
      if (blob) await save(d.name, blob);
    } catch {
      toast('파일을 받지 못했어요.');
    }
  };
  const remove = (d: SvcDoc) => {
    delete S.files[fileKey(x.id, d.id)];
    upd({ docs: docs.filter((y) => y.id !== d.id) });
    setDel('');
    toast(`${d.name}을(를) 지웠어요.`);
  };
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h3 className="h3" style={{ margin: 0 }}>행정서류</h3>
        <div className="row small" style={{ gap: 6 }} aria-label="필수 서류">
          <span className="muted">필수 서류</span>
          {SVC_DOC_MUST.map((k) => {
            const has = docs.some((d) => d.kind === k);
            return <span key={k} className={`chip ${has ? 'good' : ''}`}>{has ? '✓ ' : ''}{k}</span>;
          })}
        </div>
      </div>
      <div className="tablewrap" style={{ marginTop: 10 }}>
        <table>
          <thead><tr><th>구분</th><th>파일</th><th>올린 날</th><th>올린 사람</th><th></th></tr></thead>
          <tbody>
            {list.length === 0 ? <tr><td colSpan={5} className="muted">행정서류가 없어요. 아래에서 구분을 고르고 파일을 올려 주세요.</td></tr> : null}
            {list.map((d) => {
              const f = S.files[fileKey(x.id, d.id)];
              return (
                <tr key={d.id}>
                  <td><span className="chip">{d.kind}</span></td>
                  <td>{f ? <button className="linkbtn" onClick={() => down(d)} title="내려받기">📎 {d.name}</button> : <span className="muted">{d.name} (올리는 중…)</span>}</td>
                  <td className="num small">{(d.at || '').replace(/-/g, '.')}</td>
                  <td className="small">{person(d.by || '')?.name || ''}</td>
                  <td className="r" style={{ whiteSpace: 'nowrap' }}>
                    {del === d.id ? (
                      <>
                        <span className="small">지울까요? </span>
                        <button className="btn sm danger" onClick={() => remove(d)}>지우기</button>{' '}
                        <button className="btn sm" onClick={() => setDel('')}>취소</button>
                      </>
                    ) : (
                      <>
                        {f ? <button className="btn sm" onClick={() => down(d)}>내려받기</button> : null}{' '}
                        <button className="btn sm" onClick={() => setDel(d.id)}>지우기</button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row addrow">
        <label className="small muted">구분{' '}
          <input type="text" list="svc-doc-kinds" value={kind} maxLength={30} onChange={(e) => setKind(e.target.value)} placeholder="예: 착수계 (직접 입력)" aria-label="서류 구분" style={{ width: 200 }} />
          <datalist id="svc-doc-kinds">
            {kindHints.map((k) => <option key={k} value={k} />)}
          </datalist>
        </label>
        <label className="btn primary sm filebtn">
          + 파일 올리기
          <input type="file" multiple onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; if (fs.length) upload(fs); }} />
        </label>
        <span className="small muted">파일 하나에 20MB까지, 여러 개를 한 번에 올릴 수 있어요.</span>
      </div>
    </section>
  );
}
