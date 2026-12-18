// 내 메일 서명 설정 (메일 화면 위쪽 '서명' 버튼). 직원마다 각자 정하고, 본인 것만 보여요.
import { useEffect, useState } from 'react';
import { toast } from '../core/runtime';
import * as M from './mailApi';
import { SIG_SEP } from './signature';

const MAX = 2000; // 서버 MailSignatureService.MAX와 같아요
const errMsg = (e: any) => e?.message || '잠시 뒤 다시 해 주세요.';

/** 서명 설정 화면. 저장하면 onSaved로 새 값을 알려 줘서 바로 쓰기 창에 써요. */
export function MailSignature({ onClose, onSaved }: { onClose: () => void; onSaved: (s: M.Signature) => void }) {
  const [s, setS] = useState<M.Signature | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    M.signature().then(setS, (e) => setErr(errMsg(e)));
  }, []);
  if (err && !s) return <div className="notice warn">{err}</div>;
  if (!s) return <p className="muted">불러오는 중…</p>;
  const set = (p: Partial<M.Signature>) => setS({ ...s, ...p });
  const save = async () => {
    if (s.text.length > MAX) return setErr(`서명은 ${MAX}자까지 넣을 수 있어요.`);
    setBusy(true);
    setErr('');
    try {
      const r = await M.saveSignature(s);
      onSaved(r);
      toast(r.text ? '서명을 저장했어요. 다음 메일부터 들어가요.' : '서명을 지웠어요.');
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="mailsig" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <h3 className="h3">내 메일 서명</h3>
      <p className="small muted" style={{ marginTop: 0 }}>메일을 쓸 때 본문 아래에 자동으로 들어가요. 들어간 뒤에도 본문에서 고치거나 지울 수 있어요. 나만 보고 고칠 수 있어요.</p>
      <label className="field" htmlFor="ms-text">
        <span>서명</span>
        <textarea id="ms-text" className="mailtext" rows={6} value={s.text} maxLength={MAX} onChange={(e) => set({ text: e.target.value })}
          placeholder={'예)\n홍길동 / 선임연구원\n새솔대학교 산학협력단 연구지원본부\nT. 02-123-4567  M. 010-0000-0000'} />
        <small>{s.text.length} / {MAX}자</small>
      </label>
      <label className="check" htmlFor="ms-new">
        <input id="ms-new" type="checkbox" checked={s.onNew} onChange={(e) => set({ onNew: e.target.checked })} />
        <span>새 메일에 넣기</span>
      </label>
      <label className="check" htmlFor="ms-reply">
        <input id="ms-reply" type="checkbox" checked={s.onReply} onChange={(e) => set({ onReply: e.target.checked })} />
        <span>답장·전달에 넣기</span>
      </label>
      {s.text.trim() ? (
        <div className="sigpreview" aria-label="미리보기">
          <span className="small muted">미리보기</span>
          <pre className="mtext">{`(본문)\n\n${SIG_SEP}\n${s.text.trim()}`}</pre>
        </div>
      ) : null}
      {err ? <p className="err">{err}</p> : null}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn" onClick={onClose}>취소</button>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
      </div>
    </form>
  );
}
