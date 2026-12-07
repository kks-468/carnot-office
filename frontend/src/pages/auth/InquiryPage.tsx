// 첫 화면의 도입문의: 남기면 Carnot 운영자 콘솔에 들어가고, 담당자가 연락해 회사를 열어 드려요.
import { useState, type FormEvent } from 'react';
import { S, render } from '../../core/state';
import { api } from '../../platform/api';
import { server } from '../../platform/sync';
import { FEATURES } from '../../billing/format';
import { AuthBox } from './AuthParts';

/** 사업자등록번호를 000-00-00000 모양으로 */
const bizFmt = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 10);
  return d.length <= 3 ? d : d.length <= 5 ? `${d.slice(0, 3)}-${d.slice(3)}` : `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
};

const back = () => {
  S.inquiry = false;
  render();
  window.scrollTo(0, 0);
};

export function InquiryPage() {
  const [f, setF] = useState({ bizNumber: '', orgName: '', orgType: '대학', contactName: '', phone: '', email: '', usersEst: '', features: FEATURES.map((x) => x[0]), message: '', agree: false, website: '' });
  const [err, setErr] = useState('');
  const [file, setFile] = useState<{ name: string; type: string; data: string; size: number } | null>(null);
  /** 사업자등록증 파일 읽기 (PDF·JPG·PNG, 10MB까지) */
  const pickFile = (fl: FileList | null) => {
    const x = fl?.[0];
    if (!x) return;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(x.type)) return setErr('사업자등록증은 PDF·JPG·PNG 파일만 올릴 수 있어요.');
    if (x.size > 10 * 1024 * 1024) return setErr('사업자등록증 파일은 10MB까지 올릴 수 있어요.');
    setErr('');
    const rd = new FileReader();
    rd.onload = () => setFile({ name: x.name, type: x.type, size: x.size, data: String(rd.result).replace(/^data:[^,]*,/, '') });
    rd.readAsDataURL(x);
  };
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!f.orgName.trim()) return setErr('기관명을 입력해 주세요.');
    if (f.bizNumber.replace(/\D/g, '').length !== 10) return setErr('사업자등록번호 10자리를 입력해 주세요.');
    if (!file) return setErr('사업자등록증을 첨부해 주세요.');
    if (!f.contactName.trim()) return setErr('담당자 이름을 입력해 주세요.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErr('이메일을 확인해 주세요.');
    if (!f.agree) return setErr('개인정보 수집·이용에 동의해 주세요.');
    setBusy(true);
    try {
      if (server.on) await api('/api/public/inquiries', { body: { ...f, usersEst: f.usersEst ? +f.usersEst : null, bizFile: file && { name: file.name, type: file.type, data: file.data } } });
      setDone(true);
    } catch (x: any) {
      setErr(x?.message || '잠시 뒤 다시 남겨 주세요.');
    }
    setBusy(false);
  };
  if (done)
    return (
      <AuthBox>
        <div className="inqdone">
          <h1>문의를 받았어요</h1>
          <p className="muted">
            {f.contactName}님, 남겨 주셔서 고마워요.
            <br />
            담당자가 영업일 기준 1~2일 안에 {f.email}(으)로 연락드릴게요.
          </p>
          {S.demo ? <p className="small muted">시연 화면이라 실제로 보내지는 않았어요.</p> : null}
          <button className="btn primary full" onClick={back}>로그인 화면으로</button>
        </div>
      </AuthBox>
    );
  return (
    <AuthBox wide>
      <form className="inqform" onSubmit={submit} noValidate>
        <h1>도입문의</h1>
        <p className="muted small" style={{ marginTop: -4 }}>
          남겨 주시면 Carnot office 담당자가 연락드려 회사 주소와 관리자 계정을 열어 드려요. 처음 30일은 무료로 써 볼 수 있어요.
        </p>
        <div className="grid2">
          <label className="fld"><span>기관명 *</span><input type="text" value={f.orgName} onChange={(e) => set('orgName', e.target.value)} placeholder="예: 새솔대학교 산학협력단" maxLength={100} /></label>
          <label className="fld"><span>기관 종류</span>
            <select value={f.orgType} onChange={(e) => set('orgType', e.target.value)}>{['대학', '기업', '연구소', '기타'].map((x) => <option key={x}>{x}</option>)}</select>
          </label>
          <label className="fld"><span>사업자등록번호 *</span>
            <input type="text" inputMode="numeric" value={f.bizNumber} onChange={(e) => set('bizNumber', bizFmt(e.target.value))} placeholder="000-00-00000" maxLength={12} />
          </label>
          <div className="fld"><span>사업자등록증 *</span>
            <label className="filepick">
              <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => { pickFile(e.target.files); e.target.value = ''; }} />
              <span className="btn sm">파일 고르기</span>
              <span className={file ? 'small' : 'small muted'}>{file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))}KB)` : 'PDF·JPG·PNG, 10MB까지'}</span>
            </label>
          </div>
          <label className="fld"><span>담당자 이름 *</span><input type="text" value={f.contactName} onChange={(e) => set('contactName', e.target.value)} maxLength={50} /></label>
          <label className="fld"><span>연락처</span><input type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="010-0000-0000" maxLength={30} /></label>
          <label className="fld"><span>이메일 *</span><input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} placeholder="name@company.com" maxLength={120} /></label>
          <label className="fld"><span>사용할 인원 (대략)</span><input type="number" min={1} value={f.usersEst} onChange={(e) => set('usersEst', e.target.value)} placeholder="예: 30" /></label>
        </div>
        <div className="fld" style={{ marginTop: 12 }}>
          <span>관심 있는 기능</span>
          <div className="featpick">
            {FEATURES.map(([k, n, d]) => (
              <label key={k} className={'featopt' + (f.features.includes(k) ? ' on' : '')}>
                <input type="checkbox" checked={f.features.includes(k)} onChange={() => set('features', f.features.includes(k) ? f.features.filter((x) => x !== k) : [...f.features, k])} />
                <span><b>{n}</b><span className="small muted">{d}</span></span>
              </label>
            ))}
          </div>
          <span className="small muted">업무지원(전자결재·업무보고·회사일정)은 기본으로 들어가요.</span>
        </div>
        <label className="fld" style={{ marginTop: 12 }}>
          <span>문의 내용</span>
          <textarea rows={5} value={f.message} onChange={(e) => set('message', e.target.value)} placeholder="쓰고 있는 시스템, 원하는 시작 시기, 회사 메일 도메인 등을 적어 주시면 더 빨리 안내해 드려요." maxLength={3000} />
        </label>
        {/* 자동 등록 막기용 칸 (사람에게는 안 보여요) */}
        <input type="text" value={f.website} onChange={(e) => set('website', e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }} />
        <label className="check" style={{ marginTop: 12 }}>
          <input type="checkbox" checked={f.agree} onChange={(e) => set('agree', e.target.checked)} />
          <span className="small">
            (필수) 상담을 위해 기관명·사업자등록번호·사업자등록증·담당자 이름·연락처·이메일을 수집하고, 상담이 끝나면 1년 뒤 지우는 데 동의해요.
          </span>
        </label>
        {err ? <div className="err" style={{ marginTop: 8 }}>{err}</div> : null}
        <button className="btn primary full" style={{ marginTop: 12 }} disabled={busy}>{busy ? '보내는 중…' : '문의 남기기'}</button>
        <div className="authlinks">
          <button type="button" className="linkbtn" onClick={back}>로그인 화면으로</button>
        </div>
      </form>
    </AuthBox>
  );
}
