// 매출 현황: 용역 매출을 연도·월·발주처별로 모아 봐요 (청구·입금·계약 기준)
import { useState } from 'react';
import { useS } from '../core/state';
import { TODAY } from '../core/catalog';
import { PageHead, Stats } from '../ui/primitives';
import { manwon, money, svcs, won, type Svc } from './svcData';

type Basis = 'bill' | 'paid' | 'contract';
const BASIS: [Basis, string, string][] = [
  ['bill', '청구 기준', '세금계산서를 발행(청구)한 날로 셉니다'],
  ['paid', '입금 기준', '실제로 돈이 들어온 날로 셉니다'],
  ['contract', '계약 기준', '계약일(없으면 시작일)로 계약금액 전체를 셉니다'],
];
type Line = { date: string; supply: number; vat: number; svc: Svc };

/** 기준에 맞는 금액 줄들 (중단된 용역의 계약금은 빼요. 청구·입금은 실제 일어난 일이라 넣어요) */
function lines(list: Svc[], basis: Basis): Line[] {
  const out: Line[] = [];
  for (const x of list) {
    if (basis === 'contract') {
      if (x.status !== '중단') out.push({ date: x.contractDate || x.start, supply: x.supply, vat: x.vat, svc: x });
      continue;
    }
    for (const b of x.bills || []) {
      const d = basis === 'bill' ? b.billDate : b.paidDate;
      if (d) out.push({ date: d, supply: b.supply, vat: b.vat, svc: x });
    }
  }
  return out.filter((l) => l.date);
}

export function SvcRevenuePage() {
  useS();
  const all = svcs();
  const [basis, setBasis] = useState<Basis>('bill');
  const years = Array.from(new Set([TODAY.slice(0, 4), ...lines(all, 'contract').map((l) => l.date.slice(0, 4)), ...lines(all, 'bill').map((l) => l.date.slice(0, 4))])).sort().reverse();
  const [year, setYear] = useState(TODAY.slice(0, 4));
  const ls = lines(all, basis).filter((l) => l.date.startsWith(year));
  const sum = ls.reduce((a, l) => ({ supply: a.supply + l.supply, vat: a.vat + l.vat }), { supply: 0, vat: 0 });
  const prev = lines(all, basis).filter((l) => l.date.startsWith(String(+year - 1))).reduce((a, l) => a + l.supply, 0);
  const months = Array.from({ length: 12 }, (_, i) => {
    const mm = `${year}-${String(i + 1).padStart(2, '0')}`;
    const xs = ls.filter((l) => l.date.startsWith(mm));
    return { m: i + 1, supply: xs.reduce((a, l) => a + l.supply, 0), vat: xs.reduce((a, l) => a + l.vat, 0), n: xs.length };
  });
  const max = Math.max(1, ...months.map((m) => m.supply));
  const byClient = Object.values(
    ls.reduce<Record<string, { client: string; supply: number; vat: number; n: Set<string> }>>((a, l) => {
      const k = l.svc.client || '(발주처 없음)';
      a[k] = a[k] || { client: k, supply: 0, vat: 0, n: new Set() };
      a[k].supply += l.supply;
      a[k].vat += l.vat;
      a[k].n.add(l.svc.id);
      return a;
    }, {}),
  ).sort((a, b) => b.supply - a.supply);
  // 미수금: 기준·연도와 상관없이 지금 받을 돈 전부
  const unpaid = all.flatMap((x) => (x.bills || []).filter((b) => !b.paidDate).map((b) => ({ x, b }))).sort((a, b) => a.b.billDate.localeCompare(b.b.billDate));
  const unpaidSum = unpaid.reduce((a, { b }) => a + b.supply + b.vat, 0);
  const unbilled = all.filter((x) => x.status !== '중단').reduce((a, x) => a + money(x).unbilled, 0);
  const diff = prev ? Math.round(((sum.supply - prev) / prev) * 100) : null;
  return (
    <>
      <PageHead title="매출 현황" sub="용역 매출을 한눈에 봐요. 금액은 공급가와 부가세로 나눠 보여요. (부가세는 매출이 아니라 나라에 낼 돈이에요)">
        <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="연도" style={{ width: 'auto' }}>
          {years.map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
      </PageHead>
      <div className="seg" role="tablist" style={{ marginBottom: 6 }}>
        {BASIS.map(([k, n]) => (
          <button key={k} aria-pressed={basis === k} onClick={() => setBasis(k)}>{n}</button>
        ))}
      </div>
      <p className="small muted" style={{ margin: '0 0 12px' }}>{BASIS.find((b) => b[0] === basis)![2]}.</p>
      <Stats
        items={[
          [`${year}년 매출 (공급가)`, <>{won(sum.supply)}{diff !== null ? <span className={`small ${diff >= 0 ? 'good-t' : 'bad-t'}`}> 작년보다 {diff >= 0 ? '+' : ''}{diff}%</span> : null}</>],
          ['부가세', won(sum.vat)],
          ['합계 (공급가 + 부가세)', won(sum.supply + sum.vat)],
          ['지금 미수금 / 청구 안 한 계약금', <><b className={unpaidSum ? 'bad-t' : ''}>{manwon(unpaidSum)}</b> / {manwon(unbilled)}</>],
        ]}
      />
      <section className="card" style={{ marginTop: 14 }}>
        <h3 className="h3">월별 매출 <span className="small muted">막대는 공급가</span></h3>
        <div className="revbars" role="img" aria-label={`${year}년 월별 매출 막대`}>
          {months.map((m) => (
            <div key={m.m} className="rb" title={`${m.m}월 · 공급가 ${won(m.supply)} · 부가세 ${won(m.vat)}`}>
              <span className="v num">{m.supply ? manwon(m.supply).replace('만원', '만') : ''}</span>
              <i style={{ height: `${(m.supply / max) * 100}%` }} className={m.supply ? '' : 'z'} />
              <span className="m">{m.m}월</span>
            </div>
          ))}
        </div>
        <div className="tablewrap" style={{ marginTop: 12 }}>
          <table>
            <thead><tr><th>월</th>{months.map((m) => <th key={m.m} className="r">{m.m}월</th>)}<th className="r">합계</th></tr></thead>
            <tbody>
              <tr><td>공급가</td>{months.map((m) => <td key={m.m} className="num r small">{m.supply ? (m.supply / 10000).toLocaleString('ko-KR') : '-'}</td>)}<td className="num r"><b>{(sum.supply / 10000).toLocaleString('ko-KR')}</b></td></tr>
              <tr><td>부가세</td>{months.map((m) => <td key={m.m} className="num r small muted">{m.vat ? (m.vat / 10000).toLocaleString('ko-KR') : '-'}</td>)}<td className="num r">{(sum.vat / 10000).toLocaleString('ko-KR')}</td></tr>
            </tbody>
          </table>
          <p className="small muted" style={{ margin: '6px 0 0' }}>단위: 만원</p>
        </div>
      </section>
      <div className="grid2" style={{ marginTop: 14, alignItems: 'start' }}>
        <section className="card">
          <h3 className="h3">발주처별</h3>
          <div className="tablewrap">
            <table>
              <thead><tr><th>발주처</th><th className="r">용역</th><th className="r">공급가</th><th className="r">부가세</th><th className="r">비중</th></tr></thead>
              <tbody>
                {byClient.length === 0 ? <tr><td colSpan={5} className="muted">{year}년 매출이 없어요.</td></tr> : null}
                {byClient.map((c) => (
                  <tr key={c.client}>
                    <td>{c.client}</td>
                    <td className="num r">{c.n.size}건</td>
                    <td className="num r">{won(c.supply)}</td>
                    <td className="num r small muted">{won(c.vat)}</td>
                    <td className="num r">{sum.supply ? Math.round((c.supply / sum.supply) * 100) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card">
          <h3 className="h3">받을 돈 (미수금) <span className="small muted">청구했는데 아직 안 들어온 돈</span></h3>
          <div className="tablewrap">
            <table>
              <thead><tr><th>용역</th><th>청구일</th><th className="r">합계</th></tr></thead>
              <tbody>
                {unpaid.length === 0 ? <tr><td colSpan={3} className="muted">미수금이 없어요.</td></tr> : null}
                {unpaid.map(({ x, b }) => (
                  <tr key={b.id}>
                    <td>{x.name}<br /><span className="small muted">{x.client}{b.memo ? ` · ${b.memo}` : ''}</span></td>
                    <td className="num small">{b.billDate.replace(/-/g, '.')}</td>
                    <td className="num r"><b>{won(b.supply + b.vat)}</b><br /><span className="small muted">{won(b.supply)} + {won(b.vat)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
