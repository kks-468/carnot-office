// 화면 동작 모음 A: 버튼 data-a="이름" → A.이름(data-x). 영역별 동작은 core/act/*.js에 있고 여기서 합쳐요.
// CHANGE: 파일 고르기처럼 값이 바뀔 때 부르는 동작 (data-a-change).
import { S, render } from './state';
import { TODAY } from './catalog';
import { entryDoc, keyOf } from './evidence';
import { readReceipt } from './meeting';
import { live, me, orgCfg, person, proj, ukinds, unitKind } from './org';
import { cleanImage, sealOf } from './print';
import { pdfText, toTab, toast } from './runtime';
import { attachFile } from '../platform/files';
import { WORK } from './act/work';
import { AUTH } from './act/auth';
import { PROJECT } from './act/project';
import { STAFF } from './act/staff';
import { RESEARCH } from './act/research';
import { SETTINGS } from './act/settings';
import { APPROVAL } from './act/approval';
import { NAV } from './act/nav';
import { SHARE, SHARE_CHANGE } from './act/share';

export const A={
  menu(x){if(x==='library')S.libSel=null;if((x==='team'||x==='teamProp')&&S.menu!==x){S.teamSel=null}S.menu=x;S.mwiz=null;render();window.scrollTo(0,0)},
  tabClose(x){S.openTabs=(S.openTabs||[]).filter(i=>i!==x);if(S.tab===x){S.tab=S.openTabs[S.openTabs.length-1]||'overview';S.psub='summary';S.newEntry=null}render()},
  teamF(x){S.teamF=x;render()},
  leaveYr(x){S.leaveYr=+x;render()},leaveOpen(x){S.leaveOpen=S.leaveOpen===x?null:x;render()},
  cfTerms(){toast('시연판에서는 약관 문서를 준비 중이에요.')},
  logoRm(){delete S.orgs[S.view].logo;render();toast('기관 로고를 지웠어요.')},
  ukMv(x){const[i,d]=x.split('|').map(Number);const a=ukinds(orgCfg(S.view));const j=i+d;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];render()},
  ukRm(x){const o=orgCfg(S.view);const a=ukinds(o);const k=a[+x];if(o.units.some(u=>unitKind(u)===k)){toast('이 단위를 쓰는 부서가 있어 뺄 수 없어요.');return}a.splice(+x,1);render();toast(`${k} 단위를 뺐어요.`)},
  ukAdd(){const o=orgCfg(S.view);const v=(S.f.uk_new||'').trim();if(!v){toast('단위 이름을 써 주세요.');return}if(ukinds(o).includes(v)){toast('이미 있는 단위예요.');return}ukinds(o).push(v);S.f.uk_new='';render();toast(`${v} 단위를 추가했어요. 순서를 맞춰 주세요.`)},
  nKind(x){S.f.n_kind=x;render()},
  closeModal(){S.modal=null;render()},
  ...WORK,
  ...AUTH,
  ...PROJECT,
  ...STAFF,
  ...RESEARCH,
  ...SETTINGS,
  ...APPROVAL,
  ...NAV,
  ...SHARE,
};
export const CHANGE={
  ...SHARE_CHANGE,
  logoUp(e){const file=e.target.files&&e.target.files[0];if(!file)return;if(!/^image\//.test(file.type)){toast('이미지 파일을 골라 주세요.');return}const fr=new FileReader();fr.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,400/im.width,160/im.height);const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);S.orgs[S.view].logo=c.toDataURL('image/png');render();toast('기관 로고를 바꿨어요. 왼쪽 메뉴 위에 표시돼요.')};im.src=fr.result};fr.readAsDataURL(file)},
  tabOpen(e){const v=e.target.value;if(v)toTab(v,{psub:'summary'})},
  stampUp(e){const f=e.target.files&&e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>cleanImage(r.result,img=>{if(!img){toast('이미지를 읽지 못했어요.');return}S.stamps[me().id]={kind:'image',img};render();toast('도장 이미지를 저장했어요.')});r.readAsDataURL(f)},
  sealUp(e){const f=e.target.files&&e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>cleanImage(r.result,img=>{if(!img){toast('이미지를 읽지 못했어요.');return}Object.assign(sealOf(S.view),{kind:'image',img});render();toast('직인 이미지를 저장했어요.')});r.readAsDataURL(f)},
  colUp(e){const t=e.target,id=t.dataset.x,file=t.files&&t.files[0];if(!file)return;const c=S.collect.find(x=>x.id===id);attachFile('col|'+id+'|'+S.view,file,c.proj,toast);c.subs[S.view]={name:file.name,date:TODAY,by:me().id};render();toast(c.kind==='prop'?`${file.name}을(를) 올렸어요. 우리 기관과 총괄기관만 볼 수 있어요.`:`${file.name}을(를) 올렸어요. 연구단 모든 기관이 볼 수 있어요.`)},
  colTpl(e){const file=e.target.files&&e.target.files[0];if(!file)return;S.f.c_file=file;S.f.c_tpl=file.name;render()},
  setMe(e){S.me=e.target.value;if(S.auth)S.auth.pid=S.me;S.apv.doc=null;S.apv.edit=null;render();toast(`${person(S.me).name}님 화면으로 바꿨어요.`)},
  apvFiles(e){S.apv.edit.files=[...S.apv.edit.files,...[...e.target.files].map(x=>x.name)];render()},
  setView(e){S.view=e.target.value;S.me=null;S.openTabs=null;S.teamF='all';S.teamSel=null;S.propSel=null;S.libSel=null;S.apv={box:'home',doc:null,edit:null,q:'',comment:''};S.mwiz=null;S.cap=null;S.signup=null;S.newEntry=null;S.evf.proj='all';if(!['overview','meet','receipt','evid','library'].includes(S.tab)&&!live(proj(S.tab),S.view)){S.tab='overview';S.sub='cards'}render();toast(`${S.orgs[S.view].short} 화면으로 바꿨어요.`)},
  pickEv(ev){const t=ev.target;const file=t.files[0];if(!file)return;const{e,d}=entryDoc(t.dataset.x);e.ev[d.n]='O';attachFile(keyOf(e,d),file,e.proj,msg=>{e.ev[d.n]='X';toast(msg);render()})},
  evItem(e){S.evf.item=e.target.value;S.evf.sub='all';render()},
  evSub(e){S.evf.sub=e.target.value;render()},
  capPhoto(e){const file=e.target.files[0];if(!file)return;S.cap={img:URL.createObjectURL(file),file,card:'법인카드',by:me()?.id,lines:[]};readReceipt(file)},
  async pickDocFile(e){const file=e.target.files[0];if(!file)return;if(!S.f.d_name)S.f.d_name=file.name.replace(/\.[^.]+$/,'');
    if(/pdf$/i.test(file.name)||file.type==='application/pdf'){S.modal.reading=true;S.modal.err='';render();try{S.f.d_text=await pdfText(file);if(!S.f.d_text)S.modal.err='PDF에서 글자를 찾지 못했어요. 스캔 이미지일 수 있어요. 내용을 붙여 넣어 주세요.'}catch(_){S.modal.err='PDF를 읽지 못했어요. 내용을 붙여 넣어 주세요.'}S.modal.reading=false;render();return}
    const r=new FileReader();r.onload=()=>{S.f.d_text=String(r.result);render()};r.readAsText(file)},
};
