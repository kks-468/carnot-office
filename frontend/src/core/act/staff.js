// 직원·급여·구성원 동작. 버튼의 data-a="이름"이 A.이름을 불러요 (core/actions.js에서 A로 합쳐요).
import { S, render } from '../state';
import { ratioBudget } from '../budget';
import { TODAY } from '../catalog';
import { me, orgCfg, part, person, proj } from '../org';
import { gradesOf, insOf, payOf, payParts, payYears, pgOf } from '../pay';
import { openModal, toast } from '../runtime';
import { uid } from '../util';

export const STAFF={
  stTab(x){S.stTab=x;render()},
  rsMode(x){S.f.rs_mode=x;render()},
  grAdd(){const gs=gradesOf(S.view,S.payYear);const last=gs[gs.length-1];gs.push({no:(last?+last.no:0)+1,name:'',tax:last?last.tax:0,free:last?last.free:0});render()},
  grRm(x){const gs=gradesOf(S.view,S.payYear);gs.splice(+x,1);render()},
  payYear(x){S.payYear=+x;render()},
  payAdd(){const ys=payYears();const last=Math.max(...ys);const y=last+1;S.pay[y]={...(S.pay[last]||{})};S.payFree[y]={...(S.payFree[last]||{})};S.pgrade[y]={...(S.pgrade[last]||{})};gradesOf(S.view,y).splice(0,999,...gradesOf(S.view,last).map(g=>({...g})));S.ins[S.view]=S.ins[S.view]||{};if(!S.ins[S.view][y])S.ins[S.view][y]={...insOf(S.view,last)};S.payYear=y;render();toast(`${y}년 급여기준을 ${last}년 값으로 만들었어요. 인상은 ‘임금 인상’ 탭에서 적용해요.`)},
  rsApply(){const f=S.f;const from=+f.rs_from,to=+f.rs_to;if(to<=from)return;const ppl=S.people.filter(p=>p.org===S.view&&!p.admin&&p.acct!=='가입 신청');const rnd=+f.rs_round||1;const n=v=>+String(v??'').replace(/[^\d.-]/g,'')||0;
    const fromG=gradesOf(S.view,from);const rateG=g=>f.rs_mode==='grade'?n(f['rs_g_'+g.no]??f.rs_all):n(f.rs_all);
    S.grades[S.view][to]=fromG.map(g=>({...g,tax:Math.round(g.tax*(1+rateG(g)/100)/rnd)*rnd}));
    S.pgrade[to]=S.pgrade[to]||{};S.pay[to]=S.pay[to]||{};S.payFree[to]=S.payFree[to]||{};let tc=0,tn=0;
    ppl.forEach(p=>{const g=pgOf(p.id,from);const before=payParts(p.id,from);if(g){S.pgrade[to][p.id]=g}else{delete S.pgrade[to][p.id];S.pay[to][p.id]=Math.round(before.tax*(1+n(f.rs_all)/100)/rnd)*rnd;S.payFree[to][p.id]=before.free}const after=payParts(p.id,to);tc+=before.tax;tn+=after.tax});
    S.ins[S.view]=S.ins[S.view]||{};if(!S.ins[S.view][to])S.ins[S.view][to]={...insOf(S.view,from)};
    const nn=(S.raises=S.raises||[]).filter(x=>x.org===S.view&&x.to===to).length+1;const avg=tc?((tn/tc-1)*100).toFixed(1):'0.0';
    S.raises.push({id:'rs'+uid(),org:S.view,name:(f.rs_name||'').trim()||`${to}년 ${nn}차 인상`,from,to,modeLabel:f.rs_mode==='grade'?'등급별 인상':`일괄 ${f.rs_all||0}%`,avg,date:TODAY,by:me().id});
    S.payYear=to;render();toast(`${to}년 등급표와 급여기준을 만들었어요. 평균 ${avg}% 인상이에요.`)},
  payCopy(){const prev=S.payYear-1;S.pay[S.payYear]=S.pay[S.payYear]||{};S.payFree[S.payYear]={...(S.payFree[prev]||{})};S.pgrade[S.payYear]={...(S.pgrade[prev]||{})};gradesOf(S.view,S.payYear).splice(0,999,...gradesOf(S.view,prev).map(g=>({...g})));S.people.filter(x=>x.org===S.view).forEach(x=>{S.pay[S.payYear][x.id]=payOf(x.id,prev)});S.ins[S.view][S.payYear]={...insOf(S.view,prev)};render();toast(`${prev}년 급여와 요율을 ${S.payYear}년으로 복사했어요.`)},
  newStaff(){const oc=orgCfg(S.view);openModal('staff',{},{s_name:'',s_login:'',s_unit:oc.units?.[0]?.name||'',s_level:oc.levels?.[oc.levels.length-1]?.k||'',s_role:'연구원',s_email:'',s_pay:'',s_student:'',s_pw:''})},
  saveStaff(){const f=S.f,m=S.modal;const lg=(f.s_login||'').trim().toLowerCase();
    m.err=f.s_pw&&f.s_pw.trim().length<6?'처음 비밀번호는 6자 이상으로 정해 주세요. (비우면 임시 비밀번호를 만들어요)':!f.s_name?.trim()?'이름을 입력해 주세요.':!/^[a-z0-9._-]{3,}$/.test(lg)?'아이디는 영문 소문자·숫자·점(.)으로 3자 이상 입력해 주세요.':S.people.some(x=>x.org===S.view&&x.login===lg)?'이미 쓰는 아이디예요.':'';if(m.err)return render();
    const id='p'+uid();const st=f.s_student==='on'||f.s_student===true;S.people.push({id,name:f.s_name.trim(),org:S.view,role:(f.s_role||'연구원').trim(),unit:f.s_unit,level:f.s_level,login:lg,acct:'초대됨',email:f.s_email||'',noIns:st,noRet:st});
    (S.pay[S.payYear]=S.pay[S.payYear]||{})[id]=+f.s_pay||0;const pw=(f.s_pw||'').trim();if(pw){const np=S.people.find(x=>x.id===id);np.acct='활성';S.creds[id]=pw;S.modal=null;render();toast(`${f.s_name.trim()}님 계정(${lg}@${S.orgs[S.view].code})을 만들었어요. 정한 비밀번호로 바로 로그인할 수 있어요.`);return}const tmp='Cn'+Math.random().toString(36).slice(2,8);S.temp[id]=tmp;S.modal=null;render();toast(`${f.s_name.trim()}님 계정(${lg}@${S.orgs[S.view].code})을 만들고 초대 메일을 보냈어요. 임시 비밀번호 ${tmp} (시연용 표시)`)},
  acctSet(x){const[pid,st]=x.split('|');const p=person(pid);p.acct=st;render();toast(st==='중지'?`${p.name}님 계정을 사용 중지했어요.`:`${p.name}님 계정을 다시 쓸 수 있어요.`)},
  acctDelAsk(x){openModal('acctDel',{id:x})},
  acctDel(x){const p=person(x);if(!p||p.admin||p.id===me()?.id)return;S.people=S.people.filter(y=>y.id!==x);S.projects.forEach(q=>{q.members=q.members.filter(i=>i!==x)});delete S.rates[x];Object.values(S.pay).forEach(m=>{delete m[x]});S.modal=null;render();toast(`${p.name}님의 계정을 삭제했어요.`)},
  acctReset(x){const p=person(x);toast(p.acct==='초대됨'?`${p.name}님에게 초대 메일을 다시 보냈어요.`:`${p.name}님에게 임시 비밀번호를 보냈어요.`)},

  saveInvite(){const f=S.f,m=S.modal,p=proj(m.id||S.tab);if((f.i_no||'').replace(/\D/g,'').length!==10){m.err='번호 10자리를 입력해 주세요.';return render()}
    const hit=Object.entries(S.orgs).find(([,o])=>o.number===f.i_no);let org=hit?.[0];if(org&&part(p,org)){m.err='이미 이 과제에 포함된 기관이에요.';return render()}
    if(!org){org='o'+uid();S.orgs[org]={name:`미가입 기관 (${f.i_no})`,short:'미가입 기관',type:'기업',numType:'번호',number:f.i_no,subs:[],limit:50000,hidden:true}}
    p.parts.push({org,role:f.i_role||'참여',tier:f.i_tier||'1세부',status:'초대 중',budget:p.phase==='제안'?ratioBudget(0):ratioBudget(+f.i_amount||0)});S.modal=null;render();toast(hit?`${S.orgs[org].short}에 초대를 보냈어요.`:'미가입 기관이에요. 실제 서비스에서는 가입 안내를 보내요.')},
  acceptInvite(x){const p=proj(x);part(p,S.view).status='수락';S.people.filter(u=>u.org===S.view).forEach(u=>p.members.includes(u.id)||p.members.push(u.id));render();toast(`${p.name} 과제에 참여했어요.`)},
  newMember(){openModal('member',{},{m_name2:'',m_unit:'',m_role:''})},
  saveMember(){const f=S.f,m=S.modal;if(!f.m_name2?.trim()){m.err='이름을 입력해 주세요.';return render()}const id='p'+uid();S.people.push({id,name:f.m_name2.trim(),org:S.view,role:f.m_role||'연구원',unit:f.m_unit||''});S.rates[id]={};S.modal=null;render();toast('구성원을 추가했어요.')},
  approveSub(x){S.orgs[S.view].subs[+x].status='승인';render();toast('하위 조직을 승인했어요.')},
};
