import {separateAlerts,readDecisions} from './alert-decisions.mjs?v=alerts261223';
import {buildPeople,matchDirectory,buildBranches,quality,forecast,dueAlerts,fields,available,openRecord,csv,clean,fold} from './model.mjs?v=alerts261223';
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
const add=(parent,tag,label='',cls='')=>{const e=document.createElement(tag);e.textContent=label;if(cls)e.className=cls;parent.append(e);return e;};
const button=(parent,label,fn,cls='')=>{const b=add(parent,'button',label,cls);b.type='button';b.onclick=fn;return b;};
const listText=(v)=>Array.isArray(v)?v.filter(Boolean).join(' · '):clean(v);
const count=(x)=>String(x);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export async function mountOperations360(view,{signal,kind,loaders,go,initialQuery='',isCurrent=()=>false,owner=false,connectDirectory,saveDigest,saveAlertDecision}){
 if(!owner||!isCurrent()||signal.aborted)return;
 const root=add(view,'section','','ops360');
 const header=add(root,'header','','o360-header'),head=add(header,'div');
 add(head,'h1',kind==='employee'?'Employee 360':kind==='branch'?'Branch 360':'IT Operations Center');
 add(head,'p',kind==='employee'?'Equipment assignments, employee transitions and security training':kind==='branch'?'Branch directory, equipment, employee assignments and recorded shipments':'Upcoming work, inventory data quality and replacement planning');
 const actions=add(header,'div','','o360-actions');const refresh=button(actions,'Refresh sources',()=>load());const connect=connectDirectory?button(actions,'Connect Microsoft directory',async()=>{connect.disabled=true;try{await connectDirectory();if(alive())await load();}catch{if(alive())add(sourceBar,'small','Microsoft directory authorization not completed. Retry or continue with existing records.');}finally{if(alive())connect.disabled=false;}}):null;if(connect)connect.hidden=true;const sourceBar=add(root,'div','','o360-sources');sourceBar.setAttribute('aria-live','polite');
 const body=add(root,'div','','o360-body');
 let sequence=0,selected=null,searchTerm=initialQuery,controller=null;
 let timer=null,decisionBusy=false;
 signal.addEventListener('abort',()=>{controller?.abort();if(timer)clearInterval(timer);root.replaceChildren()},{once:true});
 const alive=()=>!signal.aborted&&isCurrent();
 function nav(route,term='',params={}){if(alive())go(route,term,params);}
 function assetGo(a,tab){nav('Device Inventory',a.identifier||a.title,{inventory:'assets',detail:tab||'Equipment'});}
 function section(parent,title,description){const s=add(parent,'section','','o360-panel');add(s,'h2',title);if(description)add(s,'p',description,'o360-muted');return s;}
 function metric(parent,label,value,sub){const s=add(parent,'div','','o360-metric');add(s,'span',label);add(s,'strong',value);if(sub)add(s,'small',sub);}
 function facts(parent,entries){const d=add(parent,'dl','','o360-facts');for(const [k,v] of entries){const item=add(d,'div');add(item,'dt',k);add(item,'dd',listText(v)||'Not recorded');}return d;}
 function empty(parent,label){add(parent,'p',label,'o360-empty');}
 function rows(parent,items,render,{emptyText='No matching source records.',limit=15}={}){
  const list=add(parent,'div','','o360-list');let at=0;
  function more(){const end=Math.min(at+limit,items.length);for(;at<end;at++)render(list,items[at]);if(at===items.length)next.hidden=true;}
  const next=button(parent,'Show more',more,'o360-more'); if(items.length)more();else{next.hidden=true;empty(list,emptyText);}return list;
 }
 function item(parent,title,description,action,label='Open'){
  const r=add(parent,'article','','o360-item'),info=add(r,'div');add(info,'strong',title||'Not recorded');if(description)add(info,'small',description);
  if(action)button(r,label,action);return r;
 }
 function assetItem(parent,a){
  const r=item(parent,a.model||a.title||a.type,[a.tag&&'Asset '+a.tag,a.type,a.status||'Status not recorded',a.person||'Unassigned',a.location,a.phone&&'Phone '+a.phone].filter(Boolean).join(' · '),()=>assetGo(a),'Device details');
  if(a.identifier){button(r,'Audit history',()=>assetGo(a,'Audit history'));button(r,'Transfer / update',()=>assetGo(a,'Assignment'));}
  return r;
 }
 function transitionItem(parent,t){const v=fields(t);item(parent,v.Transition||'Employee transition',[v.Employee,v.Status,v['Due date']&&'Due '+v['Due date'],v.Owner&&'Owner '+v.Owner].filter(Boolean).join(' · '),()=>nav('Employee Onboarding & Offboarding',v.Employee),'Open transitions');}
 function exportReport(filename,rows){if(!alive())return;const u=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function openPerson(p,host,model){
  selected=p;host.replaceChildren();const card=section(host,p.name,p.kind+(p.review?' · Verify identity / source matches':''));
  facts(card,[['Recorded work email',p.email],['Recorded locations',p.locations],['Job title',p.title],['Source',p.kind],['Microsoft directory',p.directoryStatus||'Not checked'],['Matched account',p.directoryEmail]]);
  const stats=add(card,'div','','o360-metrics');metric(stats,'Assigned records',count(p.assets.length));metric(stats,'Recovery review',count(p.recovery.length),'Excludes recorded retirement');metric(stats,'Transition records',count(p.transitions.length));
  if(p.review)add(card,'p','Review name-only records, source conflicts or unmatched accounts before acting. A Microsoft account match does not establish current employment.','o360-warning');
  const links=add(card,'div','','o360-actions');button(links,'Open asset explorer',()=>nav('Device Inventory',p.name,{inventory:'assets'}));button(links,'Open employee setup',()=>nav('Employee Onboarding & Offboarding',p.name));
  const equipment=section(host,'Equipment assignments','Open a device to inspect its full record or audit history.');rows(equipment,p.assets,assetItem,{emptyText:model.assetsOK?'No equipment matched this profile in the available inventory.':'Inventory unavailable; assignments cannot be determined.'});
  const recovery=section(host,'Equipment recovery checklist','Review only. This checklist does not change an asset or deactivate an account.');
  if(p.recovery.length){for(const a of p.recovery){const label=add(recovery,'label','','o360-checkbox'),input=document.createElement('input');input.type='checkbox';label.append(input,document.createTextNode((a.tag||a.identifier||'Identifier missing')+' · '+(a.model||a.title)+' · '+(a.status||'Status unknown')));}button(recovery,'Download recovery list',()=>exportReport('equipment-recovery.csv',[['Employee','Asset','Device','Location','Status','Recovery review'],...p.recovery.map(a=>[p.name,a.tag||a.identifier,a.model||a.title,a.location,a.status,'Review required'])]));}else empty(recovery,'No non-retired assigned records found in the available source.');
  const trans=section(host,'Employee transitions','From your existing private transition records.');rows(trans,p.transitions,transitionItem,{emptyText:model.transitionsOK?'No matching transition records in the source.':'Transition records unavailable.'});
  const train=section(host,'Security training',model.training?.month?'Campaign snapshot · '+model.training.month:'Training export unavailable');rows(train,p.training,(parent,t)=>item(parent,t.status||'No campaign match',[t.method,t.review].filter(Boolean).join(' · '),()=>nav('KnowBe4'),'Open training'),{emptyText:'No matching campaign record. This does not establish current employment status.'});
 }
 function openBranch(b,host,model){
  selected=b;host.replaceChildren();const v=fields(b.branch),card=section(host,b.branch.branchName,b.branch.code);
  facts(card,[['Address',v.Address],['City / state',[v.City,v.State]],['Manager',v.Manager],['Branch contact',v.Contact],['Phone',v.Phone],['Email',v.Email],['Region',v.Region],['Status',v.Status]]);
  const metrics=add(card,'div','','o360-metrics');metric(metrics,'Equipment',model.assetsOK?count(b.assets.length):'—');metric(metrics,'Confirmed in inventory',model.assetsOK?count(b.assets.filter(available).length):'—','Unassigned with recorded In inventory status');metric(metrics,'Matched employees',count(b.people.length),'Exact branch matches from available sources');metric(metrics,'Open shipments',model.shipmentsOK?count(b.shipments.filter(openRecord).length):'—');
  button(card,'Open locations directory',()=>nav('Device Inventory','',{inventory:'locations'}));
  const eq=section(host,'Branch equipment','Equipment attributed by an exact branch code or name.');rows(eq,b.assets,assetItem);
  const employees=section(host,'Matched employee records','People with mixed or unmatched locations remain in the review queue.');rows(employees,b.people,(parent,p)=>item(parent,p.name,[p.title,p.kind,p.assets.length+' device records'].filter(Boolean).join(' · '),()=>nav('Employee 360',p.email||p.name),'Employee profile'));
  const ship=section(host,'Branch shipments','Matches recorded incoming destination or outgoing origin; unmatched shipment locations are not guessed.');
  rows(ship,b.shipments,(parent,s)=>{const v=fields(s);item(parent,v['Tracking / PRO']||v.Container||'Shipment',[v.Direction,v.Status,v.Carrier,v.ETA&&'ETA '+v.ETA].filter(Boolean).join(' · '),()=>nav('Shipment Tracker'),'Open shipments');});
  const life=section(host,'Replacement outlook','Five-year schedule based on explicitly recorded replacement years and costs.');if(model.assetsOK)showForecast(life,b.assets);else empty(life,'Inventory unavailable. Forecast cannot be calculated.');
 }
 function showForecast(parent,assets){
  const f=forecast(assets,Number(today().slice(0,4)));const bars=add(parent,'div','','o360-forecast');
  for(const y of f.years){const row=add(bars,'div','','o360-year');add(row,'strong',String(y.year));const bar=add(row,'div','','o360-track'),fill=add(bar,'span');fill.style.width=(100*y.count/Math.max(1,...f.years.map(x=>x.count)))+'%';add(row,'span',y.count+' devices');add(row,'small',money(y.cost)+' recorded · '+(y.count-y.priced)+' unpriced');}
  add(parent,'p',f.overdue+' past replacement year · '+f.unscheduled+' without recorded year · '+f.later+' scheduled beyond five years. Costs exclude unpriced assets.','o360-muted');
 }
 function directory(model){
  const wrap=add(body,'div','','o360-directory'),left=section(wrap,kind==='employee'?'Employee records':'Branch records',kind==='employee'?'Search source-linked employees by name or email. Microsoft directory matches confirm account identity only.':'Search the private branch directory.');
  const input=add(left,'input');input.type='search';input.placeholder=kind==='employee'?'Name or work email':'Branch name or code';input.setAttribute('aria-label',kind==='employee'?'Search employees':'Search branches');input.value=searchTerm;
  const results=add(left,'div'),detail=add(wrap,'div','','o360-detail');
  const all=kind==='employee'?model.people:model.branches.branches;
  function label(x){return kind==='employee'?x.name:x.branch.branchName;}
  function show(listing=true){results.replaceChildren();searchTerm=input.value;const q=fold(searchTerm);const filtered=all.filter(x=>fold(kind==='employee'?[x.name,x.email,...x.locations].join(' '):[x.branch.branchName,x.branch.code,fields(x.branch).City,fields(x.branch).State].join(' ')).includes(q));
   add(results,'p',filtered.length+' matching records','o360-muted');
   rows(results,filtered,(parent,x)=>{const description=kind==='employee'?[x.kind,x.directoryStatus,x.email,x.assets.length+' equipment records'].filter(Boolean).join(' · '):[x.branch.code,x.assets.length+' equipment records'].filter(Boolean).join(' · ');const r=item(parent,label(x),description,()=>{choose(x);if(matchMedia('(max-width:720px)').matches)detail.scrollIntoView({block:'start',behavior:'smooth'});},'View');if(selected===x)r.classList.add('selected');},{emptyText:'No matches. Check available sources or try a different search.'});
   if(listing&&q&&filtered.length===1)choose(filtered[0]);}
  function choose(x){if(kind==='employee')openPerson(x,detail,model);else openBranch(x,detail,model);}
  input.oninput=()=>show(false);show();if(!selected)empty(detail,'Choose a record to open its 360 view.');
 }
 function operations(model){
  const stats=add(body,'div','','o360-metrics');
  metric(stats,'Equipment records',model.assetsOK?count(model.assets.length):'—');
  metric(stats,'Data review',model.assetsOK?count(model.quality.length):'—');
  metric(stats,'Active reminders',count(model.alerts.length),'Due or overdue within 30 days');
  metric(stats,'Open transitions',model.transitionsOK?count(model.transitions.filter(openRecord).length):'—');
  const action=section(body,'Action center','Review reminders, then acknowledge an addressed item or dismiss a reminder that needs no further attention. Either choice removes that occurrence from the morning email, not from the source record.');
  const message=add(action,'p','','o360-muted');message.setAttribute('role','status');
  if(!model.decisionsOK){message.textContent='Reminder history unavailable. All reminders are visible; changes are disabled until history can be read.';message.className='o360-warning';}
  const openAlert=a=>a.route==='asset'?assetGo(a.item):nav(a.route==='transition'?'Employee Onboarding & Offboarding':a.route==='shipment'?'Shipment Tracker':'Task Tracker',a.title);
  function changeDecision(a,decision){
   if(!alive()||decisionBusy||!model.decisionsOK||!a.key||!saveAlertDecision)return;
   const dialog=add(root,'dialog','','o360-reminder-dialog'),form=add(dialog,'form');form.method='dialog';
   add(form,'h2',decision==='restored'?'Restore reminder':decision==='acknowledged'?'Acknowledge reminder':'Dismiss reminder');
   add(form,'p',a.title+' · '+a.kind+' · '+a.date);
   add(form,'p',decision==='restored'?'This reminder will return to the action center and the next digest if it is still due.':'This occurrence will no longer appear in the action center or morning digest. The underlying record and its history are unchanged.');
   const label=add(form,'label','Reason (required)');const reason=add(label,'textarea');reason.required=true;reason.maxLength=500;reason.rows=3;reason.placeholder=decision==='acknowledged'?'What was addressed?':decision==='dismissed'?'Why does this reminder no longer need attention?':'Why should this reminder return?';
   const feedback=add(form,'p','','o360-muted');feedback.setAttribute('role','status');
   const controls=add(form,'div','','o360-actions');const cancel=button(controls,'Cancel',()=>dialog.close());const submit=add(controls,'button',decision==='restored'?'Restore':decision==='acknowledged'?'Acknowledge':'Dismiss');submit.type='submit';
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   form.onsubmit=async e=>{e.preventDefault();if(!reason.value.trim()||decisionBusy)return;decisionBusy=true;submit.disabled=cancel.disabled=true;refresh.disabled=true;feedback.textContent='Saving reminder decision…';try{await saveAlertDecision({key:a.key,title:a.title,kind:a.kind,date:a.date,decision,reason:reason.value.trim(),previous:a.decision?.decision||'active'},signal);if(alive()){dialog.close();await load();}}catch(error){if(alive()){feedback.textContent=error?.message||'Unable to save the reminder. Refresh and retry.';submit.disabled=cancel.disabled=false;}}finally{decisionBusy=false;if(alive())refresh.disabled=false;}};
   dialog.showModal();reason.focus();
  }
  function reminder(parent,a){
   const detail=[a.kind,a.date,a.date<today()?'Past date':'',a.route==='asset'&&a.item?.tag?'Asset '+a.item.tag:'',a.route==='asset'&&a.item?.location?a.item.location:''].filter(Boolean).join(' · ');
   const r=item(parent,a.title,detail,()=>openAlert(a),'Review');
   if(a.decision){const info=r.querySelector('div');add(info,'small',(a.decision.decision==='acknowledged'?'Acknowledged':'Dismissed')+' · '+new Date(a.decision.at).toLocaleString()+' · '+a.decision.reason);if(saveAlertDecision&&model.decisionsOK)button(r,'Restore reminder',()=>changeDecision(a,'restored'));}
   else if(saveAlertDecision&&model.decisionsOK&&a.key){button(r,'Acknowledge',()=>changeDecision(a,'acknowledged'));button(r,'Dismiss',()=>changeDecision(a,'dismissed'));}
   else if(!a.key)add(r,'small','A unique record identifier is required to hide this reminder.');
  }
  rows(action,model.alerts,reminder,{emptyText:'No active reminders in the available records.'});
  if(model.decisionsOK){const history=add(action,'details','','o360-history');add(history,'summary','Acknowledged / dismissed ('+model.handled.length+')');add(history,'p','Restore a reminder if more follow-up is needed. A changed due date or updated task record creates a new reminder.','o360-muted');rows(history,model.handled,reminder,{emptyText:'No current reminders have been acknowledged or dismissed.'});}
  const q=section(body,'Data quality center','Review missing identifiers, status, phone numbers and unmapped branch codes. No records are changed automatically.');
  rows(q,model.quality,(parent,x)=>item(parent,x.asset.model||x.asset.title,x.issues.join(' · '),()=>assetGo(x.asset),'Review device'));
  const unmatched=section(body,'Unmatched locations','Exact matching prevents misattributing people or shipments to branches.');
  facts(unmatched,[['Unmatched equipment',model.assetsOK&&model.branchesOK?model.branches.unmapped.assets.length:'Unavailable'],['Unmatched employee profiles',model.branches.unmapped.people.length],['Unmatched shipments',model.shipmentsOK&&model.branchesOK?model.branches.unmapped.shipments.length:'Unavailable']]);
  const f=section(body,'Five-year equipment forecast','Based on explicit inventory fields only; does not infer replacement dates from warranties.');if(model.assetsOK)showForecast(f,model.assets);else empty(f,'Inventory unavailable. Forecast cannot be calculated.');
  const reports=section(body,'Executive reporting','Download an internal CSV snapshot of available source totals, planned replacements and open work. The report excludes employee names, emails and serial numbers.');button(reports,'Download executive report',()=>{
   const plan=model.assetsOK?forecast(model.assets,Number(today().slice(0,4))):{years:[]};
   exportReport('triton-it-operations-summary.csv',[['Report date',today()],['Source','Status'],...model.sources.map(s=>[s.name,s.detail||(s.ok?'Available':'Unavailable')]),['Metric','Value'],['Equipment',model.assetsOK?model.assets.length:'Unavailable'],['Data quality records',model.assetsOK?model.quality.length:'Unavailable'],['Open transitions',model.transitionsOK?model.transitions.filter(openRecord).length:'Unavailable'],['Due work from available sources',model.alerts.length],['Year','Devices','Recorded cost','Unpriced'],...plan.years.map(y=>[y.year,y.count,y.cost,y.count-y.priced])]);
  });
  if(saveDigest){
   const panel=section(body,'Weekday email digest','Monday–Friday at 8 AM Eastern, for the portal owner only. The Microsoft 365 workflow reads the current saved asset, carrier, branch, task, transition and shipment sources before generating the report. You do not need to open the portal.');
   add(panel,'p','Failed reads are flagged rather than silently sending an older portal snapshot. Training remains a historical export; directory matches are available in Employee 360.','o360-muted');
  }
  const access=section(body,'Access and security','Todd-only access is confirmed. The portal denies unapproved accounts before opening records. Microsoft source permissions still apply; role categories below are for future onboarding, not active grants.');
 facts(access,[['Administrator','Existing portal owner'],['IT operator','Future: asset operations, no administrator audit'],['HR reviewer','Future: authorized transition records only'],['Branch manager / read only','Future: authorized branch records only']]);button(access,'Open security and audit administration',()=>nav('Admin Center'));
 const links=section(body,'Related workspaces','Use existing permissions and workflows for edits.');for(const [label,route,params] of [['Employee 360','Employee 360',{}],['Branch 360','Branch 360',{}],['Asset lifecycle','Device Inventory',{inventory:'lifecycle'}],['Contract renewals','Contract Management',{}],['Asset audit log','Device Inventory',{inventory:'audit'}],['Administration','Admin Center',{}]])button(links,label,()=>nav(route,'',params));
 }
 async function load(){
  if(!alive())return;controller?.abort();controller=new AbortController();const active=AbortSignal.any([signal,controller.signal,AbortSignal.timeout(45000)]),run=++sequence;selected=null;refresh.disabled=true;body.replaceChildren();add(body,'p','Reading the existing private data sources…','o360-empty');sourceBar.textContent='Loading sources';
  const specs=[['assets','Primary asset workbook'],['branches','Branch directory'],['training','KnowBe4 snapshot'],['transitions','Transition records'],['shipments','SpeedShip records'],['tasks','Task tracker']];if(loaders.directory)specs.push(['directory','Microsoft directory']);
  if(kind==='ops'&&loaders.decisions)specs.push(['decisions','Reminder decisions']);
  const data={};const sources=await Promise.all(specs.map(async([key,name])=>{try{const v=await loaders[key](active);active.throwIfAborted();if(v==null)throw Error('Source missing');data[key]=v;return {name,ok:true,...(Array.isArray(v)&&v.length===0?{detail:key==='directory'?'No visible accounts':'No saved records'}:{})};}catch{return {name,ok:false};}}));
  if(!alive()||run!==sequence)return;refresh.disabled=false;const assets=data.assets?.items||[],branches=data.branches||[],training=data.training,transitions=data.transitions||[],shipments=data.shipments||[],tasks=data.tasks||[];
  const profiles=buildPeople(assets,training,transitions,branches),people=data.directory?matchDirectory(profiles,data.directory):profiles,branchModel=buildBranches(branches,assets,people,shipments);if(connect)connect.hidden=!!data.directory;
  const carrier=data.assets?.carrier;
  if(carrier)sources.push({name:'AT&T carrier records',ok:['Live shared workbook','Embedded carrier sheet','Saved carrier snapshot'].includes(carrier.status),detail:carrier.status+(carrier.date?' · '+carrier.date.slice(0,10):'')});
  const allAlerts=dueAlerts({assets,transitions,shipments,tasks},today());let decisionsOK=!!data.decisions,partition={active:allAlerts,handled:[]};if(decisionsOK)try{partition=separateAlerts(allAlerts,readDecisions(data.decisions));}catch{decisionsOK=false;}
  const model={assets,training,transitions,shipments,tasks,people,branches:branchModel,quality:quality(assets,branches,!!data.branches),alerts:partition.active,handled:partition.handled,decisionsOK,sources,assetsOK:!!data.assets,branchesOK:!!data.branches,transitionsOK:!!data.transitions,shipmentsOK:!!data.shipments};
  sourceBar.replaceChildren();for(const s of sources){const x=add(sourceBar,'span',s.name+' · '+(s.detail||(s.ok?'Available':'Unavailable')),s.ok?'o360-ok':'o360-bad');}
  add(sourceBar,'small','Checked '+new Date().toLocaleTimeString()+' · A saved carrier snapshot may be out of date. Microsoft directory matches verify account identity only, not employment. Training is a historical snapshot.');
  body.replaceChildren();if(kind==='ops')operations(model);else directory(model);
 }
 await load();
 if(kind==='ops'&&alive()){timer=setInterval(()=>{if(alive()&&!document.hidden&&!refresh.disabled&&!decisionBusy&&!root.querySelector('dialog[open]'))void load();},5*60000);}
}
