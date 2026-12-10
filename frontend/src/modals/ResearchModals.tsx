// 연구행정 입력 창 (회의·집행·증빙·서식·영수증·A4). 창 종류(S.modal.k) → 그 창을 그리는 함수. 버튼·입력은 data-* 속성으로 core/actions의 A와 연결돼요.
import type { ReactNode } from 'react';
import { apprLine } from '../core/approval';
import { fundBudget } from '../core/budget';
import { CAT, ITEMS, SRC_LABEL } from '../core/catalog';
import { ATT_EX, ATT_IN, docsFor, evSum, subOf } from '../core/evidence';
import { aiDocOk, attNames, conflictText, conflictsFor, dayConflicts, dayText, entryCtx, mLabel, mStatus, monthLine, pickOpts } from '../core/meeting';
import { peopleOf, person, proj, visible } from '../core/org';
import { a4Html } from '../core/print';
import { S } from '../core/state';
import { eok, fdate, short, won } from '../core/util';
import { EvRowsFor } from './EvRows';
import { SrcPicker } from '../pages/admin/MeetPages';
import { Picker } from '../ui/Picker';
import { Raw, ax, jb, jn } from '../ui/jsx';
import { Field, In, OxSummary } from '../ui/primitives';
import { WrapModal, AttField } from './parts';
import type { ModalFn } from './parts';

export const RESEARCH_MODALS: Record<string, ModalFn> = {
  /** 회의 등록 창 */
  meeting: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '', wide = false;
    t = m.id ? '회의 일정 수정' : '회의 예비 등록';
    act = 'saveMeeting';
    wide = true;
    const p = proj(f.m_proj);
    const att = f.m_att || [],
      ex = f.m_exp || [];
    const cs =
      p && f.m_date && f.m_start && f.m_end
        ? conflictsFor({
            id: m.id,
            date: f.m_date,
            start: f.m_start,
            end: f.m_end,
            att,
            exp: ex,
          })
        : [];
    const bad = new Set<any>(cs.flatMap((c) => c.names));
    b = (
      <>
        {
          <Field
            label={'과제'}
            name={'m_proj'}
            {...{
              options: visible().map((q) => [q.id, `${q.short} · ${q.name}`]),
              r: 1,
            }}
          />
        }
        <div className="grid3">
          {
            <Field
              label={'날짜'}
              name={'m_date'}
              {...{
                type: 'date',
                r: 1,
              }}
            />
          }
          {
            <Field
              label={'시작'}
              name={'m_start'}
              {...{
                type: 'time',
                r: 1,
                step: 600,
              }}
            />
          }
          {
            <Field
              label={'종료'}
              name={'m_end'}
              {...{
                type: 'time',
                r: 1,
                step: 600,
              }}
            />
          }
        </div>
        <div className="grid2">
          {
            <Field
              label={'장소'}
              name={'m_place'}
              {...{
                ph: '예: 공학관 302호',
              }}
            />
          }
          {
            <Field
              label={'안건'}
              name={'m_topic'}
              {...{
                ph: '예: 분리막 시험 결과 공유',
              }}
            />
          }
        </div>
        {p ? (
          <Picker
            pk={'m'}
            {...{
              pool: peopleOf(p),
              bad,
              title: '참석 예정자',
            }}
          />
        ) : null}{' '}
        {cs.length ? (
          <div className="notice bad" role="alert">
            <b>시간이 겹쳐서 등록할 수 없어요.</b>
            <br />
            {jb(
              cs.map((c) => conflictText(c)),
              <br />,
            )}
          </div>
        ) : att.length + ex.length ? (
          <div className="notice">참석 예정자의 다른 회의와 시간이 겹치지 않아요.</div>
        ) : null}{' '}
        {m.id ? null : <p className="small muted">시연: 11월 12일 11:00~12:00에 박도현을 넣으면 연구B 회의와 겹쳐요.</p>}
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={wide} />;
  },
  /** 집행 등록 창 */
  entry: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '', wide = false;
    const item = f.e_item;
    t = `집행 등록 · ${item}`;
    act = 'saveEntry';
    wide = true;
    const e = {
      org: S.view,
      item,
      sub: f.e_sub,
      amount: +f.e_amount || 0,
    };
    const docs = docsFor(e);
    const sub = subOf(item, f.e_sub);
    const p = proj(S.tab);
    const ms = sub?.meeting ? S.meetings.filter((x) => x.proj === p.id && x.status === '완료' && !x.entry) : [];
    b = (
      <>
        {m.fromSched ? <div className="notice">일정관리의 예정 일정에서 가져왔어요. 저장하면 일정이 완료로 바뀌어요.</div> : null}
        <div className="grid2">
          {m.anyItem ? (
            <Field
              label={'비목'}
              name={'e_item'}
              {...{
                options: ITEMS,
                r: 1,
              }}
            />
          ) : null}
          {
            <Field
              label={'세부유형'}
              name={'e_sub'}
              {...{
                options: CAT[item].map((s) => s.s),
                r: 1,
              }}
            />
          }
          {
            <Field
              label={'재원'}
              name={'e_fund'}
              {...{
                options: ['현금', '현물'],
                hint: `현물 예산 ${won(fundBudget(p, S.view, item, '현물'))}`,
              }}
            />
          }
        </div>
        {sub?.note ? <p className="small muted">{sub.note}</p> : null}{' '}
        {sub?.meeting ? (
          <Field
            label={'연결할 회의'}
            name={'e_meeting'}
            {...{
              options: [['', '연결 안 함'], ...ms.map((x) => [x.id, `${fdate(x.date)} ${x.topic}`])],
              hint: '회의를 연결하면 플랫폼에서 만든 회의록이 증빙으로 붙어요.',
            }}
          />
        ) : null}
        <div className="grid3">
          {
            <Field
              label={'집행일'}
              name={'e_date'}
              {...{
                type: 'date',
                r: 1,
              }}
            />
          }
          {
            <Field
              label={'금액(원)'}
              name={'e_amount'}
              {...{
                type: 'number',
                r: 1,
              }}
            />
          }
          {<Field label={'거래처'} name={'e_vendor'} />}
        </div>
        {
          <Field
            label={'내용'}
            name={'e_desc'}
            {...{
              ph: '예: 학회 발표 출장',
            }}
          />
        }{' '}
        {(() => {
          const po = pickOpts(f.e_sub);
          if (!po || f.e_meeting) return null;
          const dc = dayConflicts(f.e_sub, f.e_date, f.e_att || [], {
            sched: f.e_sched,
          });
          const bad = new Set<any>(dc.flatMap((c) => c.names));
          const n = (f.e_att || []).length + (f.e_exp || []).length;
          return (
            <>
              <Picker
                pk={'e'}
                {...{
                  pool: peopleOf(p),
                  bad,
                  ...po,
                }}
              />
              {dc.length ? (
                <div className="notice bad" role="alert">
                  <b>같은 사람이 같은 날 두 번 잡힐 수 없어요.</b>
                  <br />
                  {jb(
                    dc.map((c) => dayText(c)),
                    <br />,
                  )}
                </div>
              ) : null}
              {n && +f.e_amount ? <p className="small muted num">1인당 {won(Math.round(+f.e_amount / n))}</p> : null}
            </>
          );
        })()}
        <section>
          <h3 className="h3">
            필요한 증빙 <span className="muted small">저장하면 증빙 화면이 열려요. 거기서 서식 작성, 결재 요청, 영수증 연결을 해요.</span>
          </h3>
          <div className="evlist">
            {jn(
              docs.map((d, _i) => (
                <div key={_i} className="evrow">
                  <div className="nm">
                    <span
                      className="row"
                      style={{
                        gap: '6px',
                      }}
                    >
                      {d.n} <i className={`src ${d.src}`}>{SRC_LABEL[d.src]}</i>
                      {d.kind === 'opt' ? <span className="chip">해당 시</span> : null}
                      {d.kind === 'exempt' ? <span className="chip">면제</span> : null}
                    </span>
                    <small>{d.note || ''}</small>
                  </div>
                </div>
              )),
            )}
          </div>
        </section>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={wide} />;
  },
  /** 증빙 창 */
  evidence: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const e = S.entries.find((x) => x.id === m.id);
    const s = evSum(e);
    t = '증빙';
    b = (
      <>
        <p className="small muted">
          {fdate(e.date)} · {proj(e.proj).short} · {e.item} / {e.sub} · {e.desc} · <span className="num">{won(e.amount)}</span>
        </p>
        <div className="row between">
          <span className="row">
            {<OxSummary e={e} />} <span className="small muted">{s.ok ? '증빙이 모두 갖춰졌어요.' : 'X인 서류를 채워 주세요.'}</span>
          </span>
          <button className="btn warm sm" data-a="dlEntry" data-x={e.id}>
            이 건 A4 PDF 전체 내려받기
          </button>
        </div>
        {<EvRowsFor e={e} />}
        {m.err ? (
          <p className="err" role="alert">
            {m.err}
          </p>
        ) : null}
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={true} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 증빙 서식 작성 창 */
  form: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '', wide = false;
    const e = S.entries.find((x) => x.id === m.id);
    const d = docsFor(e)[m.i];
    const fm = f.form;
    t = `${fm.title} ${d.src === 'approval' ? '작성 · 전자결재' : '작성'}`;
    act = 'saveForm';
    wide = true;
    b = (
      <>
        <p className="small muted">
          {e.desc} · {won(e.amount)} · 과제·기관·집행 정보는 자동으로 들어가요.
        </p>
        <div className="grid2">
          {jn(
            fm.rows.map(([k, v], i) =>
              fm.inn && k === ATT_IN ? (
                <AttField key={i} fm={fm} e={e} k={'in'} />
              ) : fm.inn && k === ATT_EX ? (
                <AttField key={i} fm={fm} e={e} k={'ex'} />
              ) : (
                <label key={i} className="field" htmlFor={`ff-${i}`}>
                  <span>{k}</span>
                  <In id={`ff-${i}`} type="text" data-ff={i} value={v} />
                </label>
              ),
            ),
          )}
        </div>
        {fm.table ? (
          <>
            <div className="tw">
              <table>
                <thead>
                  <tr>{jn(fm.table.head.map((h, _i) => <th key={_i}>{h}</th>))}</tr>
                </thead>
                <tbody>{jn(fm.table.rows.map((r, _i) => <tr key={_i}>{jn(r.map((c, _i) => <td key={_i}>{c}</td>))}</tr>))}</tbody>
              </table>
            </div>
            <p className="small muted">참여율은 인건비(참여율) 화면 값을 그대로 가져와요.</p>
          </>
        ) : null}{' '}
        {aiDocOk(d)
          ? (() => {
              const p = proj(e.proj);
              const c = entryCtx(e, f.ai_type || '회의록');
              const nAtt = c.att.length + c.exp.length;
              return (
                <section className="aibox">
                  <div className="row between">
                    <div>
                      <b>AI로 본문 작성</b>{' '}
                      <span className="small muted">총괄관리에 올린 제안서·보고서·이전 회의록과 {nAtt ? `참석자 ${nAtt}명${c.exp.length ? '·전문가 이력' : ''}` : '집행 정보'}을 읽고 써요</span>
                    </div>
                    {f.ai_src === 'ai' ? <span className="chip good">AI 작성</span> : f.ai_src === 'sample' ? <span className="chip warn">예시 초안</span> : null}
                  </div>
                  <Raw html={monthLine(c)} />
                  {<SrcPicker p={p} sel={f.ai_srcs || []} act={'aiSrc'} />}
                  <div
                    className="row"
                    style={{
                      marginTop: '8px',
                    }}
                  >
                    {/자문/.test(d.n) && /회의록/.test(d.n) ? (
                      <label>
                        <span hidden>만들 서류</span>
                        <In
                          as="select"
                          id="f-ai_type"
                          data-b="ai_type"
                          data-r="1"
                          style={{
                            width: 'auto',
                          }}
                        >
                          {jn(
                            ['회의록', '자문의견서'].map((v, _i) => (
                              <option key={_i} {...ax(f.ai_type === v ? 'selected' : '')}>
                                {v}
                              </option>
                            )),
                          )}
                        </In>
                      </label>
                    ) : null}
                    <button type="button" className="btn primary" data-a="aiForm" {...ax(f.ai_gen ? 'disabled' : '')}>
                      {f.ai_gen ? '자료를 읽고 작성하는 중…' : f.ai_src ? 'AI로 다시 작성' : 'AI로 본문 작성'}
                    </button>
                    <span className="small muted">발언·결정 사항은 지어내지 않고 [담당자 입력]으로 남겨요.</span>
                  </div>
                  {f.ai_note ? (
                    <p
                      className="small muted"
                      style={{
                        margin: '6px 0 0',
                      }}
                    >
                      {f.ai_note}
                    </p>
                  ) : null}
                </section>
              );
            })()
          : ''}{' '}
        <label className="field" htmlFor="ff-body">
          <span>
            본문
            {aiDocOk(d) ? (
              <>
                {' '}
                <small>AI 초안을 고쳐 쓰고 [담당자 입력]을 모두 채워 주세요</small>
              </>
            ) : null}
          </span>
          <In as="textarea" id="ff-body" data-ff="body" rows={aiDocOk(d) ? 14 : 10} {...ax(f.ai_gen ? 'readonly' : '')} value={fm.body || ''} />
        </label>{' '}
        {d.src === 'approval' ? (
          <div className="notice">
            저장하면 전자결재로 결재가 요청돼요. 결재선:{' '}
            {apprLine(e.org)
              .map((a) => `${a.role} ${a.name}`)
              .join(' → ')}
          </div>
        ) : null}
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={wide} />;
  },
  /** 앱 영수증 연결 창 */
  pickReceipt: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const e = S.entries.find((x) => x.id === m.id);
    t = '앱 영수증 연결';
    b = (
      <>
        <p className="small muted">
          {e.desc} · {won(e.amount)}
        </p>
        <div className="tw">
          <table>
            <tbody>
              {jn(
                S.receipts
                  .filter((r) => r.st === 'new')
                  .map((r, _i) => (
                    <tr key={_i}>
                      <td>
                        <img className="rthumb" src={r.img} alt="" />
                      </td>
                      <td className="num">{fdate(r.date)}</td>
                      <td>{r.vendor}</td>
                      <td className="r num">
                        {eok(r.amount)} {r.amount !== e.amount ? <span className="chip warn">금액 다름</span> : null}
                      </td>
                      <td className="r">
                        <button className="btn sm primary" data-a="linkReceipt" data-x={r.id}>
                          연결
                        </button>
                      </td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={false} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 영수증 연결 창 */
  assign: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    const r = S.receipts.find((x) => x.id === m.id);
    t = '영수증 연결';
    act = 'saveAssign';
    const sub = subOf(f.a_item, f.a_sub);
    const ms = sub?.meeting ? S.meetings.filter((x) => x.proj === f.a_proj && x.status === '완료' && !x.entry) : [];
    b = (
      <>
        <div
          className="row"
          style={{
            alignItems: 'flex-start',
            gap: '14px',
          }}
        >
          <img
            src={r.img}
            alt="영수증"
            style={{
              width: '120px',
              border: '1px solid var(--line)',
              borderRadius: '6px',
            }}
          />
          <dl
            className="kv"
            style={{
              gridTemplateColumns: '64px 1fr',
              fontSize: '13px',
            }}
          >
            <dt>사용일</dt>
            <dd>
              {fdate(r.date)} {r.time || ''}
            </dd>
            <dt>가맹점</dt>
            <dd>{r.vendor}</dd>
            <dt>금액</dt>
            <dd className="num">{won(r.amount)}</dd>
            <dt>올린 사람</dt>
            <dd>{person(r.by)?.name || '-'}</dd>
          </dl>
        </div>
        <div className="notice small">
          추천: {proj(m.sg.proj)?.short || ''} · {m.sg.item} / {m.sg.sub}
          {m.sg.meeting ? ` · ${S.meetings.find((x) => x.id === m.sg.meeting)?.topic} 회의` : ''}
        </div>
        {
          <Field
            label={'과제'}
            name={'a_proj'}
            {...{
              options: visible().map((p) => [p.id, `${p.short} · ${p.name}`]),
              r: 1,
            }}
          />
        }
        <div className="grid2">
          {
            <Field
              label={'비목'}
              name={'a_item'}
              {...{
                options: ITEMS,
                r: 1,
              }}
            />
          }
          {
            <Field
              label={'세부유형'}
              name={'a_sub'}
              {...{
                options: CAT[f.a_item].map((s) => s.s),
                r: 1,
              }}
            />
          }
        </div>
        {sub?.meeting ? (
          <Field
            label={'연결할 회의'}
            name={'a_meeting'}
            {...{
              options: [['', '연결 안 함'], ...ms.map((x) => [x.id, `${fdate(x.date)} ${x.topic}`])],
            }}
          />
        ) : null}
        {<Field label={'내용'} name={'a_desc'} />}
        {(() => {
          const po = pickOpts(f.a_sub);
          if (!po || f.a_meeting) return null;
          const dc = dayConflicts(f.a_sub, r.date, f.a_att || []);
          return (
            <>
              <Picker
                pk={'a'}
                {...{
                  pool: peopleOf(proj(f.a_proj)),
                  bad: new Set<any>(dc.flatMap((x) => x.names)),
                  ...po,
                }}
              />
              {dc.length ? (
                <div className="notice bad">
                  {jb(
                    dc.map((x) => dayText(x)),
                    <br />,
                  )}
                </div>
              ) : null}
            </>
          );
        })()}
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 회의 보기 창 */
  meetView: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const x = S.meetings.find((y) => y.id === m.id);
    const p = proj(x.proj);
    const en = S.entries.find((e) => e.id === x.entry);
    t = x.topic;
    b = (
      <>
        <div className="row">
          <span
            className={`chip ${
              {
                done: 'info',
                plan: 'org',
                late: 'bad',
              }[mStatus(x)]
            }`}
          >
            {mLabel(x)}
          </span>
          <span className="chip">{p.short}</span>
        </div>
        <dl
          className="kv"
          style={{
            gridTemplateColumns: '70px 1fr',
            fontSize: '13.5px',
          }}
        >
          <dt>일시</dt>
          <dd className="num">
            {fdate(x.date)} {x.start}~{x.end}
          </dd>
          <dt>장소</dt>
          <dd>{x.place || '-'}</dd>
          <dt>참석자</dt>
          <dd>{attNames(x)}</dd>
          <dt>회의록</dt>
          <dd>
            {x.doc ? (
              <button className="linkbtn" data-a="openDoc" data-x={x.doc}>
                보기
              </button>
            ) : (
              '-'
            )}
          </dd>
          <dt>회의비</dt>
          <dd>{en ? `${won(en.amount)} ${(<OxSummary e={en} />)}` : x.status === '완료' ? <span className="chip warn">미등록</span> : '-'}</dd>
        </dl>
        <div className="row">
          {x.status !== '완료' ? (
            <>
              <button className="btn primary" data-a="startComplete" data-x={x.id}>
                완료 처리
              </button>
              <button className="btn" data-a="editMeeting" data-x={x.id}>
                일정 수정
              </button>
              <button className="btn" data-a="askDelMeeting" data-x={x.id}>
                삭제
              </button>
            </>
          ) : null}
          {x.status === '완료' && !x.entry ? (
            <button className="btn primary" data-a="goReceipt">
              영수증에서 회의비 연결
            </button>
          ) : null}
        </div>
        {m.confirmDel ? (
          <div className="notice bad row between">
            <span>이 예비 일정을 삭제할까요?</span>
            <span className="row">
              <button className="btn sm" data-a="noDel">
                취소
              </button>
              <button className="btn sm primary" data-a="delMeeting" data-x={x.id}>
                삭제
              </button>
            </span>
          </div>
        ) : null}
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={false} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** A4 미리보기 창 */
  a4: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const e = S.entries.find((x) => x.id === m.id);
    const d = docsFor(e)[m.i];
    t = `${short(d.n)} · A4 미리보기`;
    b = (
      <>
        <div
          className="a4wrap"
          dangerouslySetInnerHTML={{
            __html: a4Html(e, d),
          }}
        />
        <div className="row">
          <button className="btn primary" data-a="dlDoc" data-x={`${e.id}|${m.i}`}>
            A4 PDF 내려받기
          </button>
          {m.back ? (
            <button className="btn" data-a="openEvidence" data-x={e.id}>
              증빙 목록으로
            </button>
          ) : null}
        </div>
        {m.err ? (
          <p className="err" role="alert">
            {m.err}
          </p>
        ) : null}
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={true} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
};
