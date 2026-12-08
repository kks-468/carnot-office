// 구독 범위: 회사가 구독한 기능만 메뉴에 보여요. 업무지원·기관설정은 언제나.
import { S } from '../core/state';
import { server } from './sync';

export const ALL_FEATURES = ['mail', 'consortium', 'research', 'service'];

const MENU_FEATURE: Record<string, string> = {
  mailset: 'mail',
  teamProp: 'consortium',
  team: 'consortium',
  proposal: 'research',
  admin: 'research',
  expert: 'research',
  library: 'research',
  svc: 'service',
  svcRev: 'service',
};

export function features(): string[] {
  if (server.on) return (server.me as any)?.features ?? ALL_FEATURES;
  return S.demoFeatures ?? ALL_FEATURES;
}

export const hasFeature = (f: string) => features().includes(f);

/** 이 메뉴를 열 수 있나 (구독 범위로만 판단해요. 관리자 전용 메뉴는 따로) */
export function menuAllowed(key: string): boolean {
  const f = key.startsWith('mail:') ? 'mail' : MENU_FEATURE[key];
  return !f || hasFeature(f);
}
