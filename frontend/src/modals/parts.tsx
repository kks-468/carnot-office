// 입력 창 공통 부품: 창 틀(WrapModal), 새 과제 연차 입력, 참석자 고르기, 과제 유형 안내
import { expTitle } from '../core/meeting';
import { peopleOf, proj, visExp } from '../core/org';
import { npYears } from '../core/proposal';
import { S } from '../core/state';
import { ax, jn } from '../ui/jsx';
import { Field, In } from '../ui/primitives';

/** 창 하나를 그리는 함수: 열린 창 정보(m)와 입력값(S.f)을 받아 화면을 돌려줘요 */
export type ModalFn = (m: any, f: any) => any;

export function WrapModal({ t, b, act, wide }: any) {
  const style = wide ? ' style="max-width:860px"' : '';
  const okLbl = act === 'propYrDelDo' ? '삭제' : act === 'saveInvCode' ? '초대번호 만들기' : act === 'saveInvite' ? '초대 보내기' : null;
  if (!act)
    return (
      <div className="overlay" data-a="closeModal" data-self="1">
        <div className="modal" role="dialog" aria-modal="true" aria-label={t} {...ax(style)}>
          <div className="row between">
            <h2>{t}</h2>
            <button className="btn sm" data-a="closeModal">
              닫기
            </button>
          </div>
          {b}
        </div>
      </div>
    );
  return (
    <div className="overlay" data-a="closeModal" data-self="1">
      <form className="modal" noValidate role="dialog" aria-modal="true" aria-label={t} data-submit={act} {...ax(style)}>
        <h2>{t}</h2>
        {b}
        {S.modal.err ? (
          <p className="err" role="alert">
            {S.modal.err}
          </p>
        ) : null}
        <div className="row">
          <button type="button" className="btn" data-a="closeModal">
            취소
          </button>
          <button type="submit" className="btn primary">
            {okLbl || (act === 'saveForm' && S.modal.src === 'approval' ? '저장하고 결재 요청' : '저장')}
          </button>
        </div>
      </form>
    </div>
  );
}
export function NewProjYears({ f }: any) {
  const ys = npYears(f);
  const cur = Math.min(+f.n_cur || 1, ys.length);
  return (
    <>
      <div className="grid2">
        {
          <Field
            label={'총 연구기간'}
            name={'n_ny'}
            {...{
              options: Array.from(
                {
                  length: 9,
                },
                (_, i) => [String(i + 1), `${i + 1}차년도`],
              ),
              r: 1,
            }}
          />
        }
        {
          <Field
            label={'지금 진행 중인 차년도'}
            name={'n_cur'}
            {...{
              options: ys.map((y) => [String(y.no), `${y.no}차년도`]),
              r: 1,
            }}
          />
        }
      </div>
      <div
        className="tw"
        style={{
          margin: '-2px 0 6px',
        }}
      >
        <table>
          <thead>
            <tr>
              <th>차년도</th>
              <th>연구 시작일</th>
              <th>연구 종료일</th>
              <th>상태</th>
            </tr>
          </thead>
          <tbody>
            {jn(
              ys.map((y, _i) => (
                <tr key={_i}>
                  <td>{y.no}차년도</td>
                  <td>
                    <label>
                      <span hidden>{y.no}차년도 시작일</span>
                      <In
                        id={`f-${y.ks}`}
                        type="date"
                        data-b={y.ks}
                        data-r="1"
                        value={y.start || ''}
                        style={{
                          width: 'auto',
                        }}
                      />
                    </label>
                  </td>
                  <td>
                    <label>
                      <span hidden>{y.no}차년도 종료일</span>
                      <In
                        id={`f-${y.ke}`}
                        type="date"
                        data-b={y.ke}
                        data-r="1"
                        value={y.end || ''}
                        style={{
                          width: 'auto',
                        }}
                      />
                    </label>
                  </td>
                  <td>{y.no < cur ? <span className="chip">지난 연차</span> : y.no === cur ? <span className="chip good">진행 중</span> : <span className="chip">예정</span>}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function AttField({ fm, e, k }: any) {
  const isIn = k === 'in';
  const L = isIn ? fm.inn : fm.ext;
  const p = proj(e.proj);
  const opts = isIn
    ? (() => {
        const team = peopleOf(p).filter((x) => x.org === e.org && !L.some((y) => y.id === x.id));
        const rest = S.people.filter((x) => x.org === e.org && !x.admin && x.acct !== '가입 신청' && !team.includes(x) && !L.some((y) => y.id === x.id));
        return `${
          team.length ? (
            <optgroup label="이 과제 참여 인원">
              {jn(
                team.map((x, _i) => (
                  <option key={_i} value={x.id}>
                    {x.name} · {x.role || ''} · {x.unit || ''}
                  </option>
                )),
              )}
            </optgroup>
          ) : null
        }${
          rest.length ? (
            <optgroup label="그 외 우리 기관 직원">
              {jn(
                rest.map((x, _i) => (
                  <option key={_i} value={x.id}>
                    {x.name} · {x.role || ''} · {x.unit || ''}
                  </option>
                )),
              )}
            </optgroup>
          ) : null
        }`;
      })()
    : (() => {
        const gs: any = {};
        visExp()
          .filter((x) => !L.some((y) => y.id === x.id))
          .forEach((x) => {
            (gs[x.group || '전문가'] = gs[x.group || '전문가'] || []).push(x);
          });
        return jn(
          Object.entries(gs).map(([g, xs], _i) => (
            <optgroup key={_i} label={g}>
              {jn(
                xs.map((x, _i) => (
                  <option key={_i} value={x.id}>
                    {x.name} · {x.org || ''} {expTitle(x) || ''}
                  </option>
                )),
              )}
            </optgroup>
          )),
        );
      })();
  return (
    <div
      className="field"
      style={{
        gridColumn: '1/-1',
      }}
    >
      <span>
        {isIn ? '참석자 · 내부 인원' : '참석자 · 외부 전문가'} <small>{L.length}명</small>
      </span>
      <div
        className="pchips"
        style={{
          minHeight: '26px',
        }}
      >
        {jn(
          L.map((x, j) => (
            <span key={j} className={`pchip ${isIn ? '' : 'exp'}`}>
              {x.name}
              {x.id ? null : (
                <>
                  {' '}
                  <small>직접 입력</small>
                </>
              )}
              <button type="button" data-a="ffAttRm" data-x={`${k}|${j}`} aria-label={`${x.name} 빼기`}>
                ×
              </button>
            </span>
          )),
        ) || <span className="small muted">{isIn ? '아직 없어요' : '없음 (외부 전문가가 없으면 비워 두세요)'}</span>}
      </div>
      <div
        className="row"
        style={{
          flexWrap: 'wrap',
          gap: '6px',
          marginTop: '4px',
        }}
      >
        <label>
          <span hidden>{isIn ? '내부 인원' : '외부 전문가'} 고르기</span>
          <In
            as="select"
            id={`ffatt-${k}`}
            data-ffatt={k}
            style={{
              width: 'auto',
              maxWidth: '300px',
            }}
          >
            <option value="">{isIn ? '+ 직원에서 고르기' : '+ 전문가 관리에서 고르기'}</option>
            {opts}
          </In>
        </label>{' '}
        <label
          style={{
            flex: '1',
            minWidth: '160px',
          }}
        >
          <span hidden>직접 입력</span>
          <In id={`ffadd-${k}`} type="text" data-ffadd={k} placeholder={isIn ? '직접 입력 (예: 홍길동 연구원)' : '직접 입력 (예: 김OO 교수, OO대)'} />
        </label>
        <button type="button" className="btn sm" data-a="ffAttAdd" data-x={k}>
          추가
        </button>
      </div>
    </div>
  );
}
export const consHint = (v) =>
  v === 'cons' ? '연구단 관리에 함께 뜨고, 연구단 코드로 다른 기관의 참여 신청을 받을 수 있어요.' : '연구 관리에서만 보여요. 나중에 총괄관리에서 연구단 과제로 바꿀 수 있어요.';
