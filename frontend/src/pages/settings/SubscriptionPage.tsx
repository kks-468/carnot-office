// 기관설정 → 구독·용량: 우리 회사 요금제, 계약 인원, 저장 공간 (기관 관리자만)
import { useEffect, useState } from 'react';
import { S, useS } from '../../core/state';
import { Meter, PageHead } from '../../ui/primitives';
import { api, type ApiError } from '../../platform/api';
import { server } from '../../platform/sync';
import { features } from '../../platform/features';
import { FEATURES } from '../../billing/format';
import { bytes, dday, pctOf, statusChip, won, type Plan, type Sub, type Usage } from '../../billing/format';

type Data = { sub?: Sub; usage: Usage; plans: Plan[]; features?: string[] };

/** 시연 모드에서 보여 줄 예시 */
function demoData(): Data {
  const users = S.people.filter((p: any) => p.org === S.view && p.login).length;
  const plans: Plan[] = [
    { id: 'standard', name: '스탠다드', pricePerUser: 8000, storagePerUserMb: 5120, extra10gbPrice: 10000, minUsers: 5, active: true, sort: 1 },
    { id: 'premium', name: '프리미엄', pricePerUser: 12000, storagePerUserMb: 20480, extra10gbPrice: 8000, minUsers: 5, active: true, sort: 2 },
  ];
  const seats = 30;
  return {
    plans,
    usage: { users, storage: 3.2 * 1024 ** 3 },
    sub: {
      planId: 'standard', planName: '스탠다드', seats, extra10gb: 0, status: '사용 중', effective: '사용 중', blocked: false,
      endsOn: new Date(Date.now() + 200 * 86400000).toISOString().slice(0, 10), monthly: seats * 8000, storageLimit: seats * 5 * 1024 ** 3,
      pricePerUser: 8000, storagePerUserMb: 5120, extra10gbPrice: 10000,
    },
  };
}

export function SubscriptionPage() {
  useS();
  const [d, setD] = useState<Data | null>(server.on ? null : demoData());
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!server.on) return;
    api<Data>('/api/subscription').then(setD, (e: ApiError) => setErr(e.message));
  }, []);
  if (err) return <div className="notice warn">{err}</div>;
  if (!d) return <p className="muted">불러오는 중…</p>;
  const s = d.sub;
  const u = d.usage;
  return (
    <>
      <PageHead title="구독·용량" sub="우리 회사의 요금제와 계약 인원, 저장 공간이에요. 요금제·인원·용량을 바꾸려면 Carnot office 고객센터로 요청해 주세요." />
      {S.demo ? <div className="notice">시연 화면이라 예시 값이에요.</div> : null}
      {!s ? (
        <div className="notice">구독 정보가 없어요. Carnot office 고객센터로 문의해 주세요.</div>
      ) : (
        <>
          {s.effective === '체험' ? (
            <div className="notice">
              무료 체험 중이에요 ({dday(s.endsOn)}). 체험이 끝나면 로그인할 수 없으니 그 전에 구독을 신청해 주세요.
            </div>
          ) : s.effective === '결제 지남' ? (
            <div className="notice warn">결제 기간이 지났어요. 고객센터로 확인해 주세요.</div>
          ) : null}
          <div className="stats">
            <div>
              <span>요금제</span>
              <strong>{s.planName}</strong>
              <span className={`chip ${statusChip(s.effective)}`} style={{ alignSelf: 'flex-start', width: 'fit-content' }}>
                {s.effective}
              </span>
            </div>
            <div>
              <span>월 요금 (부가세 별도)</span>
              <strong>{won(s.monthly)}</strong>
              <span className="small muted">
                {s.seats}명 × {won(s.pricePerUser)}
                {s.extra10gb ? ` + 추가 ${s.extra10gb * 10}GB` : ''}
              </span>
            </div>
            <div>
              <span>{s.effective === '체험' ? '체험 끝' : '이용 기간 끝'}</span>
              <strong>{s.endsOn || '-'}</strong>
              <span className="small muted">{dday(s.endsOn)}</span>
            </div>
          </div>
          <section className="card">
            <h3 className="h3">사용량</h3>
            <div className="subuse">
              <div>
                <div className="row between">
                  <b>계정</b>
                  <span className="num">
                    {u.users} / {s.seats}명
                  </span>
                </div>
                <Meter pct={pctOf(u.users, s.seats)} color={u.users >= s.seats ? 'var(--bad)' : undefined} />
                <p className="small muted">계약 인원만큼 직원 계정을 만들 수 있어요. 사용 중지한 계정은 세지 않아요.</p>
              </div>
              <div>
                <div className="row between">
                  <b>저장 공간</b>
                  <span className="num">
                    {bytes(u.storage)} / {bytes(s.storageLimit)}
                  </span>
                </div>
                <Meter pct={pctOf(u.storage, s.storageLimit)} color={u.storage >= s.storageLimit * 0.9 ? 'var(--bad)' : undefined} />
                <p className="small muted">
                  1명당 {bytes(s.storagePerUserMb * 1024 * 1024)} × {s.seats}명{s.extra10gb ? ` + 추가 ${s.extra10gb * 10}GB` : ''}. 다 쓰면 새로 저장할 수 없고 지우기만 돼요.
                </p>
              </div>
            </div>
          </section>
        </>
      )}
      <section className="card">
        <h3 className="h3">구독 범위</h3>
        <p className="small muted" style={{ margin: '0 0 8px' }}>업무지원(전자결재·업무보고·회사일정)과 기관설정은 언제나 써요. 범위를 바꾸려면 고객센터로 요청해 주세요.</p>
        <div className="featpick">
          {FEATURES.map(([k, n, desc]) => {
            const on = (d.features ?? features()).includes(k);
            return (
              <div key={k} className={'featopt' + (on ? ' on' : '')}>
                <span>
                  <b>{n} {on ? <span className="chip good">사용 중</span> : <span className="chip">구독 안 함</span>}</b>
                  <span className="small muted">{desc}</span>
                </span>
              </div>
            );
          })}
        </div>
      </section>
      <section className="card">
        <h3 className="h3">요금제 안내</h3>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>요금제</th>
                <th className="r">1명당 월 요금</th>
                <th className="r">1명당 기본 용량</th>
                <th className="r">추가 용량 10GB</th>
                <th className="r">최소 인원</th>
              </tr>
            </thead>
            <tbody>
              {d.plans
                .filter((p) => p.id !== 'trial')
                .map((p) => (
                  <tr key={p.id} className={s?.planId === p.id ? 'on' : ''}>
                    <td>
                      {p.name}
                      {s?.planId === p.id ? <span className="chip" style={{ marginLeft: 6 }}>지금</span> : null}
                    </td>
                    <td className="r num">{won(p.pricePerUser)}</td>
                    <td className="r num">{bytes(p.storagePerUserMb * 1024 * 1024)}</td>
                    <td className="r num">{won(p.extra10gbPrice)}</td>
                    <td className="r num">{p.minUsers}명</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">요금은 부가세 별도예요.</p>
      </section>
    </>
  );
}
