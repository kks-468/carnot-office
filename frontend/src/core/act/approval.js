// 전자결재 동작. 버튼의 data-a="이름"이 A.이름을 불러요 (core/actions.js에서 A로 합쳐요).
import { S, render } from '../state';
import { apprLine, apvComplete, apvCur, apvLog, apvNo, apvReject, defaultLine, rxNew, rxSync } from '../approval';
import { AFORMS, TODAY } from '../catalog';
import { entryDoc, keyOf } from '../evidence';
import { me, person, proj } from '../org';
import { apvHtml, htmlPdf } from '../print';
import { dlErr, openModal, save, toast } from '../runtime';
import { safe, short, uid } from '../util';

export const APPROVAL={
  apvBox(x){S.apv.box=x;S.apv.doc=null;S.apv.edit=null;S.apv.err='';render();window.scrollTo(0,0)},
  apvOpen(x){S.modal=null;S.menu='approval';const a=S.appr.find(y=>y.id===x);if(a.status==='임시'&&a.drafter===me().id){S.apv.edit={fid:a.fid,title:a.title,urgent:a.urgent,line:a.line.map(l=>({pid:l.pid,type:l.type})),refs:[...a.refs],fields:a.fields.map(r=>[...r]),body:a.body,files:[...a.files],link:a.link?`${a.link.e}|${a.link.n}`:'',rx:a.rx?{...a.rx}:a.link?{...rxNew(),proj:S.entries.find(e=>e.id===a.link.e)?.proj||'',mode:'link'}:rxNew(),fromDoc:a.id};S.apv.doc=null}else{S.apv.doc=x;S.apv.edit=null}S.apv.comment='';S.apv.err='';render();window.scrollTo(0,0)},
  apvBack(){S.apv.doc=null;render()},
  apvNew(){openModal('aform')},
  apvStart(fid){const fm=AFORMS.find(x=>x.id===fid);S.modal=null;S.menu='approval';S.apv.doc=null;S.apv.edit={fid,title:'',urgent:false,line:defaultLine(S.view,fid).map(l=>({...l})),refs:[],fields:fm.fields.map(k=>[k,'']),body:fm.body,files:[],link:'',rx:rxNew()};render();window.scrollTo(0,0)},
  apvRxMode(x){const ed=S.apv.edit;ed.rx.mode=x;if(x!=='link')ed.link='';render()},
  apvCancel(){S.apv.edit=null;render()},
  apvDefaultLine(){const ed=S.apv.edit;const e=ed.link&&S.entries.find(x=>x.id===+ed.link.split('|')[0]);ed.line=defaultLine(S.view,ed.fid,e?e.amount:+ed.rx?.amount||0).map(l=>({...l}));render()},
  apvMv(x){const[i,dv]=x.split('|').map(Number);const L=S.apv.edit.line;const j=i+dv;if(j<1||j>=L.length)return;[L[i],L[j]]=[L[j],L[i]];render()},
  apvRm(x){S.apv.edit.line.splice(+x,1);render()},
  apvRefRm(x){S.apv.edit.refs=S.apv.edit.refs.filter(i=>i!==x);render()},
  apvSubmit(){const ed=S.apv.edit;const rx=ed.rx||{};const rxOn=rx.proj&&rx.mode!=='link';if(rx.proj&&rx.mode==='link'){}else ed.link='';
    ed.err=!ed.title.trim()?'제목을 입력해 주세요.':!ed.line.some(l=>l.type!=='기안')?'결재자를 한 명 이상 넣어 주세요.':rx.proj&&rx.mode==='link'&&!ed.link?'붙일 집행을 골라 주세요.':rxOn&&!(+rx.amount>0)?'관련 연구의 금액을 입력해 주세요.':rxOn&&!rx.date?'집행(예정)일을 넣어 주세요.':'';if(ed.err)return render();rxSync(ed);
    const m=me();let first=true;const line=ed.line.map((l,i)=>{if(i===0)return{...l,pid:m.id,type:'기안',st:'승인',date:TODAY};const st=first?'대기':'예정';first=false;return{...l,st,date:null}});
    const link=ed.link?{e:+ed.link.split('|')[0],n:ed.link.split('|').slice(1).join('|')}:null;const fm=AFORMS.find(x=>x.id===ed.fid);
    const a={id:ed.fromDoc||'ap'+uid(),no:apvNo(S.view),fid:ed.fid,form:fm.name,title:ed.title.trim(),drafter:m.id,date:TODAY,status:'진행',urgent:ed.urgent,refs:ed.refs,files:ed.files,fields:ed.fields,body:ed.body,link,rx:rxOn?{...rx,amount:+rx.amount}:null,line,log:[{pid:m.id,act:'기안',date:TODAY,comment:''}]};
    S.appr=S.appr.filter(x=>x.id!==a.id);S.appr.push(a);
    if(link){const e=S.entries.find(x=>x.id===link.e);const k=`${e.id}|${link.n}`;S.made[k]={...(S.made[k]||{}),form:{title:'내부결재문서',rows:ed.fields,body:ed.body},pending:true,appr:a.id};e.ev[link.n]='X'}
    S.apv.edit=null;S.apv.doc=a.id;render();window.scrollTo(0,0);toast(`결재를 요청했어요. 문서번호 ${a.no}`)},
  apvTemp(){const ed=S.apv.edit;const m=me();const fm=AFORMS.find(x=>x.id===ed.fid);const a={id:ed.fromDoc||'ap'+uid(),no:'',fid:ed.fid,form:fm.name,title:ed.title.trim()||'(제목 없음)',drafter:m.id,date:TODAY,status:'임시',urgent:ed.urgent,refs:ed.refs,files:ed.files,fields:ed.fields,body:ed.body,link:ed.link?{e:+ed.link.split('|')[0],n:ed.link.split('|').slice(1).join('|')}:null,rx:ed.rx?{...ed.rx}:null,line:ed.line.map(l=>({...l,st:'예정'})),log:[]};
    S.appr=S.appr.filter(x=>x.id!==a.id);S.appr.push(a);S.apv.edit=null;S.apv.box='temp';render();toast('임시 저장했어요.')},
  apvApprove(){const a=S.appr.find(x=>x.id===S.apv.doc);const c=apvCur(a);if(!c||c.pid!==me().id)return;c.st='승인';c.date=TODAY;c.comment=S.apv.comment.trim();apvLog(a,c.type==='협조'?'협조':c.type==='검토'?'검토':'승인',c.comment);
    const nx=a.line.find(l=>l.st==='예정'&&l.type!=='기안');if(nx){nx.st='대기';toast(`${c.type==='협조'?'협조':c.type==='검토'?'검토':'승인'}했어요. 다음 결재자 ${person(nx.pid)?.name}님에게 넘어갔어요.`)}else{apvComplete(a);toast(a.entry?`최종 승인했어요. ${proj(a.rx.proj)?.short} 연구행정관리에 ${a.rx.sub} 집행으로 등록했어요.`:a.link?'최종 승인했어요. 연결된 집행의 내부결재 증빙이 O가 됐어요.':'최종 승인했어요. 결재가 끝났어요.')}
    S.apv.comment='';S.apv.err='';render()},
  apvRejectBtn(){const a=S.appr.find(x=>x.id===S.apv.doc);const c=apvCur(a);if(!S.apv.comment.trim()){S.apv.err='반려 사유를 결재 의견에 써 주세요.';render();document.getElementById('apvc')?.focus();return}
    c.st='반려';c.date=TODAY;c.comment=S.apv.comment.trim();apvLog(a,'반려',c.comment);apvReject(a);S.apv.comment='';S.apv.err='';render();toast('반려했어요. 기안자의 반려 문서함으로 돌아가요.')},
  apvWithdraw(){const a=S.appr.find(x=>x.id===S.apv.doc);a.status='임시';a.no='';a.line.forEach(l=>{l.st='예정';l.date=null});apvLog(a,'회수');if(a.link){const k=`${a.link.e}|${a.link.n}`;if(S.made[k])S.made[k].pending=false}S.apv.doc=null;S.apv.box='temp';render();toast('문서를 회수했어요. 임시 저장함에서 고쳐 다시 올릴 수 있어요.')},
  apvRedraft(){const a=S.appr.find(x=>x.id===S.apv.doc);S.apv.edit={fid:a.fid,title:a.title,urgent:a.urgent,line:a.line.map(l=>({pid:l.pid,type:l.type})),refs:[...a.refs],fields:a.fields.map(r=>[...r]),body:a.body,files:[...a.files],link:a.link?`${a.link.e}|${a.link.n}`:'',rx:a.rx?{...a.rx}:rxNew()};S.apv.doc=null;render();window.scrollTo(0,0)},
  apvAttach(){const a=S.appr.find(x=>x.id===S.apv.doc);const v=S.f.apl;if(!v){toast('붙일 집행과 증빙을 골라 주세요.');return}const i=v.indexOf('|');const e=S.entries.find(x=>x.id===+v.slice(0,i));const n=v.slice(i+1);
    S.made[`${e.id}|${n}`]={...(S.made[`${e.id}|${n}`]||{}),apprDoc:a.id,pending:false};e.ev[n]='O';S.f.apl='';apvLog(a,'연구비 증빙 연결',`${proj(e.proj).short} ${e.desc} · ${short(n)}`);render();toast(`결재 문서를 ${proj(e.proj).short} ${e.desc}의 ‘${short(n)}’ 증빙으로 붙였어요.`)},
  async apvDl(x){const a=S.appr.find(y=>y.id===x);try{toast('A4 PDF를 만드는 중이에요…');await save(`${safe(a.no)}_${safe(a.title)}.pdf`,await htmlPdf(apvHtml(a)));toast('A4 PDF를 내려받았어요.')}catch(err){toast(dlErr(err))}},
  async apvPdf(){const a=S.appr.find(x=>x.id===S.apv.doc);try{toast('A4 PDF를 만드는 중이에요…');await save(`${safe(a.no||'임시')}_${safe(a.title)}.pdf`,await htmlPdf(apvHtml(a)));toast('A4 PDF를 내려받았어요.')}catch(err){toast(dlErr(err))}},
  approve(x){const{e,d}=entryDoc(x);const k=keyOf(e,d);const mm=S.made[k];mm.pending=false;mm.approved=TODAY;mm.line=apprLine(e.org).map(a=>({...a,date:TODAY}));e.ev[d.n]='O';
    if(S.modal?.k!=='evidence')S.modal=null;render();toast('결재가 끝났어요. 내부결재문서 증빙이 O가 됐어요.')},
};
