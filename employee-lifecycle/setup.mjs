
const tabs=['New Hires','Departures','Role Changes','Role Requirements','Transition Records'];
const clean=v=>String(v??'').trim();
const normalized=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,'');
const yes=v=>/^yes\b/i.test(clean(v));
const xml=s=>{const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.querySelector('parsererror'))throw Error('The workbook contains invalid XML.');return doc};
const children=(p,tag)=>Array.from(p.getElementsByTagNameNS('*',tag));
async function openZip(buffer){
 const view=new DataView(buffer), bytes=new Uint8Array(buffer), entries=new Map();
 if(bytes.length>20*1024*1024)throw Error('Workbook is too large (20 MB limit).');
 let end=bytes.length-22;while(end>=Math.max(0,bytes.length-65557)&&view.getUint32(end,true)!==0x06054b50)end--;
 if(end<0||view.getUint32(end,true)!==0x06054b50)throw Error('Select a valid .xlsx workbook.');
 let ptr=view.getUint32(end+16,true),count=view.getUint16(end+10,true);
 for(let i=0;i<count;i++){
  if(view.getUint32(ptr,true)!==0x02014b50)throw Error('Invalid workbook archive.');
  const method=view.getUint16(ptr+10,true),size=view.getUint32(ptr+20,true),expanded=view.getUint32(ptr+24,true),nameLen=view.getUint16(ptr+28,true),extra=view.getUint16(ptr+30,true),comment=view.getUint16(ptr+32,true),offset=view.getUint32(ptr+42,true),name=new TextDecoder().decode(bytes.slice(ptr+46,ptr+46+nameLen));
  entries.set(name,{method,size,expanded,offset});ptr+=46+nameLen+extra+comment;
 }
 return async name=>{
  const e=entries.get(name);if(!e)return '';if(e.expanded>15*1024*1024)throw Error('Workbook worksheet exceeds the size limit.');
  const p=e.offset+30+view.getUint16(e.offset+26,true)+view.getUint16(e.offset+28,true);
  let data=bytes.slice(p,p+e.size);
  if(e.method===8){const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));const reader=stream.getReader(),chunks=[];let total=0;try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>15*1024*1024)throw Error('Workbook entry exceeds the size limit.');chunks.push(value);}}finally{await reader.cancel();}data=new Uint8Array(await new Blob(chunks).arrayBuffer());}
  else if(e.method!==0)throw Error('Unsupported workbook compression.');
  return new TextDecoder().decode(data);
 };
}
export async function readSetupWorkbook(buffer){
 const entry=await openZip(buffer);
 const workbook=xml(await entry('xl/workbook.xml')),rels=xml(await entry('xl/_rels/workbook.xml.rels'));
 const targets=new Map(children(rels,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
 const ss=await entry('xl/sharedStrings.xml'),strings=ss?children(xml(ss),'si').map(si=>children(si,'t').map(t=>t.textContent).join('')):[];
 const sheetNames=new Map(children(workbook,'sheet').map(s=>[clean(s.getAttribute('name')),s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||s.getAttribute('r:id')]));
 async function sheet(name){
  const target=targets.get(sheetNames.get(name));if(!target)throw Error('Missing worksheet: '+name);
  const path=target.startsWith('/')?target.slice(1):'xl/'+target;
  const doc=xml(await entry(path)),cells=new Map();
  for(const c of children(doc,'c')){if(name==='SPS Onboarding'&&!/^[H-R][0-9]+$/.test(c.getAttribute('r')))continue;const v=children(c,'v')[0]?.textContent||'',type=c.getAttribute('t');cells.set(c.getAttribute('r'),clean(type==='s'?strings[Number(v)]:type==='inlineStr'?children(c,'t').map(t=>t.textContent).join(''):v));}
  return (col,r)=>cells.get(col+r)||'';
 }

 if(sheetNames.has('Role Matrix')){
  const [matrix,locations,groups,signatures,sps]=await Promise.all(['Role Matrix','Branch Directory','Group Rules','Signature Rules','SPS Variants'].map(sheet));
  const roles=[],branches=[],groupRules=[],signatureRules=[],variants=[];
  const appCols='FGHIJKLMNO'.split(''),equipmentCols='PQRS'.split('');
  for(let r=6;r<=500;r++){
   const name=matrix('B',r);if(!name)continue;
   roles.push({name,license:matrix('C',r),intune:matrix('D',r),spsGroups:matrix('E',r).split(';').map(clean).filter(Boolean),apps:appCols.map(c=>({name:matrix(c,5),value:matrix(c,r)})).filter(a=>a.name),equipment:equipmentCols.map(c=>({name:matrix(c,5),value:matrix(c,r)})).filter(a=>a.name)});
  }
  for(let r=6;r<=500;r++){
   if(locations('B',r))branches.push({name:locations('B',r),region:locations('C',r),code:locations('D',r)});
   if(groups('B',r))groupRules.push({role:groups('B',r),groups:[groups('C',r),groups('D',r)].filter(Boolean)});
   if(signatures('B',r))signatureRules.push({branch:signatures('B',r),type:signatures('C',r),group:signatures('D',r)});
   if(sps('B',r))variants.push({role:sps('B',r),group:sps('C',r),permissions:sps('D',r).split(',').map(clean).filter(Boolean)});
  }
  if(!roles.length||!branches.length||new Set(roles.map(r=>normalized(r.name))).size!==roles.length)throw Error('Role Matrix must contain unique roles and at least one branch.');
  return {roles,branches,groupRules,signatureRules,variants};
 }
 // Only read reference worksheets. Never read the employee forms or credential cells.
 const [access,permissions,locations,groups,signatures,sps]=await Promise.all(['User Access Data','User Access Permissions Data','Data - Branch Listing','Groups','MS Email Onboarding Data','SPS Onboarding'].map(sheet));
 const roles=[];
 for(let r=2;r<=100;r++){const name=access('D',r);if(!name)continue;
  const col='IJKLMNOPQRSTU'.split('').find(c=>normalized(permissions(c,1))===normalized(name));
  const apps=[];for(let row=2;row<=11;row++){const app=permissions('H',row);if(app)apps.push({name:app,value:col?permissions(col,row):''});}
  const spsGroups=[];for(let row=2;row<=13;row++)if(normalized(permissions('C',row))===normalized(name)&&permissions('D',row))spsGroups.push(permissions('D',row));
  roles.push({name,license:access('E',r),intune:access('F',r),apps,spsGroups});
 }
 const branches=[];for(let r=2;r<=100;r++){const name=locations('A',r);if(name)branches.push({name,region:locations('B',r),code:locations('I',r)});}
 const groupRules=[];for(let r=1;r<=30;r++){if(groups('A',r))groupRules.push({role:groups('A',r),groups:[groups('B',r),groups('C',r)].filter(Boolean)});}
 const signatureRules=[];for(let r=2;r<=100;r++)if(signatures('A',r))signatureRules.push({branch:signatures('A',r),type:signatures('B',r),group:signatures('C',r)});
 const variants=[];for(let r=3;r<=25;r++){if(!sps('H',r))continue;variants.push({role:sps('H',r),group:[sps('I',r),sps('J',r)].filter(Boolean).join(' / '),permissions:'KLMNOPQR'.split('').filter(c=>sps(c,r)).map(c=>sps(c,2))});}
 if(!roles.length||!branches.length)throw Error('No role or branch rules found. Check the template.');
 return {roles,branches,groupRules,signatureRules,variants};
}
const departureTasks=['Confirm departure date and manager authorization','Revoke active sessions and block account access','Reset credentials securely; revoke MFA methods where appropriate','Review and remove group and application access','Review mailbox retention, forwarding and shared-mailbox conversion with authorized owner','Remove licenses after retention and mailbox requirements are satisfied','Recover computer, desk phone, mobile phone and tablet; reconcile asset records','Review fuel card, expense card and driver / insurance access','Confirm manager sign-off and close transition'];
const equipment=['Computer','Desk phone','Mobile phone','Tablet'];

export function mountEmployeeTraining(host,signal,{node,loadVideo}){
 if(!loadVideo)return;
 const add=(parent,tag,text='',cls='')=>{const n=node(tag,text,cls);parent.append(n);return n;};
 const card=add(host,'section','','es-training');
 card.setAttribute('aria-label','Employee Setup training video');
 add(card,'style',`
.es-hub .es-head{display:flex;align-items:center;justify-content:space-between;gap:clamp(16px,3vw,36px);flex-wrap:wrap}
.es-hub .es-head-copy{flex:1 1 300px;min-width:0}
.es-hub .es-head .es-training{flex:0 1 510px;min-width:0;width:min(100%,510px);padding:14px 16px;border:1px solid #537296;border-radius:12px;background:#142b49;color:white}
.es-head .es-training-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}
.es-hub .es-head .es-training-copy{flex:1 1 180px;min-width:0}
.es-hub .es-head .es-training-copy h2{margin:0 0 4px;font-size:17px;line-height:1.3;color:#fff}
.es-hub .es-head .es-training-copy p{margin:0;color:#d8e7f6;font-size:12px}
.es-head .es-training-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.es-hub .es-head .es-training-actions button.primary{min-height:42px;background:#f3f8ff;color:#153c68;border-color:#c6daef;white-space:normal}
.es-head .es-training-actions button.primary:hover{background:#e0ecfa}
.es-head .es-training video{display:block;width:100%;aspect-ratio:16/9;background:#08182c;border-radius:8px;margin:12px auto 0;object-fit:contain}
.es-hub .es-head .es-training-status{font-size:12px;color:#cfdeed;margin:8px 0 0;line-height:1.4}
.es-head .es-training-status:empty{display:none}
.es-head .es-training [hidden]{display:none!important}
@media(max-width:720px){.es-hub .es-head .es-training{flex:1 1 100%;width:100%}}
@media(max-width:520px){.es-head .es-training-actions{width:100%}.es-head .es-training-actions>button{flex:1 1 130px}}
`);
 const header=add(card,'div','','es-training-head'),copy=add(header,'div','','es-training-copy');
 add(copy,'h2','Employee Setup training video');add(copy,'p','2:43 · Onboarding, departures, role changes and workbook workarounds');
 const actions=add(header,'div','','es-training-actions');
 const watch=add(actions,'button','Watch training video','primary');watch.type='button';watch.setAttribute('aria-expanded','false');
 const status=add(card,'p','','es-training-status');status.setAttribute('role','status');
 const video=add(card,'video');video.controls=true;video.playsInline=true;video.preload='none';video.hidden=true;
 video.setAttribute('aria-label','Employee Setup training walkthrough');video.setAttribute('referrerpolicy','no-referrer');
 let opened=false,loading=false,interactiveRetry=false,attempt=0;
 function close(){
  attempt++;opened=false;loading=false;watch.disabled=false;watch.textContent='Watch training video';watch.setAttribute('aria-expanded','false');
  status.textContent='';video.pause();video.removeAttribute('src');video.preload='none';video.load();video.hidden=true;
 }
 async function show(){
  if(signal.aborted||loading)return;
  if(opened){close();return;}
  const run=++attempt;loading=true;watch.disabled=true;watch.textContent='Loading video…';status.textContent='Checking access to the shared IT training video…';
  try{
   const item=await loadVideo(interactiveRetry);
   if(signal.aborted||run!==attempt)return;
   if(!item?.url){status.textContent='The training video has not been uploaded to the shared Employee Setup library yet.';interactiveRetry=false;watch.textContent='Check for training video';return;}
   video.preload='metadata';video.src=item.url;video.hidden=false;opened=true;interactiveRetry=false;watch.textContent='Hide training video';watch.setAttribute('aria-expanded','true');status.textContent='Press play to watch. Fullscreen is available in the player controls.';
  }catch(e){
   if(signal.aborted||run!==attempt)return;
   interactiveRetry=true;status.textContent='Unable to access the shared IT training video. Check your Triton SharePoint permissions or sign in again.';watch.textContent='Retry training video';
  }finally{if(!signal.aborted&&run===attempt){loading=false;watch.disabled=false;}}
 }
 watch.onclick=show;
 video.onerror=()=>{if(signal.aborted||!opened)return;close();interactiveRetry=true;status.textContent='Playback was interrupted. Reopen the training video to refresh your access.';watch.textContent='Retry training video';};
 signal.addEventListener('abort',()=>{attempt++;video.pause();video.removeAttribute('src');video.load();},{once:true});
}

export function mountEmployeeSetup(view,signal,{node,renderRecords,loadPrivateTemplates,readPrivateTemplate,loadSharedMaster,loadTrainingVideo,openAssets,initialTab='New Hires'}){
 const host=node('section','','es-hub');view.append(host);
 const add=(p,t,v='',cls='')=>{const n=node(t,v,cls);p.append(n);return n};
 const button=(p,text,fn,cls='')=>{const b=add(p,'button',text,cls);b.type='button';b.onclick=fn;return b};
 add(host,'style',`
.es-hub{--es-blue:#135ca5;color:#17334e;background:#f2f6fa;border:1px solid #b8cee3;border-radius:16px;overflow:hidden;min-width:0}
.es-hub *{box-sizing:border-box}
.es-hub .es-head{background:#1c375c;color:white;padding:clamp(18px,3vw,30px);border-bottom:4px solid #337ab9}
.es-hub .es-head h1{color:white;margin:0 0 6px;font-size:clamp(23px,4vw,33px)}
.es-hub .es-head p{margin:0;color:#d8e7f6}
.es-hub .es-tabs{display:flex;flex-wrap:wrap;gap:7px;padding:12px;background:white;border-bottom:1px solid #cfdeed}
.es-hub button,.es-hub select,.es-hub input{max-width:100%;min-height:43px;border:1px solid #b3cadd;border-radius:8px;padding:9px 12px;background:white;color:#17334e;font:inherit}
.es-hub button{cursor:pointer;font-weight:650;color:#135ca5}.es-hub button[aria-selected=true],.es-hub button.primary{background:#135ca5;color:white;border-color:#135ca5}
.es-hub button:disabled{opacity:.5;cursor:not-allowed}
.es-hub .es-panel{padding:clamp(12px,2.8vw,24px);min-width:0}
.es-hub .es-card{background:white;border:1px solid #d2e0ed;border-radius:12px;padding:16px;margin:0 0 14px;min-width:0;overflow-wrap:anywhere}
.es-hub h2{font-size:19px;margin:0 0 10px;color:#17334e}.es-hub h3{font-size:15px;color:#17334e;margin:14px 0 8px}
.es-hub p{margin:8px 0;line-height:1.5}.es-hub .es-muted{color:#546b81;font-size:13px}
.es-hub .es-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px}
.es-hub label{display:flex;flex-direction:column;gap:5px;color:#17334e;font-size:13px;font-weight:650}
.es-hub .es-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:10px 0}
.es-hub .es-line{display:flex;gap:10px;justify-content:space-between;align-items:center;border-bottom:1px solid #e5edf4;padding:8px 0;flex-wrap:wrap}
.es-hub .es-line:last-child{border:0}.es-hub .es-check{flex-direction:row;align-items:center;font-weight:500;border-bottom:1px solid #e5edf4;padding:5px 0}.es-hub .es-check input{min-height:20px;min-width:20px;margin:4px}
.es-hub .es-badge{font-size:12px;border-radius:14px;background:#ebf1f7;padding:5px 9px;color:#435a70}.es-hub .es-yes{background:#def3e5;color:#1a653e}
.es-hub .es-table{overflow-x:auto}.es-hub table{border-collapse:collapse;width:100%;min-width:420px;color:#17334e}.es-hub th,.es-hub td{padding:9px;border-bottom:1px solid #dce7f2;text-align:left;font-size:13px}.es-hub th{background:#e9f0f7;position:sticky;top:0}
.es-hub .es-notice{border-left:4px solid #d98b22;padding:10px;background:#fff8e8;border-radius:6px;color:#694b12}
@media(max-width:520px){.es-hub .es-tabs button{flex:1 1 45%;font-size:13px}.es-hub .es-card{padding:12px}.es-hub .es-panel{padding:10px}}
`);
 const head=add(host,'header','','es-head'),headCopy=add(head,'div','','es-head-copy');add(headCopy,'h1','Employee Setup');add(headCopy,'p','Manage employee access, equipment and transitions in one place.');
 mountEmployeeTraining(head,signal,{node,loadVideo:loadTrainingVideo});
 const nav=add(host,'nav','','es-tabs');nav.setAttribute('aria-label','Employee Setup sections');
 const panel=add(host,'div','','es-panel');let active=tabs.includes(initialTab)?initialTab:'New Hires',rules=null,source='',status='',privateFiles=[],privateLoaded=false,chosenRole='',formerRole='',branch='',employee='',date='',hireType='New hire',checks=new Map(),recordSignal=null;
 const tabButtons=tabs.map(t=>button(nav,t,()=>{active=t;draw();}));
 const card=()=>add(panel,'section','','es-card');
 const select=(p,label,options,value,change)=>{const l=add(p,'label',label),s=add(l,'select');for(const option of options){const v=typeof option==='string'?option:option.value,o=add(s,'option',typeof option==='string'?option:option.label);o.value=v;}s.value=value;s.onchange=()=>change(s.value);return s};
 const field=(p,label,value,type,change)=>{const l=add(p,'label',label),i=add(l,'input');i.type=type;i.value=value;i.oninput=()=>change(i.value);return i};
 const badge=(p,v)=>add(p,'span',v,'es-badge'+(yes(v)?' es-yes':''));
 const item=(p,k,v)=>{const line=add(p,'div','','es-line');add(line,'strong',k);badge(line,v||'Not specified');};
 const role=()=>rules?.roles.find(r=>r.name===chosenRole);
 async function ingest(buffer,name){
  try{rules=await readSetupWorkbook(buffer);if(signal.aborted)return;source=name;status=rules.roles.length+' roles · '+rules.branches.length+' branches loaded. Rules are in memory for this session only.';chosenRole=rules.roles.some(r=>r.name===chosenRole)?chosenRole:'';formerRole='';branch='';checks.clear();}
  catch(e){status='Unable to load these results. Please try again.';}
  if(!signal.aborted)draw();
 }
 async function connectShared(interactive=false){if(!loadSharedMaster)return;status='Loading shared IT role requirements…';draw();try{const data=await loadSharedMaster(interactive);if(signal.aborted)return;await ingest(data.buffer,data.name+' (IT SharePoint)');}catch(e){status='Unable to load role requirements. Please try again.';if(!signal.aborted)draw();}}
 function templateControls(p){
  add(p,'h2','Role requirements');
  add(p,'p',source?'Role requirements loaded':'Import the approved onboarding workbook to populate the role, application, license and location rules.','es-muted');
  const actions=add(p,'div','','es-actions');
  if(loadSharedMaster)button(actions,'Refresh shared master',()=>connectShared(true),'primary');
  const label=add(actions,'label','Select workbook');const input=add(label,'input');input.type='file';input.accept='.xlsx';input.onchange=async()=>{const f=input.files?.[0];if(f)await ingest(await f.arrayBuffer(),f.name);};
  button(actions,privateLoaded?'Refresh private workbooks':'Find private workbooks',async()=>{status='Looking for workbooks in the signed-in OneDrive folder…';draw();try{privateFiles=await loadPrivateTemplates();privateLoaded=true;status=privateFiles.length?'Choose a private workbook below.':'No .xlsx files found in the existing employee transition folder.';}catch(e){status='Unable to load these results. Please try again.';}if(!signal.aborted)draw();});
  if(privateFiles.length){const s=select(p,'Private workbook',[{value:'',label:'Choose workbook'},...privateFiles.map(f=>({value:f.id,label:f.name}))],'',async id=>{if(!id)return;const file=privateFiles.find(f=>f.id===id);try{await ingest(await readPrivateTemplate(file),file.name);}catch(e){status='Unable to load these results. Please try again.';draw();}});s.required=false;}
  if(status){const msg=add(p,'p',status,'es-muted');msg.setAttribute('role','status');}
  add(p,'p','Only reference worksheets are imported. Employee forms, passwords and credentials are excluded. Nothing is uploaded by the workbook selector.','es-muted');
 }
 function checklist(p,title,tasks){
  add(p,'h2',title);const count=add(p,'p','','es-muted');const update=()=>count.textContent=tasks.filter(t=>checks.get(active+'|'+t)).length+' of '+tasks.length+' checked in this draft.';update();
  for(const t of tasks){const l=add(p,'label','','es-check'),i=add(l,'input');i.type='checkbox';i.checked=checks.get(active+'|'+t)||false;i.onchange=()=>{checks.set(active+'|'+t,i.checked);update();};add(l,'span',t);}
 }
 function roleDetails(p,r){
  if(!r){add(p,'p','Choose a role to see its requirements.','es-muted');return;}
  const columns=add(p,'div','','es-grid');const c=add(columns,'div');add(c,'h3','Microsoft 365');item(c,'License',r.license);item(c,'Intune',r.intune);
  add(c,'h3','SPS / Stone Profits');item(c,'Default group(s)',r.spsGroups.join(', '));const a=add(columns,'div');add(a,'h3','Application access');for(const app of r.apps)item(a,app.name,app.value||'Not specified');add(a,'h3','Equipment');for(const eq of r.equipment||equipment.map(name=>({name,value:'Review'})))item(a,eq.name,eq.value||'Review');
  const b=rules.branches.find(x=>x.name===branch);const sig=rules.signatureRules.find(x=>normalized(x.branch)===normalized(branch));const grp=rules.groupRules.find(x=>normalized(x.role)===normalized(r.name));add(c,'h3','Location and groups');item(c,'Region',b?.region);item(c,'Branch code',b?.code);item(c,'Role groups',grp?.groups.join(', '));item(c,'Signature group (confirm eligibility)',sig?.group);
  add(p,'p','Blank source cells are not approval to grant or deny access. Verify with the manager; group variants and exceptions require approval.','es-muted');
 }
 function roleSelectors(p,compare=false){
  const grid=add(p,'div','','es-grid');
  const options=[{value:'',label:'Select role'},...(rules?.roles||[]).map(x=>x.name)];
  if(compare)select(grid,'Current role',options,formerRole,v=>{formerRole=v;checks.clear();draw();});
  select(grid,compare?'New role':'Role',options,chosenRole,v=>{chosenRole=v;checks.clear();draw();});
  select(grid,'Branch',[{value:'',label:'Select branch'},...(rules?.branches||[]).map(x=>x.name)],branch,v=>{branch=v;checks.clear();draw();});
 }
 function draftActions(p,tasks){
  const a=add(p,'div','','es-actions'),message=add(p,'p','','es-muted');message.setAttribute('role','status');
  button(a,'Copy draft checklist',async()=>{try{await navigator.clipboard.writeText([active,employee?'Employee: '+employee:'Employee: (not entered)',date?'Effective: '+date:'Effective date: (not entered)',chosenRole?'Role: '+chosenRole:'',formerRole?'Previous role: '+formerRole:'',branch?'Branch: '+branch:'',...tasks.map(t=>(checks.get(active+'|'+t)?'[x] ':'[ ] ')+t)].filter(Boolean).join('\n'));message.textContent='Draft copied.';}catch{message.textContent='Clipboard unavailable; copy the checklist from the page.';}},'primary');
  button(a,'Open transition records',()=>{active='Transition Records';draw();});button(a,'Open Asset Management',openAssets);
 }
 function draw(){
  if(signal.aborted)return;recordSignal?.abort();recordSignal=null;tabButtons.forEach((b,i)=>b.setAttribute('aria-selected',String(tabs[i]===active)));panel.replaceChildren();
  if(active==='Transition Records'){recordSignal=new AbortController();signal.addEventListener('abort',()=>recordSignal?.abort(),{once:true});renderRecords(panel,recordSignal.signal);return;}
  if(active==='Role Requirements'){
   templateControls(card());const p=card();add(p,'h2','Role requirements');roleSelectors(p);roleDetails(p,role());
   if(rules){const q=card();add(q,'h2','Role access matrix');const wrap=add(q,'div','','es-table'),table=add(wrap,'table'),header=add(table,'tr');for(const h of ['Role','License','Intune',...rules.roles[0].apps.map(a=>a.name)])add(header,'th',h);for(const r of rules.roles){const tr=add(table,'tr');for(const v of [r.name,r.license,r.intune,...r.apps.map(a=>a.value)])add(tr,'td',v||'—');}
    const variant=card();add(variant,'h2','SPS permission variants');const vw=add(variant,'div','','es-table'),vt=add(vw,'table'),hr=add(vt,'tr');for(const k of ['Role','Group','Additional permissions'])add(hr,'th',k);for(const x of rules.variants){const tr=add(vt,'tr');[x.role,x.group,x.permissions.join(', ')].forEach(v=>add(tr,'td',v||'—'));}}
   return;
  }
  const p=card();add(p,'h2',active==='New Hires'?'New hire setup':active==='Departures'?'Employee departure':'Role change');add(p,'p','Draft for review — does not modify Microsoft, SPS, asset records or other systems.','es-notice');
  const fields=add(p,'div','','es-grid');field(fields,'Employee name',employee,'text',v=>employee=v);field(fields,'Effective date',date,'date',v=>date=v);
  if(active==='New Hires')select(fields,'Hire type',['New hire','Backfill'],hireType,v=>{hireType=v;draw();});
  if(active!=='Departures'){roleSelectors(p,active==='Role Changes');if(!rules)templateControls(card());}
  let tasks=[];
  if(active==='Departures')tasks=departureTasks;
  else{
   const r=role();if(r){roleDetails(card(),r);}
   if(active==='Role Changes'){
    const old=rules?.roles.find(x=>x.name===formerRole);const compare=card();add(compare,'h2','Access changes');
    if(old&&r){item(compare,'Microsoft license',old.license+' → '+r.license);item(compare,'Intune',old.intune+' → '+r.intune);for(const a of r.apps){const before=old.apps.find(x=>x.name===a.name)?.value||'';if(before!==a.value)item(compare,a.name,(before||'Not specified')+' → '+(a.value||'Not specified'));}
    tasks=['Confirm manager approval and effective date','Review license, group and application access changes','Remove obsolete access only after authorization','Confirm equipment and inventory changes','Validate access and close transition'];}
    else{add(compare,'p','Select current and new roles for comparison.','es-muted');tasks=['Confirm manager approval','Review old and new access requirements','Reconcile equipment and close transition'];}
   }else{
    tasks=['Confirm hiring manager, branch, start date and employee identity',...(hireType==='Backfill'?['Confirm any reassigned equipment with the hiring manager']:[]),'Create Microsoft account; use approved secure credential delivery','Configure MFA and validate email access',...(r?['Confirm Microsoft license: '+(r.license||'review'),'Confirm Intune requirement: '+(r.intune||'review'),...r.apps.filter(a=>yes(a.value)).map(a=>'Provision approved '+a.name+' access ('+a.value+')')]:['Review role-based Microsoft and application requirements']),'Review SPS permissions and group assignments',...(r?.equipment||equipment.map(name=>({name,value:'Review'}))).map(x=>(x.value==='Required'?'Confirm required ':x.value==='Not required'?'Confirm no ': 'Review ')+x.name+' assignment'),'Confirm signature and KnowBe4 eligibility','Send welcome instructions without plaintext passwords','Confirm manager sign-off and close transition'];
   }
  }
  const check=card();checklist(check,'Setup checklist',tasks);draftActions(check,tasks);
 }
 signal.addEventListener('abort',()=>{rules=null;privateFiles=[];checks.clear();recordSignal?.abort();},{once:true});draw();if(loadSharedMaster)void connectShared(false);
}
