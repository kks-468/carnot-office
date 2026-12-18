// 계정 정보: 관리자가 직원 비밀번호를 정해 주고(재설정)·아이디를 바꿔 주고, 직원은 내 비밀번호를 바꿔요.
// - 관리자가 정할 때: 6자 이상 (직원에게 바로 알려 주는 값)
// - 직원이 스스로 바꿀 때: 영문과 숫자를 섞어 8자 이상
import { A } from './actions';
import { S, render } from './state';
import { PW_OK } from './catalog';
import { LOGIN_RE } from './loginRule';
import { openModal, toast } from './runtime';
import { me, person } from './org';
import { api, type ApiError } from '../platform/api';
import { server } from '../platform/sync';

const msg = (e: unknown) => (e as ApiError)?.message || '잠시 뒤 다시 해 주세요.';

/** 다른 관리자 계정이면 아이디·비밀번호는 그 관리자만 바꿔요 (화면에서는 칸을 잠그고, 서버도 막아요) */
export function lockedAccount(p: { id: string; admin?: boolean }): boolean {
  return !!p.admin && p.id !== me()?.id;
}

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
    /** 관리자: 직원 정보 수정 창 (직원 계정 만들기 창을 지금 값으로 채워 수정 모드로 열어요) */
    acctEditAsk(x: string) {
      const p = person(x);
      if (!p) return;
      openModal('staff', { id: x }, {
        s_name: p.name || '',
        s_login: p.login || '',
        s_pw: '',
        s_unit: p.unit || '',
        s_level: p.level || '',
        s_role: p.role || '',
        s_email: p.email || '',
        s_student: !!(p.noIns && p.noRet),
      });
    },
    /**
     * 직원 정보 수정 저장. 화면은 입력만 확인하고, 최종 확인·권한은 서버가 해요.
     * - 아이디·이메일 → PUT /api/accounts/{id} (계정 표), 새 비밀번호 → POST /api/accounts/{id}/password
     * - 이름·부서·직위·직급·학생연구원 → 구성원 문서(자동 저장 /api/sync, 서버가 관리자만 허용)
     * 서버 저장이 먼저 성공해야 화면 값을 바꿔요 (중간에 실패하면 창에 이유를 보여주고 그대로 둬요).
     */
    async saveStaffEdit() {
      const f = S.f;
      const m = S.modal;
      const p = person(m.id);
      const name = String(f.s_name || '').trim();
      const login = String(f.s_login || '').trim().toLowerCase();
      const email = String(f.s_email || '').trim();
      const pw = String(f.s_pw || '').trim();
      const locked = lockedAccount(p);
      const hasAcct = !!p.login;
      m.err = !name
        ? '이름을 입력해 주세요.'
        : hasAcct && !LOGIN_RE.test(login)
          ? '아이디는 영문 소문자·숫자·점(.)으로 3자 이상 입력해 주세요.'
          : hasAcct && login !== p.login && S.people.some((x: any) => x.org === p.org && x.login === login)
            ? '이미 쓰는 아이디예요.'
            : pw && pw.length < 6
              ? '새 비밀번호는 6자 이상으로 정해 주세요. (비우면 그대로예요)'
              : '';
      if (m.err) return render();
      const loginChanged = hasAcct && !locked && login !== p.login;
      const emailChanged = email !== (p.email || '');
      try {
        if (server.on && hasAcct) {
          if (loginChanged || emailChanged) {
            const r = await api(`/api/accounts/${encodeURIComponent(p.id)}`, { method: 'PUT', body: { login: loginChanged ? login : null, email: emailChanged ? email : null } });
            p.login = r.login;
          }
          if (pw && !locked) await api(`/api/accounts/${encodeURIComponent(p.id)}/password`, { body: { password: pw } });
        } else {
          if (loginChanged) p.login = login;
          if (pw && !locked) {
            S.creds[p.id] = pw;
            delete S.temp?.[p.id];
          }
        }
        if (pw && !locked) p.acct = '활성';
        const st = f.s_student === 'on' || f.s_student === true;
        Object.assign(p, { name, unit: f.s_unit, level: f.s_level, role: String(f.s_role || '').trim() || p.role, email, noIns: st, noRet: st });
        S.modal = null;
        render();
        const notes = [loginChanged ? `아이디 ${p.login}` : '', pw && !locked ? '새 비밀번호' : ''].filter(Boolean);
        toast(notes.length ? `${name}님 정보를 고쳤어요. ${notes.join('·')} — 직원에게 알려 주세요. 다음 로그인부터 적용돼요.` : `${name}님 정보를 고쳤어요.`, notes.length ? 12000 : 4000);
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
