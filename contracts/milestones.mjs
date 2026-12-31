import {makeAuditedFetch,auditedFileUpload} from '../portal-audit.mjs?v=entra-history261231h';
const fetch=makeAuditedFetch("Contract Management");
const DAY=86400000;
const ROOT='https://graph.microsoft.com/v1.0';
const FOLDER='Contract Readiness';
const iso=d=>d.toISOString().slice(0,10);
export const localToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;const d=new Date(s+'T00:00:00Z');return !isNaN(d)&&iso(d)===s}
export function shiftDate(s,days){return validDate(s)?iso(new Date(Date.parse(s+'T00:00:00Z')+days*DAY)):''}
export function dateDistance(s,today=localToday()){return validDate(s)&&validDate(today)?Math.round((Date.parse(s+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/DAY):null}
const earlier=(...ds)=>ds.filter(validDate).sort()[0]||'';
const STEPS={
 review:['Review business requirements and decide renew / replace','Review performance, current spend, requirements and alternatives.'],
 rfp:['Prepare renewal strategy or RFP','Confirm scope, budget, alternatives and evaluation criteria.'],
 select:['Select vendor or agree renewal strategy','Compare proposals, resolve gaps and obtain approval.'],
 sign:['Finalize agreement and implementation plan','Confirm executed terms, ownership, delivery dates and dependencies.'],
 configure:['Prepare implementation or renewal','Confirm equipment, configuration, access, training and acceptance criteria.'],
 ready:['Confirm readiness and contingency plan','Confirm testing, cutover readiness, support and fallback.'],
 close:['Confirm renewal or closeout','Validate service continuity, final billing and closure.'],
 noticeprep:['Prepare non-renewal notice','Confirm required notice method, recipient and contract language.'],
 notice:['Cancellation / non-renewal notice deadline','Confirm delivery and retain evidence; do not send automatically.'],
 cutover:['Target implementation / cutover','Confirm the owner, migration readiness, acceptance and contingency.'],
 firstbill:['First billing date','Confirm the invoice and agreed charges.'],
 resumebill:['Paid billing resumes','Confirm the waived period is complete and the invoice follows agreed terms.']
};
export function milestones(plan,today=localToday()){
 const end=validDate(plan.end)?plan.end:'',notice=validDate(plan.notice)?plan.notice:'',planningNotice=plan.noticeConfirmed?notice:'',cutover=validDate(plan.cutover)?plan.cutover:'';
 const lead=[90,180,365].includes(Number(plan.lead))?Number(plan.lead):180;
 let rows=[];const add=(key,date,hard=false)=>{if(!validDate(date))return;const [title,description]=STEPS[key];rows.push({key,title,description,date,hard,days:dateDistance(date,today),done:!!plan.completed?.[key]})};
 if(end){
  const start=earlier(shiftDate(end,-lead),shiftDate(planningNotice,-90));
  const decision=earlier(shiftDate(end,-Math.round(lead/2)),shiftDate(planningNotice,-14));
  const delivery=earlier(end,cutover);
  add('review',start);add('rfp',earlier(shiftDate(end,-Math.round(lead*2/3)),shiftDate(planningNotice,-45)));
  add('select',decision);add('sign',earlier(shiftDate(delivery,-Math.round(lead/3)),shiftDate(planningNotice,-7)));
  add('configure',shiftDate(delivery,-30));add('ready',shiftDate(delivery,-7));add('close',end,true)
 }else if(cutover){add('sign',shiftDate(cutover,-60));add('configure',shiftDate(cutover,-30));add('ready',shiftDate(cutover,-7))}
 if(notice){add('noticeprep',shiftDate(notice,-30));add('notice',notice,true)}
 add('cutover',cutover);add('firstbill',plan.firstbill);add('resumebill',plan.resumebill);
 return rows.sort((a,b)=>a.date.localeCompare(b.date)||Number(b.hard)-Number(a.hard)||a.key.localeCompare(b.key));
}
export function normalizePlan(p){
 if(!p||typeof p!=='object'||!/^[a-zA-Z0-9_-]{1,100}$/.test(p.id||'')||typeof p.source!=='string'||p.source.length>256)return null;
 const str=k=>typeof p[k]==='string'?p[k].slice(0,500):'';
 const out={id:p.id,source:p.source,title:str('title'),owner:str('owner'),replacement:str('replacement'),termNotes:str('termNotes'),transitionNotes:str('transitionNotes'),decision:['Review','Renew','Replace'].includes(p.decision)?p.decision:'Review',lead:[90,180,365].includes(Number(p.lead))?Number(p.lead):180,
 confirmed:p.confirmed===true,noticeConfirmed:p.noticeConfirmed===true,noticeNA:p.noticeNA===true,sourceVersion:str('sourceVersion'),evidence:str('evidence'),completed:{},updated:str('updated')};
 for(const k of ['end','notice','cutover','firstbill','resumebill'])out[k]=validDate(p[k])?p[k]:'';
 for(const k of Object.keys(STEPS))if(p.completed?.[k]===true)out.completed[k]=true;
 if(!out.end||!out.sourceVersion||!out.evidence)out.confirmed=false;if(!out.notice||!out.sourceVersion||!out.evidence)out.noticeConfirmed=false;if(!out.sourceVersion||!out.evidence)out.noticeNA=false;

 return out;
}
function calendarEscape(s){return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c)}
const fold=s=>{let lines=[],line='',n=0;for(const c of s){const size=new TextEncoder().encode(c).length;if(n+size>72){lines.push(line);line=' ';n=1}line+=c;n+=size}lines.push(line);return lines.join('\r\n')};
export function calendarText(plans,today=localToday()){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Triton//Contract Readiness//EN','CALSCALE:GREGORIAN'];
 const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
 for(const p of plans){
  for(const m of milestones(p,today)){const notice=m.key.startsWith('notice');if(m.done||m.days<0||(notice?!p.noticeConfirmed:!p.confirmed))continue;
   const d=m.date.replace(/-/g,''),next=shiftDate(m.date,1).replace(/-/g,'');const title=calendarEscape(p.title+' · '+m.title);
   lines.push('BEGIN:VEVENT','UID:'+p.id+'-'+m.key+'@tritonstone.com','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+next,'SUMMARY:'+title,'DESCRIPTION:'+calendarEscape(m.description+' Review current status in Triton Contract Management.'),'CLASS:PRIVATE','TRANSP:TRANSPARENT','BEGIN:VALARM','TRIGGER:-PT15M','ACTION:DISPLAY','DESCRIPTION:'+title,'END:VALARM','END:VEVENT');
  }
 }
 return lines.map(fold).join('\r\n')+'\r\nEND:VCALENDAR\r\n';
}
export function readinessStore({drive,getReadToken,getWriteToken,signal}){
 const path=drive+'/root:/'+encodeURIComponent(FOLDER);
 const enc=encodeURIComponent;
 async function graph(url,{method='GET',token,body,headers={}}={}){
  const dest=new URL(url.startsWith('/')?ROOT+url:url);if(dest.origin!=='https://graph.microsoft.com')throw Error('Unexpected storage destination.');
  const r=await fetch(dest,{method,signal,cache:'no-store',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok){const e=Error(r.status===412||r.status===409?'A shared record changed. Refresh and review before saving again.':'SharePoint returned '+r.status+'.');e.status=r.status;throw e}return r.json()
 }
 async function folder(token,create=false){
  try{const x=await graph(path,{token});if(!x.folder)throw Error('Readiness storage is not a folder.');return x}
  catch(e){if(e.status!==404)throw e;if(!create)return null}
  try{return await graph(drive+'/root/children',{token,method:'POST',body:{name:FOLDER,folder:{},'@microsoft.graph.conflictBehavior':'fail'}})}
  catch(e){if(e.status!==409)throw e;return graph(path,{token})}
 }
 async function read(){
  const token=await getReadToken(false);const dir=await folder(token);if(!dir)return [];
  let next=drive+'/items/'+enc(dir.id)+'/children?$select=id,name,eTag,file&$top=200',items=[];
  while(next){const result=await graph(next,{token});items.push(...result.value.filter(x=>x.file&&/^plan-[a-zA-Z0-9_-]+\.json$/.test(x.name)));next=result['@odata.nextLink']}
  const plans=[];
  for(let i=0;i<items.length;i+=4)await Promise.all(items.slice(i,i+4).map(async item=>{
   const meta=await graph(drive+'/items/'+enc(item.id),{token});
   const url=meta['@microsoft.graph.downloadUrl'];if(!url||new URL(url).protocol!=='https:')throw Error('Shared record cannot be read.');
   const res=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('Shared record could not be read.');
   const p=normalizePlan(await res.json());if(!p||item.name!=='plan-'+p.id+'.json')throw Error('A readiness record is invalid. Review it in SharePoint.');
   plans.push({...p,itemId:item.id,eTag:meta.eTag})
  }));
  return plans;
 }
 async function save(plan,old){
  if(!getWriteToken)throw Error('Shared write access is unavailable.');const token=await getWriteToken();signal.throwIfAborted();
  const dir=await folder(token,true);const p=normalizePlan({...plan,updated:new Date().toISOString()});if(!p)throw Error('Invalid plan.');const name='plan-'+p.id+'.json';
  if(old&&(!old.itemId||!old.eTag))throw Error('Refresh the shared record before saving.');
  const endpoint=old?drive+'/items/'+enc(old.itemId)+'/createUploadSession':drive+'/items/'+enc(dir.id)+':/'+enc(name)+':/createUploadSession';
  const session=await graph(endpoint,{method:'POST',token,headers:old?{'If-Match':old.eTag}:{},body:{item:{'@microsoft.graph.conflictBehavior':old?'replace':'fail',name}}});
  const uploadUrl=session.uploadUrl;if(!uploadUrl||new URL(uploadUrl).protocol!=='https:')throw Error('No secure upload session.');
  const bytes=new TextEncoder().encode(JSON.stringify(p,null,2));
  const res=await auditedFileUpload('Contract Management',uploadUrl,{method:'PUT',body:bytes,headers:{'Content-Type':'application/octet-stream','Content-Range':'bytes 0-'+(bytes.length-1)+'/'+bytes.length},signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(![200,201].includes(res.status))throw Error('SharePoint did not confirm the save ('+res.status+'). Refresh before retrying.');
  const item=await res.json();if(!item.id||!item.eTag)throw Error('Save outcome is uncertain. Refresh to check the shared record.');
  return {...p,itemId:item.id,eTag:item.eTag}
 }
 return {read,save}
}
export const milestoneStyles=`
.ct-workspace .cm-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ct-workspace .cm-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr));gap:9px;margin:15px 0}
.ct-workspace .cm-metric{background:#fff;border:1px solid #d0deeb;border-radius:11px;padding:14px;min-width:0}
.ct-workspace .cm-metric strong{font-size:30px;line-height:1.1;display:block;color:#1c4f78}.ct-workspace .cm-metric small{color:#566f86}
.ct-workspace .cm-table{display:grid;gap:8px;margin:12px 0 20px}.ct-workspace .cm-event{display:grid;grid-template-columns:110px minmax(0,1fr) auto;align-items:center;gap:12px;background:white;border:1px solid #d1dfec;border-left:4px solid #3b91b9;border-radius:9px;padding:13px}
.ct-workspace .cm-event[data-state=overdue]{border-left-color:#c34c48}.ct-workspace .cm-event[data-state=due]{border-left-color:#d69830}.ct-workspace .cm-event[data-state=done]{border-left-color:#419783}
.ct-workspace .cm-event strong{display:block;color:#1c4262;overflow-wrap:anywhere}.ct-workspace .cm-event small{display:block;font-size:12px;color:#5b7287;overflow-wrap:anywhere}
.ct-workspace .cm-tag{display:inline-block;font-weight:700;font-size:12px;color:#315370}.ct-workspace .cm-tag[data-state=overdue]{color:#a23431}.ct-workspace .cm-tag[data-state=due]{color:#8c5307}.ct-workspace .cm-tag[data-state=done]{color:#276f5d}
.ct-workspace .cm-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px;margin:12px 0}.ct-workspace .cm-field{display:flex;flex-direction:column;gap:4px;min-width:0;font-size:13px;font-weight:600}
.ct-workspace .cm-field :is(input,select,textarea),.ct-workspace .cm-filter{width:100%;min-width:0;min-height:40px;border:1px solid #aac3d9;border-radius:8px;padding:8px;color:#173b55;background:white;font:14px system-ui}
.ct-workspace .cm-check{font-size:14px;display:flex;gap:8px;align-items:start;margin:8px 0;color:#25445c}.ct-workspace .cm-check input{min-height:0!important;width:18px;height:18px;flex:0 0 18px}
.ct-workspace .cm-note{border:1px solid #d9bd76;background:#fff7e3;border-radius:8px;padding:12px;color:#805513!important}.ct-workspace .cm-compact{font-size:13px}
.ct-workspace .cm-source{border-top:1px solid #d1deeb;padding:10px 0;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.ct-workspace .cm-source>div:first-child{flex:1;min-width:220px}.ct-workspace .cm-source strong{display:block;overflow-wrap:anywhere;color:#24445c}.ct-workspace .cm-source small{display:block;margin-top:3px;color:#536c84;overflow-wrap:anywhere;font-size:12px}
.ct-workspace .cm-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;margin:12px 0 14px}
.ct-workspace .cm-day{min-height:64px;padding:7px 4px;background:#fff;border:1px solid #d7e3ed;border-radius:6px;color:#1d4466;display:flex;flex-direction:column;align-items:center;gap:4px;font:600 13px system-ui;cursor:pointer}
.ct-workspace .cm-day[aria-pressed=true]{background:#e0f1ff;border-color:#4186b9;box-shadow:inset 0 0 0 1px #4186b9}.ct-workspace .cm-day[data-today=true]{border-color:#3c9c9a}.ct-workspace .cm-day small{font-size:10px;color:#477590}.ct-workspace .cm-day[disabled]{opacity:.4;cursor:default}.ct-workspace .cm-week{text-align:center;font-size:11px;font-weight:700;color:#57738a}
@media(max-width:700px){.ct-workspace .cm-event{grid-template-columns:1fr;gap:5px}.ct-workspace .cm-day{min-height:48px;padding:4px 1px}.ct-workspace .cm-day small{font-size:9px}}
`;
export function makeReadinessUI({add,button,link,dialog,docs,readCandidates,preview,docTitle,vendorLabel,signal,alive,redraw,getStore}){
 let plans=[],state='idle',error='',month=localToday().slice(0,7),selectedDay='',viewFilter='open',saveBusy=false,sourceFilter='';
 const today=localToday();
 const fmt=d=>validDate(d)?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')):'Not verified';
 const sourceFor=p=>docs().find(f=>f.id===p.source);
 const available=()=>plans.filter(p=>sourceFor(p));
 const isVerified=p=>p.confirmed&&!!p.sourceVersion&&p.sourceVersion===sourceFor(p)?.eTag;
 const sourceCurrent=p=>!!p.sourceVersion&&p.sourceVersion===sourceFor(p)?.eTag;
 const noticeVerified=p=>sourceCurrent(p)&&p.noticeConfirmed;
 const effective=p=>({...p,confirmed:isVerified(p),noticeConfirmed:noticeVerified(p)});
 async function refresh(){
  if(state==='loading')return;const store=getStore();if(!store)return;state='loading';error='';redraw();
  try{plans=await store.read();state='ready'}catch(e){state='error';error=e.message}
  if(alive())redraw();
 }
 function download(){
  const file=calendarText(available().map(effective));const url=URL.createObjectURL(new Blob([file],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='Triton-Contract-Milestones.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 function edit(f,old=null,candidate=null){
  if(saveBusy||!f)return;if(state!=='ready'){void refresh();return;}old=old||plans.find(p=>p.source===f.id)||null;dialog.replaceChildren();button(dialog,'Close',()=>dialog.close(),'ct-open');add(dialog,'h2',old?'Edit shared readiness plan':'Create shared readiness plan');add(dialog,'p',f.name||docTitle(f));
  add(dialog,'p','Save only information intended for the authorized IT SharePoint group. Review the signed source and amendments before verifying dates. No vendor notices are sent.','cm-note');
  const grid=add(dialog,'div','','cm-fields');
  const field=(name,value='',type='text')=>{const l=add(grid,'label',name,'cm-field'),x=add(l,'input');x.type=type;x.value=value;return x};
  const title=field('Plan name',old?.title||vendorLabel(f.vendor)+' · '+docTitle(f));
  const owner=field('Responsible owner',old?.owner||'');
  const replacement=field('Replacement / successor vendor (optional)',old?.replacement||'');
  const select=(name,values,val)=>{const l=add(grid,'label',name,'cm-field'),s=add(l,'select');for(const [v,t] of values){const o=add(s,'option',t);o.value=v}s.value=val;return s};
  const decision=select('Decision',[['Review','Review / undecided'],['Renew','Renew'],['Replace','Replace']],old?.decision||'Review');
  const lead=select('Planning lead time',[['90','90 days · low risk'],['180','180 days · standard'],['365','365 days · strategic']],String(old?.lead||180));
  const supplied=readCandidates().filter(c=>c.f.id===f.id&&c.days>=0),unique=cs=>[...new Set(cs.map(c=>c.iso))],isNotice=c=>/notice/i.test(c.label);
  const possibleEnds=unique(supplied.filter(c=>!isNotice(c))),possibleNotices=unique(supplied.filter(isNotice));
  const end=field('Contract expiration / renewal date',old?.end||(candidate&&!isNotice(candidate)?candidate.iso:possibleEnds.length===1?possibleEnds[0]:''),'date');
  const notice=field('Non-renewal notice deadline',old?.notice||(candidate&&isNotice(candidate)?candidate.iso:possibleNotices.length===1?possibleNotices[0]:''),'date');
  const terms=field('Term / billing details (optional)',old?.termNotes||'');
  const notes=field('Implementation / transition notes (optional)',old?.transitionNotes||'');
  const cutover=field('Implementation / cutover target',old?.cutover||'','date');
  const firstbill=field('First billing date',old?.firstbill||'','date');
  const resumebill=field('Paid billing resumes after waiver',old?.resumebill||'','date');
  const evidence=field('Verification reference (page, amendment, confirmation)',old?.evidence||'');
  function check(label,value){const l=add(dialog,'label','','cm-check'),x=add(l,'input');x.type='checkbox';x.checked=!!value;add(l,'span',label);return x}
  const confirmed=check('I verified the expiration / renewal date against the controlling agreement.',old&&isVerified(old));
  const nc=check('I verified the notice deadline against the controlling agreement.',old&&noticeVerified(old));
  const na=check('Notice requirement is confirmed not applicable.',old&&sourceCurrent(old)&&old.noticeNA);
  const dates=add(dialog,'div','','cm-table'),status=add(dialog,'p','','cm-compact');status.setAttribute('role','status');
  const complete={...old?.completed};const fields=[end,notice,cutover,firstbill,resumebill,lead,decision,confirmed,nc,na];
  function values(){return {id:old?.id||'',source:f.id,title:title.value.trim(),owner:owner.value.trim(),replacement:replacement.value.trim(),termNotes:terms.value.trim(),transitionNotes:notes.value.trim(),decision:decision.value,lead:Number(lead.value),end:end.value,notice:notice.value,cutover:cutover.value,firstbill:firstbill.value,resumebill:resumebill.value,sourceVersion:f.eTag||'',evidence:evidence.value.trim(),confirmed:confirmed.checked,noticeConfirmed:nc.checked,noticeNA:na.checked,completed:complete}}
  function timeline(){dates.replaceChildren();const p=values(),ms=milestones(p,today);add(dates,'h3','Readiness checklist');
   if(!ms.length)add(dates,'p','Enter available dates to preview a workflow. Unknown dates can be left blank.');
   for(const m of ms){const l=add(dates,'label','','cm-check'),x=add(l,'input');x.type='checkbox';x.checked=!!complete[m.key];x.disabled=false;x.onchange=()=>{complete[m.key]=x.checked};add(l,'span',fmt(m.date)+' · '+m.title+(m.hard?' (contract deadline)':''))}
  }
  for(const x of fields)x.onchange=()=>{if(x===end){confirmed.checked=false;for(const k of Object.keys(complete))delete complete[k]}if(x===notice){nc.checked=false;na.checked=false;delete complete.notice;delete complete.noticeprep}if(x===cutover){delete complete.cutover;delete complete.configure;delete complete.ready}if(x===firstbill)delete complete.firstbill;if(x===resumebill)delete complete.resumebill;timeline()};
  timeline();
  button(dialog,'Read controlling document',()=>{dialog.close();preview(f)},'ct-open');
  const save=button(dialog,'Save shared plan',async()=>{
   const p=values();if(!p.title){status.textContent='Enter a plan name.';return}if(p.confirmed&&(!p.end||!p.evidence||!f.eTag)){status.textContent='A verified source date and verification reference are required.';return}
   if(p.noticeConfirmed&&(!p.notice||!p.evidence||!f.eTag)){status.textContent='Verify the controlling agreement and enter the notice date before confirming.';return}
   if(p.noticeNA&&(!p.evidence||!f.eTag)){status.textContent='Provide the controlling agreement reference to confirm no notice requirement.';return}if(p.noticeNA&&p.notice){status.textContent='A notice date conflicts with not applicable.';return}if(p.noticeConfirmed&&p.end&&p.notice>p.end){status.textContent='Notice deadline cannot follow expiration; check the dates.';return}
   p.id=old?.id||crypto.randomUUID();const store=getStore();if(!store){status.textContent='SharePoint is not ready.';return}
   saveBusy=true;save.disabled=true;status.textContent='Saving to the shared IT library…';
   try{const saved=await store.save(p,old);plans=plans.filter(x=>x.id!==saved.id).concat(saved);state='ready';if(alive()){dialog.close();redraw();void refresh()}}
   catch(e){status.textContent=e.message+' No verified save is assumed.'}finally{saveBusy=false;save.disabled=false}
  },'ct-open ct-primary');dialog.showModal();
 }
 function summary(parent,{loading}){
  if(state==='idle'&&!loading)queueMicrotask(()=>{if(state==='idle'&&alive())void refresh()});
  if(state==='ready'){
   const ps=available(),events=ps.flatMap(p=>milestones(effective(p),today).filter(m=>!m.done&&(m.key.startsWith('notice')?noticeVerified(p):isVerified(p)))),overdue=events.filter(m=>m.days<0).length,soon=events.filter(m=>m.days>=0&&m.days<=30).length,review=ps.filter(p=>!isVerified(p)||(!noticeVerified(p)&&!(sourceCurrent(p)&&p.noticeNA))).length;
   add(parent,'p',ps.length?overdue+' overdue · '+soon+' due in 30 days · '+review+' plans need date or notice review':'No shared readiness plans yet.','cm-compact');
  }else if(state==='error')add(parent,'p','Shared readiness status unavailable. Open the calendar and refresh.','cm-note');
  else add(parent,'p','Loading shared calendar status…','cm-compact')
 }
 function render(parent,{loading,unread,limited}){
  const title=add(parent,'div','','cm-head'),copy=add(title,'div');add(copy,'h2','Contract readiness calendar');add(copy,'p','Plan renewals, implementation and notice requirements in one shared schedule.');
  const controls=add(title,'div','','ct-row');button(controls,'Refresh shared plans',()=>refresh(),'ct-open').disabled=state==='loading'||loading;
  const validPlans=available().filter(isVerified);button(controls,'Export verified milestones (.ics)',download,'ct-open').disabled=!available().some(p=>isVerified(p)||noticeVerified(p));
  if(state==='idle'&&!loading)queueMicrotask(()=>{if(state==='idle'&&alive())void refresh()});
  if(state==='loading')add(parent,'p','Loading shared readiness plans…');if(state==='error')add(parent,'p','Shared schedule unavailable: '+error+' Refresh before relying on the calendar.','cm-note');
  add(parent,'p','Portal is authoritative. Outlook import is optional; automatic Outlook synchronization and background alerts are not enabled.','cm-compact');
  const all=available();const events=all.flatMap(p=>milestones(effective(p),today).map(m=>({...m,p,verified:m.key.startsWith('notice')?noticeVerified(p):isVerified(p)}))).sort((a,b)=>a.date.localeCompare(b.date));
  const readyEvents=events.filter(m=>m.verified);const overdue=readyEvents.filter(m=>!m.done&&m.days<0),soon=readyEvents.filter(m=>!m.done&&m.days>=0&&m.days<=30);
  const pending=all.filter(p=>!isVerified(p)||(!noticeVerified(p)&&!(sourceCurrent(p)&&p.noticeNA)));
  const metrics=add(parent,'div','','cm-metrics');for(const [n,t] of [[overdue.length,'Overdue actions'],[soon.length,'Due within 30 days'],[validPlans.length,'Verified plans'],[pending.length,'Need date / notice review']]){const x=add(metrics,'div','','cm-metric');add(x,'strong',state==='error'?'—':String(n));add(x,'small',t)}
  const calendarHead=add(parent,'div','','cm-head');add(calendarHead,'h3',new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z')));
  const monthBtns=add(calendarHead,'div','','ct-row');function jump(delta){let d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);month=iso(d).slice(0,7);selectedDay='';redraw()}
  button(monthBtns,'‹ Previous',()=>jump(-1),'ct-open');button(monthBtns,'Today',()=>{month=today.slice(0,7);selectedDay='';redraw()},'ct-open');button(monthBtns,'Next ›',()=>jump(1),'ct-open');
  const cal=add(parent,'div','','cm-calendar');for(const day of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])add(cal,'span',day,'cm-week');
  const start=new Date(month+'-01T00:00:00Z'),offset=start.getUTCDay(),days=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
  for(let i=0;i<offset;i++)add(cal,'span');for(let i=1;i<=days;i++){const d=month+'-'+String(i).padStart(2,'0'),n=events.filter(e=>e.date===d&&!e.done).length,b=button(cal,'',()=>{selectedDay=selectedDay===d?'':d;redraw()},'cm-day');b.setAttribute('aria-pressed',String(selectedDay===d));b.setAttribute('data-today',String(d===today));b.setAttribute('aria-label',fmt(d)+', '+n+' open milestones');add(b,'span',String(i));if(n)add(b,'small',n+' open')}
  const eventHead=add(parent,'div','','cm-head');add(eventHead,'h3',selectedDay?fmt(selectedDay):'Action agenda');const type=add(eventHead,'select','','cm-filter');type.style.maxWidth='220px';for(const [v,t] of [['open','Open & overdue'],['month','Selected month'],['all','All milestones']]){const o=add(type,'option',t);o.value=v}type.value=viewFilter;type.onchange=()=>{viewFilter=type.value;selectedDay='';redraw()};
  const agenda=add(parent,'div','','cm-table');const relevant=events.filter(e=>selectedDay?e.date===selectedDay:viewFilter==='month'?e.date.startsWith(month):viewFilter==='all'?true:!e.done).slice(0,150);
  if(!relevant.length)add(agenda,'p','No matching milestones. Create a readiness plan from the contract list below.');
  for(const e of relevant){const row=add(agenda,'article','','cm-event'),state=e.done?'done':e.days<0?'overdue':e.days<=30?'due':'later';row.setAttribute('data-state',e.verified?state:'draft');const dt=add(row,'div');add(dt,'strong',fmt(e.date));const badge=add(dt,'span',!e.verified?'Proposed / verify':e.done?'Completed':e.days<0?'Overdue '+(-e.days)+'d':e.days===0?'Today':e.days+' days away','cm-tag');badge.setAttribute('data-state',e.verified?state:'draft');const body=add(row,'div');add(body,'strong',e.title);add(body,'small',e.p.title+(e.p.owner?' · '+e.p.owner:''));add(body,'small',e.description);button(row,'Open plan',()=>edit(sourceFor(e.p),e.p),'ct-open')}
  add(parent,'h3','Shared plans');if(!all.length)add(parent,'p',state==='ready'?'No shared plans yet.':'Shared plans load after SharePoint connects.');
  for(const p of all){const row=add(parent,'div','','cm-source'),left=add(row,'div');add(left,'strong',p.title);add(left,'p',(isVerified(p)?'Verified source date '+fmt(p.end):'Review required · expiration not verified')+' · '+(noticeVerified(p)?'Notice '+fmt(p.notice):sourceCurrent(p)&&p.noticeNA?'Notice not applicable':'Notice needs review')+(p.replacement?' · Transition to '+p.replacement:''),'cm-compact');if(p.termNotes)add(left,'small',p.termNotes,'ci-meta');if(p.transitionNotes)add(left,'p',p.transitionNotes,'cm-compact');button(row,'Open plan',()=>edit(sourceFor(p),p),'ct-open')}
  const sh=add(parent,'div','','cm-head');add(sh,'h3','Contracts needing a readiness plan');const input=add(sh,'input','','cm-filter');input.type='search';input.placeholder='Filter by vendor or document';input.value=sourceFilter;input.style.maxWidth='280px';
  const list=add(parent,'div');const candidates=readCandidates();function renderSources(){list.replaceChildren();const term=sourceFilter.toLowerCase().trim();const unplanned=docs().filter(f=>!all.some(p=>p.source===f.id)&&(!term||[f.vendor,f.name].join(' ').toLowerCase().includes(term))&&(!/archived/i.test(f.vendor+' '+(f.path||''))||!!term)&&(!/\b(?:LOA|letter of authorization)\b/i.test(f.name)||!!term||candidates.some(c=>c.f.id===f.id))&&(['Contracts & agreements','Amendments & renewals','SLAs & service schedules','Statements of work'].includes(f.kind)||candidates.some(c=>c.f.id===f.id))).sort((a,b)=>a.vendor.localeCompare(b.vendor)||a.name.localeCompare(b.name));add(list,'p',unplanned.length+' matching accessible source documents. Archived documents and letters of authorization appear when searched. '+(unread?'Scanning remaining source text; unreadable files may need manual review.':'Review the controlling agreement and amendments before creating a plan.'),'cm-compact');if(limited)add(list,'p',limited+' documents have limited or unsupported extraction; contract dates may be missing.','cm-compact');
   for(const f of unplanned.slice(0,150)){const c=candidates.filter(x=>x.f.id===f.id&&x.days>=0),row=add(list,'div','','cm-source'),body=add(row,'div');add(body,'strong',vendorLabel(f.vendor)+' · '+(f.name||docTitle(f)));if(f.path)add(body,'small',f.path);add(body,'small',c.length?'Extracted date candidate: '+fmt(c[0].iso)+' · verify source':f.state==='Reading'||f.state==='Not indexed'?'Reading source…':'No verified date');const buttons=add(row,'div','','ct-row');button(buttons,'Read source',()=>preview(f,c[0]?.hit),'ct-open');button(buttons,'Create plan',()=>edit(f,null,c[0]),'ct-open').disabled=state!=='ready'}
   if(unplanned.length>150)add(list,'p','Filter to find additional documents.','cm-compact');
  }input.oninput=()=>{sourceFilter=input.value;renderSources()};renderSources();
 }
 return {render,summary,refresh,edit,get count(){return available().length}}
}
