// 비밀번호: 관리자가 직원 비밀번호를 정해 주고(재설정), 직원은 내 비밀번호를 바꿔요.
// - 관리자가 정할 때: 6자 이상 (직원에게 바로 알려 주는 값)
// - 직원이 스스로 바꿀 때: 영문과 숫자를 섞어 8자 이상
import { A } from './actions';
import { S, render } from './state';
import { PW_OK } from './catalog';
import { openModal, toast } from './runtime';
import { person } from './org';
import { api, type ApiError } from '../platform/api';
import { server } from '../platform/sync';

const msg = (e: unknown) => (e as ApiError)?.message || '잠시 뒤 다시 해 주세요.';

export function installPwActions(): void {
  Object.assign(A, {
    /** 관리자: 직원 비밀번호 정하기 창 */
    acctPwAsk(x: string) {
      openModal('acctPw', { id: x }, { ap_pw: '', ap_pw2: '' });
    },
    async acctPwSave() {
      const f = S.f;
      const m = S.modal;
      const p = person(m.id);
      const pw = f.ap_pw || '';
      m.err = pw.length < 6 ? '비밀번호는 6자 이상으로 정해 주세요.' : pw !== f.ap_pw2 ? '두 비밀번호가 달라요.' : '';
      if (m.err) return render();
      try {
        if (server.on) await api(`/api/accounts/${encodeURIComponent(p.id)}/password`, { body: { password: pw } });
        else {
          S.creds[p.id] = pw;
          delete S.temp?.[p.id];
        }
        p.acct = '활성';
        S.modal = null;
        render();
        toast(`${p.name}님 비밀번호를 정했어요. 직원에게 알려 주세요. 직원은 로그인한 뒤 ‘비밀번호 바꾸기’로 바꿀 수 있어요.`, 12000);
      } catch (e) {
        m.err = msg(e);
        render();
      }
    },
    /** 직원: 내 비밀번호 바꾸기 창 */
    myPwAsk() {
      openModal('myPw', {}, { mp_cur: '', mp_new: '', mp_new2: '' });
    },
    async myPwSave() {
      const f = S.f;
      const m = S.modal;
      m.err = !f.mp_cur ? '지금 비밀번호를 넣어 주세요.' : !PW_OK(f.mp_new) ? '새 비밀번호는 영문과 숫자를 섞어 8자 이상이에요.' : f.mp_new !== f.mp_new2 ? '새 비밀번호 두 칸이 달라요.' : '';
      if (m.err) return render();
      try {
        if (server.on) await api('/api/auth/password', { body: { current: f.mp_cur, next: f.mp_new } });
        else {
          const now = S.creds[S.me] || 'demo1234';
          if (now !== f.mp_cur) throw { message: '지금 비밀번호가 맞지 않아요.' };
          S.creds[S.me] = f.mp_new;
        }
        S.modal = null;
        render();
        toast('비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 써 주세요.');
      } catch (e) {
        m.err = msg(e);
        render();
      }
    },
  });
}
