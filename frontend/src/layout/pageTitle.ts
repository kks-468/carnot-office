// 브라우저 탭 제목: 탭을 여러 개 열어도 무엇인지 알 수 있게 "메뉴 · 회사 | 카르노오피스" 순서로 써요.
// 탭이 좁으면 뒤부터 잘리니 가장 중요한 메뉴 이름을 앞에 둬요. (App.tsx가 그릴 때마다 맞춰요)
import { MENU_NAME } from '../core/catalog';

/** 서비스 이름 (탭 제목 끝) */
export const BRAND = '카르노오피스';

type TitleState = { signup?: unknown; inquiry?: unknown; auth?: unknown; menu?: string; view?: string; orgs?: Record<string, { name?: string; short?: string }> };

/** 지금 화면의 탭 제목 */
export function pageTitle(s: TitleState): string {
  if (s.signup) return `기관 가입 | ${BRAND}`;
  if (s.inquiry && !s.auth) return `도입 문의 | ${BRAND}`;
  if (!s.auth) return `${BRAND} — 연구행정 그룹웨어`;
  const menu = (s.menu && (MENU_NAME as Record<string, string>)[s.menu]) || '홈';
  const o = s.view ? s.orgs?.[s.view] : undefined;
  const org = o?.short || o?.name || '';
  return org ? `${menu} · ${org} | ${BRAND}` : `${menu} | ${BRAND}`;
}
