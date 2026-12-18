// 업무지원·자료 입력 창 (업무보고·회사일정·공지·일정·양식·보관·문서·전문가). 창 종류(S.modal.k) → 그 창을 그리는 함수. 버튼·입력은 data-* 속성으로 core/actions의 A와 연결돼요.
import type { ReactNode } from 'react';
import { ABSENT, AFORMS, CAT, CK, DEF_T, ITEMS, ONEDAY, TIMED, TODAY } from '../core/catalog';
import { evSum } from '../core/evidence';
import { dayConflicts, dayText, peopleNames, pickOpts } from '../core/meeting';
import { joined, me, peopleOf, person, proj, visible, xShareOpts } from '../core/org';
import { S } from '../core/state';
import { addDays, fdate, sum, won } from '../core/util';
import { curWeek, wRange, wrPrev } from '../core/work';
import { Picker } from '../ui/Picker';
import { ax, jb, jn } from '../ui/jsx';
import { Field, In, OxSummary } from '../ui/primitives';
import { WrapModal } from './parts';
import type { ModalFn } from './parts';

export const WORK_MODALS: Record<string, ModalFn> = {
  /** 파일공유: 새 폴더 만들기 (core/act/share.js shareFolderSave) */
  shareFolder: (_m, f) => (
    <WrapModal
      t="새 폴더"
      act="shareFolderSave"
      b={
        <label className="field" htmlFor="f-sf_name">
          <span>폴더 이름</span>
          <In id="f-sf_name" data-b="sf_name" type="text" value={f.sf_name || ''} placeholder="예: 양식, 규정·지침, 교육 자료" maxLength={40} autoComplete="off" />
          <small>같은 기관 모든 직원이 보고 파일을 올릴 수 있어요.</small>
        </label>
      }
    />
  ),
  /** 업무보고 쓰기 창 */
  wr: (m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '', wide = false;
    t = m.id ? '업무보고 수정' : `업무보고 쓰기 · ${fdate(curWeek())} 주간`;
    act = 'saveWr';
    wide = true;
    const myp = S.projects.filter((p) => joined(p, S.view) && !p.archived);
    const p = f.wr_proj && f.wr_proj !== '_etc' ? proj(f.wr_proj) : null;
    if (f.wr_proj !== f._wrp) {
      f._wrp = f.wr_proj;
      f.wr_mem = p ? p.wrMem || '' : f.wr_mem || '';
    }
    const probe = {
      by: m.id ? S.reports.find((r) => r.id === m.id).by : me().id,
      week: m.id ? S.reports.find((r) => r.id === m.id).week : curWeek(),
      proj: p ? p.id : '',
      title: p ? '' : f.wr_title || '',
    };
    const pv = wrPrev(probe);
    b = (
      <>
        {
          <Field
            label={'프로젝트'}
            name={'wr_proj'}
            {...{
              options: [...myp.map((x) => [x.id, `${x.name}${x.phase === '제안' ? ' (제안)' : ''}`]), ['_etc', '기타 업무 (직접 입력)']],
              r: 1,
            }}
          />
        }{' '}
        {p ? null : (
          <Field
            label={'업무명'}
            name={'wr_title'}
            {...{
              ph: '예: 회계·인사 업무',
              r: 1,
            }}
          />
        )}
        <div className="grid2">
          <div className="field">
            <span>지난주 ({wRange(addDays(probe.week, -7))})</span>
            {pv ? (
              <>
                <div className="wr-prev">{pv.next || '-'}</div>
                <small>지난주에 쓴 금주 계획을 그대로 가져왔어요.</small>
              </>
            ) : (
              <In as="textarea" id="f-wr_last" data-b="wr_last" rows={6} placeholder="지난주에 쓴 업무보고가 없어요. 필요하면 직접 써 주세요." value={f.wr_last || ''} />
            )}
          </div>
          {
            <Field
              label={`금주 계획 (${wRange(probe.week)})`}
              name={'wr_next'}
              {...{
                area: 6,
                ph: '- 한 줄에 하나씩 써요',
              }}
            />
          }
        </div>
        {
          <Field
            label={'주요 내용 (선택)'}
            name={'wr_note'}
            {...{
              ph: '예: 11/13 연차보고서 제출',
            }}
          />
        }{' '}
        {
          <Field
            label={'구성원'}
            name={'wr_mem'}
            {...{
              ph: '예: PM: 김서윤 / 참여: 박도현',
              hint: p ? '과제에 한 번 저장하면 다음부터 모두에게 자동으로 채워져요.' : '',
            }}
          />
        }
        <p className="small muted">
          {me().name}({me().login || ''}) 이름으로 저장되고 회사 전체에 보여요.
        </p>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={wide} />;
  },
  /** 회사일정 등록 창 */
  cev: (_m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    if (f._ck !== f.ce_kind) {
      f._ck = f.ce_kind;
      const d = DEF_T[f.ce_kind];
      f.ce_time = d ? d[0] : '';
      f.ce_time2 = d ? d[1] : '';
    }
    t = '회사일정 등록';
    act = 'saveCev';
    const adm = !!me()?.admin;
    const half = ONEDAY.includes(f.ce_kind);
    const oneDay = half;
    b = (
      <>
        <div className="grid2">
          {
            <Field
              label={'종류'}
              name={'ce_kind'}
              {...{
                options: CK.map((x) => x[0]),
                r: 1,
              }}
            />
          }
          {adm ? (
            <Field
              label={'대상 (관리자)'}
              name={'ce_pid'}
              {...{
                options: S.people.filter((p) => p.org === S.view && !p.admin).map((p) => [p.id, `${p.name} · ${p.unit || ''}`]),
              }}
            />
          ) : (
            <div className="field">
              <span>대상</span>
              <div
                className="wr-prev"
                style={{
                  minHeight: 0,
                  padding: '7px 10px',
                }}
              >
                {me().name} · {me().unit || ''}
              </div>
              <small>로그인한 본인 일정으로 등록돼요.</small>
            </div>
          )}
        </div>
        <div className="grid2">
          {
            <Field
              label={oneDay ? '날짜' : '시작일'}
              name={'ce_start'}
              {...{
                type: 'date',
              }}
            />
          }
          {oneDay ? null : (
            <Field
              label={'종료일'}
              name={'ce_end'}
              {...{
                type: 'date',
                hint: '하루면 비워 두세요',
              }}
            />
          )}
        </div>
        {TIMED.includes(f.ce_kind) ? (
          <div className="grid2">
            {
              <Field
                label={half ? '시작 시간' : '시작 시간 (선택)'}
                name={'ce_time'}
                {...{
                  type: 'time',
                }}
              />
            }
            {
              <Field
                label={half ? '끝 시간' : '끝 시간 (선택)'}
                name={'ce_time2'}
                {...{
                  type: 'time',
                }}
              />
            }
          </div>
        ) : null}{' '}
        {f.ce_kind === '기타' ? (
          <Field
            label={'종류 직접 입력'}
            name={'ce_label'}
            {...{
              ph: '예: 건강검진, 재택, 예비군',
            }}
          />
        ) : null}{' '}
        {
          <Field
            label={f.ce_kind === '출장' ? '출장지·목적' : f.ce_kind === '외출' ? '사유 (선택)' : '내용'}
            name={'ce_title'}
            {...{
              ph: f.ce_kind === '출장' ? '예: 가온소재 대전 공장 점검' : f.ce_kind === '외출' ? '예: 병원' : '예: 주간 업무 회의',
            }}
          />
        }{' '}
        {ABSENT.includes(f.ce_kind) ? <p className="small muted">부재 일정은 홈과 회사일정의 ‘오늘 부재’에 표시되고, 연차·반차는 직원·급여 → 연차관리에 자동으로 반영돼요.</p> : null}
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 공지 쓰기 창 */
  notice: (_m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '공지 쓰기';
    act = 'saveNotice';
    b = (
      <>
        {<Field label={'제목'} name={'no_title'} />}
        {
          <Field
            label={'내용'}
            name={'no_body'}
            {...{
              area: 8,
            }}
          />
        }
        <label className="check" htmlFor="f-no_pin">
          <In id="f-no_pin" type="checkbox" data-b="no_pin" {...ax(f.no_pin ? 'checked' : '')} />
          <span>필독으로 맨 위에 고정</span>
        </label>
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 공지 보기 창 */
  noticeView: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const n = S.notices.find((x) => x.id === m.id);
    t = n.title;
    b = (
      <>
        <p className="small muted">
          {fdate(n.date)} · {person(n.by)?.name || ''}
          {n.pin ? (
            <>
              · <span className="chip bad">필독</span>
            </>
          ) : null}
        </p>
        <div
          style={{
            whiteSpace: 'pre-line',
            lineHeight: '1.7',
          }}
        >
          {n.body}
        </div>
        {n.by === me()?.id || me()?.admin ? (
          <div className="row">
            <button className="btn" data-a="noticeDel" data-x={n.id}>
              삭제
            </button>
          </div>
        ) : null}
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={false} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 일정 추가 창 */
  sched: (_m, f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '일정 추가';
    act = 'saveSched';
    const isMeet = CAT[f.h_item].find((x) => x.s === f.h_sub)?.meeting;
    b = (
      <>
        <div className="grid2">
          {
            <Field
              label={'비목'}
              name={'h_item'}
              {...{
                options: ITEMS,
                r: 1,
              }}
            />
          }
          {
            <Field
              label={'세부유형'}
              name={'h_sub'}
              {...{
                options: CAT[f.h_item].map((x) => x.s),
                r: 1,
              }}
            />
          }
        </div>
        {isMeet ? (
          <div className="notice row between">
            <span>회의는 참석자 시간 중복을 확인할 수 있게 회의 예비 등록으로 넣는 게 좋아요.</span>
            <button type="button" className="btn sm" data-a="newMeeting" data-x={S.tab}>
              회의 예비 등록
            </button>
          </div>
        ) : null}
        <div className="grid3">
          {
            <Field
              label={'날짜'}
              name={'h_date'}
              {...{
                type: 'date',
                r: 1,
              }}
            />
          }
          {
            <Field
              label={'예상 금액(원)'}
              name={'h_amount'}
              {...{
                type: 'number',
                r: 1,
              }}
            />
          }
        </div>
        {
          <Field
            label={'내용'}
            name={'h_title'}
            {...{
              ph: '예: 시제품 코팅 야간 작업',
            }}
          />
        }{' '}
        {(() => {
          const po = pickOpts(f.h_sub);
          if (!po || isMeet) return null;
          const dc = dayConflicts(f.h_sub, f.h_date, f.h_att || []);
          const bad = new Set<any>(dc.flatMap((c) => c.names));
          const n = (f.h_att || []).length + (f.h_exp || []).length;
          return (
            <>
              <Picker
                pk={'h'}
                {...{
                  pool: peopleOf(proj(S.tab)),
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
              {n && +f.h_amount ? <p className="small muted num">1인당 {won(Math.round(+f.h_amount / n))}</p> : null}
              {f.h_sub === '야근·특근 식대' ? <p className="small muted">시연: 11월 26일 야근에 박도현을 넣으면 연구B 일정과 겹쳐요.</p> : null}
            </>
          );
        })()}
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 일정 보기 창 */
  schedView: (m, _f) => {
    let t: string = '', b: ReactNode = '';
    const x = S.sched.find((y) => y.id === m.id);
    const en = S.entries.find((e) => e.id === x.entry);
    t = x.title;
    b = (
      <>
        <dl
          className="kv"
          style={{
            gridTemplateColumns: '80px 1fr',
            fontSize: '13.5px',
          }}
        >
          <dt>날짜</dt>
          <dd>{fdate(x.date)}</dd>
          <dt>비목</dt>
          <dd>
            {x.item} / {x.sub}
          </dd>
          <dt>예상 금액</dt>
          <dd className="num">{won(x.amount)}</dd>
          {peopleNames(x).length ? (
            <>
              <dt>인원</dt>
              <dd>
                {peopleNames(x).join(', ')} ({peopleNames(x).length}명)
              </dd>
            </>
          ) : null}
          <dt>상태</dt>
          <dd>
            {x.status === '완료' ? (
              <>
                <span className="chip info">완료</span> 집행 {won(en?.amount)} {en ? <OxSummary e={en} /> : null}
              </>
            ) : x.date < TODAY ? (
              <span className="chip bad">지난 예정</span>
            ) : (
              <span className="chip org">예정</span>
            )}
          </dd>
        </dl>
        <div className="row">
          {x.status !== '완료' ? (
            <>
              <button className="btn primary" data-a="schedToEntry" data-x={x.id}>
                집행 등록
              </button>
              <button className="btn" data-a="delSched" data-x={x.id}>
                삭제
              </button>
            </>
          ) : (
            <button className="btn" data-a="openEvidence" data-x={x.entry}>
              증빙 보기
            </button>
          )}
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={false} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 양식 선택 창 */
  aform: (_m, f) => {
    let t: string = '', b: ReactNode = '';
    t = '양식 선택';
    const q = (f.aq || '').trim();
    b = (
      <>
        <label className="field" htmlFor="f-aq">
          <span>양식 검색</span>
          <In id="f-aq" type="text" data-b="aq" data-r="1" value={f.aq || ''} placeholder="예: 출장, 지출" />
        </label>{' '}
        {jn(
          [...new Set<any>(AFORMS.map((x) => x.group))].map((g, _i) => {
            const xs = AFORMS.filter((x) => x.use !== false && x.group === g && (!q || x.name.includes(q)));
            return xs.length ? (
              <section key={_i}>
                <h3 className="h3">{g} 양식</h3>
                <div className="formlist">
                  {jn(
                    xs.map((fm, _i) => (
                      <button key={_i} data-a="apvStart" data-x={fm.id}>
                        <b>{fm.name}</b>
                        <small>{fm.desc}</small>
                      </button>
                    )),
                  )}
                </div>
              </section>
            ) : null;
          }),
        )}
        <p className="small muted">연구행정 양식은 집행 건과 연결할 수 있어요. 최종 승인되면 그 집행의 내부결재 증빙이 자동으로 O가 돼요.</p>
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={true} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 과제 종료 · 자료실로 옮기기 창 */
  archive: (m, f) => {
    let t: string = '', b: ReactNode = '';
    const p = proj(m.id);
    const es = S.entries.filter((e) => e.proj === p.id);
    const miss = es.filter((e) => !evSum(e).ok);
    const pend = S.appr.filter((a) => a.status === '진행' && a.link && es.some((e) => e.id === a.link.e));
    const plans = S.meetings.filter((x) => x.proj === p.id && x.status !== '완료').length + S.sched.filter((x) => x.proj === p.id && x.status !== '완료').length;
    const docs = S.docs.filter((d) => d.proj === p.id).length;
    const warns = [
      [miss.length, `증빙이 미비한 집행 ${miss.length}건`],
      [pend.length, `진행 중인 결재 ${pend.length}건`],
      [plans, `끝나지 않은 일정 ${plans}건`],
    ].filter((x) => x[0]);
    t = '과제 종료 · 자료실로 옮기기';
    b = (
      <>
        <p>
          <b>{p.name}</b>{' '}
          <span className="small muted">
            {fdate(p.start)}~{fdate(p.end)}
          </span>
        </p>
        <div className="stats">
          <div>
            <span>문서</span>
            <strong>{docs}건</strong>
          </div>
          <div>
            <span>집행</span>
            <strong>{es.length}건</strong>
          </div>
          <div>
            <span>집행액</span>
            <strong>{won(sum(es.map((e) => e.amount)))}</strong>
          </div>
        </div>
        {warns.length ? (
          <div className="notice warn">
            <b>옮기기 전에 확인해 주세요.</b>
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
              그대로 옮기면 미비 상태로 보관돼요. 자료실에서 진행 중으로 되돌려 다시 정리할 수 있어요.
            </p>
          </div>
        ) : (
          <div className="notice good">증빙, 결재, 일정이 모두 정리돼 있어요.</div>
        )}{' '}
        <label className="check" htmlFor="arc-ok">
          <In id="arc-ok" type="checkbox" data-b="arc_ok" {...ax(f.arc_ok ? 'checked' : '')} />
          <span>과제를 종료하고 자료실로 옮겨요. 참여기관 화면에서도 진행 중 목록에서 빠져요.</span>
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
          <button className="btn primary" data-a="archiveDo" data-x={p.id}>
            자료실로 옮기기
          </button>
        </div>
      </>
    );
    return <WrapModal t={t} b={b} act={''} wide={false} />;
    return <WrapModal t={t} b={b} act={""} wide={false} />;
  },
  /** 제안서·보고서 올리기 창 */
  doc: (m, _f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '제안서·보고서 올리기';
    act = 'saveDoc';
    b = (
      <>
        <div className="grid2">
          {
            <Field
              label={'과제'}
              name={'d_proj'}
              {...{
                options: visible().map((p) => [p.id, p.short + ' · ' + p.name]),
              }}
            />
          }
          {
            <Field
              label={'종류'}
              name={'d_kind'}
              {...{
                options: ['제안서', '보고서', '계획서', '기타'],
              }}
            />
          }
        </div>
        {<Field label={'문서명'} name={'d_name'} />}
        {
          <Field
            label={'공개 범위'}
            name={'d_share'}
            {...{
              options: [
                ['전체', '참여기관 전체'],
                ['소속', '소속 기관만'],
              ],
            }}
          />
        }{' '}
        <label className="field" htmlFor="d_file">
          <span>파일 (PDF, TXT)</span>
          <In id="d_file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" data-a-change="pickDocFile" />
          <small>{m.reading ? 'PDF에서 글자를 읽는 중…' : 'PDF는 글자를 뽑아 근거 문단으로 나눠요. 스캔 이미지 PDF와 HWP는 실제 개발 단계에서 지원해요.'}</small>
        </label>{' '}
        {
          <Field
            label={'읽은 내용 (고칠 수 있어요)'}
            name={'d_text'}
            {...{
              area: 8,
              ph: '문단을 빈 줄로 나누면 AI 회의록의 근거 문단으로 쓰여요.',
            }}
          />
        }
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 전문가 등록 창 */
  expert: (_m, _f) => {
    let t: string = '', b: ReactNode = '', act: string = '';
    t = '전문가 등록';
    act = 'saveExpert';
    b = (
      <>
        <div className="grid2">
          {<Field label={'이름'} name={'x_name'} />}
          {<Field label={'소속'} name={'x_org'} />}
          {
            <Field
              label={'전문가 그룹'}
              name={'x_group'}
              {...{
                options: S.expGroups,
                hint: '그룹은 전문가 관리의 그룹 설정에서 추가해요.',
              }}
            />
          }
          {<Field label={'분야'} name={'x_field'} />}
          {<Field label={'연락처'} name={'x_phone'} />}
          {
            <Field
              label={'메일'}
              name={'x_email'}
              {...{
                type: 'email',
                ph: 'name@example.com',
              }}
            />
          }
        </div>
        {
          <Field
            label={'주요 이력'}
            name={'x_career'}
            {...{
              area: 4,
              ph: '예: OO대학교 교수. 분리막 소재 연구 10년.',
            }}
          />
        }
        {
          <Field
            label={'공유 범위'}
            name={'x_share'}
            {...{
              options: xShareOpts(),
              hint: '내 소속 위계에서 골라요. 고른 부서와 그 하위 부서 직원이 볼 수 있어요.',
            }}
          />
        }
      </>
    );
    return <WrapModal t={t} b={b} act={act} wide={false} />;
  },
  /** 문서 보기 창 */
  view: (m, _f) => {
    const d = S.docs.find((x) => x.id === m.id);
    return (
      <WrapModal
        t={d.name}
        b={
          <>
            <div className="small muted">
              {d.kind} · {fdate(d.date)}
            </div>
            <div
              style={{
                whiteSpace: 'pre-wrap',
                maxWidth: '65ch',
              }}
            >
              {d.body || d.paras.join('\n\n')}
            </div>
          </>
        }
        act={''}
        wide={false}
      />
    );
  },
};
