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
  const [err, setErr] = useState('');
  const [all, setAll] = useState(false);
  const view = S.view;
  useEffect(() => {
    M.domainInfo().then(setD, (e) => setErr(e?.message || '불러오지 못했어요.'));
  }, [view]);
  if (err && !d) return <div className="notice warn">{err}</div>;
  if (!d) return <p className="muted">불러오는 중…</p>;
  const rank = (r: M.DnsRecord) => (r.type === 'MX' ? 0 : /spf1/.test(r.value) ? 1 : /DKIM1/.test(r.value) ? 2 : /DMARC1/.test(r.value) ? 3 : 4);
  const recs = [...(d.records || [])].sort((a, b) => rank(a) - rank(b));
  const main = recs.filter((r) => r.type === 'MX' || (r.type === 'TXT' && /spf1|DKIM1|DMARC1/.test(r.value)));
  const shown = all ? recs : main;
  return (
    <>
      <PageHead title="메일 설정" sub="회사 메일 도메인과, 도메인 업체에 넣을 값을 확인해요. 도메인 연결·변경은 Carnot office 고객센터로 요청해 주세요." />
      {S.demo ? <div className="notice">시연 화면이라 예시 값이에요.</div> : null}
      {!d.enabled ? (
        <div className="notice">메일 서버가 아직 연결되지 않았어요. Carnot office 고객센터로 문의해 주세요.</div>
      ) : !d.domain ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>회사 메일 도메인이 아직 없어요</h3>
          <p className="muted small" style={{ marginBottom: 0 }}>
            회사 도메인(예: saesol.ac.kr) 연결은 Carnot office가 해 드려요. 고객센터로 쓰실 도메인을 알려 주시면, 연결한 뒤 이 화면에 도메인 업체에 넣을 값이 나와요.
            연결되면 직원 모두에게 아이디@도메인 메일함이 생기고, 새 직원 계정에도 자동으로 만들어져요.
          </p>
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
