// 메일: 받은메일함·보낸메일함, 읽기, 쓰기·답장·전달, 첨부
import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { S, render, useS } from '../core/state';
import { hasFeature } from '../platform/features';
import { isOrgAdmin } from '../core/acl';
import { toast } from '../core/runtime';
import * as M from './mailApi';
import type { Addr, Message, NewFile, Page, Status } from './mailApi';
import { MailSignature } from './MailSignature';
import { withSignature } from './signature';

type Draft = { to: Addr[]; cc: Addr[]; subject: string; text: string; replyOf?: string; files: NewFile[]; forward: M.Attachment[]; showCc: boolean };
type View = { k: 'list' } | { k: 'read'; id: string } | { k: 'compose'; d: Draft } | { k: 'sig' };

const empty = (): Draft => ({ to: [], cc: [], subject: '', text: '', files: [], forward: [], showCc: false });
const errMsg = (e: any) => e?.message || '잠시 뒤 다시 해 주세요.';

export function MailPage({ folder }: { folder: string }) {
  useS();
  const [st, setSt] = useState<Status | null>(null);
  const [err, setErr] = useState('');
  const who = S.me; // 다른 사람으로 바뀌면 다시 불러와요 (S는 전역이라 값으로 꺼내 둬요)
  useEffect(() => {
    M.status().then(setSt, (e) => setErr(errMsg(e)));
  }, [who]);
  if (err) return <div className="notice warn">{err}</div>;
  if (!st) return <p className="muted">불러오는 중…</p>;
  if ((st as any).feature === false) return <div className="notice">메일 기능을 구독하지 않았어요. 기관 관리자에게 문의해 주세요.</div>;
  if (!st.enabled)
    return <div className="notice">메일 서버가 아직 연결되지 않았어요. Carnot office 고객센터로 문의해 주세요.</div>;
  if (!st.domain)
    return (
      <div className="notice">
        회사 메일 도메인이 아직 없어요. {isOrgAdmin() ? <>기관설정 → <b>메일 설정</b>에서 회사 도메인을 등록해 주세요.</> : '기관 관리자에게 메일 도메인 등록을 요청해 주세요.'}
      </div>
    );
  return <Mailbox address={st.address || ''} start={folder || 'inbox'} />;
}

function Mailbox({ address, start }: { address: string; start: string }) {
  const [box, setBox] = useState(start);
  const [view, setView] = useState<View>({ k: 'list' });
  const [tick, setTick] = useState(0);
  // 내 메일 서명: 한 번 불러 두고, 쓰기 창을 열 때 본문에 넣어요 (못 불러와도 메일 쓰기는 그대로)
  const [sig, setSig] = useState<M.Signature | null>(null);
  useEffect(() => {
    M.signature().then(setSig, () => setSig(null));
  }, []);
  /** 쓰기 창 열기: 답장·전달(원문이 있거나 replyOf)이면 답장용, 아니면 새 메일용 서명을 넣어요 */
  const compose = (d: Draft) => {
    const reply = !!d.replyOf || !!d.text || d.forward.length > 0;
    setView({ k: 'compose', d: { ...d, text: withSignature(d.text, sig, reply) } });
  };
  const reload = () => {
    setTick((t) => t + 1);
    M.refreshUnread();
  };
  const go = (k: string) => {
    // 왼쪽 메뉴에 있는 메일함이면 메뉴를 바꾸고, 휴지통은 이 화면 안에서
    if (k === 'trash') {
      setBox('trash');
      setView({ k: 'list' });
    } else {
      S.menu = 'mail:' + k;
      render();
    }
  };
  return (
    <div className="mailwrap">
      <div className="mailhead">
        <button className="btn primary" onClick={() => compose(empty())}>
          메일 쓰기
        </button>
        <button className="btn sm" onClick={() => setView({ k: 'sig' })} aria-pressed={view.k === 'sig'}>
          서명
        </button>
        <span className="mailaddr" title="내 메일 주소">{address}</span>
        <span style={{ flex: 1 }} />
        {box === 'trash' ? (
          <button className="btn sm" onClick={() => { setBox(start); setView({ k: 'list' }); }}>← {M.ROLE_LABEL[start]}</button>
        ) : (
          <button className="btn sm" onClick={() => go('trash')}>휴지통</button>
        )}
      </div>
      <section className="mailmain">
        {view.k === 'sig' ? (
          <MailSignature onClose={() => setView({ k: 'list' })} onSaved={setSig} />
        ) : view.k === 'compose' ? (
          <Compose init={view.d} onDone={(sent) => { if (sent) go('sent'); else setView({ k: 'list' }); }} />
        ) : view.k === 'read' ? (
          <Reader id={view.id} me={address} onBack={() => { setView({ k: 'list' }); reload(); }} onCompose={compose} />
        ) : (
          <List key={box} folder={box} title={M.ROLE_LABEL[box] || ''} sentBox={box === 'sent' || box === 'drafts'} tick={tick}
            onOpen={(id) => setView({ k: 'read', id })} onChanged={reload} />
        )}
      </section>
    </div>
  );
}

function List({ folder, title, sentBox, tick, onOpen, onChanged }: { folder: string; title: string; sentBox: boolean; tick: number; onOpen: (id: string) => void; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [qq, setQq] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBusy(true);
    M.list(folder, qq, page).then((d) => { setData(d); setSel([]); setBusy(false); }, (e) => { toast(errMsg(e)); setBusy(false); });
  }, [folder, qq, page, tick]);
  const items = data?.items || [];
  const all = items.length > 0 && sel.length === items.length;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const del = async () => {
    try {
      await M.trash(sel);
      toast(folder === 'trash' ? '완전히 지웠어요.' : '휴지통으로 옮겼어요.');
      onChanged();
    } catch (e) {
      toast(errMsg(e));
    }
  };
  const mark = async (seen: boolean) => {
    for (const id of sel) await M.setSeen(id, seen).catch(() => {});
    onChanged();
  };
  return (
    <>
      <div className="mailbar">
        <h2>{title} <span className="muted small">{data ? `${data.total}통` : ''}</span></h2>
        <form className="mailsearch" onSubmit={(e) => { e.preventDefault(); setPage(0); setQq(q); }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="보낸 사람·제목·내용 검색" aria-label="메일 검색" />
          <button className="btn sm">검색</button>
        </form>
      </div>
      <div className="mailtools">
        <label className="check">
          <input type="checkbox" checked={all} onChange={() => setSel(all ? [] : items.map((m) => m.id))} aria-label="모두 고르기" />
        </label>
        <button className="btn sm" disabled={!sel.length} onClick={del}>{folder === 'trash' ? '완전히 지우기' : '지우기'}</button>
        <button className="btn sm" disabled={!sel.length} onClick={() => mark(true)}>읽음</button>
        <button className="btn sm" disabled={!sel.length} onClick={() => mark(false)}>안 읽음</button>
        <button className="btn sm" onClick={onChanged} title="새로고침">새로고침</button>
        {busy ? <span className="muted small">불러오는 중…</span> : null}
      </div>
      {qq ? <div className="notice">‘{qq}’ 검색 결과 · <button className="linkbtn" onClick={() => { setQ(''); setQq(''); }}>검색 지우기</button></div> : null}
      <div className="maillist" role="list">
        {items.length === 0 && !busy ? <p className="muted empty">메일이 없어요.</p> : null}
        {items.map((m) => {
          const who = sentBox ? '받는 사람: ' + m.to.map(M.who).join(', ') : m.from.map(M.who).join(', ');
          return (
            <div key={m.id} role="listitem" className={'mrow' + (m.seen ? '' : ' unread') + (sel.includes(m.id) ? ' sel' : '')}>
              <input type="checkbox" checked={sel.includes(m.id)} onChange={() => setSel(sel.includes(m.id) ? sel.filter((x) => x !== m.id) : [...sel, m.id])} aria-label="고르기" />
              <button className="mopen" onClick={() => onOpen(m.id)}>
                <span className="mwho">{who}</span>
                <span className="msub">
                  {m.answered ? <span className="tag">답장함</span> : null}
                  <b>{m.subject || '(제목 없음)'}</b>
                  <span className="muted"> {m.preview}</span>
                </span>
                <span className="mmeta">
                  {m.hasAttachment ? <span title="첨부 있음" aria-label="첨부 있음">📎</span> : null}
                  <span className="num">{M.fmtDate(m.receivedAt)}</span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
      {pages > 1 ? (
        <div className="mailpage">
          <button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button>
          <span className="num">{page + 1} / {pages}</span>
          <button className="btn sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>다음</button>
        </div>
      ) : null}
    </>
  );
}

/** 메일 본문(HTML)은 깨끗하게 거른 뒤 스크립트가 돌지 않는 틀 안에 보여요 */
function HtmlBody({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const clean = useMemo(() => {
    const body = DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'button'], FORBID_ATTR: ['style'] });
    return `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>body{font:14px/1.6 -apple-system,'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#1d2433;margin:0;word-break:break-word}img{max-width:100%;height:auto}table{max-width:100%}blockquote{margin:0 0 0 8px;padding-left:10px;border-left:3px solid #ddd;color:#555}</style></head><body>${body}</body></html>`;
  }, [html]);
  const fit = () => {
    const d = ref.current?.contentDocument;
    if (d && ref.current) ref.current.style.height = Math.min(4000, d.documentElement.scrollHeight + 8) + 'px';
  };
  return <iframe ref={ref} className="mailhtml" title="메일 본문" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={clean} onLoad={fit} />;
}

function textOf(m: Message): string {
  if (m.text) return m.text;
  const d = new DOMParser().parseFromString(DOMPurify.sanitize(m.html), 'text/html');
  return (d.body.innerText || d.body.textContent || '').trim();
}

function quote(m: Message): string {
  return `\n\n-----Original Message-----\n보낸 사람: ${m.from.map(M.fullAddr).join(', ')}\n받는 사람: ${m.to.map(M.fullAddr).join(', ')}\n${m.cc.length ? '참조: ' + m.cc.map(M.fullAddr).join(', ') + '\n' : ''}날짜: ${M.fmtFull(m.receivedAt)}\n제목: ${m.subject}\n\n${textOf(m)}`;
}

function Reader({ id, me, onBack, onCompose }: { id: string; me: string; onBack: () => void; onCompose: (d: Draft) => void }) {
  const [m, setM] = useState<Message | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    M.get(id).then((x) => { setM(x); M.refreshUnread(); }, (e) => setErr(errMsg(e)));
  }, [id]);
  if (err) return <div className="notice warn">{err} <button className="linkbtn" onClick={onBack}>목록으로</button></div>;
  if (!m) return <p className="muted">불러오는 중…</p>;
  const notMe = (a: Addr) => a.email.toLowerCase() !== me.toLowerCase();
  const re = (s: string) => (/^re:/i.test(s) ? s : 'Re: ' + s);
  const reply = (all: boolean) => {
    const to = (m.replyTo.length ? m.replyTo : m.from).filter(notMe);
    const rest = all ? [...m.to, ...m.cc].filter(notMe).filter((a) => !to.some((t) => t.email === a.email)) : [];
    onCompose({ ...empty(), to: to.length ? to : m.from, cc: rest, showCc: rest.length > 0, subject: re(m.subject), text: quote(m), replyOf: m.id });
  };
  const forward = () => onCompose({ ...empty(), subject: /^fw:/i.test(m.subject) ? m.subject : 'Fw: ' + m.subject, text: quote(m), forward: m.attachments });
  const del = async () => {
    try {
      await M.trash([m.id]);
      toast('지웠어요.');
      onBack();
    } catch (e) {
      toast(errMsg(e));
    }
  };
  return (
    <article className="mailread">
      <div className="mailtools">
        <button className="btn sm" onClick={onBack}>목록</button>
        <button className="btn sm primary" onClick={() => reply(false)}>답장</button>
        <button className="btn sm" onClick={() => reply(true)}>전체 답장</button>
        <button className="btn sm" onClick={forward}>전달</button>
        <button className="btn sm" onClick={del}>지우기</button>
        <button className="btn sm" onClick={async () => { await M.setSeen(m.id, false); onBack(); }}>안 읽음으로</button>
      </div>
      <h2 className="msubject">{m.subject || '(제목 없음)'}</h2>
      <dl className="mhead">
        <dt>보낸 사람</dt><dd>{m.from.map(M.fullAddr).join(', ')}</dd>
        <dt>받는 사람</dt><dd>{m.to.map(M.fullAddr).join(', ') || '-'}</dd>
        {m.cc.length ? (<><dt>참조</dt><dd>{m.cc.map(M.fullAddr).join(', ')}</dd></>) : null}
        <dt>날짜</dt><dd className="num">{M.fmtFull(m.receivedAt)}</dd>
      </dl>
      {m.attachments.length ? (
        <div className="matts">
          <b>첨부 {m.attachments.length}개</b>
          {m.attachments.map((a) => (
            <a key={a.blobId} href={M.blobUrl(a)} download={a.name} className="matt">
              📎 {a.name} <span className="muted small">{M.size(a.size)}</span>
            </a>
          ))}
        </div>
      ) : null}
      <div className="mbody">{m.html ? <HtmlBody html={m.html} /> : <pre className="mtext">{m.text}</pre>}</div>
    </article>
  );
}

function parseAddr(s: string): Addr | null {
  const t = s.trim().replace(/[,;]$/, '').trim();
  if (!t) return null;
  const m = t.match(/^(.*)<([^>]+)>$/);
  const email = (m ? m[2] : t).trim().toLowerCase();
  const name = (m ? m[1] : '').trim().replace(/^"|"$/g, '');
  return /^[^\s@<>"]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ? { name, email } : null;
}

function AddrInput({ label, value, onChange, book, id }: { label: string; value: Addr[]; onChange: (v: Addr[]) => void; book: Addr[]; id: string }) {
  const [t, setT] = useState('');
  const [bad, setBad] = useState('');
  const add = (raw: string) => {
    const parts = raw.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
    const next = [...value];
    for (const p of parts) {
      const hit = book.find((b) => b.name === p || b.email === p.toLowerCase());
      const a = hit || parseAddr(p);
      if (!a) { setBad(`‘${p}’은(는) 메일 주소가 아니에요.`); setT(p); return; }
      if (!next.some((x) => x.email === a.email)) next.push(a);
    }
    setBad('');
    setT('');
    onChange(next);
  };
  return (
    <div className="addrrow">
      <label htmlFor={id}>{label}</label>
      <div className="addrbox">
        {value.map((a) => (
          <span key={a.email} className="chip" title={a.email}>
            {M.who(a)}
            <button type="button" aria-label={`${M.who(a)} 빼기`} onClick={() => onChange(value.filter((x) => x.email !== a.email))}>×</button>
          </span>
        ))}
        <input id={id} list={id + '-book'} value={t} placeholder={value.length ? '' : '이름이나 메일 주소'}
          onChange={(e) => { const v = e.target.value; if (/[,;]$/.test(v)) add(v); else setT(v); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(t); } else if (e.key === 'Backspace' && !t && value.length) onChange(value.slice(0, -1)); }}
          onBlur={() => t.trim() && add(t)} />
        <datalist id={id + '-book'}>
          {book.map((b) => <option key={b.email} value={M.fullAddr(b)} />)}
        </datalist>
      </div>
      {bad ? <div className="err small">{bad}</div> : null}
    </div>
  );
}

const MAX = 20 * 1024 * 1024;

function Compose({ init, onDone }: { init: Draft; onDone: (sent: boolean) => void }) {
  const [d, setD] = useState<Draft>(init);
  const [book, setBook] = useState<Addr[]>([]);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  useEffect(() => {
    M.directory().then(setBook, () => {});
  }, []);
  const total = d.files.reduce((n, f) => n + f.size, 0) + d.forward.reduce((n, f) => n + f.size, 0);
  const pick = (list: FileList | null) => {
    if (!list) return;
    Array.from(list).forEach((f) => {
      if (total + f.size > MAX) { setErr('첨부 파일은 합쳐서 20MB까지 보낼 수 있어요.'); return; }
      const r = new FileReader();
      r.onload = () => {
        const data = String(r.result).replace(/^data:[^,]*,/, '');
        setD((x) => ({ ...x, files: [...x.files, { name: f.name, type: f.type || 'application/octet-stream', size: f.size, data }] }));
      };
      r.readAsDataURL(f);
    });
  };
  const go = async () => {
    setErr('');
    if (!d.to.length && !d.cc.length) return setErr('받는 사람을 넣어 주세요.');
    setSending(true);
    try {
      await M.send({ to: d.to, cc: d.cc, subject: d.subject.trim() || '(제목 없음)', text: d.text, replyOf: d.replyOf, files: d.files, forward: d.forward.map((f) => ({ blobId: f.blobId, name: f.name, type: f.type })) });
      toast('메일을 보냈어요.');
      onDone(true);
    } catch (e) {
      setErr(errMsg(e));
      setSending(false);
    }
  };
  return (
    <form className="compose" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <div className="mailbar">
        <h2>{d.replyOf ? '답장 쓰기' : d.forward.length || /^fw:/i.test(d.subject) ? '전달하기' : '메일 쓰기'}</h2>
      </div>
      <AddrInput id="mc-to" label="받는 사람" value={d.to} onChange={(to) => set({ to })} book={book} />
      {d.showCc ? <AddrInput id="mc-cc" label="참조" value={d.cc} onChange={(cc) => set({ cc })} book={book} /> : (
        <button type="button" className="linkbtn small" onClick={() => set({ showCc: true })}>+ 참조 넣기</button>
      )}
      <div className="addrrow">
        <label htmlFor="mc-subj">제목</label>
        <input id="mc-subj" type="text" value={d.subject} onChange={(e) => set({ subject: e.target.value })} maxLength={300} />
      </div>
      <div className="addrrow">
        <label>첨부</label>
        <div>
          <input type="file" multiple onChange={(e) => { pick(e.target.files); e.target.value = ''; }} aria-label="첨부 파일 고르기" />
          <div className="matts">
            {[...d.forward.map((f) => ({ k: 'w' + f.blobId, name: f.name, size: f.size, rm: () => set({ forward: d.forward.filter((x) => x !== f) }) })),
              ...d.files.map((f, i) => ({ k: 'f' + i, name: f.name, size: f.size, rm: () => set({ files: d.files.filter((x) => x !== f) }) }))].map((f) => (
              <span key={f.k} className="chip">📎 {f.name} <span className="muted small">{M.size(f.size)}</span>
                <button type="button" aria-label={`${f.name} 빼기`} onClick={f.rm}>×</button>
              </span>
            ))}
            {total ? <span className="muted small">합계 {M.size(total)} / 20MB</span> : null}
          </div>
        </div>
      </div>
      <textarea className="mailtext" value={d.text} onChange={(e) => set({ text: e.target.value })} rows={16} aria-label="본문" autoFocus={!!d.to.length} />
      {err ? <div className="notice warn">{err}</div> : null}
      <div className="row">
        <button className="btn primary" disabled={sending}>{sending ? '보내는 중…' : '보내기'}</button>
        <button type="button" className="btn" onClick={() => onDone(false)} disabled={sending}>취소</button>
      </div>
    </form>
  );
}

/** 왼쪽 메뉴가 그려질 때 한 번, 그리고 1분마다 안 읽은 메일 수를 가져와요 */
export function useMailUnread() {
  const who = S.me;
  useEffect(() => {
    if (!S.auth || !hasFeature('mail')) return;
    M.refreshUnread();
    const t = setInterval(M.refreshUnread, 60000);
    return () => clearInterval(t);
  }, [who]);
}

