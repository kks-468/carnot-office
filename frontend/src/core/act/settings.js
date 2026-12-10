// 기관설정: 결재선·직급·부서·인건비·자료실·양식·도장 동작. 버튼의 data-a="이름"이 A.이름을 불러요 (core/actions.js에서 A로 합쳐요).
import { S, render } from '../state';
import { curY, yearOf } from '../budget';
import { AFORMS, CARD, CAT, TODAY, TPL_DEFAULT } from '../catalog';
import { docsFor, evState, evSum, keyOf, libScope } from '../evidence';
import { me, orgCfg, person, proj, stLine, ukinds } from '../org';
import { a4Pdf, apvHtml, htmlPdf, sealOf, stampOf } from '../print';
import { dlErr, openModal, save, toTab, toast } from '../runtime';
import { fileBlob } from '../../platform/files';
import { loadLibs } from '../../platform/libs';
import { fdate, josa, pad, safe, short, uid } from '../util';

export const SETTINGS={
  goLineSet(){S.modal=null;S.menu='settings';S.setTab='line';render();setTimeout(()=>document.getElementById('line-settings')?.scrollIntoView({block:'start'}),0)},
  stMv(x){const[ctx,i,dv]=x.split('|');const L=stLine(ctx);const a=+i,b=a+(+dv);if(b<0||b>=L.length)return;[L[a],L[b]]=[L[b],L[a]];render()},
  lvMv(x){const[i,dv]=x.split('|').map(Number);const L=orgCfg(S.view).levels;const j=i+dv;if(j<0||j>=L.length)return;[L[i],L[j]]=[L[j],L[i]];render()},
  lvRm(x){const o=orgCfg(S.view);const i=+x;if(o.levels.length<=2)return;const k=o.levels[i].k;const to=(o.levels[i+1]||o.levels[i-1]).k;o.levels.splice(i,1);S.people.forEach(p=>{if(p.org===S.view&&p.level===k)p.level=to});
    const fix=st=>st.filter(z=>z.dept||z.lv!==k);o.lineTpl=fix(o.lineTpl);Object.keys(o.formLines).forEach(f=>o.formLines[f]=fix(o.formLines[f]));o.amtRules=o.amtRules.filter(r=>r.lv!==k);render();toast('직위 단계를 뺐어요. 그 단계였던 사람은 바로 아래 단계로 옮겼어요.')},
  lvAdd(){const o=orgCfg(S.view);o.levels.splice(o.levels.length-1,0,{k:'L'+uid(),n:'새 단계'});render()},
  unAdd(){const o=orgCfg(S.view);const v=(S.f.un_name||document.getElementById('un-new')?.value||'').trim();if(!v){toast('부서 이름을 써 주세요.');return}if(o.units.some(u=>u.name===v)){toast('같은 이름의 부서가 있어요.');return}const kind=S.f.un_kind||document.getElementById('un-kind')?.value||ukinds(o)[0];const parent=document.getElementById('un-parent')?.value||o.units.find(u=>!u.parent).name;o.units.push({name:v,parent,kind});S.f.un_name='';render();toast(`${parent} 아래에 ${josa(`${v}(${kind})`,'을','를')} 추가했어요.`)},
  unRm(x){const o=orgCfg(S.view);const u=o.units[+x];S.people.forEach(p=>{if(p.org===S.view&&p.unit===u.name)p.unit=u.parent});o.units.forEach(c=>{if(c.parent===u.name)c.parent=u.parent});o.units.splice(+x,1);render();toast(`${u.name} 부서를 뺐어요. 소속 인원은 상위 부서로 옮겼어요.`)},
  stRm(x){const[ctx,i]=x.split('|');stLine(ctx).splice(+i,1);render();toast('결재 단계를 뺐어요.')},
  lsAddRule(){const o=orgCfg(S.view);o.amtRules.push({min:5000000,lv:o.levels[0].k});render()},
  lsRmRule(x){S.orgs[S.view].amtRules.splice(+x,1);render()},
  lsForm(x){S.ls.form=S.ls.form===x?'':x;render()},
  goLabor(x){toTab(x,{psub:'labor'})},
  labRm(x){const[pid,id]=x.split('|');const p=proj(pid);p.members=p.members.filter(i=>i!==id);if(S.rates[id])delete S.rates[id][pid];p.history=p.history||[];p.history.unshift(`${fdate(TODAY)} ${person(id).name} 참여 종료`);render();toast(`${person(id).name}님의 참여를 종료했어요.`)},
  xgAdd(){const v=document.getElementById('xg-new')?.value.trim();if(!v){toast('그룹 이름을 써 주세요.');return}if(S.expGroups.includes(v)){toast('같은 이름의 그룹이 있어요.');return}S.expGroups.push(v);render();toast(`${v} 그룹을 추가했어요.`)},
  xgRm(x){const g=S.expGroups[+x];S.expGroups.splice(+x,1);S.experts.forEach(e=>{if(e.group===g)e.group='미분류'});render();toast(`${g} 그룹을 지웠어요.`)},
  xgMv(x){const[i,dv]=x.split('|').map(Number);const a=S.expGroups;const j=i+dv;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];render()},
  copyMail(x){const done=()=>toast(`${x} 를 복사했어요.`);try{navigator.clipboard.writeText(x).then(done,()=>toast('복사하지 못했어요. 주소를 길게 눌러 선택해 주세요.'))}catch(_){toast('복사하지 못했어요. 주소를 선택해 복사해 주세요.')}},
  archiveAsk(x){openModal('archive',{id:x},{arc_ok:false})},
  archiveDo(x){if(!S.f.arc_ok){S.modal.err='확인란에 표시해 주세요.';render();return}const p=proj(x);p.archived={date:TODAY,by:me().id};p.phase='종료';const cy=curY(p);if(cy&&!cy.closed){cy.closed={date:TODAY,by:me().id};cy.budget=Object.fromEntries(p.parts.filter(q=>q.status==='수락').map(q=>[q.org,{...q.budget}]))}p.history=p.history||[];p.history.unshift(`${fdate(TODAY)} 과제 종료·자료실 이관`);
    S.modal=null;S.menu='library';S.libSel=p.id;S.tab='overview';S.sub='cards';render();window.scrollTo(0,0);toast(`${p.short}을(를) 자료실로 옮겼어요.`)},
  libOpen(x){S.libSel=x;S.menu='library';S.modal=null;render();window.scrollTo(0,0)},libBack(){S.libSel=null;render()},
  libRestore(x){const p=proj(x);delete p.archived;const cy=curY(p);if(cy)delete cy.closed;p.phase='추진';p.history.unshift(`${fdate(TODAY)} 진행 중으로 되돌림`);S.libSel=null;toTab(p.id,{psub:'summary'});toast(`${p.short}을(를) 진행 중으로 되돌렸어요.`)},
  async libZip(x){const [pid,no]=String(x).split('|');const p=proj(pid);const y=no?yearOf(p,no):null;try{await loadLibs();toast('자료를 모으는 중이에요. 증빙이 많으면 시간이 걸려요…');const zip=new JSZip();const root=`${safe(p.short)}_${y?y.no+'차년도_':''}${safe(p.name)}`;
      const sc=libScope(p,y);const docs=sc.docs;docs.forEach((d,i)=>zip.file(`${root}/01_문서/${pad(i+1)}_${safe(d.kind)}_${safe(d.name)}.txt`,d.body||(d.paras||[]).join('\n\n')));
      const aps=sc.aps;for(const [i,a] of aps.entries())zip.file(`${root}/02_전자결재/${pad(i+1)}_${safe(a.no)}_${safe(a.title)}.pdf`,await htmlPdf(apvHtml(a)));
      const es=sc.es;const head=['순번','집행일자','비목','세부유형','내용','거래처','금액','증빙상태'];const rows=[];
      for(const [i,e] of es.entries()){const fd=`${root}/03_증빙/${pad(i+1)}_${e.date}_${safe(e.sub)}_${safe(e.desc)}`;let n=0;for(const d of docsFor(e)){if(d.kind==='exempt'||evState(e,d)!=='O')continue;n++;const file=S.files[keyOf(e,d)];zip.file(`${fd}/${pad(n)}_${safe(short(d.n))}.pdf`,file&&file.type==='application/pdf'?await fileBlob(file):await a4Pdf(e,d))}rows.push([i+1,e.date,e.item,e.sub,e.desc,e.vendor||'',e.amount,evSum(e).ok?'완료':'미비'])}
      zip.file(`${root}/00_집행내역.csv`,'\ufeff'+[head,...rows].map(r=>r.map(c=>{const v=String(c);return /[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v}).join(',')).join('\r\n'));
      await save(`${root}.zip`,await zip.generateAsync({type:'blob'}));toast('과제 자료를 ZIP으로 내려받았어요.')}catch(err){toast(dlErr(err))}},
  fmTab(x){S.fm.tab=x;render()},fmSel(x){S.fm.sel=x;render()},fmTsel(x){S.fm.tsel=x;render()},fmItem(x){S.fm.item=x;render()},
  fmNew(){const id='f'+uid();AFORMS.push({id,group:'일반',name:'새 양식',desc:'',fields:['항목 1'],body:'',custom:true});S.fm.sel=id;render();document.getElementById('fm-name')?.select()},
  fmCopy(){const c=AFORMS.find(x=>x.id===S.fm.sel);const id='f'+uid();AFORMS.push({...JSON.parse(JSON.stringify(c)),id,name:c.name+' (복사본)',custom:true,use:true});S.fm.sel=id;render();toast('양식을 복제했어요.')},
  fmDel(){const i=AFORMS.findIndex(x=>x.id===S.fm.sel);if(AFORMS.some(a=>a.custom))AFORMS.splice(i,1);S.fm.sel=AFORMS[0].id;render();toast('양식을 삭제했어요.')},
  fmAddItem(){AFORMS.find(x=>x.id===S.fm.sel).fields.push('새 항목');render()},
  fmItemMv(x){const[i,dv]=x.split('|').map(Number);const a=AFORMS.find(y=>y.id===S.fm.sel).fields;const j=i+dv;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];render()},
  fmItemRm(x){AFORMS.find(y=>y.id===S.fm.sel).fields.splice(+x,1);render()},
  tpAddRow(){S.TPL.find(x=>x.key===S.fm.tsel).rows.push(['새 항목','']);render()},
  tpRowMv(x){const[i,dv]=x.split('|').map(Number);const a=S.TPL.find(y=>y.key===S.fm.tsel).rows;const j=i+dv;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];render()},
  tpRowRm(x){S.TPL.find(y=>y.key===S.fm.tsel).rows.splice(+x,1);render()},
  tpPh(x){const t=S.TPL.find(y=>y.key===S.fm.tsel);t.body=(t.body?t.body+' ':'')+`{${x}}`;render()},
  tpReset(){const i=S.TPL.findIndex(y=>y.key===S.fm.tsel);S.TPL[i]=JSON.parse(JSON.stringify(TPL_DEFAULT.find(y=>y.key===S.fm.tsel)));render();toast('처음 서식으로 되돌렸어요.')},
  catRm(x){const[si,di]=x.split('|').map(Number);CAT[S.fm.item][si].d.splice(di,1);render();toast('증빙 목록에서 뺐어요.')},
  catAdd(x){const el=document.getElementById('ca-'+x);const v=el?.value.trim();if(!v){toast('추가할 서류 이름을 써 주세요.');return}CAT[S.fm.item][+x].d.push(v);render();toast(`${v}을(를) 추가했어요.`)},
  catAddSub(){const v=document.getElementById('ca-sub')?.value.trim();if(!v){toast('세부유형 이름을 써 주세요.');return}CAT[S.fm.item].push({s:v,d:[CARD]});render();toast(`${v} 세부유형을 추가했어요.`)},
  stampKind(x){const m=me();S.stamps[m.id]={...stampOf(m.id),kind:x};if((x==='draw'||x==='image')&&!S.stamps[m.id].img){render();return}render();toast('결재 도장을 바꿨어요.')},
  sigClear(){const c=document.getElementById('sigpad');c&&c.getContext('2d').clearRect(0,0,c.width,c.height);window.__sigInk=false},
  sigSave(){const c=document.getElementById('sigpad');if(!c||!window.__sigInk){toast('서명을 먼저 그려 주세요.');return}const m=me();S.stamps[m.id]={kind:'draw',img:c.toDataURL('image/png')};window.__sigInk=false;render();toast('서명을 저장했어요. 이제 결재란에 서명이 들어가요.')},
  sealKind(x){sealOf(S.view).kind=x;render()},
};
