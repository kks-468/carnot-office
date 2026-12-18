// 계정·사람 입력 창 (비밀번호·직원·구성원). 창 종류(S.modal.k) → 그 창을 그리는 함수. 버튼·입력은 data-* 속성으로 core/actions의 A와 연결돼요.
import type { ReactNode } from 'react';
import { orgCfg, person } from '../core/org';
import { lockedAccount } from '../core/pwActions';
import { S } from '../core/state';
import { ax } from '../ui/jsx';
import { Field, In } from '../ui/primitives';
import { WrapModal } from './parts';
import type { ModalFn } from './parts';

export const ACCOUNT_MODALS: Record<string, ModalFn> = {
  /** 직원 비밀번호 정하기 창 */
  acctPw: (m, f) => {
    const x = person(m.id);
    return (
      <WrapModal
        t={`${x.name}님 비밀번호 정하기`}
        act="acctPwSave"
        b={
          <>
            <p className="small muted" style={{ marginTop: 0 }}>
              새 비밀번호를 정하면 바로 그 비밀번호로 로그인할 수 있어요. 잠긴 계정과 임시 비밀번호도 풀려요. 정한 비밀번호는 직원에게 직접 알려 주세요.
            </p>
            <label className="field" htmlFor="f-ap_pw">
              <span>새 비밀번호 (6자 이상)</span>
              <In id="f-ap_pw" data-b="ap_pw" type="text" value={f.ap_pw || ''} autoComplete="off" />
            </label>
            <label className="field" htmlFor="f-ap_pw2">
              <span>한 번 더</span>
              <In id="f-ap_pw2" data-b="ap_pw2" type="text" value={f.ap_pw2 || ''} autoComplete="off" />
            </label>
          </>
        }
      />
    );
  },
  /** 비밀번호 바꾸기 창 */
  myPw: (_m, f) => {
    return (
      <WrapModal
        t="비밀번호 바꾸기"
        act="myPwSave"
        b={
          <>
            <label className="field" htmlFor="f-mp_cur">
              <span>지금 비밀번호</span>
              <In id="f-mp_cur" data-b="mp_cur" type="password" value={f.mp_cur || ''} autoComplete="current-password" />
            </label>
            <label className="field" htmlFor="f-mp_new">
              <span>새 비밀번호</span>
              <In id="f-mp_new" data-b="mp_new" type="password" value={f.mp_new || ''} autoComplete="new-password" />
              <small>영문과 숫자를 섞어 8자 이상</small>
            </label>
            <label className="field" htmlFor="f-mp_new2">
              <span>새 비밀번호 한 번 더</span>
              <In id="f-mp_new2" data-b="mp_new2" type="password" value={f.mp_new2 || ''} autoComplete="new-password" />
            </label>
            <p className="small muted">비밀번호를 잊었다면 기관 관리자에게 재설정을 요청해 주세요.</p>
          </>
        }
      />
    );
  },
  /** 직원 계정 삭제 창 */
  acctDel: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const x = person(m.id);
    const o = S.orgs[x.org];
    const ps = S.projects.filter((p) => p.members.includes(x.id) && !p.archived);
    t = '직원 계정 삭제';
    b = (
      <>
        <p
          style={{
            fontSize: '15px',
          }}
        >
          <b>{x.name}</b>님의 계정(
          <span className="num">
            {x.login || ''}@{o.code || ''}
          </span>
          )을 정말 삭제할까요?
        </p>
        <div className="notice warn">
          <ul
            style={{
              margin: 0,
              paddingLeft: '18px',
            }}
          >
            <li>삭제하면 이 아이디로 더는 로그인할 수 없고, 되돌릴 수 없어요.</li>
            {ps.length ? (
              <li>
                참여 중인 과제 {ps.length}건({ps.map((p) => p.short).join(', ')})의 구성원과 참여율에서 빠져요.
              </li>
            ) : null}
            <li>이미 등록된 집행·결재·업무보고 기록은 그대로 남아요.</li>
          </ul>
        </div>
        <p className="small muted">잠시 쓰지 않을 직원이라면 삭제 대신 ‘사용 중지’를 권해요.</p>
        <div className="row">
          <button className="btn" data-a="closeModal">
            취소
          </button>
          <button className="btn danger" data-a="acctDel" data-x={x.id}>
            삭제
          </button>
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={false} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 직원 계정 만들기 창 */
  /** 직원 계정 만들기 창. m.id가 있으면 같은 창으로 그 직원의 정보를 고쳐요 (아이디·비밀번호·이름·부서·직위·직급·이메일) */
  staff: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const oc = orgCfg(S.view);
    const o = S.orgs[S.view];
    const edit = m.id ? person(m.id) : null;
    const locked = edit ? lockedAccount(edit) : false;
    const hasAcct = !edit || !!edit.login;
    t = edit ? `${edit.name}님 정보 수정` : '직원 계정 만들기';
    act = edit ? 'saveStaffEdit' : 'saveStaff';
    b = (
      <>
        <div className="grid2">
          {
            <Field
              label={'이름'}
              name={'s_name'}
              {...{
                ph: '예: 홍길동',
              }}
            />
          }
          {hasAcct ? (
            <>
              <label className="field" htmlFor="f-s_login">
                <span>아이디</span>
                <In id="f-s_login" data-b="s_login" type="text" value={f.s_login || ''} placeholder="예: gildong.hong" autoComplete="off" spellCheck={false} {...ax(locked ? 'disabled' : '')} />
                <small>{edit && !locked && f.s_login !== edit.login ? `바꾸면 다음 로그인부터 새 아이디를 써요 (지금: ${edit.login})` : `로그인: 아이디@${o.code || ''}`}</small>
              </label>{' '}
              <label className="field" htmlFor="f-s_pw">
                <span>{edit ? '새 비밀번호' : '처음 비밀번호'}</span>
                <In id="f-s_pw" data-b="s_pw" type="text" value={f.s_pw || ''} placeholder={edit ? '바꿀 때만 6자 이상 (비우면 그대로)' : '6자 이상 (비우면 임시 비밀번호)'} autoComplete="off" {...ax(locked ? 'disabled' : '')} />
                <small>{edit ? '정하면 바로 그 비밀번호로 로그인해요. 잠긴 계정도 풀려요.' : '정해 주면 바로 로그인할 수 있어요. 직원은 로그인한 뒤 스스로 바꿀 수 있어요.'}</small>
              </label>{' '}
            </>
          ) : null}
          {
            <Field
              label={'부서'}
              name={'s_unit'}
              {...{
                options: (oc.units || []).map((u) => u.name),
              }}
            />
          }
          {
            <Field
              label={'직위'}
              name={'s_level'}
              {...{
                options: (oc.levels || []).map((l) => [l.k, l.n]),
              }}
            />
          }
          {
            <Field
              label={'직급'}
              name={'s_role'}
              {...{
                ph: '예: 선임연구원',
              }}
            />
          }
          {
            <Field
              label={'이메일'}
              name={'s_email'}
              {...{
                type: 'email',
                ph: '초대 메일을 받을 주소',
              }}
            />
          }
          {edit ? null : (
            <Field
              label={`${S.payYear}년 월 급여(원)`}
              name={'s_pay'}
              {...{
                type: 'number',
                step: 10000,
              }}
            />
          )}
        </div>
        <label className="check" htmlFor="f-s_student">
          <In id="f-s_student" type="checkbox" data-b="s_student" {...ax(f.s_student === true ? 'checked' : '')} />
          <span>학생연구원 (4대보험·퇴직급여 제외)</span>
        </label>
        {locked ? <p className="small muted">다른 관리자의 아이디·비밀번호는 그 관리자만 바꿀 수 있어요.</p> : null}
        {edit && hasAcct && !locked ? <p className="small muted">회사 메일을 쓰고 있다면 아이디를 바꿔도 메일 주소는 그대로예요. 급여는 ‘급여·인건비 기준’ 탭에서 고쳐요.</p> : null}
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 구성원 초대 창 */
  member: (_m, _f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '구성원 초대';
    act = 'saveMember';
    b = `${(<Field label={'이름'} name={'m_name2'} />)}${(<Field label={'소속'} name={'m_unit'} />)}${(
      <Field
        label={'역할'}
        name={'m_role'}
        {...{
          ph: '예: 연구원',
        }}
      />
    )}`;
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
};
