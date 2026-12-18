// 파일공유(업무지원): 기관 공용 폴더에 양식·규정·교육 자료 같은 파일을 올리고 내려받아요.
// 화면은 표시·입력만 해요. 올리기·지우기는 core/act/share.js, 권한(올린 사람·관리자만 지우기)은 서버 SyncService가 정해요.
import { useState } from 'react';
import { useS } from '../../core/state';
import { person } from '../../core/org';
import { fdate } from '../../core/util';
import { canEditShare, sharesOf } from '../../core/act/share';
import { size } from '../../mail/mailApi';
import { Btn, In } from '../../ui/primitives';

/** 파일 이름 끝(확장자)으로 고르는 작은 표시 글자 */
function kindOf(name: string): string {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (['hwp', 'hwpx'].includes(ext)) return 'HWP';
  if (['doc', 'docx'].includes(ext)) return 'DOC';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'XLS';
  if (['ppt', 'pptx'].includes(ext)) return 'PPT';
  if (ext === 'pdf') return 'PDF';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'IMG';
  if (['zip', '7z'].includes(ext)) return 'ZIP';
  return ext ? ext.slice(0, 4).toUpperCase() : 'FILE';
}

export function SharePage() {
  const S = useS();
  const [q, setQ] = useState('');
  const all = sharesOf();
  const folders = all.filter((x: any) => x.type === 'folder').sort((a: any, b: any) => a.name.localeCompare(b.name, 'ko'));
  const cur = folders.find((f: any) => f.id === S.shareFolder) ? S.shareFolder : '';
  const curF = folders.find((f: any) => f.id === cur);
  const word = q.trim().toLowerCase();
  // 검색어가 있으면 모든 폴더에서 찾고, 없으면 지금 폴더의 파일만 보여요 (새로 올린 것부터)
  const files = all
    .filter((x: any) => x.type === 'file' && (word ? x.name.toLowerCase().includes(word) : (x.folder || '') === cur))
    .sort((a: any, b: any) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1));
  const count = (id: string) => all.filter((x: any) => x.type === 'file' && (x.folder || '') === id).length;
  const folderName = (id: string) => folders.find((f: any) => f.id === id)?.name || '맨 위';

  /** 지우기 버튼 또는 "정말 지울까요?" 확인 줄 */
  const del = (x: any, label: string) =>
    !canEditShare(x) ? null : S.shareDel === x.id ? (
      <span className="share-confirm">
        {label} 지울까요?{' '}
        <Btn a="shareDelDo" x={x.id} className="btn sm danger">
          지우기
        </Btn>{' '}
        <Btn a="shareDelNo" className="btn sm">
          취소
        </Btn>
      </span>
    ) : (
      <Btn a="shareDelAsk" x={x.id} className="btn sm" aria-label={`${x.name} 지우기`}>
        {x.type === 'folder' ? '폴더 지우기' : '지우기'}
      </Btn>
    );

  return (
    <>
      <div className="page-head">
        <div>
          <h2>파일공유</h2>
          <p className="small muted">양식·규정·교육 자료처럼 기관 모두가 함께 쓰는 파일을 모아 둬요. 누구나 올리고 내려받을 수 있고, 지우기는 올린 사람과 관리자만 해요.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Btn a="shareFolderNew" className="btn">
            + 새 폴더
          </Btn>
          <label className="btn primary" htmlFor="share-up">
            파일 올리기
          </label>
          <input id="share-up" type="file" multiple hidden data-a-change="shareUp" data-x={cur} aria-label="공유할 파일 고르기" />
        </div>
      </div>

      <div className="share">
        <nav className="share-folders card" aria-label="폴더">
          <button type="button" data-a="shareOpen" data-x="" aria-current={!cur && !word}>
            <span>전체 (맨 위)</span>
            <span className="muted small num">{count('')}</span>
          </button>
          {folders.map((f: any) => (
            <div key={f.id} className="share-frow">
              <button type="button" data-a="shareOpen" data-x={f.id} aria-current={cur === f.id && !word}>
                <span>📁 {f.name}</span>
                <span className="muted small num">{count(f.id)}</span>
              </button>
            </div>
          ))}
          {!folders.length ? <p className="small muted">폴더가 없어요. ‘+ 새 폴더’로 양식·규정처럼 나눠 보세요.</p> : null}
        </nav>

        <section className="card share-files">
          <div className="share-bar">
            <b>{word ? `‘${q.trim()}’ 찾은 결과` : curF ? `📁 ${curF.name}` : '맨 위 파일'}</b>
            <span className="muted small">{files.length}개</span>
            <span style={{ flex: 1 }} />
            {curF && !word ? del(curF, '폴더를') : null}
            <In type="search" value={q} onChange={(e: any) => setQ(e.target.value)} placeholder="파일 이름으로 찾기" aria-label="파일 이름으로 찾기" style={{ width: 220 }} />
          </div>
          {files.length ? (
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>이름</th>
                    {word ? <th>폴더</th> : null}
                    <th className="r">크기</th>
                    <th>올린 사람</th>
                    <th>올린 날</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {files.map((x: any) => (
                    <tr key={x.id}>
                      <td>
                        <span className="fkind">{kindOf(x.name)}</span>{' '}
                        <button type="button" className="linkbtn" data-a="shareDl" data-x={x.id} title="내려받기">
                          {x.name}
                        </button>
                      </td>
                      {word ? <td className="small">{folderName(x.folder || '')}</td> : null}
                      <td className="r num small">{size(x.size || x.file?.size || 0)}</td>
                      <td className="small">{person(x.by)?.name || ''}</td>
                      <td className="num small">{fdate(x.at)}</td>
                      <td className="r" style={{ whiteSpace: "nowrap" }}>
                        <Btn a="shareDl" x={x.id} className="btn sm">
                          내려받기
                        </Btn>{' '}
                        {del(x, '파일을')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
              {word ? '찾는 파일이 없어요.' : '아직 파일이 없어요. 오른쪽 위 ‘파일 올리기’로 올려 주세요. (파일 하나에 20MB까지)'}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
