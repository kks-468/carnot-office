// 업무지원: 홈·업무보고·회사일정·공지·연구 일정·문서·전문가 동작. 버튼의 data-a="이름"이 A.이름을 불러요 (core/actions.js에서 A로 합쳐요).
import { S, render } from '../state';
import { subPlanOf } from '../budget';
import { ONEDAY, TODAY } from '../catalog';
import { dayConflicts, pickOpts, pkObj } from '../meeting';
import { joined, me, person, proj, xApply } from '../org';
import { fitA4, htmlPdf, wrA4 } from '../print';
import { dlErr, firstProject, openModal, save, toTab, toast } from '../runtime';
import { addDays, fdate, newCode, uid } from '../util';
import { curWeek, weekStart, wrLast, wrMem, wrTitle } from '../work';
import { A } from '../actions';

export const WORK={
  homeGo(x){if(x.startsWith('apv:')){S.menu='approval';S.apv.doc=null;S.apv.edit=null;S.apv.box=x.slice(4);render();window.scrollTo(0,0);return}if(['evid','receipt','meet'].includes(x)){toTab(x);return}S.menu=x;render();window.scrollTo(0,0)},
  wrWeek(x){S.rw=+x?addDays(curWeek(),+x):weekStart(TODAY);render()},wrView(x){S.rview=x;render()},
  wrNew(){const has=S.reports.filter(r=>r.week===curWeek()&&r.by===me().id).map(r=>r.proj);const first=S.projects.find(p=>joined(p,S.view)&&!p.archived&&p.members.includes(me().id)&&!has.includes(p.id));S.menu='report';openModal('wr',{},{wr_proj:first?.id||'_etc',_wrp:null,wr_title:'',wr_last:'',wr_next:'',wr_note:'',wr_mem:''})},
  wrEdit(x){const r=S.reports.find(y=>y.id===x);openModal('wr',{id:x},{wr_proj:r.proj||'_etc',_wrp:r.proj||'_etc',wr_title:r.title,wr_last:r.last||'',wr_next:r.next,wr_note:r.note,wr_mem:wrMem(r)})},
  saveWr(){const f=S.f,m=S.modal;const p=f.wr_proj&&f.wr_proj!=='_etc'?proj(f.wr_proj):null;m.err=!p&&!f.wr_title?.trim()?'업무명을 입력해 주세요.':!f.wr_next?.trim()?'금주 계획을 써 주세요.':'';if(m.err)return render();
    const v={proj:p?p.id:'',title:p?p.name:f.wr_title.trim(),last:(f.wr_last||'').trim(),next:f.wr_next.trim(),note:(f.wr_note||'').trim(),members:p?'':(f.wr_mem||'').trim()};if(p&&(f.wr_mem||'').trim())p.wrMem=f.wr_mem.trim();
    if(m.id)Object.assign(S.reports.find(r=>r.id===m.id),v);else S.reports.push({id:'r'+uid(),week:curWeek(),by:me().id,...v});S.modal=null;render();toast('업무보고를 저장했어요. 회사 전체에 보여요.')},
  wrDel(x){S.reports=S.reports.filter(r=>r.id!==x);render();toast('업무보고를 지웠어요.')},
  async wrPdf(){const v=S.rview||'proj';try{toast('A4 PDF를 만드는 중이에요…');const blob=await htmlPdf(wrA4(v),{fit:true});await save(`주간업무보고_${curWeek()}_${v==='proj'?'프로젝트별':'사람별'}.pdf`,blob);toast('A4 한 장으로 내려받았어요.')}catch(err){toast(dlErr(err))}},
  wrPrint(){const v=S.rview||'proj';const stage=document.getElementById('a4stage');stage.innerHTML=wrA4(v);fitA4(stage.firstElementChild);const out=stage.innerHTML;stage.innerHTML='';
    const css=[...document.querySelectorAll('style')].map(x=>x.textContent).join('\n');
    try{const fr=document.createElement('iframe');fr.setAttribute('aria-hidden','true');fr.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(fr);
      const doc=fr.contentDocument;doc.open();doc.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>주간 업무보고</title><style>${css}</style><style>@page{size:A4;margin:0}html,body{margin:0!important;padding:0!important;background:#fff!important;min-width:0!important}.a4{height:1122px;min-height:0;overflow:hidden;box-shadow:none;zoom:1}</style></head><body>${out}</body></html>`);doc.close();
      setTimeout(()=>{try{fr.contentWindow.focus();fr.contentWindow.print()}catch(e){toast('이 화면에서는 인쇄 창을 열 수 없어요. PDF로 내려받아 인쇄해 주세요.')}setTimeout(()=>fr.remove(),60000)},350)}
    catch(e){toast('이 화면에서는 인쇄 창을 열 수 없어요. PDF로 내려받아 인쇄해 주세요.')}},
  async wrCsv(){const ws=curWeek();const rs=S.reports.filter(r=>r.week===ws);const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv='\ufeff'+[['프로젝트명','작성자','지난주','금주 계획','주요 내용','구성원'].map(q).join(','),...rs.map(r=>[wrTitle(r),person(r.by)?.name,wrLast(r),r.next,r.note,wrMem(r)].map(q).join(','))].join('\n');
    try{await save(`업무보고_${ws}.csv`,csv);toast('CSV로 내려받았어요.')}catch(err){toast(dlErr(err))}},
  ccalMv(x){const c=S.ccal||(S.ccal={y:+TODAY.slice(0,4),m:+TODAY.slice(5,7)-1});if(+x===0){S.ccal=null}else{c.m+=+x;if(c.m<0){c.m=11;c.y--}if(c.m>11){c.m=0;c.y++}}render()},
  ckf(x){S.ckf=x;render()},
  cevNew(){S.menu='ccal';openModal('cev',{},{ce_kind:'연차',ce_pid:me().admin?S.people.find(p=>p.org===S.view&&!p.admin)?.id:me().id,ce_start:TODAY,ce_end:'',ce_time:'',ce_time2:'',ce_title:'',ce_label:'',_ck:'연차'})},
  saveCev(){const f=S.f,m=S.modal;const half=ONEDAY.includes(f.ce_kind);
    m.err=!f.ce_start?'날짜를 넣어 주세요.':!half&&f.ce_end&&f.ce_end<f.ce_start?'종료일이 시작일보다 빨라요.':half&&(!f.ce_time||!f.ce_time2)?'시작 시간과 끝 시간을 골라 주세요.':f.ce_time&&f.ce_time2&&f.ce_time2<=f.ce_time?'끝 시간이 시작 시간보다 늦어야 해요.':f.ce_kind==='기타'&&!f.ce_label?.trim()?'기타 종류를 입력해 주세요.':['회의','교육','행사'].includes(f.ce_kind)&&!f.ce_title?.trim()?'내용을 입력해 주세요.':'';if(m.err)return render();
    const pid=me().admin?(f.ce_pid||me().id):me().id;
    S.cevents.push({id:'ce'+uid(),kind:f.ce_kind,start:f.ce_start,end:half?f.ce_start:(f.ce_end||f.ce_start),time:f.ce_time||'',time2:f.ce_time2||'',title:(f.ce_title||'').trim(),...(f.ce_kind==='기타'?{label:f.ce_label.trim()}:{}),pid,by:me().id});S.modal=null;render();toast('회사일정에 등록했어요.')},
  cevDel(x){S.cevents=S.cevents.filter(e=>e.id!==x);render();toast('일정을 지웠어요.')},
  noticeNew(){openModal('notice',{},{no_title:'',no_body:'',no_pin:false})},
  saveNotice(){const f=S.f,m=S.modal;if(!f.no_title?.trim()||!f.no_body?.trim()){m.err='제목과 내용을 입력해 주세요.';return render()}S.notices.push({id:'n'+uid(),org:S.view,title:f.no_title.trim(),body:f.no_body.trim(),by:me().id,date:TODAY,pin:!!f.no_pin});S.modal=null;render();toast('공지를 올렸어요.')},
  noticeView(x){openModal('noticeView',{id:x})},
  noticeDel(x){S.notices=S.notices.filter(n=>n.id!==x);S.modal=null;render();toast('공지를 지웠어요.')},
  setTab(x){S.setTab=x;render();window.scrollTo(0,0)},
  consOn(x){const p=proj(x);p.consortium=true;p.code=p.code||newCode();p.events=p.events||[];const q=p.parts.find(r=>r.role==='주관');if(q&&!q.tier)q.tier='총괄';p.history=p.history||[];p.history.unshift(`${fdate(TODAY)} 연구단 과제로 전환 (코드 ${p.code})`);render();toast(`연구단 과제로 바꿨어요. 연구단 코드 ${p.code}를 함께할 기관에 알려 주세요.`)},
  consOff(x){const p=proj(x);if(p.parts.length>1){toast('다른 기관이 있어 단독 과제로 되돌릴 수 없어요.');return}p.consortium=false;p.history.unshift(`${fdate(TODAY)} 단독 과제로 변경`);render();toast('단독 과제로 바꿨어요. 연구단 관리에서는 보이지 않아요.')},
  tab(x){S.tab=x;S.mwiz=null;S.psub='summary';S.subf='all';S.newEntry=null;render()},
  sub(x){S.sub=x;render()},psub(x){S.psub=x;S.subf='all';S.newEntry=null;render()},
  subFilter(x){S.subf=x;render()},
  unpick(x){const[pk,k,id]=x.split('|');const[o,ka,ke]=pkObj[pk]();const key=k==='att'?ka:ke;o[key]=(o[key]||[]).filter(i=>i!==id);if(S.mwiz)S.mwiz.err='';render()},
  pickClear(pk){const[o,ka,ke]=pkObj[pk]();o[ka]=[];o[ke]=[];render()},
  ospF(x){S.osp=x;render()},osfF(x){S.osf=x;render()},
  schFilter(x){S.schf=x;render()},
  pcalPrev(){const c=S.pcal;c.m--;if(c.m<0){c.m=11;c.y--}render()},pcalNext(){const c=S.pcal;c.m++;if(c.m>11){c.m=0;c.y++}render()},pcalToday(){S.pcal={y:2026,m:10};render()},
  rmSub(x){const[pid,item,sub]=x.split('|');const sp=subPlanOf(proj(pid));delete sp[item][sub];if(!Object.keys(sp[item]).length)delete sp[item];render();toast(`${sub}을(를) 계획표에서 뺐어요. 그 금액은 ‘그 외’로 합쳐져요.`)},
  newSched(){openModal('sched',{},{h_item:'연구활동비',h_sub:'야근·특근 식대',h_date:'2026-11-26',h_amount:'',h_title:'',h_att:[],h_exp:[]})},
  saveSched(){const f=S.f,m=S.modal;const po=pickOpts(f.h_sub);const n=(f.h_att||[]).length+(f.h_exp||[]).length;
    m.err=!f.h_title?.trim()?'내용을 입력해 주세요.':!f.h_date?'날짜를 입력해 주세요.':po&&f.h_sub!=='회의비'&&!n?`${po.title}을 한 명 이상 골라 주세요.`:dayConflicts(f.h_sub,f.h_date,f.h_att||[]).length?'같은 날 겹치는 사람을 빼 주세요.':'';if(m.err)return render();
    S.sched.push({id:'s'+uid(),proj:S.tab,org:S.view,item:f.h_item,sub:f.h_sub,date:f.h_date,title:f.h_title.trim(),amount:+f.h_amount||0,status:'예정',att:[...(f.h_att||[])],exp:[...(f.h_exp||[])]});S.pcal={y:+f.h_date.slice(0,4),m:+f.h_date.slice(5,7)-1};S.modal=null;render();toast('일정을 추가했어요. 달력에 예정으로 표시돼요.')},
  openSched(x){openModal('schedView',{id:x})},
  delSched(x){S.sched=S.sched.filter(y=>y.id!==x);S.modal=null;render();toast('일정을 삭제했어요.')},
  schedToEntry(x){const s=S.sched.find(y=>y.id===x);S.tab=s.proj;openModal('entry',{fromSched:true},{e_item:s.item,e_sub:s.sub,e_date:s.date,e_amount:s.amount||'',e_vendor:'',e_desc:s.title,e_meeting:'',e_sched:s.id,e_att:[...(s.att||[])],e_exp:[...(s.exp||[])]})},
  newDoc(){const p=proj(S.tab)||(S.mwiz&&proj(S.meetings.find(x=>x.id===S.mwiz.id).proj))||firstProject();if(!p)return A.needProject();openModal('doc',{},{d_proj:p.id,d_kind:'보고서',d_name:'',d_share:'전체',d_text:''})},
  saveDoc(){const f=S.f,m=S.modal;m.err=!f.d_name?.trim()?'문서명을 입력해 주세요.':!f.d_text?.trim()?'파일을 고르거나 내용을 붙여 넣어 주세요.':'';if(m.err)return render();
    const id='d'+uid();S.docs.push({id,proj:f.d_proj,org:S.view,kind:f.d_kind,share:f.d_share,date:TODAY,ver:'v1',name:f.d_name.trim(),paras:f.d_text.split(/\n\s*\n/).map(t=>t.trim()).filter(Boolean),isNew:true});
    if(S.mwiz&&!S.mwiz.srcs.includes(id))S.mwiz.srcs.push(id);S.modal=null;render();toast('자료를 올렸어요. AI 회의록의 근거로 쓸 수 있어요.')},
  openDoc(x){openModal('view',{id:x})},
  newExpert(){openModal('expert',{},{x_name:'',x_org:'',x_group:S.expGroups[0]||'',x_field:'',x_phone:'',x_email:'',x_career:'',x_share:'org'})},
  saveExpert(){const f=S.f,m=S.modal;if(!f.x_name?.trim()){m.err='이름을 입력해 주세요.';return render()}if(f.x_email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.x_email)){m.err='메일 주소 형식을 확인해 주세요. 예: name@example.com';return render()}const u=me();const nx={};xApply(nx,f.x_share||'org');S.experts.push({id:'x'+uid(),xo:u.org,by:u.id,unit:nx.unit||u.unit,share:nx.share,name:f.x_name.trim(),org:f.x_org,group:f.x_group||'미분류',field:f.x_field,phone:f.x_phone,email:f.x_email?.trim()||'',career:f.x_career});S.modal=null;render();toast('전문가를 등록했어요.')},
};
