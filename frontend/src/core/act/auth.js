// 로그인·가입·계정 활성화 동작. 버튼의 data-a="이름"이 A.이름을 불러요 (core/actions.js에서 A로 합쳐요).
import { S, render } from '../state';
import { PW_OK } from '../catalog';
import { doLogin, me, orgCfg, person } from '../org';
import { toast } from '../runtime';
import { esc, short, uid } from '../util';

export const AUTH={
  goInquiry(){S.inquiry=true;S.modal=null;render();window.scrollTo(0,0)},
  goSignup(){S.signup={step:'terms'};S.f={s_type:'기업',s_numType:'사업자등록번호',s_no:''};S.modal=null;render();window.scrollTo(0,0)},
  goActivate(){S.signup={step:'activate'};S.f={};render()},goFindPw(){S.signup={step:'findpw'};S.f={};render()},
  termsAll(){const v=!(S.f.t_svc&&S.f.t_priv&&S.f.t_mkt);S.f.t_svc=S.f.t_priv=S.f.t_mkt=v;render()},
  suTerms(){if(!S.f.t_svc||!S.f.t_priv){S.signup.err='필수 약관에 동의해 주세요.';return render()}S.signup={step:'number'};render()},
  suToTerms(){S.signup={step:'terms'};render()},
  suCode(){const c=(S.f.s_code||'').trim().toLowerCase();S.f.s_code=c;S.f.s_codeOk=/^[a-z0-9]{3,20}$/.test(c)&&!Object.values(S.orgs).some(o=>o.code===c);render()},
  suMail(){if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(S.f.s_mail||'')){S.signup.err='이메일 주소를 확인해 주세요.';return render()}S.signup.err='';S.f.s_mailSent=true;render();toast('인증번호를 보냈어요. (시연: 123456)')},
  suMailOk(){if((S.f.s_mailCode||'').trim()!=='123456'){S.signup.err='인증번호가 맞지 않아요.';return render()}S.signup.err='';S.f.s_mailOk=true;render();toast('이메일을 인증했어요.')},
  suStart(){const pid=S.signup.loginPid;S.signup=null;doLogin(pid)},
  login(){const f=S.f;const code=(f.l_org||'').trim().toLowerCase(),id=(f.l_id||'').trim().toLowerCase();const org=code==='admin'?'sa':Object.keys(S.orgs).find(k=>S.orgs[k].code===code);const p=org&&S.people.find(x=>x.org===org&&x.login===id);
    f.l_err=!code||!id||!f.l_pw?'회사 아이디, 아이디, 비밀번호를 모두 입력해 주세요.':!p?'회사 아이디 또는 아이디를 확인해 주세요.':p.acct==='중지'?'사용이 중지된 계정이에요. 기관 관리자에게 문의해 주세요.':p.acct==='초대됨'?'아직 활성화하지 않은 계정이에요. ‘초대받은 직원 계정 활성화’로 먼저 비밀번호를 정해 주세요.':p.acct==='가입 신청'?'기관 관리자의 가입 승인을 기다리는 중이에요.':(S.creds[p.id]||'demo1234')!==f.l_pw?'비밀번호가 맞지 않아요.':'';
    if(f.l_err)return render();doLogin(p.id)},
  demoLogin(x){doLogin(x)},
  logout(){const n=me()?.name;S.auth=null;S.f={};S.modal=null;render();window.scrollTo(0,0);toast(`${n||''}님, 로그아웃했어요.`)},
  actFill(){Object.assign(S.f,{a_org:'saesol',a_id:'taeho.yoon',a_tmp:'temp1234'});render()},
  activate(){const f=S.f,s=S.signup;const org=Object.keys(S.orgs).find(k=>S.orgs[k].code===(f.a_org||'').trim().toLowerCase());const p=org&&S.people.find(x=>x.org===org&&x.login===(f.a_id||'').trim().toLowerCase());
    s.err=!p?'회사 아이디 또는 아이디를 확인해 주세요.':p.acct!=='초대됨'?'이미 활성화된 계정이에요. 로그인해 주세요.':S.temp[p.id]!==f.a_tmp?'임시 비밀번호가 맞지 않아요.':!PW_OK(f.a_new)?'새 비밀번호는 영문과 숫자를 섞어 8자 이상이어야 해요.':f.a_new!==f.a_new2?'새 비밀번호가 서로 달라요.':'';if(s.err)return render();
    p.acct='활성';S.creds[p.id]=f.a_new;delete S.temp[p.id];S.signup=null;doLogin(p.id);toast(`${p.name}님 계정을 활성화했어요.`)},
  findPw(){const f=S.f,s=S.signup;const org=Object.keys(S.orgs).find(k=>S.orgs[k].code===(f.fp_org||'').trim().toLowerCase());const p=org&&S.people.find(x=>x.org===org&&x.login===(f.fp_id||'').trim().toLowerCase());
    if(!f.fp_mail){s.err='이메일을 입력해 주세요.';return render()}S.signup={step:'done',title:'메일을 확인해 주세요',msg:'입력한 정보가 맞으면 재설정 링크를 보냈어요. 메일이 오지 않으면 기관 관리자에게 비밀번호 초기화를 요청해 주세요.',cta:'로그인으로'};render()},
  closeSignup(){S.signup=null;render()},
  acctOk(x){const p=person(x);p.acct='활성';render();toast(`${p.name}님의 가입을 승인했어요.`)},
  acctNo(x){const p=person(x);S.people=S.people.filter(y=>y.id!==x);render();toast(`${p.name}님의 가입 신청을 거절했어요.`)},
  suType(x){S.f.s_type=x;S.f.s_numType=(x==='대학'||x==='비영리기관')?'고유번호':'사업자등록번호';render()},
  suFill(x){S.f.s_no=x;render()},suBack(){S.signup={step:'number'};render()},
  suCheck(){const n=S.f.s_no||'';if(n.replace(/\D/g,'').length!==10){S.signup.err='번호 10자리를 입력해 주세요.';return render()}
    const hit=Object.entries(S.orgs).find(([,o])=>o.number===n&&!o.hidden);if(hit){S.signup={step:'exists',org:hit[0]};S.f.s_sub='';S.f.s_person='';return render()}
    if(n==='000-00-00000'){S.signup={step:'manual'};S.f.s_name='';return render()}S.signup={step:'new'};S.f.s_name='';S.f.s_person='';S.f.s_sub='';render()},
  suCreate(){const f=S.f,sg=S.signup;const lg=(f.s_admin||'').trim().toLowerCase();
    sg.err=!f.s_name?.trim()?'기관명을 입력해 주세요.':!f.s_codeOk?'회사 아이디 중복 확인을 해 주세요.':!f.s_person?.trim()?'관리자 이름을 입력해 주세요.':!/^[a-z0-9._-]{3,}$/.test(lg)?'아이디는 영문 소문자·숫자·점(.)으로 3자 이상 입력해 주세요.':!f.s_mailOk?'이메일 인증을 해 주세요.':!PW_OK(f.s_pw)?'비밀번호는 영문과 숫자를 섞어 8자 이상이어야 해요.':f.s_pw!==f.s_pw2?'비밀번호가 서로 달라요.':'';if(sg.err)return render();
    const id='o'+uid(),pid='p'+uid();const name=f.s_name.trim();const unit=f.s_sub?.trim()||name;
    S.orgs[id]={code:f.s_code,name,short:name.replace(/\(주\)|㈜/g,'').trim(),type:f.s_type,size:f.s_type==='기업'?'중소기업':undefined,numType:f.s_numType,number:f.s_no,ceo:f.s_ceo||'',addr:f.s_addr||'',subs:f.s_sub?.trim()?[{name:f.s_sub.trim(),status:'승인'}]:[],limit:50000,units:[{name,parent:''},...(unit!==name?[{name:unit,parent:name}]:[])]};
    S.people.push({id:pid,name:f.s_person.trim(),org:id,role:'기관 관리자',unit,login:lg,acct:'활성',email:f.s_mail,phone:f.s_phone||'',admin:true});S.creds[pid]=f.s_pw;S.rates[pid]={};
    S.signup={step:'done',title:`${name} 가입이 끝났어요`,msg:`${f.s_person.trim()}님이 기관 관리자가 됐어요.`,info:`로그인 정보 · 회사 아이디 <b>${esc(f.s_code)}</b> · 아이디 <b>${esc(lg)}</b><br>직원 계정은 로그인 후 업무 지원 → 직원·급여에서 만들어요.`,cta:'바로 시작하기',loginPid:pid};render()},
  suJoin(){const f=S.f,s=S.signup;const lg=(f.s_admin||'').trim().toLowerCase();
    s.err=!f.s_person?.trim()?'이름을 입력해 주세요.':!/^[a-z0-9._-]{3,}$/.test(lg)?'아이디는 영문 소문자·숫자·점(.)으로 3자 이상 입력해 주세요.':S.people.some(x=>x.org===s.org&&x.login===lg)?'이미 쓰는 아이디예요.':!f.s_mail?'이메일을 입력해 주세요.':!PW_OK(f.s_pw)?'비밀번호는 영문과 숫자를 섞어 8자 이상이어야 해요.':f.s_pw!==f.s_pw2?'비밀번호가 서로 달라요.':'';if(s.err)return render();
    const o=S.orgs[s.org];const pid='p'+uid();S.people.push({id:pid,name:f.s_person.trim(),org:s.org,role:'연구원',unit:f.s_unit||(orgCfg(s.org).units[0]?.name),login:lg,acct:'가입 신청',email:f.s_mail});S.creds[pid]=f.s_pw;S.rates[pid]={};
    S.signup={step:'done',title:'가입을 신청했어요',msg:`${o.name} 관리자가 승인하면 회사 아이디 ${o.code} · 아이디 ${lg}로 로그인할 수 있어요.`,cta:'로그인으로'};render()},
  suManual(){S.signup={step:'done',title:'검토를 요청했어요',msg:'운영자가 등록증을 확인하면 가입 안내를 보내드려요.',cta:'돌아가기'};render()},
};
