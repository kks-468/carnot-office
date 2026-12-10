// 열린 입력 창(S.modal)을 그려요. 창 종류(k)별 함수는 영역별 파일에 나눠 있어요:
// ProjectModals(과제·연구단·제안·성과) · WorkModals(업무지원·자료) · AccountModals(계정·사람) · ResearchModals(연구행정)
// 새 창을 만들 때는 알맞은 파일의 표에 `이름: (m, f) => …`를 한 줄 더하면 돼요.
import { S } from '../core/state';
import { WrapModal, type ModalFn } from './parts';
import { PROJECT_MODALS } from './ProjectModals';
import { WORK_MODALS } from './WorkModals';
import { ACCOUNT_MODALS } from './AccountModals';
import { RESEARCH_MODALS } from './ResearchModals';

const MODALS: Record<string, ModalFn> = { ...PROJECT_MODALS, ...WORK_MODALS, ...ACCOUNT_MODALS, ...RESEARCH_MODALS };

export function ModalHost() {
  const m = S.modal;
  if (!m) return null;
  const fn = MODALS[m.k];
  return fn ? fn(m, S.f) : <WrapModal t="" b="" act="" wide={false} />;
}

export { WrapModal } from './parts';
