// 기관설정 → 메일 설정: 회사 도메인 등록과 도메인 업체에 넣을 DNS 값 (기관 관리자만)
import { useEffect, useState } from 'react';
import { S, useS } from '../core/state';
import { PageHead } from '../ui/primitives';
import { toast } from '../core/runtime';
import * as M from './mailApi';
import type { DomainInfo } from './mailApi';

const HELP: Record<string, string> = {
  MX: '이 도메인으로 오는 메일을 Carnot office 메일 서버로 보내요',
  TXT: '보낸 메일이 스팸으로 가지 않게 해요 (SPF·DKIM·DMARC)',
  CNAME: '메일 앱(아웃룩·아이폰 메일) 자동 설정',
  SRV: '메일 앱 자동 설정',
};

async function copy(v: string) {
  try {
    await navigator.clipboard.writeText(v);
    toast('복사했어요.');
  } catch {
    toast('복사하지 못했어요. 값을 직접 선택해 복사해 주세요.');
  }
}

export function MailSettings() {
  useS();
  const [d, setD] = useState<DomainInfo | null>(null);
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    M.domainInfo().then(setD, (e) => setErr(e?.message || '불러오지 못했어요.'));
  }, [S.view]);
  if (err && !d) return <div className="notice warn">{err}</div>;
  if (!d) return <p className="muted">불러오는 중…</p>;
  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      setD(await M.setDomain(v));
      toast('도메인을 등록했어요. 직원 메일함도 만들었어요.');
    } catch (e: any) {
      setErr(e?.message || '등록하지 못했어요.');
    }
    setBusy(false);
  };
  const rank = (r: M.DnsRecord) => (r.type === 'MX' ? 0 : /spf1/.test(r.value) ? 1 : /DKIM1/.test(r.value) ? 2 : /DMARC1/.test(r.value) ? 3 : 4);
  const recs = [...(d.records || [])].sort((a, b) => rank(a) - rank(b));
  const main = recs.filter((r) => r.type === 'MX' || (r.type === 'TXT' && /spf1|DKIM1|DMARC1/.test(r.value)));
  const shown = all ? recs : main;
  return (
    <>
      <PageHead title="메일 설정" sub="회사 도메인을 등록하면 직원마다 아이디@도메인 메일 주소가 생겨요. 새 직원 계정을 만들 때도 메일함이 같이 만들어져요." />
      {S.demo ? <div className="notice">시연 화면이라 예시 값이에요.</div> : null}
      {!d.enabled ? (
        <div className="notice">메일 서버가 아직 연결되지 않았어요. Carnot office 고객센터로 문의해 주세요.</div>
      ) : !d.domain ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>회사 도메인 등록</h3>
          <p className="muted small">회사가 가진 도메인을 넣어 주세요 (예: saesol.ac.kr). 등록한 뒤에는 바꿀 수 없어서, 바꾸려면 고객센터로 문의해야 해요.</p>
          <form className="row" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <input type="text" value={v} onChange={(e) => setV(e.target.value)} placeholder="saesol.ac.kr" aria-label="회사 도메인" style={{ maxWidth: 320 }} />
            <button className="btn primary" disabled={busy || !v.trim()}>{busy ? '등록하는 중…' : '등록'}</button>
          </form>
          {err ? <div className="notice warn" style={{ marginTop: 10 }}>{err}</div> : null}
        </div>
      ) : (
        <>
          <div className="stats">
            <div><span>회사 도메인</span><strong>{d.domain}</strong></div>
            <div><span>메일 주소 모양</span><strong className="small">아이디@{d.domain}</strong></div>
            <div><span>메일 서버</span><strong className="small">{d.host}</strong></div>
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <h3 style={{ marginTop: 0 }}>도메인 업체에 넣을 값</h3>
            <p className="muted small">
              도메인을 산 곳(가비아·후이즈·카페24 등)의 <b>DNS 관리</b>에서 아래 값을 그대로 추가해 주세요. 반영까지 몇 분에서 하루쯤 걸려요.
              이 값을 넣기 전까지는 바깥(네이버·구글 등)과 메일을 주고받을 수 없고, 회사 안 직원끼리는 바로 돼요.
            </p>
            <div className="tablewrap">
              <table>
                <thead><tr><th>종류</th><th>이름(호스트)</th><th>값</th><th></th></tr></thead>
                <tbody>
                  {shown.map((r, i) => (
                    <tr key={i}>
                      <td><b>{r.type}</b><div className="muted small">{HELP[r.type] || ''}</div></td>
                      <td className="mono small">{r.name}</td>
                      <td className="mono small dnsval">{r.value}</td>
                      <td><button className="btn sm" onClick={() => copy(r.value)}>값 복사</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {recs.length > main.length ? (
              <button className="linkbtn small" onClick={() => setAll(!all)}>{all ? '꼭 필요한 값만 보기' : `메일 앱 자동 설정용 값까지 모두 보기 (${recs.length}개)`}</button>
            ) : null}
          </div>
        </>
      )}
    </>
  );
}
