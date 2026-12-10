// 과제·연구단·제안·성과 입력 창. 창 종류(S.modal.k) → 그 창을 그리는 함수. 버튼·입력은 data-* 속성으로 core/actions의 A와 연결돼요.
import type { ReactNode } from 'react';
import { allocText, curY, inY, yLabel } from '../core/budget';
import { CONS_OPTS, ITEMS, PERF_KINDS, TODAY } from '../core/catalog';
import { evSum } from '../core/evidence';
import { part, proj, sortParts, unitOpts } from '../core/org';
import { canPerfOrg, findInv, gYear, invState, perfOrgs, perfYears } from '../core/perf';
import { propCalc, propTotal, propYearsOf } from '../core/proposal';
import { S } from '../core/state';
import { fdate, sum, won, ymAdd } from '../core/util';
import { PropTable } from '../pages/proposal/PropParts';
import { MinFld } from '../ui/Picker';
import { ax, jb, jn } from '../ui/jsx';
import { Field, In } from '../ui/primitives';
import { WrapModal, NewProjYears, consHint } from './parts';
import type { ModalFn } from './parts';

export const PROJECT_MODALS: Record<string, ModalFn> = {
  /** 새 과제 등록 창 */
  project: (_m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '새 과제 등록';
    act = 'saveProject';
    b = (
      <>
        {
          <Field
            label={'과제 유형'}
            name={'n_cons'}
            {...{
              options: CONS_OPTS,
              r: 1,
            }}
          />
        }
        <p
          className="small muted"
          style={{
            margin: '-6px 0 4px',
          }}
        >
          {consHint(f.n_cons)}
        </p>
        <div className="field">
          <span>사업 구분</span>
          <div className="seg" role="group" aria-label="사업 구분">
            {jn(
              ['연구', '용역'].map((k, _i) => (
                <button key={_i} type="button" data-a="nKind" data-x={k} aria-pressed={(f.n_kind || '연구') === k}>
                  {k} 과제
                </button>
              )),
            )}
          </div>
        </div>
        {
          <Field
            label={'사업명'}
            name={'n_name'}
            {...{
              ph: '예: 고효율 수전해 촉매 개발',
            }}
          />
        }
        <div className="grid2">
          {<MinFld name={'n_min'} />}
          {
            <Field
              label={'관리팀 (조직도)'}
              name={'n_team'}
              {...{
                options: unitOpts(),
              }}
            />
          }
        </div>
        {<NewProjYears f={f} />}
        <p className="small muted">
          전체 차년도의 연구 시작일·종료일을 미리 넣어 두면 연차를 마감할 때 다음 차년도 기간이 자동으로 이어져요. 1차년도 시작일을 바꾸면 손대지 않은 칸은 따라서 바뀌어요. 비목별 예산은 과제를 만든
          뒤 총괄관리의 ‘예산 편성’에서 넣어요.
        </p>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 예산 편성 창 */
  budget: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '', wide = false;
    const p = proj(m.id);
    const total = +f.n_total || 0;
    const ac = sum(ITEMS.map((i) => +f['b_' + i] || 0)),
      ak = sum(ITEMS.map((i) => +f['k_' + i] || 0)),
      al = ac + ak;
    const cy = curY(p);
    t = `예산 편성 · ${p.short}${cy ? ' ' + cy.no + '차년도' : ''}`;
    act = 'saveBudget';
    wide = true;
    b = (
      <>
        <p className="small muted">
          {S.orgs[S.view].name}의 {cy ? yLabel(cy) : '당해'} 비목별 예산이에요. 협약서·사업계획서 금액을 현금과 현물로 나눠 넣어 주세요. 현물은 기관부담 중 기존 인력 인건비, 보유 장비 활용 등이에요.
        </p>
        <div className="grid2">
          {
            <Field
              label={'당해 사업비(원) · 선택'}
              name={'n_total'}
              {...{
                type: 'number',
              }}
            />
          }
          <div
            className="field"
            style={{
              alignSelf: 'end',
            }}
          >
            <button type="button" className="btn" data-a="fillRatio" {...ax(total ? '' : 'disabled')}>
              현금을 예시 비율로 채우기
            </button>
          </div>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>비목</th>
                <th className="r">현금(원)</th>
                <th className="r">현물(원)</th>
              </tr>
            </thead>
            <tbody>
              {jn(
                ITEMS.map((i, _i) => (
                  <tr key={_i}>
                    <td>{i}</td>
                    {jn(
                      ['b', 'k'].map((x, _i) => (
                        <td key={_i} className="r">
                          <label>
                            <span hidden>
                              {i} {x === 'b' ? '현금' : '현물'}
                            </span>
                            <In
                              id={`f-${x}_${i}`}
                              type="number"
                              data-b={`${x}_${i}`}
                              value={f[x + '_' + i] || ''}
                              style={{
                                width: '150px',
                                textAlign: 'right',
                              }}
                              step="1000000"
                            />
                          </label>
                        </td>
                      )),
                    )}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        <p
          id="allocSum"
          className={`small ${!total || al === total ? 'muted' : 'err'} num`}
          style={{
            marginTop: '8px',
          }}
        >
          {allocText(ac, ak, total)}
        </p>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={wide} />;
  },
  /** 연차 마감 창 */
  yearClose: (m, f) => {
    let t: string = '', b: ReactNode = '';
    const p = proj(m.id);
    const cy = curY(p);
    const es = S.entries.filter((e) => e.proj === p.id && inY(e, cy));
    const miss = es.filter((e) => !evSum(e).ok);
    const pend = S.appr.filter((a) => a.status === '진행' && a.link && es.some((e) => e.id === a.link.e));
    const nx = p.years.find((z) => z.no === cy.no + 1);
    const warns = [
      [TODAY < cy.end, `연차 기간이 ${fdate(cy.end)}까지 남아 있어요. 미리 마감하면 그 뒤 집행은 다음 연차로 잡혀요`],
      [miss.length, `증빙이 미비한 집행 ${miss.length}건`],
      [pend.length, `진행 중인 결재 ${pend.length}건`],
    ].filter((x) => x[0]);
    t = `${cy.no}차년도 마감`;
    b = (
      <>
        <p>
          <b>{p.name}</b>
        </p>
        <dl
          className="kv"
          style={{
            gridTemplateColumns: '90px 1fr',
            fontSize: '13.5px',
          }}
        >
          <dt>마감 연차</dt>
          <dd className="num">{yLabel(cy)}</dd>
          <dt>다음 연차</dt>
          <dd className="num">
            {cy.no + 1}차년도
            {nx?.plan ? (
              <>
                {' '}
                <span className="chip info">제안 편성 예산 있음</span>
              </>
            ) : null}
          </dd>
        </dl>
        <div className="grid2">
          {
            <Field
              label={`${cy.no + 1}차년도 시작일`}
              name={'yc_ns'}
              {...{
                type: 'date',
              }}
            />
          }
          {
            <Field
              label={`${cy.no + 1}차년도 종료일`}
              name={'yc_ne'}
              {...{
                type: 'date',
              }}
            />
          }
        </div>
        <dl
          className="kv"
          style={{
            display: 'none',
          }}
        />
        <div className="stats">
          <div>
            <span>집행</span>
            <strong>{es.length}건</strong>
          </div>
          <div>
            <span>집행액</span>
            <strong>{won(sum(es.map((e) => e.amount)))}</strong>
          </div>
          <div className={miss.length ? 'bad' : ''}>
            <span>증빙 미비</span>
            <strong>{miss.length}건</strong>
          </div>
        </div>
        {warns.length ? (
          <div className="notice warn">
            <b>마감 전에 확인해 주세요.</b>
            <ul
              style={{
                margin: '6px 0 0',
                paddingLeft: '18px',
              }}
            >
              {jn(warns.map((w, _i) => <li key={_i}>{w[1]}</li>))}
            </ul>
            <p
              className="small"
              style={{
                marginTop: '6px',
              }}
            >
              그대로 마감해도 자료실에서 열람·내려받기는 돼요. 다만 RCMS 정산 전에 채워 두는 게 좋아요.
            </p>
          </div>
        ) : (
          <div className="notice good">증빙과 결재가 모두 정리됐어요.</div>
        )}
        <ul
          className="small"
          style={{
            paddingLeft: '18px',
            margin: '8px 0',
          }}
        >
          <li>{cy.no}차년도 예산·월별 계획·집행·증빙이 자료실 ‘연차 정산 자료’로 묶여요.</li>
          <li>
            {nx?.plan
              ? `${cy.no + 1}차년도 예산은 제안 때 편성한 금액으로 채워져요. 협약 금액과 다르면 총괄관리에서 고쳐 주세요.`
              : `${cy.no + 1}차년도는 예산이 비어 있는 상태로 시작해요. 총괄관리에서 예산을 편성해 주세요.`}
          </li>
          <li>참여연구원·회의 일정·전문가는 그대로 이어져요.</li>
        </ul>
        <label className="check" htmlFor="yc-ok">
          <In id="yc-ok" type="checkbox" data-b="yc_ok" {...ax(f.yc_ok ? 'checked' : '')} />
          <span>
            {cy.no}차년도를 마감하고 {cy.no + 1}차년도를 시작해요.
          </span>
        </label>{' '}
        {m.err ? (
          <p className="err" role="alert">
            {m.err}
          </p>
        ) : null}
        <div className="row">
          <button className="btn" data-a="closeModal">
            취소
          </button>
          <button className="btn primary" data-a="yearDo" data-x={p.id}>
            마감하고 다음 연차 시작
          </button>
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={false} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 연구단 과제 참여 창 */
  join: (_m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    if (findInv(f.j_code)) {
      const { p: ip, v } = findInv(f.j_code);
      const st = invState(v);
      const L = ip.parts.find((x) => x.role === '주관');
      const already = part(ip, S.view);
      t = '연구단 과제 참여';
      act = 'saveJoin';
      b = (
        <>
          {
            <Field
              label={'연구단 코드 또는 초대번호'}
              name={'j_code'}
              {...{
                ph: '예: CN-B41M 또는 INV-XXXX-XXXX',
                r: 1,
              }}
            />
          }
          <div className={`notice ${st !== 'ok' || already?.status === '수락' ? 'warn' : 'good'}`}>
            <b>초대번호 확인</b> · {ip.name}
            <br />
            <span className="small">
              총괄 {S.orgs[L.org].name} · 구분 {v.tier} · 역할 {v.role}로 들어가요.
            </span>
            <br />
            <span className="small">
              {st === 'used'
                ? '이미 사용한 번호예요.'
                : st === 'revoked'
                  ? '총괄기관이 폐기한 번호예요.'
                  : st === 'expired'
                    ? `${fdate(v.exp)}에 만료된 번호예요.`
                    : already?.status === '수락'
                      ? '이미 참여 중인 과제예요.'
                      : '승인 없이 바로 참여하고, 번호는 사용 처리돼요.'}
            </span>
          </div>
        </>
      );
    } else {
      t = '연구단 과제 참여 신청';
      act = 'saveJoin';
      const code = String(f.j_code || '')
        .trim()
        .toUpperCase();
      const hit = S.projects.find((p) => p.code === code && !p.archived && p.consortium);
      const L = hit && hit.parts.find((x) => x.role === '주관');
      const already = hit && part(hit, S.view);
      b = (
        <>
          {
            <Field
              label={'연구단 코드 또는 초대번호'}
              name={'j_code'}
              {...{
                ph: '예: CN-B41M 또는 INV-XXXX-XXXX',
                r: 1,
              }}
            />
          }
          <p className="small muted">
            총괄기관에서 받은 코드를 넣으면 승인 후 참여해요. 1회용 초대번호를 받았다면 넣는 즉시 참여해요. 시연 코드:{' '}
            {jb(
              S.projects
                .filter((p) => !p.archived && p.code && p.consortium)
                .map((p, _i) => (
                  <button key={_i} type="button" className="linkbtn" data-a="jFill" data-x={p.code}>
                    {p.code}
                  </button>
                )),
              ' · ',
            )}
          </p>
          {hit ? (
            <div className={`notice ${already ? 'warn' : ''}`}>
              <b>{hit.name}</b>
              <br />
              <span className="small">
                {hit.ministry} · 총괄 {S.orgs[L.org].name} · {hit.phase} 단계
              </span>
              {already ? (
                <>
                  <br />
                  <span className="small">이미 {already.status === '수락' ? '참여 중' : already.status}인 과제예요.</span>
                </>
              ) : null}
            </div>
          ) : code.length >= 7 ? (
            <div className="notice warn">코드에 맞는 과제가 없어요.</div>
          ) : null}
          <div className="grid2">
            {
              <Field
                label={'희망 구분'}
                name={'j_tier'}
                {...{
                  options: ['1세부', '2세부', '3세부', '총괄'],
                }}
              />
            }
            {
              <Field
                label={'희망 역할'}
                name={'j_role'}
                {...{
                  options: ['참여', '세부주관'],
                }}
              />
            }
          </div>
          {
            <Field
              label={'신청 메시지'}
              name={'j_msg'}
              {...{
                ph: '예: 1세부 공정 실증 담당으로 참여하려고 해요.',
              }}
            />
          }
          <p className="small muted">총괄기관이 승인하면 이 과제만 우리 기관과 공유돼요. 다른 과제나 우리 기관의 세부 집행은 공유되지 않아요.</p>
        </>
      );
    }
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 연구단 일정 창 */
  tev: (m, _f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const p = proj(m.id);
    t = `연구단 일정 · ${p.short || p.name}`;
    act = 'saveTev';
    b = (
      <>
        <div className="grid2">
          {
            <Field
              label={'날짜'}
              name={'tv_date'}
              {...{
                type: 'date',
              }}
            />
          }
          {
            <Field
              label={'구분'}
              name={'tv_kind'}
              {...{
                options: ['워크숍', '회의', '보고서 마감', '평가', '기타'],
              }}
            />
          }
        </div>
        {
          <Field
            label={'내용'}
            name={'tv_title'}
            {...{
              ph: '예: 2차년도 중간 점검 워크숍',
            }}
          />
        }
        <p className="small muted">연구단 모든 기관의 일정·회의 탭에 보여요.</p>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 연구단 자료 수집 요청 창 */
  col: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const p = proj(m.id);
    const pk = m.kind === 'prop';
    t = pk ? '제안서 양식 올리기' : '보고서 취합 요청';
    act = 'saveCol';
    b = (
      <>
        {
          <Field
            label={'제목'}
            name={'c_title'}
            {...{
              ph: pk ? '예: 세부과제별 제안서 작성 양식' : '예: 2차년도 연차실적보고서 취합',
            }}
          />
        }
        {
          <Field
            label={'제출 마감'}
            name={'c_due'}
            {...{
              type: 'date',
            }}
          />
        }{' '}
        <label className="field" htmlFor="c-tpl">
          <span>
            양식 파일 <small>각 기관이 내려받아 채울 양식이에요 (선택)</small>
          </span>
          <In id="c-tpl" type="file" data-a-change="colTpl" />
          {f.c_tpl ? <small>{f.c_tpl}</small> : null}
        </label>
        <p className="small muted">
          올리면 {p.parts.filter((q) => q.status === '수락').length}개 기관의 {pk ? '제안서 취합' : '연차별 보고서'} 탭에 나타나고, 마감일이 연구단 일정에도 들어가요.
        </p>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 새 제안 과제 창 */
  proposal: (_m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '새 제안 과제';
    act = 'saveProposal';
    b = (
      <>
        {
          <Field
            label={'과제 유형'}
            name={'pr_cons'}
            {...{
              options: CONS_OPTS,
              r: 1,
            }}
          />
        }
        <p
          className="small muted"
          style={{
            margin: '-6px 0 4px',
          }}
        >
          {consHint(f.pr_cons)}
        </p>
        {
          <Field
            label={'과제명'}
            name={'pr_name'}
            {...{
              ph: '예: 수소 저장용 고분자 복합소재 개발',
            }}
          />
        }
        {
          <Field
            label={'공고·사업명'}
            name={'pr_call'}
            {...{
              ph: '예: 2027년 소재부품기술개발사업',
            }}
          />
        }
        <div className="grid2">
          {<MinFld name={'pr_min'} />}
          {
            <Field
              label={'관리팀 (조직도)'}
              name={'pr_team'}
              {...{
                options: unitOpts(),
              }}
            />
          }
          {
            <Field
              label={'총 연구기간'}
              name={'pr_n'}
              {...{
                options: Array.from(
                  {
                    length: 9,
                  },
                  (_, i) => [String(i + 1), `${i + 1}차년도`],
                ),
              }}
            />
          }
          {
            <Field
              label={'제안 마감'}
              name={'pr_due'}
              {...{
                type: 'date',
              }}
            />
          }
          {
            <Field
              label={'사업 시작(예정)'}
              name={'pr_start'}
              {...{
                type: 'date',
              }}
            />
          }
          {
            <Field
              label={'사업 종료(예정)'}
              name={'pr_end'}
              {...{
                type: 'date',
              }}
            />
          }
        </div>
        <p className="small muted">
          {f.pr_cons === 'cons' ? '우리 기관이 총괄주관으로 만들어져요. 연구단 코드가 생기니 함께할 기관에 알려 주면 참여 신청을 받을 수 있어요.' : '우리 기관 단독 제안으로 만들어져요.'}
        </p>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 선정 · 추진 단계로 전환 창 */
  propGo: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const p = proj(m.id);
    const ps = p.parts.filter((q) => q.status === '수락');
    const notOk = ps.filter((q) => !propTotal(p, q.org).ok);
    const overAll = ps.flatMap((q) => propCalc(p, q.org, 0).st.filter((s) => s.left < s.rate));
    t = '선정 · 추진 단계로 전환';
    b = (
      <>
        <p>
          <b>{p.name}</b>{' '}
          <span className="small muted">
            {fdate(p.start)}~{fdate(p.end)}
          </span>
        </p>
        {<PropTable p={p} />}{' '}
        {notOk.length ? (
          <div className="notice warn">편성이 끝나지 않은 기관이 있어요: {notOk.map((q) => S.orgs[q.org].short).join(', ')}. 그대로 전환하면 지금 편성 값으로 예산이 들어가요.</div>
        ) : (
          <div className="notice good">모든 기관 편성이 재원 구성과 일치해요.</div>
        )}{' '}
        {overAll.length ? <div className="notice bad">참여율 초과: {overAll.map((s) => `${s.x.name} 남은 ${s.left}% · 제안 ${s.rate}%`).join(', ')}. 전환하면 총 참여율이 100%를 넘어요.</div> : null}
        <ul
          className="small"
          style={{
            paddingLeft: '18px',
            margin: '8px 0',
          }}
        >
          <li>1차년도 편성이 지금 예산으로 들어가고, 2차년도 이후 편성은 각 연차 예산 계획으로 저장돼요. 연차를 마감하면 다음 연차 예산이 자동으로 채워져요.</li>
          <li>연차 기간(총 {propYearsOf(p).length}차년도)이 연구행정의 연차 관리로 그대로 넘어가요.</li>
          <li>제안 인건비의 참여율과 현금·현물 구분이 과제 인건비(참여율)로 넘어가요.</li>
          <li>
            연구행정 관리에 과제가 생기고,{' '}
            {p.consortium ? (
              <>
                과제가 <b>연구단 제안관리 → 연구단 연구관리</b>로 옮겨져요. 기관별 성과 목표는 연구관리의 성과로, 제안서 취합 자료는 그대로 남아요.
              </>
            ) : (
              '과제가 추진 단계로 바뀌어요.'
            )}
          </li>
        </ul>
        <div className="row">
          <button className="btn" data-a="closeModal">
            취소
          </button>
          <button className="btn primary" data-a="propGoDo" data-x={`${p.id}|${m.from || ''}`}>
            {p.consortium ? '연구단 연구관리로 전환' : '추진 단계로 전환'}
          </button>
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={true} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 참여기관 초대 창 */
  invite: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '참여기관 초대';
    act = 'saveInvite';
    const hit = Object.values(S.orgs).find((o) => o.number === f.i_no && !o.hidden);
    const ip = proj(m.id);
    const qq = String(f.i_q || '').trim();
    const cand = Object.entries(S.orgs).filter(([k, o]) => !o.hidden && !part(ip, k) && (!qq || o.name.includes(qq) || o.short.includes(qq) || o.number.includes(qq)));
    b = (
      <>
        {
          <Field
            label={'플랫폼 가입 기관 찾기'}
            name={'i_q'}
            {...{
              ph: '기관 이름이나 번호',
              r: 1,
            }}
          />
        }
        <div
          className="tw"
          style={{
            maxHeight: '180px',
            margin: '-4px 0 10px',
          }}
        >
          <table>
            <tbody>
              {jn(
                cand.slice(0, 8).map(([, o], _i) => (
                  <tr key={_i}>
                    <td>
                      {o.name}
                      <br />
                      <span className="small muted">
                        {o.type || ''} · {o.number}
                      </span>
                    </td>
                    <td className="r">
                      <button type="button" className={`btn sm ${f.i_no === o.number ? 'primary' : ''}`} data-a="iFill" data-x={o.number}>
                        {f.i_no === o.number ? '선택됨' : '선택'}
                      </button>
                    </td>
                  </tr>
                )),
              ) || (
                <tr>
                  <td className="muted small">찾는 기관이 없어요. 가입 전이면 1회용 초대번호를 보내 주세요.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <label className="field" htmlFor="i_no">
          <span>사업자등록번호 또는 고유번호</span>
          <In id="i_no" type="text" inputMode="numeric" data-no="i_no" value={f.i_no || ''} placeholder="000-00-00000" />
        </label>
        <p className="small muted">
          시연 번호:{' '}
          <button type="button" className="linkbtn" data-a="iFill" data-x="333-86-77889">
            누리테크(주)
          </button>
        </p>
        {hit ? (
          <div className="notice">
            가입된 기관: <b>{hit.name}</b> · 초대하면 그 기관의 연구단 과제 화면에 수락 버튼이 떠요.
          </div>
        ) : null}
        <div className="grid2">
          {
            <Field
              label={'구분'}
              name={'i_tier'}
              {...{
                options: ['1세부', '2세부', '3세부', '총괄'],
              }}
            />
          }
          {
            <Field
              label={'역할'}
              name={'i_role'}
              {...{
                options: ['참여', '세부주관'],
              }}
            />
          }
        </div>
        {
          <Field
            label={'배정 사업비(원)'}
            name={'i_amount'}
            {...{
              type: 'number',
            }}
          />
        }
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 1회용 초대번호 만들기 창 */
  invcode: (m, _f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const ip = proj(m.id);
    t = '1회용 초대번호 만들기';
    act = 'saveInvCode';
    b = (
      <>
        <p className="small muted">
          <b>{ip.name}</b> 연구단에 들어올 기관에 보낼 번호예요. 받은 기관이 <b>연구단 과제 → 참여 신청</b>에 번호를 넣으면 승인 없이 바로 참여하고, 번호는 그 즉시 사용 처리돼요.
        </p>
        <div className="grid2">
          {
            <Field
              label={'구분'}
              name={'ic_tier'}
              {...{
                options: ['1세부', '2세부', '3세부', '총괄'],
              }}
            />
          }
          {
            <Field
              label={'역할'}
              name={'ic_role'}
              {...{
                options: ['참여', '세부주관'],
              }}
            />
          }
        </div>
        <div className="grid2">
          {
            <Field
              label={'보낼 곳 메모 (선택)'}
              name={'ic_memo'}
              {...{
                ph: '예: 누리테크 김연구 책임',
              }}
            />
          }
          {
            <Field
              label={'유효 기간'}
              name={'ic_days'}
              {...{
                options: [
                  ['7', '7일'],
                  ['14', '14일'],
                  ['30', '30일'],
                ],
              }}
            />
          }
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 연구단 과업 창 */
  gtask: (m, _f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const p = proj(m.id);
    const y = gYear(p);
    const os = sortParts(p.parts.filter((x) => x.status === '수락'))
      .map((q) => q.org)
      .filter((o) => canPerfOrg(p, o));
    t = m.tid ? '세부 연구 수정' : '세부 연구 추가';
    act = 'saveGTask';
    const opts = Array.from(
      {
        length: Math.max(24, (p.years || []).length * 12),
      },
      (_, i) => ymAdd((p.years?.[0]?.start || y.start).slice(0, 7), i),
    ).map((z) => [z, `${z.slice(0, 4)}년 ${+z.slice(5, 7)}월`]);
    b = (
      <>
        {os.length > 1 ? (
          <Field
            label={'기관'}
            name={'gt_org'}
            {...{
              options: os.map((o) => [o, S.orgs[o].short]),
            }}
          />
        ) : null}
        {
          <Field
            label={'세부 연구'}
            name={'gt_title'}
            {...{
              ph: '예: 실증 설비 설치·운영',
            }}
          />
        }
        <div className="grid3">
          {
            <Field
              label={'시작 월'}
              name={'gt_s'}
              {...{
                options: opts,
              }}
            />
          }
          {
            <Field
              label={'종료 월'}
              name={'gt_e'}
              {...{
                options: opts,
              }}
            />
          }
          {
            <Field
              label={'진척률(%)'}
              name={'gt_prog'}
              {...{
                type: 'number',
              }}
            />
          }
        </div>
        {m.tid ? (
          <button type="button" className="btn sm" data-a="gTaskDel" data-x={`${p.id}|${m.tid}`}>
            이 세부 연구 삭제
          </button>
        ) : null}
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 성과 목표 추가 창 */
  perfGoal: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const p = proj(m.id);
    t = '성과 목표 추가';
    act = 'savePerfGoal';
    const os = perfOrgs(p).filter((o) => canPerfOrg(p, o));
    b = (
      <>
        <p className="small muted">{p.name} · 목표 수치는 추가한 뒤 표에서도 고칠 수 있어요.</p>
        {p.consortium && os.length > 1 ? (
          <Field
            label={'목표를 넣을 기관'}
            name={'pg_org'}
            {...{
              options: os.map((o) => [o, S.orgs[o].short]),
            }}
          />
        ) : null}
        <div className="grid2">
          {
            <Field
              label={'성과 종류'}
              name={'pg_kind'}
              {...{
                options: PERF_KINDS.map((x) => x[0]),
                r: 1,
              }}
            />
          }
          {f.pg_kind === '기타' ? (
            <Field
              label={'성과 이름'}
              name={'pg_label'}
              {...{
                ph: '예: 표준 제안, 기술료',
              }}
            />
          ) : (
            <Field
              label={'단위'}
              name={'pg_unit'}
              {...{
                options: ['건', '명', '백만원'],
              }}
            />
          )}
        </div>
        <div className="grid3">
          {jn(
            perfYears(p).map((y, _i) => (
              <Field
                key={_i}
                label={`${y.no}차년도 목표`}
                name={`pg_t${y.no}`}
                {...{
                  type: 'number',
                }}
              />
            )),
          )}
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 성과 등록 창 */
  perfOut: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const p = proj(m.id);
    t = '성과 등록';
    act = 'savePerfOut';
    const ks = [...new Set<any>([...(p.goals || []).map((g) => g.kind), ...PERF_KINDS.map((x) => x[0])])];
    const os = perfOrgs(p).filter((o) => canPerfOrg(p, o));
    b = (
      <>
        {p.consortium && os.length > 1 ? (
          <Field
            label={'성과 기관'}
            name={'po_org'}
            {...{
              options: os.map((o) => [o, S.orgs[o].short]),
            }}
          />
        ) : (
          <p className="small muted">
            {p.name} · {S.orgs[S.view].short} 성과로 등록돼요.
          </p>
        )}
        <div className="grid2">
          {
            <Field
              label={'성과 종류'}
              name={'po_kind'}
              {...{
                options: ks,
                r: 1,
              }}
            />
          }
          {f.po_kind === '기타' ? (
            <Field
              label={'성과 이름'}
              name={'po_label'}
              {...{
                ph: '목표에 넣은 기타 성과 이름과 똑같이',
              }}
            />
          ) : (
            <Field
              label={'일자'}
              name={'po_date'}
              {...{
                type: 'date',
              }}
            />
          )}
        </div>
        {<Field label={/논문|발표/.test(f.po_kind) ? '논문 제목' : /특허/.test(f.po_kind) ? '발명의 명칭' : /SW/.test(f.po_kind) ? '프로그램 이름' : '성과명'} name={'po_title'} />}
        <div className="grid2">
          {<Field label={/논문|발표/.test(f.po_kind) ? '학술지·학회' : /특허/.test(f.po_kind) ? '출원·등록 번호' : /SW/.test(f.po_kind) ? '등록 번호' : '비고'} name={'po_note'} />}
          {f.po_kind === '사업화 매출' ? (
            <Field
              label={'금액(백만원)'}
              name={'po_qty'}
              {...{
                type: 'number',
              }}
            />
          ) : f.po_kind === '인력양성' ? (
            <Field
              label={'인원(명)'}
              name={'po_qty'}
              {...{
                type: 'number',
              }}
            />
          ) : f.po_kind === '기타' ? (
            <Field
              label={'일자'}
              name={'po_date'}
              {...{
                type: 'date',
              }}
            />
          ) : null}
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 연차 삭제 창 */
  pyDel: (m, _f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const p = proj(m.id);
    const y = propYearsOf(p)[m.idx];
    t = `${y.no}차년도 삭제`;
    act = 'propYrDelDo';
    b = (
      <>
        <p>
          <b>{p.name}</b>의 {y.no}차년도({fdate(y.start)}~{fdate(y.end)})를 지울까요?
        </p>
        <p className="small muted">모든 참여기관의 {y.no}차년도 편성(정부지원·인건비·비목)이 함께 지워지고, 뒤 차년도 번호가 하나씩 당겨져요. 되돌릴 수 없어요.</p>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
};
