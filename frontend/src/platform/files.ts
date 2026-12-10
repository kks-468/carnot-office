// 첨부 파일. 서버 모드에서는 올리자마자 /api/files에 저장하고, 문서(S.files·영수증 등)에는
// {id,name,type,size}(FileRef)만 남겨요. 문서에 파일 내용을 넣지 않아서 불러오기·저장이 가벼워요.
// 시연 모드(서버 없음)에서는 예전처럼 브라우저의 File을 그대로 들고 있어요.

import { S, render } from '../core/state';
import { csrf, type ApiError } from './api';
import { server } from './sync';

/** 문서에 남는 첨부 정보. data는 예전(옮기기 전) 방식의 data: 주소예요. */
export type FileRef = { id?: string; name: string; type: string; size: number; data?: string };
export type AnyFile = FileRef | Blob;

export const MAX_FILE = 20 * 1024 * 1024;

/** 아직 올리는 중인 파일(브라우저 File)인지 — 저장(sync)은 이런 값을 건너뛰고 올리기가 끝난 뒤 보내요. */
export const isLocalFile = (x: unknown): x is Blob => typeof Blob !== 'undefined' && x instanceof Blob;

/** 파일 내용을 받을 주소 (img src·링크에 바로 써요) */
export function fileUrl(f: AnyFile | null | undefined): string {
  if (!f) return '';
  if (isLocalFile(f)) return URL.createObjectURL(f);
  if (f.id) return `/api/files/${f.id}`;
  return f.data || '';
}

/** 파일 내용을 Blob으로 받아요 (PDF로 묶기·ZIP·내려받기). 없으면 null */
export async function fileBlob(f: AnyFile | null | undefined): Promise<Blob | null> {
  if (!f) return null;
  if (isLocalFile(f)) return f;
  const url = fileUrl(f);
  if (!url) return null;
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error('file');
  const b = await res.blob();
  return f.type && b.type !== f.type ? new Blob([b], { type: f.type }) : b;
}

/** 서버에 올리고 FileRef를 돌려줘요. proj를 주면 그 연구단 과제의 참여 기관도 받을 수 있어요. */
export async function uploadFile(file: File, proj?: string): Promise<FileRef> {
  if (file.size > MAX_FILE) throw { status: 400, code: 'too_big', message: '파일은 20MB까지 올릴 수 있어요.' } as ApiError;
  const fd = new FormData();
  fd.append('file', file, file.name);
  if (proj) fd.append('proj', proj);
  let res: Response;
  try {
    res = await fetch('/api/files', { method: 'POST', body: fd, credentials: 'include', headers: { 'X-XSRF-TOKEN': csrf(), Accept: 'application/json' } });
  } catch {
    throw { status: 0, code: 'network', message: '서버에 연결하지 못했어요.' } as ApiError;
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw { status: res.status, code: data?.code || 'error', message: data?.message || '파일을 올리지 못했어요.' } as ApiError;
  return data as FileRef;
}

/** 이미지를 문서에 넣을 주소로 바꿔요: 서버 모드는 /api/files/…, 시연 모드는 data: 주소 */
export async function imageSrc(file: File): Promise<string> {
  if (server.on && server.me) return fileUrl(await uploadFile(file));
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

/**
 * S.files[key]에 파일을 붙여요. 화면에는 바로 보이고(올리는 동안은 File),
 * 서버 모드에서는 올리기가 끝나면 FileRef로 바꿔서 저장돼요. 실패하면 떼고 알려 줘요.
 */
export async function attachFile(key: string, file: File, proj?: string, onError?: (msg: string) => void): Promise<boolean> {
  if (file.size > MAX_FILE) {
    onError?.('파일은 20MB까지 올릴 수 있어요.');
    return false;
  }
  S.files[key] = file;
  render();
  if (!(server.on && server.me)) return true;
  try {
    const ref = await uploadFile(file, proj);
    if (S.files[key] === file) S.files[key] = ref;
    render();
    return true;
  } catch (e) {
    if (S.files[key] === file) delete S.files[key];
    render();
    onError?.((e as ApiError).message || '파일을 올리지 못했어요.');
    return false;
  }
}

/** 지금 화면에 올리는 중인 파일이 있는지 */
export const uploading = () => Object.values(S.files || {}).some(isLocalFile);

