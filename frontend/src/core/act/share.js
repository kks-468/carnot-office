// 파일공유(업무지원): 기관 공용 폴더에 양식·규정 같은 파일을 올리고 내려받아요.
// 버튼의 data-a="이름"이 A.이름을, 파일 고르기 data-a-change="shareUp"이 CHANGE.shareUp을 불러요 (core/actions.js에서 합쳐요).
// - 데이터: S.shares = [{ id, org, type:'folder'|'file', name, folder(폴더 id, 맨 위는 ''), file(FileRef), size, by, at }]
//   서버에는 records(kind 'share')로 저장돼요. 파일 내용은 /api/files에만 두고 문서에는 FileRef만 남겨요 (platform/files.ts).
// - 권한: 같은 기관 모두 보고 올려요. 고치기·지우기는 올린 사람·관리자만 (서버 SyncService도 같은 규칙으로 막아요).
import { S, render } from '../state';
import { TODAY } from '../catalog';
import { me } from '../org';
import { isOrgAdmin } from '../acl';
import { uid } from '../util';
import { openModal, save, toast } from '../runtime';
import { MAX_FILE, fileBlob, uploadFile } from '../../platform/files';
import { server } from '../../platform/sync';

/** 우리 기관 파일공유 항목 전체 */
export const sharesOf = (org = S.view) => (S.shares || []).filter((x) => x.org === org);

/** 이 항목을 고치거나 지울 수 있나: 올린 사람 또는 기관 관리자 */
export const canEditShare = (x) => !!x && (isOrgAdmin() || x.by === me()?.id);

/** 같은 폴더에 같은 이름이 있으면 "이름 (2).확장자"처럼 바꿔요 */
function freeName(name, folder) {
  const used = new Set(sharesOf().filter((x) => x.type === 'file' && (x.folder || '') === folder).map((x) => x.name));
  if (!used.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 2; ; i++) if (!used.has(`${base} (${i})${ext}`)) return `${base} (${i})${ext}`;
}

export const SHARE = {
  /** 새 폴더 창 열기 */
  shareFolderNew() {
    openModal('shareFolder', {}, { sf_name: '' });
  },
  /** 새 폴더 저장 (맨 위에만 만들어요: 한 단계 폴더) */
  shareFolderSave() {
    const name = String(S.f.sf_name || '').trim();
    const dup = sharesOf().some((x) => x.type === 'folder' && x.name === name);
    S.modal.err = !name ? '폴더 이름을 입력해 주세요.' : name.length > 40 ? '폴더 이름은 40자까지예요.' : dup ? '같은 이름의 폴더가 있어요.' : '';
    if (S.modal.err) return render();
    const id = 'sh' + uid();
    (S.shares = S.shares || []).push({ id, org: S.view, type: 'folder', name, folder: '', by: me().id, at: TODAY });
    S.shareFolder = id;
    S.modal = null;
    render();
    toast(`‘${name}’ 폴더를 만들었어요.`);
  },
  /** 폴더 열기 (data-x = 폴더 id, ''이면 맨 위) */
  shareOpen(x) {
    S.shareFolder = x || '';
    S.shareDel = null;
    render();
  },
  /** 파일 내려받기 */
  async shareDl(x) {
    const it = sharesOf().find((s) => s.id === x);
    if (!it?.file) return;
    try {
      const b = await fileBlob(it.file);
      if (b) await save(it.name, b);
    } catch {
      toast('파일을 받지 못했어요. 잠시 뒤 다시 해 주세요.');
    }
  },
  /** 지우기 확인 줄 보이기 / 닫기 */
  shareDelAsk(x) {
    S.shareDel = x;
    render();
  },
  shareDelNo() {
    S.shareDel = null;
    render();
  },
  /** 지우기 (파일, 또는 빈 폴더) */
  shareDelDo(x) {
    const it = sharesOf().find((s) => s.id === x);
    if (!canEditShare(it)) return;
    if (it.type === 'folder' && sharesOf().some((s) => s.folder === it.id)) {
      S.shareDel = null;
      render();
      return toast('폴더 안의 파일을 먼저 지워 주세요.');
    }
    S.shares = S.shares.filter((s) => s.id !== x);
    S.shareDel = null;
    if (S.shareFolder === x) S.shareFolder = '';
    render();
    toast(`‘${it.name}’을(를) 지웠어요.`);
  },
};

export const SHARE_CHANGE = {
  /** 파일 올리기 (여러 개 가능, 하나에 20MB까지). data-x = 올릴 폴더 id */
  async shareUp(e) {
    const t = e.target;
    const folder = t.dataset.x || '';
    const files = Array.from(t.files || []);
    t.value = '';
    if (!files.length) return;
    let ok = 0;
    for (const file of files) {
      if (file.size > MAX_FILE) {
        toast(`${file.name}: 파일은 20MB까지 올릴 수 있어요.`);
        continue;
      }
      try {
        // 서버 모드는 먼저 /api/files에 올리고 FileRef만 남겨요. 시연 모드는 브라우저 File을 그대로 들고 있어요.
        const ref = server.on && server.me ? await uploadFile(file) : file;
        (S.shares = S.shares || []).push({ id: 'sh' + uid(), org: S.view, type: 'file', name: freeName(file.name, folder), folder, file: ref, size: file.size, by: me().id, at: TODAY });
        ok++;
        render();
      } catch (err) {
        toast(`${file.name}: ${err?.message || '파일을 올리지 못했어요.'}`);
      }
    }
    if (ok) toast(ok === 1 ? `${files[0].name}을(를) 올렸어요.` : `파일 ${ok}개를 올렸어요.`);
  },
};
