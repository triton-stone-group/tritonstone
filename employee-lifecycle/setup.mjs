import {equipmentNames,requirementsFor,equipmentReadiness,equipmentSummary} from './equipment-readiness.mjs?v=readiness1';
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
export function newEmployeeDraft(){return {employee:'',date:'',hireType:'New hire',chosenRole:'',formerRole:'',branch:'',jobTitle:'',equipmentOverrides:{},equipmentConfirmed:{},savedHire:false,checks:new Map()};}
export function updateDraft(draft,key,value){if(draft[key]!==value){draft[key]=value;draft.checks.clear();if(['employee','chosenRole','branch'].includes(key))draft.equipmentConfirmed={};return true;}return false;}
const transitionTitle=mode=>({ 'New Hires':'New hire','Departures':'Departure','Role Changes':'Role change'}[mode]||mode);
function matchingGroups(rules,role){return [...new Set((rules?.groupRules||[]).filter(x=>normalized(x.role)===normalized(role)).flatMap(x=>x.groups).filter(Boolean))];}
function matchingSignatures(rules,branch){return (rules?.signatureRules||[]).filter(x=>normalized(x.branch)===normalized(branch)).map(x=>[x.type,x.group].filter(Boolean).join(': ')).filter(Boolean);}
function matchingVariants(rules,role){return (rules?.variants||[]).filter(x=>normalized(x.role)===normalized(role));}
function roleEntries(rules,r,branch){
 if(!r)return [];
 const loc=rules?.branches.find(x=>x.name===branch),review='Not specified — review';
 return [['Microsoft license',r.license||review],['Intune',r.intune||review],['SPS default groups',r.spsGroups.join(', ')||review],['Role groups',matchingGroups(rules,r.name).join(', ')||review],
 ...r.apps.map(a=>['Application: '+a.name,a.value||review]),...(r.equipment||equipment.map(name=>({name,value:'Review'}))).map(a=>['Equipment: '+a.name,a.value||review]),
 ['SPS variants (confirm eligibility)',matchingVariants(rules,r.name).map(x=>x.group+' — '+x.permissions.join(', ')).join('; ')||review],
 ['Region',loc?.region||review],['Branch code',loc?.code||review],['Signature groups (confirm eligibility)',matchingSignatures(rules,branch).join('; ')||review]];
}
export function draftMissing(mode,draft,rules){
 const missing=[];
 if(!clean(draft.employee))missing.push('employee name');
 if(!draft.date||!/^\d{4}-\d{2}-\d{2}$/.test(draft.date))missing.push('effective date');
 if(mode!=='Departures'){
  if(!rules?.roles.some(r=>r.name===draft.chosenRole))missing.push(mode==='Role Changes'?'new role':'role');
  if(!rules?.branches.some(b=>b.name===draft.branch))missing.push('branch');
  if(mode==='Role Changes'&&!rules?.roles.some(r=>r.name===draft.formerRole))missing.push('current role');
  else if(mode==='Role Changes'&&draft.formerRole===draft.chosenRole&&draft.chosenRole)missing.push('a different new role');
 }
 return missing;
}
export function roleDiffs(rules,oldRole,newRole,branch){
 const before=new Map(roleEntries(rules,oldRole,branch)),after=new Map(roleEntries(rules,newRole,branch));
 return [...new Set([...before.keys(),...after.keys()])].map(k=>[k,before.get(k)||'Not specified — review',after.get(k)||'Not specified — review']).filter(([,a,b])=>a!==b);
}
export function formatEmployeeDraft(mode,draft,rules,source,tasks){
 const missing=draftMissing(mode,draft,rules);
 const lines=['TRITON · '+transitionTitle(mode)+' — DRAFT FOR REVIEW ONLY','This checklist does not change accounts, permissions, assets or other systems.','Employee: '+(clean(draft.employee)||'(not entered)'),'Effective date: '+(draft.date||'(not entered)')];
 if(mode==='New Hires')lines.push('Hire type: '+draft.hireType,'Job title: '+(clean(draft.jobTitle)||'(not entered)'),...requirementsFor(rules?.roles.find(x=>x.name===draft.chosenRole),draft.equipmentOverrides).map(r=>'Hire equipment: '+r.name+' = '+r.required+(draft.equipmentConfirmed?.[r.name]?' (confirmed ready)':'')));
 if(mode!=='Departures'){
  if(mode==='Role Changes')lines.push('Current role: '+(draft.formerRole||'(not selected)'));
  lines.push((mode==='Role Changes'?'New role: ':'Role: ')+(draft.chosenRole||'(not selected)'),'Branch: '+(draft.branch||'(not selected)'),'Requirements source: '+(source||'Not loaded'));
 }
 if(missing.length)lines.push('INCOMPLETE DRAFT — review: '+missing.join(', '));
 const role=rules?.roles.find(x=>x.name===draft.chosenRole),old=rules?.roles.find(x=>x.name===draft.formerRole);
 if(mode==='Role Changes'&&role&&old){lines.push('','Access and equipment changes (confirm authorization)',...roleDiffs(rules,old,role,draft.branch).map(([k,a,b])=>k+': '+a+' → '+b));}
 if(mode!=='Departures'&&role)lines.push('','Role and location requirements (review before provisioning)',...roleEntries(rules,role,draft.branch).map(([k,v])=>k+': '+v));
 lines.push('','Setup checklist',...tasks.map(t=>(draft.checks.get(t)?'[x] ':'[ ] ')+t),'','Keep this draft private. Never include plaintext credentials.');
 return lines.join('\n');
}

export function mountEmployeeTraining(host,signal,{node,loadVideo}){
 if(!loadVideo)return;
 const add=(p,t,v='',cls='')=>{const n=node(t,v,cls);p.append(n);return n;};
 const card=add(host,'section','','es-training');card.setAttribute('aria-label','Employee Setup training video');
 add(card,'style',`
.es-hub .es-head{display:flex;align-items:center;justify-content:space-between;gap:clamp(16px,3vw,36px);flex-wrap:wrap}
.es-hub .es-head-copy{flex:1 1 280px;min-width:0}
.es-hub .es-head .es-training{flex:0 1 380px;min-width:0;width:min(100%,380px)}
.es-training-media{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border:1px solid #80bdda;border-radius:14px;background:#08172a;box-shadow:0 9px 20px #07162c66}
.es-hub .es-training .es-training-cover{position:relative;display:flex;align-items:center;justify-content:space-between;gap:13px;width:100%;height:100%;padding:clamp(16px,5%,26px);border:none;border-radius:0;background:radial-gradient(ellipse at 96% 10%,#237cbb45 0%,transparent 46%),linear-gradient(135deg,#102642,#0b203a 65%,#183c6b);color:white;text-align:left;isolation:isolate;overflow:hidden}
.es-training-cover::before{content:'';position:absolute;inset:0;z-index:-1;background:repeating-linear-gradient(130deg,transparent 0 34px,#65d9ff12 35px,transparent 36px 58px)}
.es-training-cover::after{content:'';position:absolute;width:84%;aspect-ratio:1;right:-37%;top:-40%;border:1px solid #8ee1ff55;border-radius:50%;box-shadow:0 0 0 17px #5abfff16,0 0 0 43px #6acfff0c,0 0 70px #4d98d83d;z-index:-1}
.es-training-cover-text{display:flex;flex-direction:column;min-width:0;line-height:1.06;font-size:clamp(23px,2.2vw,32px);letter-spacing:-.04em;font-weight:800}
.es-training-cover-text span:last-child{color:#80e3ff}.es-training-cover-text small{font-size:12px;letter-spacing:0;color:#d1e7fa;font-weight:600;margin-top:10px}
.es-training-cover-play{flex:none;display:grid;place-items:center;width:clamp(48px,5vw,65px);aspect-ratio:1;border:1px solid #b6eeff;border-radius:50%;background:linear-gradient(135deg,#81ddff,#439cdf);box-shadow:0 0 0 6px #62d2ff27,0 8px 22px #05183180}
.es-training-cover-play::after{content:'';border-top:11px solid transparent;border-bottom:11px solid transparent;border-left:17px solid #103352;margin-left:4px}
.es-training-cover:hover .es-training-cover-play{transform:scale(1.05)}.es-training-cover:focus-visible{outline:3px solid #7edaff;outline-offset:-4px}
.es-training [hidden]{display:none!important}
.es-hub .es-training .es-training-dialog{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000;color:white;overflow:hidden}
.es-training-dialog::backdrop{background:#000}.es-training-dialog:not([open]){display:none!important}.es-training-dialog[open]{display:grid;place-items:center}
.es-training-dialog video{display:block;width:100%;height:100%;object-fit:contain;background:#000}
.es-hub .es-training .es-training-close{position:absolute;z-index:2;top:18px;right:18px;width:46px;height:46px;min-height:0;padding:0;border-radius:50%;background:#142e48ed;color:white;border:1px solid #9bc4ec;font-size:24px}
.es-hub .es-training .es-training-status{position:absolute;max-width:min(85%,600px);color:#fff;text-align:center;background:#142e48ed;border-radius:10px;padding:12px;z-index:1}
.es-hub .es-training .es-training-status:empty{display:none}
@media(max-width:720px){.es-hub .es-head .es-training{flex:1 1 100%;width:100%;max-width:380px;margin:auto}}
@media(prefers-reduced-motion:reduce){.es-training-cover-play{transform:none!important}}
`);
 const media=add(card,'div','','es-training-media'),cover=add(media,'button','','es-training-cover');cover.type='button';
 cover.setAttribute('aria-label','Play Employee Setup training video');cover.title='Play Employee Setup training video';
 const title=add(cover,'span','','es-training-cover-text');add(title,'span','Employee');add(title,'span','Setup');add(title,'small','Training video · 2:43');add(cover,'span','','es-training-cover-play').setAttribute('aria-hidden','true');
 const cinema=add(card,'dialog','','es-training-dialog');cinema.setAttribute('aria-label','Employee Setup training video');
 const close=add(cinema,'button','×','es-training-close');close.type='button';close.setAttribute('aria-label','Close training video');
 const status=add(cinema,'p','','es-training-status');status.setAttribute('role','status');
 const video=add(cinema,'video');video.controls=true;video.playsInline=true;video.preload='none';video.hidden=true;
 video.setAttribute('aria-label','Employee Setup training walkthrough');video.setAttribute('referrerpolicy','no-referrer');
 let attempt=0,loading=false,interactiveRetry=false;
 function reset(){
  attempt++;loading=false;cover.disabled=false;video.pause();video.removeAttribute('src');video.preload='none';video.load();video.hidden=true;status.textContent='';
  if(cinema.open)cinema.close();
  if(!signal.aborted)cover.focus({preventScroll:true});
 }
 async function play(){
  if(signal.aborted||loading)return;
  const run=++attempt;loading=true;cover.disabled=true;
  if(!cinema.open)cinema.showModal();
  status.textContent='Loading the private training video…';
  try{
   const item=await loadVideo(interactiveRetry);
   if(signal.aborted||run!==attempt||!cinema.open)return;
   if(!item?.url){status.textContent='The training video is not in the shared Employee Setup library. Close and try again after it is uploaded.';interactiveRetry=false;return;}
   video.preload='metadata';video.src=item.url;video.hidden=false;status.textContent='';interactiveRetry=false;
   try{await video.play();}catch{if(run===attempt&&!signal.aborted&&!video.error)status.textContent='Press Play in the video controls to start.';}
  }catch(e){if(!signal.aborted&&run===attempt){interactiveRetry=true;status.textContent='Unable to access the private training video. Close and try again to sign in.';}}
  finally{if(!signal.aborted&&run===attempt){loading=false;cover.disabled=false;}}
 }
 cover.onclick=play;close.onclick=reset;
 cinema.addEventListener('close',()=>{if(video.hasAttribute('src')||loading)reset();});
 video.addEventListener('playing',()=>status.textContent='');
 video.addEventListener('ended',reset);
 video.addEventListener('error',()=>{if(!video.hasAttribute('src')||signal.aborted)return;interactiveRetry=true;video.hidden=true;status.textContent='Playback unavailable. Close and reopen the video to refresh access.';});
 signal.addEventListener('abort',reset,{once:true});
}

export function mountEmployeeSetup(view,signal,{node,renderRecords,loadPrivateTemplates,readPrivateTemplate,loadSharedMaster,loadTrainingVideo,openAssets,loadEquipment,loadHireRecords,canCreateRecord=true,initialTab='New Hires',allowedTabs=tabs}){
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
.es-hub .es-export-preview{display:block;width:100%;min-height:150px;margin-top:10px;padding:10px;border:1px solid #b3cadd;border-radius:8px;color:#17334e;background:white;font:inherit;resize:vertical}
.es-hub .es-equipment-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:10px}.es-hub .es-equipment-tile{padding:12px;border:1px solid #cddceb;border-radius:10px;background:#f8fbff;min-width:0}.es-hub .es-equipment-tile h3{margin:0 0 8px}.es-hub .es-equipment-tile ul{padding-left:20px;margin:6px 0}.es-hub .es-equipment-tile .es-badge{display:inline-block;margin:6px 0}.es-hub .es-equipment-tile .es-warn{background:#fff0d4;color:#714600}.es-hub .es-equipment-tile .es-danger{background:#fde4e4;color:#9a2929}.es-hub .es-equipment-tile details{margin:8px 0}.es-hub .es-equipment-tile summary{cursor:pointer;color:#135ca5;font-weight:650}.es-hub .es-equipment-tile label{margin:4px 0}.es-hub .es-notice{border-left:4px solid #d98b22;padding:10px;background:#fff8e8;border-radius:6px;color:#694b12}
@media(max-width:520px){.es-hub .es-tabs button{flex:1 1 45%;font-size:13px}.es-hub .es-card{padding:12px}.es-hub .es-panel{padding:10px}}
`);
 const head=add(host,'header','','es-head'),headCopy=add(head,'div','','es-head-copy');add(headCopy,'h1','Employee Setup');add(headCopy,'p','Manage employee access, equipment and transitions in one place.');
 if(allowedTabs.some(t=>t!=='Transition Records'))mountEmployeeTraining(head,signal,{node,loadVideo:loadTrainingVideo});
 const nav=add(host,'nav','','es-tabs');nav.setAttribute('aria-label','Employee Setup sections');
 const panel=add(host,'div','','es-panel');let active=allowedTabs.includes(initialTab)?initialTab:allowedTabs[0],rules=null,source='',status='',privateFiles=[],privateLoaded=false,recordSignal=null,requestId=0,recordDraft=null,equipmentFleet=null,equipmentBusy=false,equipmentMessage='',hireRecords=null,hireMessage='';
 let renderEquipment=()=>{};
 const drafts=new Map(tabs.map(t=>[t,newEmployeeDraft()]));let draft=drafts.get(active),refreshChecks=()=>{};
 function switchTab(t,initialRecord=null){if(!allowedTabs.includes(t))return;active=t;draft=drafts.get(t);recordDraft=initialRecord;draw();}
 const tabButtons=allowedTabs.map(t=>button(nav,t,()=>switchTab(t)));
 const change=(key,v,redraw=true)=>{if(updateDraft(draft,key,v)){if(redraw)draw();else {refreshChecks();renderEquipment();}}};
 const card=()=>add(panel,'section','','es-card');
 const select=(p,label,options,value,change)=>{const l=add(p,'label',label),s=add(l,'select');for(const option of options){const v=typeof option==='string'?option:option.value,o=add(s,'option',typeof option==='string'?option:option.label);o.value=v;}s.value=value;s.onchange=()=>change(s.value);return s};
 const field=(p,label,value,type,change)=>{const l=add(p,'label',label),i=add(l,'input');i.type=type;i.value=value;i.oninput=()=>change(i.value);return i};
 const badge=(p,v)=>add(p,'span',v,'es-badge'+(yes(v)?' es-yes':''));
 const item=(p,k,v)=>{const line=add(p,'div','','es-line');add(line,'strong',k);badge(line,v||'Not specified');};
 const role=()=>rules?.roles.find(r=>r.name===draft.chosenRole);
 async function ingest(buffer,name,id=++requestId){
  try{
   const next=await readSetupWorkbook(buffer);if(signal.aborted||id!==requestId)return;
   const changed=JSON.stringify(rules)!==JSON.stringify(next);rules=next;source=name;status=rules.roles.length+' roles · '+rules.branches.length+' branches loaded. Rules are in memory for this session only.';
   for(const [tab,d] of drafts){if(tab==='Departures')continue;
    if(!rules.roles.some(r=>r.name===d.chosenRole))d.chosenRole='';
    if(!rules.roles.some(r=>r.name===d.formerRole))d.formerRole='';
    if(!rules.branches.some(b=>b.name===d.branch))d.branch='';
    if(changed){d.checks.clear();d.equipmentConfirmed={};}
   }
  }catch(e){if(id!==requestId||signal.aborted)return;status='Unable to load these results. '+(rules?'The previous validated workbook remains loaded.':'Check the workbook and try again.');}
  if(!signal.aborted&&id===requestId&&active!=='Transition Records')draw();
 }
 async function connectShared(interactive=false){
  if(!loadSharedMaster)return;const id=++requestId;status='Loading shared IT role requirements…';draw();
  try{const data=await loadSharedMaster(interactive);if(signal.aborted||id!==requestId)return;await ingest(data.buffer,data.name+' (IT SharePoint)',id);}
  catch(e){if(signal.aborted||id!==requestId)return;status='Unable to load role requirements. '+(rules?'The previous validated workbook remains loaded.':'Select Refresh shared master or import an approved workbook.');if(active!=='Transition Records')draw();}
 }
 function templateControls(p){
  add(p,'h2','Role requirements');
  add(p,'p',source?'Role requirements loaded':'Import the approved onboarding workbook to populate the role, application, license and location rules.','es-muted');
  const actions=add(p,'div','','es-actions');
  if(loadSharedMaster)button(actions,'Refresh shared master',()=>connectShared(true),'primary');
  const label=add(actions,'label','Select workbook');const input=add(label,'input');input.type='file';input.accept='.xlsx';input.onchange=async()=>{const f=input.files?.[0];if(!f)return;const id=++requestId;try{await ingest(await f.arrayBuffer(),f.name,id);}catch{if(!signal.aborted&&id===requestId){status='Unable to read this workbook.';draw();}}};
  if(loadPrivateTemplates&&readPrivateTemplate)button(actions,privateLoaded?'Refresh private workbooks':'Find private workbooks',async()=>{status='Looking for workbooks in the signed-in OneDrive folder…';draw();try{privateFiles=await loadPrivateTemplates();privateLoaded=true;status=privateFiles.length?'Choose a private workbook below.':'No .xlsx files found in the existing employee transition folder.';}catch(e){status='Unable to load these results. Please try again.';}if(!signal.aborted&&active!=='Transition Records')draw();});
  if(privateFiles.length){const s=select(p,'Private workbook',[{value:'',label:'Choose workbook'},...privateFiles.map(f=>({value:f.id,label:f.name}))],'',async fileId=>{if(!fileId)return;const file=privateFiles.find(f=>f.id===fileId);if(!file)return;const id=++requestId;try{await ingest(await readPrivateTemplate(file),file.name,id);}catch(e){if(!signal.aborted&&id===requestId){status='Unable to load these results. Please try again.';draw();}}});s.required=false;}
  if(status){const msg=add(p,'p',status,'es-muted');msg.setAttribute('role','status');}
  add(p,'p','Only reference worksheets are imported. Employee forms, passwords and credentials are excluded. Nothing is uploaded by the workbook selector.','es-muted');
 }
 function checklist(p,title,tasks){
  add(p,'h2',title);const count=add(p,'p','','es-muted'),fields=[];const current=draft;
  const update=()=>{count.textContent=tasks.filter(t=>current.checks.get(t)).length+' of '+tasks.length+' checked in this draft.';};
  for(const t of tasks){const l=add(p,'label','','es-check'),i=add(l,'input');i.type='checkbox';i.checked=current.checks.get(t)||false;fields.push([t,i]);i.onchange=()=>{current.checks.set(t,i.checked);update();};add(l,'span',t);}
  refreshChecks=()=>{for(const [t,i] of fields)i.checked=current.checks.get(t)||false;update();};update();
 }
 function roleDetails(p,r){
  if(!r){add(p,'p','Choose a role to see its requirements.','es-muted');return;}
  const columns=add(p,'div','','es-grid');const c=add(columns,'div');add(c,'h3','Microsoft 365');item(c,'License',r.license);item(c,'Intune',r.intune);
  add(c,'h3','SPS / Stone Profits');item(c,'Default group(s)',r.spsGroups.join(', '));const a=add(columns,'div');add(a,'h3','Application access');for(const app of r.apps)item(a,app.name,app.value||'Not specified');add(a,'h3','Equipment');for(const eq of r.equipment||equipment.map(name=>({name,value:'Review'})))item(a,eq.name,eq.value||'Review');
  const b=rules.branches.find(x=>x.name===draft.branch);add(c,'h3','Location and groups');item(c,'Region',b?.region);item(c,'Branch code',b?.code);item(c,'Role groups',matchingGroups(rules,r.name).join(', '));item(c,'Signature groups (confirm eligibility)',matchingSignatures(rules,draft.branch).join('; '));for(const v of matchingVariants(rules,r.name))item(c,'SPS variant: '+v.group,v.permissions.join(', '));
  add(p,'p','Blank source cells are not approval to grant or deny access. Verify with the manager; group variants and exceptions require approval.','es-muted');
 }
 function roleSelectors(p,compare=false){
  const grid=add(p,'div','','es-grid');
  const options=[{value:'',label:'Select role'},...(rules?.roles||[]).map(x=>x.name)];
  if(compare)select(grid,'Current role',options,draft.formerRole,v=>change('formerRole',v));
  select(grid,compare?'New role':'Role',options,draft.chosenRole,v=>change('chosenRole',v));
  select(grid,'Branch',[{value:'',label:'Select branch'},...(rules?.branches||[]).map(x=>x.name)],draft.branch,v=>change('branch',v));
 }
 function draftActions(p,tasks){
  const a=add(p,'div','','es-actions'),message=add(p,'p','','es-muted');message.setAttribute('role','status');
  const text=()=>formatEmployeeDraft(active,draft,rules,source,tasks)+(active==='New Hires'?'\n\nEquipment readiness (verify current inventory)\n'+equipmentSummary(getEquipmentRows()):'');
  button(a,'Copy draft checklist',async()=>{
   const value=text();
   try{await navigator.clipboard.writeText(value);message.textContent='Draft copied.';}
   catch{let preview=p.querySelector('.es-export-preview');if(!preview){preview=add(p,'textarea','','es-export-preview');preview.readOnly=true;preview.rows=9;preview.setAttribute('aria-label','Draft checklist text');}preview.value=value;preview.focus();preview.select();message.textContent='Select and copy the draft below.';}
  },'primary');
  button(a,'Download draft (.txt)',()=>{
   const url=URL.createObjectURL(new Blob([text()],{type:'text/plain;charset=utf-8'}));const link=node('a');link.href=url;link.download='Triton-'+transitionTitle(active).replace(/[^a-z0-9]+/gi,'-')+'-draft.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message.textContent='Draft exported. Keep the file private.';
  });
  if(canCreateRecord&&!draft.savedHire)button(a,'Create transition record',()=>{
   const missing=draftMissing(active,draft,rules);
   if(missing.length){message.textContent='Complete '+missing.join(', ')+' before creating a transition record.';return;}
   const record={Employee:clean(draft.employee),Transition:transitionTitle(active),Status:'Not started','Due date':draft.date,Owner:'',Notes:text()};
   switchTab('Transition Records',record);
  });
  else add(p,'p',draft.savedHire?'This is a saved new hire. Copy the updated checklist into the existing transition record instead of creating a duplicate.':'Transition record changes are available only to the authorized pilot writer. You can still prepare and export your draft.','es-muted');
  if(allowedTabs.includes('Transition Records'))button(a,'Open transition records',()=>switchTab('Transition Records'));if(openAssets)button(a,'Open Asset Management',openAssets);
  button(a,'Clear draft',()=>{if(window.confirm('Clear the current unsaved draft?')){draft=newEmployeeDraft();drafts.set(active,draft);draw();}});
 }

 function getEquipmentRows(){return equipmentReadiness({employee:draft.employee,branch:rules?.branches.find(x=>x.name===draft.branch),role:role(),overrides:draft.equipmentOverrides,confirmed:draft.equipmentConfirmed,fleet:equipmentFleet});}
 function equipmentPanel(p){
  add(p,'h2','Equipment readiness');add(p,'p','Confirm the hiring request. Stock is a candidate, not a reservation; assignment alone does not prove readiness.','es-muted');
  const actions=add(p,'div','','es-actions'),status=add(p,'p','','es-muted');status.setAttribute('role','status');
  const reload=button(actions,'Check live inventory',async()=>{
   if(!loadEquipment||equipmentBusy)return;
   equipmentBusy=true;equipmentMessage='Loading live equipment assignments and stock…';renderEquipment();
   try{equipmentFleet=await loadEquipment(signal);equipmentMessage='Inventory checked '+new Date().toLocaleTimeString()+' · '+(equipmentFleet.carrier?.status||'Cellular source not verified');}
   catch{equipmentFleet=null;equipmentMessage='Inventory unavailable. Retry; do not assume stock is missing.';}
   finally{equipmentBusy=false;if(!signal.aborted)renderEquipment();}
  },'primary');
  if(!loadEquipment){reload.disabled=true;equipmentMessage='Asset inventory access is not assigned to this account.';}
  if(openAssets)button(actions,'Open Asset Management',openAssets);
  const body=add(p,'div','','es-equipment-grid');
  renderEquipment=()=>{
   reload.disabled=!loadEquipment||equipmentBusy;reload.textContent=equipmentBusy?'Checking inventory…':equipmentFleet?'Refresh live inventory':'Check live inventory';status.textContent=equipmentMessage;body.replaceChildren();
   const d=draft;
   const rows=getEquipmentRows();
   for(const row of rows){
    const tile=add(body,'article','','es-equipment-tile');add(tile,'h3',row.name);
    select(tile,'Hiring request',[{value:'',label:'Use role requirement'},'Required','Not required'],d.equipmentOverrides[row.name]||'',v=>{if(v)d.equipmentOverrides[row.name]=v;else delete d.equipmentOverrides[row.name];delete d.equipmentConfirmed[row.name];d.checks.clear();refreshChecks();renderEquipment();});
    add(tile,'p',row.required+' · '+row.source,'es-muted');
    const color=['Confirmed ready','Not required'].includes(row.state)?' es-yes':row.state==='No available stock'?' es-danger':' es-warn';
    add(tile,'span',row.state,'es-badge'+color);
    add(tile,'p',row.action,'es-muted');
    const list=(label,assets,show=false)=>{
     const detail=add(tile,'details');detail.open=show;add(detail,'summary',label+' ('+assets.length+')');
     const ul=add(detail,'ul');for(const asset of assets)add(ul,'li',[asset.model||asset.title,asset.tag&&'Asset '+asset.tag,asset.location||'Location not recorded',asset.status||'Status not recorded',asset.conflicts?.length?'Source conflict — review':''].filter(Boolean).join(' · '));
    };
    if(equipmentFleet&&row.required!=='Not required'){
     if(row.assigned.length)list('Assigned equipment',row.assigned,true);
     if(row.name!=='Desk phone'){list('Available at this branch',row.local);list('Available elsewhere / unknown location',row.elsewhere);if(!row.complete)add(tile,'p','Cellular records may be incomplete or stale.','es-muted');}
    }
    if(row.required==='Required'){const l=add(tile,'label','','es-check'),c=add(l,'input');c.type='checkbox';c.checked=!!d.equipmentConfirmed[row.name];c.onchange=()=>{d.equipmentConfirmed[row.name]=c.checked;renderEquipment();};add(l,'span','I verified equipment is ready');}
   }
  };renderEquipment();
 }
 function savedHirePicker(p){
  if(!loadHireRecords)return;
  const actions=add(p,'div','','es-actions');
  const state=add(p,'p',hireMessage,'es-muted');state.setAttribute('role','status');
  button(actions,'Load saved new hires',async()=>{
   hireMessage='Loading private transition records…';state.textContent=hireMessage;
   try{const records=await loadHireRecords(signal);hireRecords=records.filter(r=>/^new hire$/i.test(clean(r.values?.Transition))&&!/^completed$/i.test(clean(r.values?.Status)));hireMessage=hireRecords.length?hireRecords.length+' open new-hire records. Choose one to review.':'No open new-hire transition records.';}
   catch{hireRecords=null;hireMessage='Saved new hires unavailable.';}
   if(!signal.aborted&&active==='New Hires')draw();
  });
  if(hireRecords?.length){
   select(p,'Saved new hire',[{value:'',label:'Select saved hire'},...hireRecords.map((r,i)=>({value:String(i),label:[r.values.Employee,r.values['Due date']].filter(Boolean).join(' · ')}))],'',value=>{
    if(value==='')return;const record=hireRecords[Number(value)],v=record.values,notes=String(v.Notes||'');
    const line=label=>notes.split('\n').find(x=>x.startsWith(label+': '))?.slice(label.length+2)||'';
    if(draft.employee&&!window.confirm('Replace the current unsaved draft with this saved hire for review?'))return;
    const next=newEmployeeDraft();next.savedHire=true;next.employee=clean(v.Employee);next.date=clean(v['Due date']);next.jobTitle=line('Job title')==='(not entered)'?'':line('Job title');next.hireType=line('Hire type')==='Backfill'?'Backfill':'New hire';
    if(rules?.roles.some(r=>r.name===line('Role')))next.chosenRole=line('Role');
    if(rules?.branches.some(r=>r.name===line('Branch')))next.branch=line('Branch');
    for(const name of equipmentNames){const entry=notes.split('\n').find(x=>x.startsWith('Hire equipment: '+name+' = '));const req=entry?.split(' = ')[1];if(req?.startsWith('Not required'))next.equipmentOverrides[name]='Not required';else if(req?.startsWith('Required'))next.equipmentOverrides[name]='Required';}
    drafts.set(active,next);draft=next;draw();
   });
  }
 }
 function draw(){
  if(signal.aborted)return;refreshChecks=()=>{};renderEquipment=()=>{};recordSignal?.abort();recordSignal=null;tabButtons.forEach((b,i)=>b.setAttribute('aria-selected',String(allowedTabs[i]===active)));panel.replaceChildren();
  if(active==='Transition Records'){recordSignal=new AbortController();const pending=recordDraft;recordDraft=null;renderRecords(panel,recordSignal.signal,pending);return;}
  if(active==='Role Requirements'){
   templateControls(card());const p=card();add(p,'h2','Role requirements');roleSelectors(p);roleDetails(p,role());
   if(rules){const q=card();add(q,'h2','Role access matrix');const wrap=add(q,'div','','es-table'),table=add(wrap,'table'),header=add(table,'tr');for(const h of ['Role','License','Intune',...rules.roles[0].apps.map(a=>a.name)])add(header,'th',h);for(const r of rules.roles){const tr=add(table,'tr');for(const v of [r.name,r.license,r.intune,...r.apps.map(a=>a.value)])add(tr,'td',v||'—');}
    const variant=card();add(variant,'h2','SPS permission variants');const vw=add(variant,'div','','es-table'),vt=add(vw,'table'),hr=add(vt,'tr');for(const k of ['Role','Group','Additional permissions'])add(hr,'th',k);for(const x of rules.variants){const tr=add(vt,'tr');[x.role,x.group,x.permissions.join(', ')].forEach(v=>add(tr,'td',v||'—'));}}
   return;
  }
  const p=card();add(p,'h2',active==='New Hires'?'New hire setup':active==='Departures'?'Employee departure':'Role change');add(p,'p','Draft for review — does not modify Microsoft, SPS, asset records or other systems.','es-notice');
  if(active==='New Hires')savedHirePicker(p);
  const fields=add(p,'div','','es-grid');field(fields,'Employee name',draft.employee,'text',v=>change('employee',v,false));field(fields,'Effective date',draft.date,'date',v=>change('date',v,false));
  if(active==='New Hires'){field(fields,'Job title (HR request)',draft.jobTitle,'text',v=>change('jobTitle',v,false));select(fields,'Hire type',['New hire','Backfill'],draft.hireType,v=>change('hireType',v));}
  if(active!=='Departures'){roleSelectors(p,active==='Role Changes');if(!rules)templateControls(card());}
  if(active==='New Hires')equipmentPanel(card());
  let tasks=[];
  if(active==='Departures')tasks=departureTasks;
  else{
   const r=role();if(r){roleDetails(card(),r);}
   if(active==='Role Changes'){
    const old=rules?.roles.find(x=>x.name===draft.formerRole);const compare=card();add(compare,'h2','Access changes');
    if(old&&r&&old.name!==r.name){const diffs=roleDiffs(rules,old,r,draft.branch);if(!diffs.length)add(compare,'p','No differing role rules were found. Verify exceptions with the manager.','es-muted');for(const [k,a,b] of diffs)item(compare,k,a+' → '+b);
    tasks=['Confirm manager approval and effective date','Review license, group and application access changes','Remove obsolete access only after authorization','Confirm equipment and inventory changes','Validate access and close transition'];}
    else{add(compare,'p',old&&r?'Select a different new role for comparison.':'Select current and new roles for comparison.','es-muted');tasks=['Confirm manager approval','Review old and new access requirements','Reconcile equipment and close transition'];}
   }else{
    tasks=['Confirm hiring manager, branch, start date and employee identity',...(draft.hireType==='Backfill'?['Confirm any reassigned equipment with the hiring manager']:[]),'Create Microsoft account; use approved secure credential delivery','Configure MFA and validate email access',...(r?['Confirm Microsoft license: '+(r.license||'review'),'Confirm Intune requirement: '+(r.intune||'review'),...r.apps.filter(a=>yes(a.value)).map(a=>'Provision approved '+a.name+' access ('+a.value+')')]:['Review role-based Microsoft and application requirements']),'Review SPS permissions and group assignments',...equipmentNames.map(name=>'Review '+name+' equipment readiness'),'Confirm signature and KnowBe4 eligibility','Send welcome instructions without plaintext passwords','Confirm manager sign-off and close transition'];
   }
  }
  const check=card();checklist(check,'Setup checklist',tasks);draftActions(check,tasks);
 }
 signal.addEventListener('abort',()=>{rules=null;privateFiles=[];for(const d of drafts.values())d.checks.clear();drafts.clear();recordSignal?.abort();},{once:true});draw();if(loadSharedMaster&&allowedTabs.some(t=>t!=='Transition Records'))void connectShared(false);
}

