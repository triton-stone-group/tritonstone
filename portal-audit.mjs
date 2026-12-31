import {sharedAssetJournal,summarizePortalActivity} from './shared-asset-audit.mjs?v=entra-history261231h';
// Portal-level operation journal. It intentionally excludes request/response contents,
// tokens, URL paths, filenames and employee/contract values. Asset details remain
// in the shared asset workbook. The journal folder must be provisioned by IT with
// Todd-only pilot: delegated writes use the signed-in user's private work OneDrive. Future multi-user mode requires a secured append service.
const GRAPH='https://graph.microsoft.com/v1.0';
const PRIVATE_FOLDER='Triton Portal Audit - Private';
const nativeFetch=globalThis.fetch.bind(globalThis);
const mutate=new Set(['POST','PUT','PATCH','DELETE']);
let context=null,folderCache=null,portalActivityCache=null;
export function configureAudit(next){context=next;folderCache=null;portalActivityCache=null;}
export function clearAudit(){context=null;folderCache=null;portalActivityCache=null;}
function destination(input){try{return new URL(typeof input==='string'||input instanceof URL?input:input.url,globalThis.location?.href)}catch{return null}}
export function classifyWrite(input,init={}){
 const method=String(init?.method||input?.method||'GET').toUpperCase();
 if(!mutate.has(method))return null;
 const url=destination(input);
 if(url?.origin!=='https://graph.microsoft.com')return null;
 const path=url.pathname.toLowerCase();
 if(!/(?:\/drive(?:s)?(?:\/|:)|\/workbook\/)/.test(path))return null;
 const action=path.includes('/createuploadsession')?'Open upload session':path.includes('/rows/add')?'Append workbook rows':path.includes('/worksheets/add')?'Create worksheet':path.includes('/tables/add')?'Create table':path.includes('/children')?'Create item':path.includes('/range(')?'Update workbook cells':path.includes('/content')?'Save file':method==='DELETE'?'Delete item':method==='PATCH'?'Update item':method==='POST'?'Create item':'Save item';
 return {method,action};
}
function errorMessage(message){const err=new Error(message);err.name='PortalAuditError';return err}
function warn(message){
 if(typeof document==='undefined')return;
 let box=document.getElementById('portal-audit-warning');
 if(!box){box=document.createElement('div');box.id='portal-audit-warning';box.setAttribute('role','alert');document.body.prepend(box);Object.assign(box.style,{position:'sticky',top:'0',zIndex:'99999',background:'#fff4cf',color:'#4b3200',padding:'12px',fontWeight:'600'});}
 box.textContent=message;
}
async function graph(path,token,options={}){
 const url=new URL(path.startsWith('https:')?path:GRAPH+path);
 if(url.origin!=='https://graph.microsoft.com')throw errorMessage('Unexpected audit API destination.');
 return nativeFetch(url,{...options,headers:{Authorization:'Bearer '+token,...options.headers},cache:'no-store'});
}
async function json(path,token){
 const r=await graph(path,token);
 if(!r.ok)throw errorMessage('Audit storage unavailable ('+r.status+').');
 return r.json();
}
export async function resolveAuditFolder(token,session){
 if(folderCache?.session===session)return folderCache.root;
 const item=await json('/me/drive/root:/'+encodeURIComponent(PRIVATE_FOLDER)+'?$select=id,folder',token);
 if(!item.folder||!item.id)throw errorMessage('Private audit folder not provisioned.');
 const itemRoot='/me/drive/items/'+encodeURIComponent(item.id);
 folderCache={session,root:itemRoot};
 return itemRoot;
}
export async function appendPrivate(token,session,event){
 const root=await resolveAuditFolder(token,session);
 const name=event.id+'-'+(event.phase==='started'?'started':'outcome')+'.json';
 const response=await graph(root+':/'+encodeURIComponent(name)+':/content?@microsoft.graph.conflictBehavior=fail',token,{method:'PUT',headers:{'Content-Type':'application/json','If-None-Match':'*'},body:JSON.stringify(event)});
 if(response.status!==201)throw errorMessage('Private audit write not confirmed ('+response.status+').');
 const item=await response.json();
 if(!item.id||!item.createdDateTime||!item.createdBy?.user)throw errorMessage('OneDrive did not confirm the audit file identity.');
 return item;
}
async function append(endpoint,token,event){
 const target=new URL(endpoint);
 if(target.protocol!=='https:'||target.username||target.password||target.search||target.hash)throw errorMessage('Invalid audit service endpoint.');
 const response=await nativeFetch(target,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(event),cache:'no-store'});
 if(response.status!==201)throw errorMessage('Cannot append audit event ('+response.status+').');
 const accepted=await response.json();
 if(accepted?.accepted!==true)throw errorMessage('Audit service did not confirm the append.');
}
export async function runAuditedWrite({description,module,write,store,makeId=()=>crypto.randomUUID(),clock=()=>new Date().toISOString()}){
 const event={version:1,id:makeId(),module:String(module||'Portal'),method:description.method,action:description.action,recordChanges:description.recordChanges,recordDetails:description.recordDetails,reason:description.reason,assetDetail:description.assetDetail,startedAt:clock()};
 await store({...event,phase:'started'});
 let response;
 try{response=await write();}
 catch(err){try{await store({...event,phase:'unconfirmed',finishedAt:clock()});}catch{}throw err;}
 const result={...event,phase:response.ok?'succeeded':'failed',status:response.status,finishedAt:clock()};
 try{await store(result);}catch{warn('A portal write may have completed, but the audit outcome could not be recorded. Do not repeat the action; contact IT.');}
 return response;
}
function sessionContext(){return context?.()??null}
// Access receipts share the existing restricted audit list, not the asset workbook.
// Author and timestamp come from Microsoft, never from the browser's payload.
export async function recordPortalAccess(event='opened',{interactive=false,sessionId}={}){
 const session=sessionContext();if(!session?.id||!session.actorOid||!session.sharedList)return null;
 const current=()=>sessionContext()?.id===session.id;
 const target=typeof session.sharedList==='function'?await session.sharedList():session.sharedList;
 if(!current())throw errorMessage('Portal session changed.');
 const token=await session.getSharedToken({interactive,forceRefresh:false});
 if(!current())throw errorMessage('Portal session changed.');
 return sharedAssetJournal(target,nativeFetch).appendAccess(token,session.actorOid,event,sessionId);
}
export function clearPortalActivity(){portalActivityCache=null;}
export async function readPortalActivity(signal){
 const session=sessionContext();if(!session?.id||!session.isOwner||!session.sharedList)throw errorMessage('Administrator access required.');
 const current=()=>sessionContext()?.id===session.id&&!signal?.aborted;
 const target=typeof session.sharedList==='function'?await session.sharedList():session.sharedList;
 if(!current())throw errorMessage('Portal session changed.');
 const key=session.id+':'+target.siteId+':'+target.listId;
 if(portalActivityCache?.key!==key)portalActivityCache={key,rows:new Map(),cursor:null,fallback:false,last:null,updatedAt:0};
 const cache=portalActivityCache;
 // If a tenant does not support list delta, limit full history scans to once per minute.
 if(cache.fallback&&cache.last&&Date.now()-cache.updatedAt<60000)return {...cache.last,people:summarizePortalActivity(cache.last.raw)};
 const token=await session.getSharedReadToken();if(!current())throw errorMessage('Portal session changed.');
 const journal=sharedAssetJournal(target,nativeFetch);
 let raw;
 if(!cache.fallback){
  try{
   let result;
   try{result=await journal.activityDelta(token,{cursor:cache.cursor,signal,ownerOid:session.actorOid,checkSession:current});}
   catch(e){
    if(e.status!==410||!cache.cursor)throw e;
    result=await journal.activityDelta(token,{signal,ownerOid:session.actorOid,checkSession:current});cache.rows=new Map();
   }
   if(!current())throw errorMessage('Portal session changed.');
   // An incomplete initial response must not be accepted as empty sign-in history.
   if(!cache.cursor&&result.changes.size&&[...result.changes.values()].every(v=>v?.invalid))throw errorMessage('Activity delta missing verified fields.');
   for(const [id,entry] of result.changes){
    if(entry===null)cache.rows.delete(id);else cache.rows.set(id,entry);
   }
   cache.cursor=result.cursor;
   raw={events:[],access:[],entra:[],skipped:0};
   for(const item of cache.rows.values()){if(item.access)raw.access.push(item.access);else if(item.operation)raw.events.push(item.operation);else if(item.entra)raw.entra.push(...item.entra);else if(item.invalid)raw.skipped++;}
  }catch(e){
   if(!current())throw e;
   if(cache.cursor&&![400,403,404,405,501].includes(e.status))throw e;
   cache.fallback=true;cache.rows.clear();cache.cursor=null;
  }
 }
 if(!raw){raw=await journal.read(token,{signal,ownerOid:session.actorOid,checkSession:current});}
 if(!current())throw errorMessage('Portal session changed.');
 cache.updatedAt=Date.now();
 cache.last={people:summarizePortalActivity(raw),raw,skipped:raw.skipped,updatedAt:cache.updatedAt,mode:cache.fallback?'full':'delta'};
 return cache.last;
}
export function describeRecordChanges(before,after){
 const prev=new Map((before||[]).map(r=>[r.id,r])),next=new Map((after||[]).map(r=>[r.id,r]));let created=0,updated=0,deleted=0;const fields=new Set();
 for(const [id,row] of next){const old=prev.get(id);if(!old){created++;continue;}if(JSON.stringify(old)===JSON.stringify(row))continue;updated++;for(const key of new Set([...Object.keys(old.values||{}),...Object.keys(row.values||{})]))if(old.values?.[key]!==row.values?.[key]&&/^[a-z0-9 /&_-]{1,40}$/i.test(key))fields.add(key);}
 for(const id of prev.keys())if(!next.has(id))deleted++;
 return {created,updated,deleted,fields:[...fields].sort().slice(0,30)};
}
export function describeDetailedRecordChanges(before,after){
 const old=new Map((before||[]).map(r=>[r.id,r])),next=new Map((after||[]).map(r=>[r.id,r]));
 const changes=[];
 const format=(name,value)=>/password|token|secret|credential|pin|api.?key|auth|ssn|social security/i.test(name)?'[excluded]':String(value??'').slice(0,2000);
 for(const id of new Set([...old.keys(),...next.keys()])){
  const prev=old.get(id),current=next.get(id),fields={};
  for(const key of new Set([...Object.keys(prev?.values||{}),...Object.keys(current?.values||{})])){
   if(!/^[a-z0-9 /&_-]{1,40}$/i.test(key))continue;
   const a=prev?.values?.[key],b=current?.values?.[key];
   if(a!==b)fields[key]={before:format(key,a),after:format(key,b)};
  }
  if(!prev||!current||Object.keys(fields).length)changes.push({id:String(id).slice(0,200),action:!prev?'Created':!current?'Deleted':'Updated',fields});
 }
 return changes;
}
export function makeAuditedFetch(module,details){
 return async function(input,init){
  const description=classifyWrite(input,init);
  if(!description)return nativeFetch(input,init);
  return perform({...description,...(details?(details.assetDetail||details.reason||details.recordDetails?details:{recordChanges:details}): {})},module,input,init);
 };
}
export async function auditedFileUpload(module,input,init){
 return perform({method:'PUT',action:'Upload file content'},module,input,init);
}
async function perform(description,module,input,init){
 const session=sessionContext(),scope=typeof module==='function'?module():module;
 const shared=scope==='Asset Management'&&session?.sharedList;
 if(!session?.id||(!shared&&(!session.getAppendToken||(!session.endpoint&&!session.privatePilot)))){warn('Portal audit is not configured. No data was changed. Contact IT.');throw errorMessage('Audit service unavailable.');}
 if(session.privatePilot&&!session.isOwner&&!shared)throw errorMessage('Multi-user audit is not yet enabled.');
 if(!description.reason||!String(description.reason).trim()){
  const reason=await session.getReason?.(scope,description.action);
  if(!reason||!String(reason).trim())throw errorMessage('A change reason is required. No data was changed.');
  description.reason=String(reason).trim().slice(0,2000);
 }
 const current=()=>sessionContext()?.id===session.id;
 let token,journal;
 try{if(shared){if(!session.getSharedToken||!session.actorOid)throw errorMessage('Shared audit identity unavailable.');token=await session.getSharedToken();const target=typeof shared==='function'?await shared():shared;journal=sharedAssetJournal(target,nativeFetch);}else token=await session.getAppendToken();}
 catch(error){warn('Portal audit storage is unavailable. The requested write was not started. Contact IT.');throw error;}
 if(!current())throw errorMessage('Portal sign-in changed.');
 const store=event=>{if(!current())throw errorMessage('Portal sign-in changed.');return shared?journal.append(token,event,session.actorOid):session.privatePilot?appendPrivate(token,session.id,event):append(session.endpoint,token,event);};
 try{return await runAuditedWrite({description,module:scope,write:()=>{if(!current())throw errorMessage('Portal sign-in changed.');return nativeFetch(input,init)},store});}
 catch(error){warn('Portal audit could not record or confirm the action. Check the journal before retrying.');throw error;}
}
// Match outcomes to intents; an intent without its outcome remains visibly unconfirmed.
export function combineEvents(items){
 const groups=new Map();
 for(const event of items){if(!event?.id||!event.phase||event.version!==1)continue;const events=groups.get(event.id)||[];events.push(event);groups.set(event.id,events);}
 return [...groups.values()].map(group=>{
 const started=group.find(x=>x.phase==='started');const candidates=group.filter(x=>x.phase!=='started');
 const result=group.some(x=>x.storage==='SharePoint')?(started&&group.length===2&&candidates.length===1&&candidates[0].actorId===started.actorId&&candidates[0].action===started.action&&candidates[0].method===started.method&&candidates[0].reason===started.reason&&JSON.stringify(candidates[0].assetDetail)===JSON.stringify(started.assetDetail)?candidates[0]:null):candidates[0];
 const base=started||result||group[0];
 return {...base,phase:result?.phase||'unconfirmed',status:result?.status??null,finishedAt:result?.storage==='SharePoint'?result.at:result?.finishedAt||'',actor:started?.actor||result?.actor||'Not recorded',at:started?.at||result?.at||base.startedAt};
 }).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
async function readPrivateJournal(){
 const session=sessionContext();if(!session?.id||!session.getReadToken||(session.privatePilot&&!session.isOwner))throw errorMessage('Sign in to view the audit journal.');
 const token=await session.getReadToken(),root=await resolveAuditFolder(token,session.id);let next=root+'/children?$select=id,name,createdBy,createdDateTime,file&$top=100';
 const events=[];let skipped=0;
 while(next){
 const data=await json(next,token);
 for(const item of data.value||[]){
 if(!item.file||!/^[-a-f0-9]+-(started|outcome|succeeded|failed|unconfirmed)\.json$/i.test(item.name))continue;
 try{const r=await graph(root.replace(/\/items\/[^/]+$/,'')+'/items/'+encodeURIComponent(item.id)+'/content',token);if(!r.ok)throw Error();const event=await r.json();events.push({...event,actor:item.createdBy?.user?.displayName||item.createdBy?.user?.email||'Not recorded',actorId:item.createdBy?.user?.id||'',at:item.createdDateTime||event.startedAt});}catch{skipped++;}
 }
 next=data['@odata.nextLink'];if(sessionContext()?.id!==session.id)throw errorMessage('Portal session changed.');
 }
 return {events:combineEvents(events),skipped};
}
// The global journal stays owner-only until reviewer permissions are explicitly verified.
// Existing legacy private events remain intact, even if the shared journal cannot load.
export async function readJournal(){
 const session=sessionContext();if(!session?.id||!session.isOwner)throw errorMessage('Administrator access required.');
 if(!session.sharedList)return readPrivateJournal();
 const current=()=>sessionContext()?.id===session.id;
 const [legacy,shared]=await Promise.allSettled([readPrivateJournal(),(async()=>{
  const token=await session.getSharedToken(),target=typeof session.sharedList==='function'?await session.sharedList():session.sharedList;return sharedAssetJournal(target,nativeFetch).read(token,{checkSession:current});
 })()]);
 if(!current())throw errorMessage('Portal sign-in changed.');
 if(legacy.status==='rejected'&&shared.status==='rejected')throw errorMessage('No audit journals are available.');
 return {events:[...(legacy.status==='fulfilled'?legacy.value.events:[]),...(shared.status==='fulfilled'?combineEvents(shared.value.events):[])].sort((a,b)=>String(b.at).localeCompare(String(a.at))),skipped:(legacy.status==='fulfilled'?legacy.value.skipped:1)+(shared.status==='fulfilled'?shared.value.skipped:1)};
}
export function renderJournal(host,events,{node}){
 const panel=node('section','','portal-audit-panel'),controls=node('div','','portal-audit-controls'),search=node('input'),select=node('select'),status=node('select'),results=node('div','','portal-audit-results');
 search.type='search';search.placeholder='Search module, action, user or reason';search.setAttribute('aria-label','Search audit journal');
 select.setAttribute('aria-label','Filter module');select.append(new Option('All modules',''),...([...new Set(events.map(x=>x.module))].sort().map(x=>new Option(x,x))));
 status.setAttribute('aria-label','Filter outcome');status.append(new Option('All outcomes',''),...['succeeded','failed','unconfirmed'].map(x=>new Option(x,x)));
 controls.append(search,select,status);panel.append(controls,results);host.append(panel);
 function draw(){
 const query=search.value.trim().toLowerCase(),matched=events.filter(e=>(!select.value||select.value===e.module)&&(!status.value||status.value===e.phase)&&(!query||[e.actor,e.module,e.action,e.id,e.reason,e.assetDetail?.asset,JSON.stringify(e.recordDetails||[]),JSON.stringify(e.assetDetail?.fields||{})].join(' ').toLowerCase().includes(query)));
 results.replaceChildren(node('p',matched.length+' operation'+(matched.length===1?'':'s')));
 for(const e of matched){
 const card=node('article','','portal-audit-card'),title=node('div','','portal-audit-heading');
 title.append(node('strong',e.module+' · '+e.action),node('span',e.phase,'portal-audit-outcome '+e.phase));
 card.append(title,node('p',e.actor||'Not recorded'));
 if(e.reason)card.append(node('p','Reason: '+e.reason,'portal-audit-reason'));
 const addDiffs=(fields)=>{for(const [field,diff] of Object.entries(fields||{})){const detail=node('div','','asset-audit-diff');detail.append(node('b',field),node('span',String(diff?.before??'Not recorded')),node('span',String(diff?.after??'Not recorded')));card.append(detail);}};
 if(e.assetDetail){card.append(node('strong',String(e.assetDetail.asset||'Asset')+' · '+String(e.assetDetail.action||'Change')));addDiffs(e.assetDetail.fields);}
 for(const change of e.recordDetails||[]){card.append(node('strong',String(change.action||'Changed')+' · '+String(change.id||'Record')));addDiffs(change.fields);}
 if(e.recordChanges)card.append(node('p',e.recordChanges.created+' created · '+e.recordChanges.updated+' updated · '+e.recordChanges.deleted+' deleted'+(e.recordChanges.fields?.length?' · Fields: '+e.recordChanges.fields.join(', '):'')));card.append(node('small',e.at?new Date(e.at).toLocaleString():'Time not recorded'),node('small','Operation '+e.id+(e.status?' · HTTP '+e.status:'')));
 results.append(card);
 }
 if(!matched.length)results.append(node('p','No matching journal entries.'));
 }
 search.oninput=select.onchange=status.onchange=draw;draw();
}
export async function mountPortalAudit(host,signal,{node,assetLink}){
 host.append(node('h1','Portal audit log'),node('p',sessionContext()?.sharedList?'Asset operations use the restricted company SharePoint journal. Previous private records remain visible to the owner.':'Operations recorded in your private Triton work OneDrive. Asset details include before and after values and the change reason.'));
 const actions=node('div','','portal-audit-controls'),reload=node('button','Refresh audit log'),assets=node('button','Detailed asset audit'),test=node('button',sessionContext()?.sharedList?'Verify shared connection':'Verify private storage'),message=node('p'),list=node('div');
 reload.type=assets.type=test.type='button';assets.onclick=assetLink;actions.append(reload,assets,test);host.append(actions,message,list);
 async function load(){reload.disabled=true;message.textContent='Reading available audit journals…';list.replaceChildren();
 try{const result=await readJournal();if(signal.aborted)return;message.textContent=result.skipped?result.skipped+' journal files could not be read. Results are incomplete.':(sessionContext()?.sharedList?'Shared and historical audit journals · ':'Private audit journal · ')+result.events.length+' operations';renderJournal(list,result.events,{node});}
 catch(e){if(!signal.aborted)message.textContent='Audit journal unavailable. Verify your private work OneDrive folder and permissions before making changes.';}
 finally{reload.disabled=false;}}
 test.onclick=async()=>{test.disabled=true;try{const s=sessionContext();if(!s?.privatePilot||!s.isOwner)throw errorMessage('Pilot owner required.');if(s.sharedList){const token=await s.getSharedToken(),target=typeof s.sharedList==='function'?await s.sharedList():s.sharedList;const result=await sharedAssetJournal(target,nativeFetch).read(token,{checkSession:()=>sessionContext()?.id===s.id});message.textContent=result.skipped?'Shared journal reachable; some entries could not be validated.':'Shared audit connection verified. '+result.events.length+' journal entries; no equipment changed.';return;}const token=await s.getAppendToken();const id=crypto.randomUUID();await runAuditedWrite({description:{method:'POST',action:'Verify audit storage',reason:'Fictional audit-only connectivity test; no business data changed.',recordDetails:[{id:'DIAGNOSTIC ONLY',action:'Simulated update',fields:{'Example location':{before:'Test Location A',after:'Test Location B'}}}]},module:'Audit diagnostics',makeId:()=>id,write:async()=>({ok:true,status:200}),store:e=>appendPrivate(token,s.id,e)});await load();const result=await readJournal();message.textContent=result.events.some(e=>e.id===id&&e.phase==='succeeded')?'Audit storage verified: test record saved and reopened.':'Audit storage verification incomplete.';}catch{message.textContent='Audit storage verification failed. No business data was changed.';}finally{test.disabled=false;}};reload.onclick=load;await load();
}
