// 용역관리: 용역(계약) 한 건마다 발주처·담당자, 일정, 보고서, 행정서류, 청구·입금을 관리하고 매출을 모아 봐요.
// 참여율·행정집행은 다루지 않아요. 금액은 모두 공급가와 부가세로 나눠 적어요.
import { S, render } from '../core/state';
import { TODAY } from '../core/catalog';

export type SvcSched = { id: string; date: string; title: string; kind: '회의' | '과업' | '기타'; done?: boolean };
export type SvcReport = { id: string; title: string; due: string; submitted?: string; memo?: string };
/** 행정서류 한 건: 파일 내용은 S.files[fileKey(용역 id, 서류 id)]에 두고, 여기에는 구분·이름·올린 사람·날짜만 남겨요 */
export type SvcDoc = { id: string; kind: string; name: string; at: string; by?: string; memo?: string };
/** 행정서류 구분 추천 목록 (구분은 직접 적어요). 계약서·착수계·준공계는 '필수 서류'로 올렸는지 표시해요 */
export const SVC_DOC_KINDS = ['계약서', '착수계', '준공계', '과업지시서', '보안서약서', '세금계산서', '기타'] as const;
export const SVC_DOC_MUST = ['계약서', '착수계', '준공계'];
export type SvcBill = { id: string; billDate: string; supply: number; vat: number; invoice?: boolean; paidDate?: string; memo?: string };
export type Svc = {
  id: string;
  org: string;
  name: string;
  client: string;
  clientContact?: { name?: string; phone?: string; email?: string };
  owner?: string; // 우리 담당자 (사람 id)
  contractDate?: string;
  start: string;
  end: string;
  status: SvcStatus;
  supply: number; // 계약 공급가
  vat: number; // 계약 부가세
  memo?: string;
  sched: SvcSched[];
  reports: SvcReport[];
  bills: SvcBill[];
  docs?: SvcDoc[]; // 행정서류 (예전 용역에는 없을 수 있어요)
};
export const SVC_STATUS = ['예정', '진행 중', '완료', '중단'] as const;
export type SvcStatus = (typeof SVC_STATUS)[number];

/** 부가세 기본값: 공급가의 10% (원 단위 버림) */
export const vatOf = (supply: number) => Math.floor((supply || 0) * 0.1);
export const won = (n: number) => `${Math.round(n || 0).toLocaleString('ko-KR')}원`;
/** 큰 금액 요약: 1억 2,300만원 */
export function manwon(n: number): string {
  const v = Math.round(n || 0);
  const eok = Math.floor(v / 1e8);
  const man = Math.round((v % 1e8) / 1e4);
  if (eok && man) return `${eok}억 ${man.toLocaleString('ko-KR')}만원`;
  if (eok) return `${eok}억원`;
  return `${man.toLocaleString('ko-KR')}만원`;
}

export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** 우리 기관 용역 목록 */
export function svcs(): Svc[] {
  return ((S.svcs || []) as Svc[]).filter((x) => x.org === S.view);
}
export const svcById = (id: string) => ((S.svcs || []) as Svc[]).find((x) => x.id === id);

/** 용역 한 건의 금액 합계: 계약·청구·입금·미수(청구했는데 아직 안 들어온 돈)·미청구(계약 중 아직 청구 안 한 돈) */
export function money(x: Svc) {
  const contract = { supply: x.supply || 0, vat: x.vat || 0, total: (x.supply || 0) + (x.vat || 0) };
  const billed = { supply: 0, vat: 0, total: 0 };
  const paid = { supply: 0, vat: 0, total: 0 };
  for (const b of x.bills || []) {
    billed.supply += b.supply || 0;
    billed.vat += b.vat || 0;
    if (b.paidDate) {
      paid.supply += b.supply || 0;
      paid.vat += b.vat || 0;
    }
  }
  billed.total = billed.supply + billed.vat;
  paid.total = paid.supply + paid.vat;
  return { contract, billed, paid, unpaid: billed.total - paid.total, unbilled: Math.max(0, contract.total - billed.total) };
}

/** 저장: S.svcs를 바꾸면 서버 저장은 알아서 따라가요 */
export function saveSvc(x: Svc): void {
  const list = (S.svcs || (S.svcs = [])) as Svc[];
  const i = list.findIndex((y) => y.id === x.id);
  if (i >= 0) list[i] = x;
  else list.unshift(x);
  render();
}
export function delSvc(id: string): void {
  S.svcs = ((S.svcs || []) as Svc[]).filter((x) => x.id !== id);
  for (const k of Object.keys(S.files || {})) if (k.startsWith(`svc|${id}|`)) delete S.files[k];
  render();
}

export function newSvc(): Svc {
  return { id: uid('sv'), org: S.view, name: '', client: '', clientContact: {}, owner: S.me, contractDate: TODAY, start: TODAY, end: '', status: '예정', supply: 0, vat: 0, sched: [], reports: [], bills: [], docs: [] };
}

/** 회사일정 달력에 넣을 용역 일정·보고서 마감 */
export function svcCalendarEvents(): any[] {
  const out: any[] = [];
  for (const x of svcs()) {
    if (x.status === '중단') continue;
    for (const s of x.sched || []) out.push({ id: 's_' + s.id, kind: s.kind === '회의' ? '회의' : '기타', start: s.date, end: s.date, title: `[용역] ${x.name} · ${s.title}`, pid: x.owner, auto: true });
    for (const r of x.reports || []) if (!r.submitted) out.push({ id: 'r_' + r.id, kind: '기타', start: r.due, end: r.due, title: `[용역] ${x.name} · ${r.title} 마감`, pid: x.owner, auto: true });
  }
  return out;
}

/** 첨부 파일 (보고서): S.files['svc|용역|보고서'] = FileRef {id,name,type,size} (platform/files.ts) */
export const fileKey = (svcId: string, repId: string) => `svc|${svcId}|${repId}`;

/** 시연용 예시 용역 (가상 데이터) */
export function seedSvcs(): Svc[] {
  const sa = 'sa';
  return [
    {
      id: 'sv1', org: sa, name: '스마트공장 수준진단 컨설팅', client: '(재)경기테크노파크', clientContact: { name: '오세진 책임', phone: '031-500-1234', email: 'sjoh@gtp.example' },
      owner: 'p4', contractDate: '2026-03-02', start: '2026-03-10', end: '2026-12-31', status: '진행 중', supply: 180000000, vat: 18000000,
      sched: [
        { id: 'sv1s1', date: '2026-03-17', title: '착수 회의', kind: '회의', done: true },
        { id: 'sv1s2', date: '2026-07-15', title: '현장 진단 (20개사)', kind: '과업', done: true },
        { id: 'sv1s3', date: '2026-12-16', title: '최종 보고회', kind: '회의' },
      ],
      reports: [
        { id: 'sv1r1', title: '착수보고서', due: '2026-03-31', submitted: '2026-03-28' },
        { id: 'sv1r2', title: '중간보고서', due: '2026-08-31', submitted: '2026-08-29' },
        { id: 'sv1r3', title: '최종보고서', due: '2026-12-24' },
      ],
      bills: [
        { id: 'sv1b1', billDate: '2026-03-20', supply: 54000000, vat: 5400000, invoice: true, paidDate: '2026-04-10', memo: '선금 30%' },
        { id: 'sv1b2', billDate: '2026-09-05', supply: 54000000, vat: 5400000, invoice: true, paidDate: '2026-09-30', memo: '중도금 30%' },
      ],
    },
    {
      id: 'sv2', org: sa, name: '지역 산업 인력수요 조사', client: '○○시청 일자리정책과', clientContact: { name: '한유리 주무관', phone: '02-2100-5678' },
      owner: 'p1', contractDate: '2026-05-12', start: '2026-05-15', end: '2026-11-30', status: '완료', supply: 45000000, vat: 4500000,
      sched: [
        { id: 'sv2s1', date: '2026-05-20', title: '착수 회의', kind: '회의', done: true },
        { id: 'sv2s2', date: '2026-09-01', title: '설문 조사 (1,200명)', kind: '과업', done: true },
      ],
      reports: [
        { id: 'sv2r1', title: '착수보고서', due: '2026-06-05', submitted: '2026-06-03' },
        { id: 'sv2r2', title: '최종보고서', due: '2026-11-30', submitted: '2026-11-27' },
      ],
      bills: [
        { id: 'sv2b1', billDate: '2026-06-10', supply: 13500000, vat: 1350000, invoice: true, paidDate: '2026-06-28', memo: '선금' },
        { id: 'sv2b2', billDate: '2026-12-01', supply: 31500000, vat: 3150000, invoice: true, memo: '잔금' },
      ],
    },
    {
      id: 'sv3', org: sa, name: '배터리 소재 시험분석 용역', client: '(주)한결에너지', clientContact: { name: '문지호 팀장', phone: '010-4321-8765', email: 'jhmoon@hangyeol.example' },
      owner: 'p2', contractDate: '2026-10-20', start: '2026-11-01', end: '2027-02-28', status: '진행 중', supply: 28000000, vat: 2800000,
      sched: [
        { id: 'sv3s1', date: '2026-11-05', title: '시료 인수', kind: '과업', done: true },
        { id: 'sv3s2', date: '2026-12-11', title: '중간 결과 협의', kind: '회의' },
      ],
      reports: [{ id: 'sv3r1', title: '시험성적서', due: '2027-02-20' }],
      bills: [{ id: 'sv3b1', billDate: '2026-11-03', supply: 8400000, vat: 840000, invoice: true, paidDate: '2026-11-20', memo: '선금 30%' }],
    },
    {
      id: 'sv4', org: sa, name: '2027 연구장비 활용 교육 운영', client: '한국○○진흥원', clientContact: { name: '최다은 선임' },
      owner: 'p4', contractDate: '', start: '2027-01-15', end: '2027-06-30', status: '예정', supply: 36000000, vat: 3600000,
      sched: [{ id: 'sv4s1', date: '2027-01-20', title: '착수 회의', kind: '회의' }], reports: [], bills: [],
    },
    {
      id: 'sv5', org: sa, name: '2025 기술사업화 타당성 평가', client: '(주)미래바이오', clientContact: { name: '서도윤 이사' },
      owner: 'p1', contractDate: '2025-08-01', start: '2025-08-01', end: '2025-12-15', status: '완료', supply: 22000000, vat: 2200000,
      sched: [], reports: [{ id: 'sv5r1', title: '평가보고서', due: '2025-12-15', submitted: '2025-12-12' }],
      bills: [{ id: 'sv5b1', billDate: '2025-12-15', supply: 22000000, vat: 2200000, invoice: true, paidDate: '2026-01-09' }],
    },
  ];
}
