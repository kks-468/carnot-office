// 메일: 서버 모드는 /api/mail, 시연 모드는 브라우저 안의 예시 메일함
import { S, render } from '../core/state';
import { api } from '../platform/api';
import { server } from '../platform/sync';

export type Addr = { name: string; email: string };
export type Folder = { id: string; role: string; name: string; unread: number; total: number };
export type Summary = {
  id: string; from: Addr[]; to: Addr[]; cc: Addr[]; subject: string; preview: string; receivedAt: string;
  seen: boolean; flagged?: boolean; answered?: boolean; hasAttachment: boolean; size: number;
};
export type Attachment = { blobId: string; name: string; type: string; size: number; data?: string };
export type Message = Summary & { html: string; text: string; replyTo: Addr[]; messageId: string; references: string[]; attachments: Attachment[] };
export type Page = { folder: string; total: number; page: number; pageSize: number; items: Summary[] };
export type Status = { enabled: boolean; domain?: string | null; address?: string | null };
export type NewFile = { name: string; type: string; data: string; size: number };
export type SendReq = { to: Addr[]; cc: Addr[]; subject: string; text: string; replyOf?: string; files: NewFile[]; forward: { blobId: string; name: string; type: string }[] };
export type DnsRecord = { name: string; type: string; value: string };
export type DomainInfo = { enabled: boolean; host?: string; domain?: string | null; records?: DnsRecord[] };

export const ROLE_LABEL: Record<string, string> = { inbox: '받은메일함', sent: '보낸메일함', drafts: '임시보관함', trash: '휴지통', junk: '스팸메일함', archive: '보관함' };

// ── 시연 모드 ─────────────────────────────

const DEMO_DOMAIN: Record<string, string> = { saesol: 'saesol.ac.kr', gaon: 'gaonmat.co.kr', nuritech: 'nuritech.co.kr' };
type DemoMail = Message & { box: string; owner: string };
let demo: DemoMail[] | null = null;
let seq = 1;

function orgDomain(orgId: string): string | null {
  const o = S.orgs[orgId];
  if (!o) return null;
  return o.mailDomain || DEMO_DOMAIN[o.code] || null;
}
function addrOf(p: any): Addr {
  const d = orgDomain(p.org);
  return { name: p.name, email: `${p.login}@${d}` };
}
function meP(): any {
  return S.people.find((x: any) => x.id === S.me);
}
const ago = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

function seedDemo(): DemoMail[] {
  const out: DemoMail[] = [];
  for (const p of S.people) {
    if (!p.login || !orgDomain(p.org)) continue;
    const co = S.people.filter((x: any) => x.org === p.org && x.login && x.id !== p.id);
    const a = co[0], b = co[1] || co[0], c = co[2] || co[0];
    const mine = addrOf(p);
    const mk = (from: any, subject: string, text: string, h: number, seen: boolean, att?: Attachment): DemoMail => ({
      id: 'm' + seq++, owner: p.id, box: 'inbox', from: [addrOf(from)], to: [mine], cc: [], subject, preview: text.slice(0, 120), receivedAt: ago(h),
      seen, hasAttachment: !!att, size: text.length * 2, html: '', text, replyTo: [], messageId: `<demo${seq}@carnot>`, references: [], attachments: att ? [att] : [],
    });
    if (a) out.push(mk(a, '12월 연구비 집행 내역 확인 부탁드려요', `${p.name}님, 안녕하세요.\n\n12월 연구비 집행 내역을 정리해서 공유드려요. 첨부 파일 확인하시고 수정할 부분이 있으면 금요일까지 알려 주세요.\n\n감사합니다.\n${a.name} 드림`, 2, false,
      { blobId: 'demo-a1', name: '12월_집행내역.csv', type: 'text/csv', size: 52, data: btoa(unescape(encodeURIComponent('날짜,항목,금액\n2026-12-01,재료비,1200000\n2026-12-03,회의비,85000\n'))) }));
    if (b) out.push(mk(b, '다음 주 연구단 회의 일정', `안녕하세요.\n\n다음 주 화요일 오후 2시에 연구단 정기 회의가 있어요. 장소는 산학협력관 3층 회의실이에요.\n참석 가능 여부를 회신 부탁드려요.\n\n${b.name}`, 26, false));
    if (c) out.push(mk(c, '결재 요청: 출장 신청서', `${p.name}님,\n\n대전 출장 신청서를 전자결재로 올렸어요. 시간 되실 때 확인 부탁드려요.\n\n${c.name}`, 50, true));
    out.push({ ...mk({ name: 'Carnot office', login: 'no-reply', org: p.org }, 'Carnot office 메일을 시작했어요', `${p.name}님의 회사 메일 주소는 ${mine.email} 이에요.\n받은 메일은 여기서 바로 읽고, 답장하고, 전달할 수 있어요.`, 120, true), from: [{ name: 'Carnot office', email: 'no-reply@carnot-office.com' }] });
    if (a) out.push({ ...mk(p, '회의록 공유드려요', `${a.name}님,\n\n지난 회의록 공유드려요.\n\n${p.name}`, 72, true), box: 'sent', from: [mine], to: [addrOf(a)] });
  }
  return out;
}
function store(): DemoMail[] {
  if (!demo) demo = seedDemo();
  return demo;
}
const sum = (m: DemoMail): Summary => ({ id: m.id, from: m.from, to: m.to, cc: m.cc, subject: m.subject, preview: m.preview, receivedAt: m.receivedAt, seen: m.seen, answered: m.answered, hasAttachment: m.hasAttachment, size: m.size });

const ROLES = ['inbox', 'sent', 'drafts', 'junk', 'trash'];

// ── 공통 함수 ─────────────────────────────

export async function status(): Promise<Status> {
  if (server.on) return api('/api/mail/status');
  const p = meP();
  const d = p && orgDomain(p.org);
  return { enabled: true, domain: d, address: d ? `${p.login}@${d}` : null };
}

export async function folders(): Promise<Folder[]> {
  if (server.on) return api('/api/mail/folders');
  const mine = store().filter((m) => m.owner === S.me);
  return ROLES.map((r) => ({ id: r, role: r, name: ROLE_LABEL[r], unread: mine.filter((m) => m.box === r && !m.seen).length, total: mine.filter((m) => m.box === r).length }));
}

export async function list(folder: string, q: string, page: number): Promise<Page> {
  if (server.on) return api(`/api/mail/messages?folder=${encodeURIComponent(folder)}&q=${encodeURIComponent(q)}&page=${page}`);
  const k = q.trim().toLowerCase();
  const items = store()
    .filter((m) => m.owner === S.me && m.box === folder)
    .filter((m) => !k || (m.subject + m.text + m.from.map((a) => a.name + a.email).join()).toLowerCase().includes(k))
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return { folder, total: items.length, page, pageSize: 30, items: items.slice(page * 30, page * 30 + 30).map(sum) };
}

export async function get(id: string): Promise<Message> {
  if (server.on) return api(`/api/mail/messages/${encodeURIComponent(id)}`);
  const m = store().find((x) => x.id === id && x.owner === S.me);
  if (!m) throw { message: '메일을 찾지 못했어요.' };
  m.seen = true;
  return { ...m };
}

export async function setSeen(id: string, seen: boolean): Promise<void> {
  if (server.on) return void (await api(`/api/mail/messages/${encodeURIComponent(id)}/seen`, { body: { seen } }));
  const m = store().find((x) => x.id === id);
  if (m) m.seen = seen;
}

// ── 내 메일 서명 (직원마다 하나, 본인만) ─────────────────────────────

/** 서명 설정: 글, 새 메일에 넣기, 답장·전달에 넣기 */
export type Signature = { text: string; onNew: boolean; onReply: boolean };
let demoSig: Signature = { text: '', onNew: true, onReply: true };

/** 내 서명 불러오기 (서버: GET /api/mail/signature, 시연판: 이 화면 안에서만) */
export async function signature(): Promise<Signature> {
  if (server.on) return api('/api/mail/signature');
  return { ...demoSig };
}

/** 내 서명 저장 (빈 글이면 서버가 지워요) */
export async function saveSignature(s: Signature): Promise<Signature> {
  if (server.on) return api('/api/mail/signature', { method: 'PUT', body: s });
  demoSig = { ...s, text: s.text.trim() };
  return { ...demoSig };
}

export async function trash(ids: string[]): Promise<void> {
  if (server.on) return void (await api('/api/mail/trash', { body: { ids } }));
  demo = store().filter((m) => !(ids.includes(m.id) && m.box === 'trash'));
  for (const m of demo) if (ids.includes(m.id)) m.box = 'trash';
}

export async function send(r: SendReq): Promise<void> {
  if (server.on) return void (await api('/api/mail/send', { body: r }));
  const p = meP();
  const from = addrOf(p);
  const atts: Attachment[] = [
    ...r.files.map((f, i) => ({ blobId: `demo-n${seq}-${i}`, name: f.name, type: f.type, size: f.size, data: f.data })),
    ...r.forward.map((f) => ({ ...(store().flatMap((m) => m.attachments).find((a) => a.blobId === f.blobId) as Attachment) })),
  ];
  const base = { from: [from], to: r.to, cc: r.cc, subject: r.subject, preview: r.text.slice(0, 120), receivedAt: new Date().toISOString(), hasAttachment: atts.length > 0, size: r.text.length * 2, html: '', text: r.text, replyTo: [], messageId: `<demo${seq}@carnot>`, references: [], attachments: atts };
  store().push({ ...base, id: 'm' + seq++, owner: p.id, box: 'sent', seen: true });
  // 같은 시연 회사 사람에게 보내면 그 사람 받은메일함에도 넣어요
  for (const a of [...r.to, ...r.cc]) {
    const q = S.people.find((x: any) => x.login && orgDomain(x.org) && addrOf(x).email === a.email.toLowerCase());
    if (q) store().push({ ...base, id: 'm' + seq++, owner: q.id, box: 'inbox', seen: false });
  }
  if (r.replyOf) {
    const o = store().find((m) => m.id === r.replyOf);
    if (o) o.answered = true;
  }
}

export function blobUrl(a: Attachment): string {
  if (a.data) return `data:${a.type};base64,${a.data}`;
  return `/api/mail/blob/${encodeURIComponent(a.blobId)}?name=${encodeURIComponent(a.name)}&type=${encodeURIComponent(a.type)}`;
}

export async function directory(): Promise<Addr[]> {
  if (server.on) return (await api<any[]>('/api/mail/directory')).map((x) => ({ name: x.name, email: x.email }));
  const p = meP();
  return S.people.filter((x: any) => x.org === p?.org && x.login && x.acct !== '중지').map(addrOf);
}

export async function unread(): Promise<number> {
  if (server.on) return (await api<{ count: number }>('/api/mail/unread')).count;
  return store().filter((m) => m.owner === S.me && m.box === 'inbox' && !m.seen).length;
}

/** 왼쪽 메뉴의 안 읽은 메일 수 */
export async function refreshUnread(): Promise<void> {
  try {
    const n = await unread();
    if (S.mailUnread !== n) {
      S.mailUnread = n;
      render();
    }
  } catch {
    /* 메일 서버가 없거나 도메인이 없으면 표시하지 않아요 */
  }
}

// ── 기관 관리자: 도메인 ─────────────────────────────

export async function domainInfo(): Promise<DomainInfo> {
  if (server.on) return api('/api/mail/domain');
  const d = orgDomain(S.view);
  return { enabled: true, host: 'mail.carnot-office.com', domain: d, records: d ? demoRecords(d) : [] };
}

export async function setDomain(domain: string): Promise<DomainInfo> {
  if (server.on) return api('/api/mail/domain', { method: 'PUT', body: { domain } });
  S.orgs[S.view].mailDomain = domain.trim().toLowerCase();
  demo = null;
  return domainInfo();
}

function demoRecords(d: string): DnsRecord[] {
  const h = 'mail.carnot-office.com';
  return [
    { name: d, type: 'MX', value: `10 ${h}` },
    { name: d, type: 'TXT', value: `v=spf1 include:${h} -all` },
    { name: `v1-rsa-20261207._domainkey.${d}`, type: 'TXT', value: 'v=DKIM1; k=rsa; h=sha256; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA(시연 값)' },
    { name: `_dmarc.${d}`, type: 'TXT', value: `v=DMARC1; p=quarantine; rua=mailto:postmaster@${d}` },
    { name: `autoconfig.${d}`, type: 'CNAME', value: h },
  ];
}

export function fmtDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}
export function fmtFull(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const who = (a: Addr) => a.name || a.email;
export const fullAddr = (a: Addr) => (a.name ? `${a.name} <${a.email}>` : a.email);
export function size(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
