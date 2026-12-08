// 구독·용량 화면에서 함께 쓰는 표시 도우미 (운영자 콘솔 · 기관설정 → 구독·용량)

export type Plan = { id: string; name: string; pricePerUser: number; storagePerUserMb: number; extra10gbPrice: number; minUsers: number; active: boolean; sort: number; memo?: string };
export type Sub = {
  planId: string;
  planName: string;
  seats: number;
  extra10gb: number;
  status: string;
  effective: string;
  blocked: boolean;
  startedOn?: string;
  endsOn?: string;
  memo?: string;
  monthly: number;
  storageLimit: number;
  pricePerUser: number;
  storagePerUserMb: number;
  extra10gbPrice: number;
};
export type Usage = { users: number; storage: number };

export const won = (n: number) => `${Math.round(n || 0).toLocaleString('ko-KR')}원`;

export function bytes(n: number): string {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}

export const pctOf = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);

/** 상태 칩 색 */
export function statusChip(s: string): string {
  if (s === '사용 중') return 'good';
  if (s === '체험') return 'info';
  if (s === '결제 지남') return 'warn';
  return 'bad';
}

/** 월 요금 미리 계산 */
export const monthlyOf = (p: Plan | undefined, seats: number, extra: number) => (p ? seats * p.pricePerUser + extra * p.extra10gbPrice : 0);
export const limitOf = (p: Plan | undefined, seats: number, extra: number) => (p ? seats * p.storagePerUserMb * 1024 * 1024 + extra * 10 * 1024 ** 3 : 0);

export const dday = (d?: string) => {
  if (!d) return '';
  const diff = Math.round((new Date(d + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  return diff >= 0 ? `D-${diff}` : `${-diff}일 지남`;
};

/** 구독 범위: 업무지원·기관설정은 언제나, 나머지는 골라요 */
export const FEATURES: [string, string, string][] = [
  ['mail', '메일', '받은메일함·보낸메일함·메일 설정'],
  ['consortium', '연구단 관리', '연구단 제안관리·연구단 연구관리 (여러 기관 공동 과제)'],
  ['research', '연구 관리', '연구제안·연구행정·전문가·자료실'],
  ['service', '용역관리', '용역 일정·보고서·청구·입금, 매출 현황'],
];
