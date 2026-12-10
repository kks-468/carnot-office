// 과제·예산·연차·성과·제안·연구단(초대·참여·자료 수집) 동작. 버튼의 data-a="이름"이 A.이름을 불러요 (core/actions.js에서 A로 합쳐요).
import { S, render } from '../state';
import { curY, ratioBudget, yLabel, zeroBudget } from '../budget';
import { ITEMS, PRESET, TODAY } from '../catalog';
import { isLead, me, myUnit, part, proj, sortParts, teamOk } from '../org';
import { PK_UNIT, canPerfOrg, findInv, gYear, goalName, goalsOf, invState, perfSel, perfYears } from '../perf';
import { allocOf, npYears, propCalc, propOf, propYearsOf } from '../proposal';
import { dlErr, openModal, save, toTab, toast } from '../runtime';
import { attachFile, fileBlob } from '../../platform/files';
import { loadLibs } from '../../platform/libs';
import { addDays, addYear, fdate, newCode, pad, safe, short, shortName, sum, uid, won, ymAdd } from '../util';

export const PROJECT={
  openProject(x){toTab(x,{psub:'summary'})},docFilter(x){S.docFilter=x;render()},
  calPrev(){const c=S.cal;c.m--;if(c.m<0){c.m=11;c.y--}render()},calNext(){const c=S.cal;c.m++;if(c.m>11){c.m=0;c.y++}render()},calToday(){S.cal={y:2026,m:10};render()},
  needProject(){toTab('overview',{sub:'cards'});toast('먼저 과제를 등록해 주세요.')},
  newProject(){openModal('project',{},{n_kind:'연구',n_ys:TODAY,n_cons:'solo',n_name:'',n_min:'',n_team:myUnit(),n_ny:'1',n_cur:'1',_av:{}})},
  budgetEdit(x){const p=proj(x);const q=part(p,S.view);const k=q.inkind||{};const tot=sum(Object.values(q.budget||{}));openModal('budget',{id:x},{n_total:tot?String(tot):'',...Object.fromEntries(ITEMS.map(i=>['b_'+i,(q.budget?.[i]||0)-(k[i]||0)?String((q.budget?.[i]||0)-(k[i]||0)):''])),...Object.fromEntries(ITEMS.map(i=>['k_'+i,k[i]?String(k[i]):'']))})},
  saveBudget(){const f=S.f,m=S.modal;const p=proj(m.id);const total=+f.n_total||0,al=sum(ITEMS.map(i=>(+f['b_'+i]||0)+(+f['k_'+i]||0)));
    m.err=!al?'비목별 예산을 하나 이상 입력해 주세요.':total&&al!==total?`비목별 합계가 사업비와 ${won(Math.abs(total-al))} 차이 나요.`:'';if(m.err)return render();
    const q=part(p,S.view);q.budget=Object.fromEntries(ITEMS.map(i=>[i,(+f['b_'+i]||0)+(+f['k_'+i]||0)]));q.inkind=Object.fromEntries(ITEMS.filter(i=>+f['k_'+i]).map(i=>[i,+f['k_'+i]]));p.history=p.history||[];p.history.unshift(`${fdate(TODAY)} ${curY(p)?curY(p).no+'차년도 ':''}예산 편성 (${S.orgs[S.view].short})`);S.modal=null;render();toast('예산을 저장했어요.')},
  yearAsk(x){const p=proj(x);const cy=curY(p);const nx=p.years.find(z=>z.no===cy.no+1);const ns=nx?.start||addDays(cy.end,1);openModal('yearClose',{id:x},{yc_ok:false,yc_ns:ns,yc_ne:nx?.end||(!p.endOpen&&addYear(ns)>p.end?p.end:addYear(ns))})},
  yearDo(x){if(!S.f.yc_ok){S.modal.err='확인란에 표시해 주세요.';render();return}const p=proj(x);const cy=curY(p);
    cy.closed={date:TODAY,by:me().id};cy.budget=Object.fromEntries(p.parts.filter(q=>q.status==='수락').map(q=>[q.org,{...q.budget}]));cy.inkind=Object.fromEntries(p.parts.filter(q=>q.status==='수락').map(q=>[q.org,{...(q.inkind||{})}]));cy.plan=JSON.parse(JSON.stringify({plan:p.plan||{},subplan:p.subplan||{}}));
    const ns=S.f.yc_ns||addDays(cy.end,1),ne=S.f.yc_ne||(!p.endOpen&&addYear(ns)>p.end?p.end:addYear(ns));if(p.endOpen&&ne>p.end)p.end=ne;if(ne<ns){S.modal.err='다음 연차 종료일이 시작일보다 빨라요.';render();return}let ny=p.years.find(z=>z.no===cy.no+1);if(ny)Object.assign(ny,{start:ns,end:ne});else{ny={no:cy.no+1,start:ns,end:ne};p.years.push(ny)}p.cur=ny.no;p.year=yLabel(ny);p.ys=ns.slice(0,7);
    p.parts.forEach(q=>{const pl=ny.plan?.[q.org];q.budget=pl?{...zeroBudget(),...pl.budget}:zeroBudget();q.inkind=pl?{...pl.inkind}:{}});p.plan={};p.subplan={};p.history.unshift(`${fdate(TODAY)} ${cy.no}차년도 마감 · ${ny.no}차년도 시작`);
    S.modal=null;render();window.scrollTo(0,0);toast(ny.plan?`${cy.no}차년도를 마감했어요. ${ny.no}차년도 예산은 제안 때 편성한 금액으로 채웠어요.`:`${cy.no}차년도를 마감했어요. ${ny.no}차년도 예산을 편성해 주세요.`)},
  fillRatio(){const k=sum(ITEMS.map(i=>+S.f['k_'+i]||0));const r=ratioBudget(Math.max(0,(+S.f.n_total||0)-k));ITEMS.forEach(i=>S.f['b_'+i]=String(r[i]));render()},
  saveProject(){const f=S.f,m=S.modal;const yl=npYears(f);const cur=Math.min(yl.length,Math.max(1,parseInt(f.n_cur)||1));
    const bad=yl.find(y=>!y.start||!y.end);const back=yl.find(y=>y.end<y.start);const lap=yl.find((y,i)=>i&&y.start<=yl[i-1].end);
    m.err=!f.n_name?.trim()?'사업명을 입력해 주세요.':!f.n_min?.trim()?'부처명(발주처)을 입력해 주세요.':bad?`${bad.no}차년도 시작일·종료일을 넣어 주세요.`:back?`${back.no}차년도 종료일이 시작일보다 빨라요.`:lap?`${lap.no}차년도 시작일이 앞 차년도 종료일과 겹쳐요.`:'';if(m.err)return render();
    const years=yl.map(y=>({no:y.no,start:y.start,end:y.end,...(y.no<cur?{closed:{date:TODAY,by:me()?.id,prior:true}}:{})}));const yr=years[cur-1];
    const id='P'+uid();
    S.projects.push({id,consortium:f.n_cons==='cons',...(f.n_cons==='cons'?{code:newCode()}:{}),events:[],short:shortName(f.n_name.trim()),name:f.n_name.trim(),kind:f.n_kind||'연구',ministry:f.n_min.trim(),start:years[0].start,end:years.at(-1).end,endOpen:false,nYears:years.length,year:yLabel(yr),ys:yr.start.slice(0,7),cur,years,team:f.n_team||S.orgs[S.view].short,phase:'추진',
      parts:[{org:S.view,role:'주관',tier:'총괄',status:'수락',budget:zeroBudget()}],members:S.people.filter(p=>p.org===S.view).map(p=>p.id),history:[`${fdate(TODAY)} 과제 등록 (총 ${years.length}차년도 중 ${cur}차년도)`],plan:{},subplan:{}});
    toTab(id,{psub:'summary'});toast(`${f.n_name.trim()} 과제를 만들었어요. 예산 편성을 이어서 해 주세요.`)},
  xsc(x){S.xsc=x;render()},
  imfClear(){S.imf='all';render()},
  perfY(x){S.perfY=x;render()},
  gTaskNew(x){const p=proj(x);const y=gYear(p);openModal('gtask',{id:x},{gt_org:S.view,gt_title:'',gt_s:y.start.slice(0,7),gt_e:ymAdd(y.start.slice(0,7),5),gt_prog:'0'})},
  gTaskEdit(x){const[pid,tid]=x.split('|');const t=proj(pid).tasks.find(z=>String(z.id)===tid);openModal('gtask',{id:pid,tid:t.id},{gt_org:t.org,gt_title:t.title,gt_s:t.s,gt_e:t.e,gt_prog:String(t.prog||0)})},
  saveGTask(){const f=S.f,m=S.modal,p=proj(m.id);m.err=!f.gt_title?.trim()?'세부 연구 이름을 입력해 주세요.':f.gt_e<f.gt_s?'종료 월이 시작 월보다 빨라요.':'';if(m.err)return render();
    const org=canPerfOrg(p,f.gt_org)?f.gt_org:S.view;const v={org,title:f.gt_title.trim(),s:f.gt_s,e:f.gt_e,prog:Math.max(0,Math.min(100,+f.gt_prog||0))};
    if(m.tid)Object.assign(p.tasks.find(z=>z.id===m.tid),v);else(p.tasks=p.tasks||[]).push({id:uid(),...v});S.modal=null;render();toast('세부 연구를 저장했어요.')},
  gTaskDel(x){const[pid,tid]=x.split('|');const p=proj(pid);const t=p.tasks.find(z=>String(z.id)===tid);if(!t||!canPerfOrg(p,t.org))return;p.tasks=p.tasks.filter(z=>z!==t);S.modal=null;render();toast('세부 연구를 지웠어요.')},
  gMileNew(x){const p=proj(x);const y=gYear(p);const now=TODAY.slice(0,7);const ym=now>=y.start.slice(0,7)&&now<=y.end.slice(0,7)?now:y.start.slice(0,7);(p.miles=p.miles||[]).push({id:uid(),ym,org:S.view,title:'',owner:me()?.name||'',st:'예정'});render();toast('공정 줄을 추가했어요. 내용을 입력해 주세요.')},
  gMileDel(x){const[pid,mid]=x.split('|');const p=proj(pid);const mm=p.miles.find(z=>String(z.id)===mid);if(!mm||!canPerfOrg(p,mm.org))return;p.miles=p.miles.filter(z=>z!==mm);render()},
  alY(x){const[pid,k]=x.split('|');S.alY=S.alY||{};S.alY[pid]=+k;render()},
  tiY(x){const[pid,k]=x.split('|');S.tiY=S.tiY||{};S.tiY[pid]=+k;render()},
  pgOrgP(x){const[pid,o]=x.split('|');S.pgOrgP=S.pgOrgP||{};S.pgOrgP[pid]=o;render()},
  pgOrg(x){const[pid,o]=x.split('|');S.pgOrg=S.pgOrg||{};S.pgOrg[pid]=o;render()},
  perfGoalNew(x){const p=proj(x);const sel=p.phase==='제안'?(S.pgOrgP?.[x]&&S.pgOrgP[x]!=='all'?S.pgOrgP[x]:S.view):perfSel(p);openModal('perfGoal',{id:x},{pg_kind:'논문(SCI)',pg_unit:'건',pg_label:'',pg_org:sel==='all'?S.view:sel})},
  savePerfGoal(){const f=S.f,m=S.modal,p=proj(m.id);if(f.pg_kind==='기타'&&!f.pg_label?.trim()){m.err='성과 이름을 입력해 주세요.';return render()}
    const org=canPerfOrg(p,f.pg_org)?f.pg_org:S.view;const t={};perfYears(p).forEach(y=>{const v=+f['pg_t'+y.no]||0;if(v)t[y.no]=v});
    let g=goalsOf(p).find(g=>g.kind===f.pg_kind&&(f.pg_kind!=='기타'||g.label===f.pg_label.trim()));const had=!!g;
    if(!g){g={id:'g'+uid(),kind:f.pg_kind,label:f.pg_kind==='기타'?f.pg_label.trim():undefined,unit:f.pg_kind==='기타'?'건':f.pg_unit||PK_UNIT(f.pg_kind),o:{}};p.goals.push(g)}
    g.o[org]={...(g.o[org]||{}),...t};S.pgOrg=S.pgOrg||{};S.pgOrg[p.id]=org;if(p.phase==='제안'){S.pgOrgP=S.pgOrgP||{};S.pgOrgP[p.id]=org}S.modal=null;render();toast(`${S.orgs[org].short} ${goalName(g)} 목표를 ${had?'고쳤':'추가했'}어요.`)},
  perfGoalDel(x){const[pid,gid]=x.split('|');const p=proj(pid);if(p.consortium&&!isLead(p))return;const g=p.goals.find(z=>z.id===gid);p.goals=p.goals.filter(z=>z.id!==gid);render();toast(`${goalName(g)} 목표를 지웠어요. 등록한 실적은 그대로 남아요.`)},
  perfOutNew(x){const p=proj(x);const sel=perfSel(p);openModal('perfOut',{id:x},{po_org:sel==='all'?S.view:sel,po_kind:p.goals?.[0]?.kind||'논문(SCI)',po_title:'',po_note:'',po_date:TODAY,po_qty:'1',po_label:''})},
  savePerfOut(){const f=S.f,m=S.modal,p=proj(m.id);m.err=!f.po_title?.trim()?'성과명을 입력해 주세요.':!f.po_date?'일자를 넣어 주세요.':'';if(m.err)return render();
    (p.outputs=p.outputs||[]).push({id:uid(),kind:f.po_kind,label:f.po_kind==='기타'?f.po_label:undefined,title:f.po_title.trim(),note:(f.po_note||'').trim(),date:f.po_date,org:canPerfOrg(p,f.po_org)?f.po_org:S.view,qty:Math.max(1,+f.po_qty||1),by:me()?.id});S.modal=null;render();toast(`${f.po_kind} 성과를 등록했어요.`)},
  perfOutDel(x){const[pid,id]=x.split('|');const p=proj(pid);const o=p.outputs.find(z=>String(z.id)===id);if(!o||!canPerfOrg(p,o.org))return;p.outputs=p.outputs.filter(o=>String(o.id)!==id);render();toast('성과를 지웠어요.')},
  propYrAdd(x){const p=proj(x);const ys=propYearsOf(p);if(ys.length>=9)return;const st=addDays(ys.at(-1).end,1);ys.push({no:ys.length+1,start:st,end:addYear(st)});p.nYears=ys.length;p.end=ys.at(-1).end;p.parts.forEach(q=>q.prop&&propOf(q,ys.length));S.propYr=ys.length-1;render();toast(`${ys.length}차년도를 추가했어요. 앞 차년도 편성 값을 복사해 뒀어요.`)},
  propYrDel(x){const p=proj(x);const ys=propYearsOf(p);if(ys.length<=1)return;const idx=S.propYr>=0?S.propYr:ys.length-1;openModal('pyDel',{id:x,idx},{})},
  propYrDelDo(){const m=S.modal;const p=proj(m.id);const ys=propYearsOf(p);const idx=m.idx;const n=ys.length;p.parts.forEach(q=>{if(q.prop){const pr=propOf(q,n);pr.years.splice(idx,1)}});
    const gone=ys.splice(idx,1)[0];ys.forEach((y,i)=>y.no=i+1);p.nYears=ys.length;p.start=ys[0].start;p.end=ys.at(-1).end;S.propYr=Math.min(idx,ys.length-1);S.modal=null;render();toast(`${gone.no}차년도를 지웠어요. 지금 총 ${ys.length}차년도예요.`)},
  inviteOrg(x){const p=proj(x||S.tab);if(!p||!isLead(p))return;openModal('invite',{id:p.id},{i_no:'',i_q:'',i_tier:'1세부',i_role:'참여',i_amount:60000000})},
  invCode(x){const p=proj(x);if(!p||!isLead(p))return;openModal('invcode',{id:p.id},{ic_tier:'1세부',ic_role:'참여',ic_memo:'',ic_days:'14'})},
  saveInvCode(){const f=S.f,p=proj(S.modal.id);const A_='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const rnd=n=>Array.from({length:n},()=>A_[Math.floor(Math.random()*A_.length)]).join('');
    const all=new Set(S.projects.flatMap(q=>(q.invites||[]).map(v=>v.code)));let code;do{code=`INV-${rnd(4)}-${rnd(4)}`}while(all.has(code));
    (p.invites=p.invites||[]).push({code,tier:f.ic_tier||'1세부',role:f.ic_role||'참여',memo:(f.ic_memo||'').trim(),date:TODAY,exp:addDays(TODAY,+f.ic_days||14),by:me().id});
    S.modal=null;render();try{navigator.clipboard?.writeText(code).catch(()=>{})}catch(_){}toast(`초대번호 ${code}를 만들었어요. 받는 기관에 전달해 주세요.`)},
  invCopy(x){try{navigator.clipboard.writeText(x).then(()=>toast(`${x} 복사했어요.`),()=>toast(`복사가 막혀 있어요. ${x}를 직접 적어 주세요.`))}catch(_){toast(`복사가 막혀 있어요. ${x}를 직접 적어 주세요.`)}},
  invRevoke(x){const [pid,code]=x.split('|');const v=(proj(pid).invites||[]).find(z=>z.code===code);if(v){v.revoked=TODAY;render();toast(`${code}를 폐기했어요.`)}},
  iFill(x){S.f.i_no=x;render()},
  teamOpen(x){S.menu=proj(x)?.phase==='제안'?'teamProp':'team';if(S.teamSel!==x)S.teamTab='sum';S.teamSel=x;S.modal=null;render();window.scrollTo(0,0)},
  teamBack(){S.teamSel=null;render()},
  tcalPrev(){const c=S.tcal;c.m--;if(c.m<0){c.m=11;c.y--}render()},tcalNext(){const c=S.tcal;c.m++;if(c.m>11){c.m=0;c.y++}render()},tcalToday(){S.tcal=null;render()},tcalGo(x){S.tcal={y:+x.slice(0,4),m:+x.slice(5,7)-1};render()},teamTab(x){S.teamTab=x;render()},
  joinAsk(){openModal('join',{},{j_code:'',j_tier:'1세부',j_role:'참여',j_msg:''})},
  jFill(x){S.f.j_code=x;render()},
  saveJoin(){const f=S.f,m=S.modal;const iv=findInv(f.j_code);
    if(iv){const {p,v}=iv;const st=invState(v);const q0=part(p,S.view);m.err=st==='used'?'이미 사용한 초대번호예요.':st==='revoked'?'폐기된 초대번호예요.':st==='expired'?'만료된 초대번호예요.':q0?.status==='수락'?'이미 참여 중인 과제예요.':'';if(m.err)return render();
      if(q0)Object.assign(q0,{status:'수락',tier:v.tier,role:v.role});else p.parts.push({org:S.view,role:v.role,tier:v.tier,status:'수락',budget:zeroBudget(),msg:'',reqDate:TODAY,via:v.code});
      v.used={org:S.view,date:TODAY,by:me()?.id};S.people.filter(u=>u.org===S.view&&!u.admin).forEach(u=>p.members.includes(u.id)||p.members.push(u.id));p.history?.unshift(`${fdate(TODAY)} ${S.orgs[S.view].short} 초대번호로 참여 (${v.tier})`);
      S.modal=null;S.menu=p.phase==='제안'?'teamProp':'team';S.teamSel=null;render();toast(`초대번호로 ${p.name}에 바로 참여했어요.`);return}
    const code=String(f.j_code||'').trim().toUpperCase();const p=S.projects.find(x=>x.code===code&&!x.archived&&x.consortium);
    m.err=!p?'연구단 코드를 확인해 주세요.':part(p,S.view)?'이미 신청했거나 참여 중인 과제예요.':'';if(m.err)return render();
    p.parts.push({org:S.view,role:f.j_role||'참여',tier:f.j_tier||'1세부',status:'신청 중',budget:zeroBudget(),msg:(f.j_msg||'').trim(),reqDate:TODAY});
    S.modal=null;S.menu=p.phase==='제안'?'teamProp':'team';S.teamSel=null;render();toast(`${S.orgs[p.parts.find(q=>q.role==='주관').org].short}에 참여 신청을 보냈어요.`)},
  teamOk(x){const[pid,org]=x.split('|');const p=proj(pid);const q=part(p,org);q.status='수락';S.people.filter(u=>u.org===org).forEach(u=>p.members.includes(u.id)||p.members.push(u.id));p.history=p.history||[];p.history.unshift(`${fdate(TODAY)} ${S.orgs[org].short} 참여 승인 (${q.tier})`);render();toast(`${S.orgs[org].short}의 참여를 승인했어요. 이 과제만 공유돼요.`)},
  teamNo(x){const[pid,org]=x.split('|');const p=proj(pid);p.parts=p.parts.filter(q=>q.org!==org);render();toast(`${S.orgs[org].short}의 참여 신청을 거절했어요.`)},
  tevNew(x){openModal('tev',{id:x},{tv_date:TODAY,tv_kind:'워크숍',tv_title:''})},
  saveTev(){const f=S.f,m=S.modal;if(!f.tv_title?.trim()||!f.tv_date){m.err='날짜와 내용을 입력해 주세요.';return render()}const p=proj(m.id);(p.events=p.events||[]).push({date:f.tv_date,kind:f.tv_kind||'기타',title:f.tv_title.trim(),org:S.view});S.modal=null;render();toast('연구단 일정을 등록했어요.')},
  colNew(x){const[pid,kind]=x.split('|');openModal('col',{id:pid,kind},{c_title:kind==='prop'?'제안서 작성 양식':'',c_due:'',c_tpl:'',c_file:null})},
  saveCol(){const f=S.f,m=S.modal;if(!f.c_title?.trim()||!f.c_due){m.err='제목과 마감일을 입력해 주세요.';return render()}const p=proj(m.id);const id='c'+uid();
    const pk=m.kind==='prop';S.collect.unshift({id,proj:p.id,...(pk?{kind:'prop'}:{}),title:f.c_title.trim(),due:f.c_due,tpl:f.c_tpl||'',by:S.view,subs:{}});if(f.c_file)attachFile('col|'+id+'|tpl',f.c_file,p.id,toast);
    (p.events=p.events||[]).push({date:f.c_due,kind:pk?'제안서 마감':'보고서 마감',title:f.c_title.trim()+' 마감',org:S.view});S.modal=null;S.teamTab=pk?'prop':'report';render();toast(pk?'제안서 양식을 올렸어요. 참여기관이 내려받아 채워 올릴 수 있어요.':'취합 요청을 올렸어요. 참여기관 화면에 바로 보여요.')},
  colRemind(x){const c=S.collect.find(y=>y.id===x);const p=proj(c.proj);const miss=p.parts.filter(q=>q.status==='수락'&&!c.subs[q.org]).map(q=>S.orgs[q.org].short);toast(`${miss.join(', ')}에 제출 알림을 보냈어요.`)},
  async colTplDl(x){const c=S.collect.find(y=>y.id===x);try{const f=await fileBlob(S.files['col|'+c.id+'|tpl']);await save(c.tpl,f||new Blob([`${c.tpl}\n\n(시연용 샘플 양식이에요. 실제 서비스에서는 총괄기관이 올린 원본 파일이 내려받아져요.)`],{type:'text/plain'}));toast(`${c.tpl}을(를) 내려받았어요.`)}catch(err){toast(dlErr(err))}},
  async colSubDl(x){const[id,org]=x.split('|');const c=S.collect.find(y=>y.id===id);const p=proj(c.proj);if(!(isLead(p)||org===S.view))return;const sb=c.subs[org];try{const f=await fileBlob(S.files['col|'+id+'|'+org]);await save(sb.name,f||new Blob([`${sb.name}\n\n(시연용 샘플 파일이에요.)`],{type:'text/plain'}));toast(`${sb.name}을(를) 내려받았어요.`)}catch(err){toast(dlErr(err))}},
  async colZip(x){const c=S.collect.find(y=>y.id===x);try{await loadLibs();const zip=new JSZip();const root=safe(c.title);const sample=n=>`${n}\n\n(시연용 샘플 파일이에요. 실제 서비스에서는 올린 원본 파일이 들어가요.)`;
      if(c.tpl)zip.file(`${root}/00_양식/${safe(c.tpl)}`,S.files['col|'+c.id+'|tpl']?fileBlob(S.files['col|'+c.id+'|tpl']):sample(c.tpl));
      const p=proj(c.proj);sortParts(p.parts.filter(q=>q.status==='수락')).forEach((q,i)=>{const s=c.subs[q.org];if(s)zip.file(`${root}/${pad(i+1)}_${safe(q.tier||'총괄')}_${safe(S.orgs[q.org].short)}/${safe(s.name)}`,S.files['col|'+c.id+'|'+q.org]?fileBlob(S.files['col|'+c.id+'|'+q.org]):sample(s.name))});
      await save(`${root}.zip`,await zip.generateAsync({type:'blob'}));toast('취합 자료를 ZIP으로 내려받았어요.')}catch(err){toast(dlErr(err))}},
  propOpen(x){S.menu='proposal';S.propYr=0;S.propSel=x;S.modal=null;render();window.scrollTo(0,0)},
  propYr(x){S.propYr=+x;render()},
  propCopyPrev(){const p=proj(S.propSel);const i=S.propYr;if(!(i>0))return;const pr=propOf(part(p,S.view),propYearsOf(p).length);pr.years[i]=JSON.parse(JSON.stringify(pr.years[i-1]));render();toast(`${i}차년도 값을 ${i+1}차년도로 복사했어요.`)},
  propBack(){S.propSel=null;render()},
  newProposal(){openModal('proposal',{},{pr_cons:'solo',pr_team:myUnit(),pr_n:'3',pr_name:'',pr_call:'',pr_min:'산업통상부',pr_due:'',pr_start:'',pr_end:''})},
  saveProposal(){const f=S.f,m=S.modal;m.err=!f.pr_name?.trim()?'과제명을 입력해 주세요.':(!f.pr_start||!f.pr_end||f.pr_end<f.pr_start)?'사업 기간을 확인해 주세요.':'';if(m.err)return render();
    const id='P'+uid();const cons=f.pr_cons==='cons';const code=cons?newCode():undefined;const o=S.orgs[S.view];const pre=o.type==='기업'?PRESET[o.size||'중소기업']||PRESET['중소기업']:PRESET['대학·연구기관'];
    S.projects.push({id,short:'',name:f.pr_name.trim(),ministry:f.pr_min,call:(f.pr_call||'').trim(),due:f.pr_due,start:f.pr_start,end:f.pr_end,year:'',ys:f.pr_start.slice(0,7),team:(f.pr_team||'').trim()||o.short,phase:'제안',cur:0,years:[],nYears:+f.pr_n||1,consortium:cons,code,events:f.pr_due?[{date:f.pr_due,kind:'평가',title:'제안서 접수 마감',org:S.view}]:[],
      parts:[{org:S.view,role:'주관',tier:'총괄',status:'수락',budget:zeroBudget(),prop:{G:0,share:pre[0],cashPct:pre[1],ind:o.type==='기업'?5:17,staff:[],items:{}}}],members:[],history:[`${fdate(TODAY)} 제안 과제 등록`],plan:{},subplan:{}});
    S.modal=null;S.propSel=id;S.propYr=0;render();window.scrollTo(0,0);toast(cons?`연구단 제안 과제를 만들었어요. 연구단 코드는 ${code}예요.`:'단독 제안 과제를 만들었어요.')},
  propPreset(x){{const pp=proj(S.propSel);if(allocOf(pp,S.view,propCalc(pp,S.view).yi)&&!isLead(pp))return}const pr=propCalc(proj(S.propSel),S.view).pr;[pr.share,pr.cashPct]=PRESET[x];render();toast(`${x} 예시 비율(기관부담 ${pr.share}% · 현금 ${pr.cashPct}%)을 넣었어요.`)},
  propFill(){const p=proj(S.propSel);let c=propCalc(p,S.view);const pr=c.pr;const it=i=>pr.items[i]=pr.items[i]||{};
    const dk=c.kindT-c.K;if(dk){const v=it('연구시설·장비비');v.k=Math.max(0,(+v.k||0)+dk)}
    for(let n=0;n<6;n++){c=propCalc(p,S.view);const dc=c.cashT-c.C;if(!dc)break;const v=it('연구재료비');const add=n?dc:Math.round(dc/(1+pr.ind/100)/1000)*1000;v.c=Math.max(0,(+v.c||0)+add)}
    render();c=propCalc(p,S.view);toast(c.ok?'차액을 채워 편성을 맞췄어요.':'최대한 맞췄어요. 남은 차액을 확인해 주세요.')},
  ppRm(i){propCalc(proj(S.propSel),S.view).pr.staff.splice(+i,1);render()},
  propGoAsk(x){const[id,from]=x.split('|');openModal('propGo',{id,from})},
  propGoDo(x0){const[x,from]=String(x0).split('|');const p=proj(x);if(!p||!isLead(p))return;const ys=propYearsOf(p);p.years=ys.map(y=>({no:y.no,start:y.start,end:y.end,plan:{}}));p.parts.filter(q=>q.status==='수락').forEach(q=>{ys.forEach((y,i)=>{if(!i)return;const ci=propCalc(p,q.org,i);p.years[i].plan[q.org]={budget:Object.fromEntries(ci.rows.map(r=>[r.i,r.c+r.k])),inkind:Object.fromEntries(ci.rows.filter(r=>r.k).map(r=>[r.i,r.k]))}});const c=propCalc(p,q.org,0);q.budget=Object.fromEntries(c.rows.map(r=>[r.i,r.c+r.k]));q.inkind=Object.fromEntries(c.rows.filter(r=>r.k).map(r=>[r.i,r.k]));
      c.st.forEach(s=>{(S.rates[s.pid]=S.rates[s.pid]||{})[p.id]=s.rate;if(s.fund==='현물')(S.rkind[s.pid]=S.rkind[s.pid]||{})[p.id]='현물';if(!p.members.includes(s.pid))p.members.push(s.pid)})});
    const y=p.years[0];p.cur=1;p.year=yLabel(y);p.ys=y.start.slice(0,7);p.phase='추진';
    if(!p.short)p.short=shortName(p.name);
    p.history.unshift(`${fdate(TODAY)} 선정 · 추진 단계 전환`);S.propSel=null;S.modal=null;
    if(from==='team'&&p.consortium){S.menu='team';S.teamSel=p.id;S.teamTab='sum';render();window.scrollTo(0,0);toast(`‘${p.name}’을(를) 연구단 연구관리로 넘겼어요. 각 기관 연구행정 관리에도 1차년도 예산이 들어갔어요.`)}
    else{toTab(p.id,{psub:'summary'});toast(`‘${p.name}’을(를) 연구행정 관리로 넘겼어요. 1차년도 예산이 들어갔어요.${p.consortium?' 연구단 연구관리에도 옮겨졌어요.':''}`)}},
};
