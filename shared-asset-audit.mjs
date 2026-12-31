// An opt-in SharePoint List journal for Asset Management. No credentials are stored.
const GRAPH='https://graph.microsoft.com/v1.0';
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const phaseNames=new Set(['started','succeeded','failed','unconfirmed']);
const methods=new Set(['POST','PUT','PATCH','DELETE']);
const operations=new Set(['Open upload session','Append workbook rows','Create worksheet','Create table','Create item','Update workbook cells','Save file','Delete item','Update item','Save item','Upload file content']);
const assetFields=new Set(['person','location','tag','serial','imei','manufacturer','type','model','touch','os','device','warranty','dueYear','price','status']);
const assetActions=new Set(['Location transfer','Assignment change','Asset updated','Note added','Returned to service','Returned to inventory','Reserved','Marked in transit','Sent for repair','Removed from circulation','Disposed / recycled','Reported lost','Reported stolen','Marked unavailable','Device status changed']);
const text=(v,max,label,required=false)=>{
 if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw Error('Invalid '+label+'.');
 return v;
};
function validTime(v){return typeof v==='string'&&v.length<=40&&Number.isFinite(Date.parse(v));}
const safeObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
export function normalizedAssetEvent(event){
 if(!safeObject(event)||event.version!==1||!guid.test(event.id||'')||event.module!=='Asset Management'||!methods.has(event.method)||!operations.has(event.action)||!phaseNames.has(event.phase))throw Error('Invalid asset audit operation.');
 const reason=text(event.reason,2000,'change reason',true).trim();
 const result={version:1,id:event.id.toLowerCase(),module:event.module,method:event.method,action:event.action,phase:event.phase,reason};
 if(event.phase==='succeeded'||event.phase==='failed'){
  const s=event.status;
  if(!Number.isInteger(s)||(event.phase==='succeeded'?(s<200||s>=300):(s<300||s>599)))throw Error('Invalid audit outcome.');
  result.status=s;
 }
 // Only the actual asset edit includes the known device-field differences.
 // Never accept credentials, arbitrary request payloads or client-supplied actor names.
 if(event.assetDetail!==undefined){
  const d=event.assetDetail;
  if(!safeObject(d)||!guid.test(d.id||'')||!assetActions.has(d.action)||!validTime(d.at)||!safeObject(d.fields))throw Error('Invalid device audit details.');
  const fields={};
  for(const [key,diff] of Object.entries(d.fields)){
   if(!assetFields.has(key)||!safeObject(diff))throw Error('Unexpected asset audit field.');
   fields[key]={before:text(diff.before,2000,'original field value'),after:text(diff.after,2000,'new field value')};
  }
  result.assetDetail={version:1,id:d.id.toLowerCase(),key:text(d.key,2000,'asset key',true),asset:text(d.asset,1000,'asset identifier',true),action:d.action,note:reason,at:d.at,fields};
 }
 const serialized=JSON.stringify(result);
 if(serialized.length>45000)throw Error('Audit event is too large.');
 return result;
}
function verifiedIdentity(item){
 const user=item?.createdBy?.user,oid=user?.id,at=item?.createdDateTime;
 if(!guid.test(oid||'')||!validTime(at))throw Error('SharePoint did not supply an authenticated creator and creation time.');
 return {oid:oid.toLowerCase(),actor:String(user.displayName||user.email||oid),at};
}
function eventTitle(oid,id,phase){return oid+'-'+id+'-'+(phase==='started'?'started':'outcome');}
export function parseSharedListItem(item){
 const {oid,actor,at}=verifiedIdentity(item),data=item?.fields;
 if(!data||typeof data.AuditPayload!=='string')throw Error('Incomplete audit list item.');
 const e=normalizedAssetEvent(JSON.parse(data.AuditPayload));
 if(data.Title!==eventTitle(oid,e.id,e.phase))throw Error('Audit operation identifier does not match the Microsoft creator.');
 return {...e,id:oid+'-'+e.id,actor,actorId:oid,at,startedAt:at,storage:'SharePoint'};
}
export function parsePortalAccessItem(item){
 const {oid,actor,at}=verifiedIdentity(item),fields=item?.fields;
 if(!fields||typeof fields.AuditPayload!=='string')throw Error('Incomplete portal access receipt.');
 const data=JSON.parse(fields.AuditPayload);
 const legacy=data?.version===1&&['opened','active'].includes(data.event);
 const tracked=data?.version===2&&guid.test(data.sessionId||'')&&['login','resume','heartbeat','logout','timeout'].includes(data.event);
 if((!legacy&&!tracked)||data.kind!=='portal-access'||!guid.test(data.id||'')||fields.Title!==oid+'-'+data.id.toLowerCase()+'-access')throw Error('Invalid portal access receipt.');
 return {actorId:oid,actor,at,event:data.event,...(tracked?{sessionId:data.sessionId.toLowerCase()}: {})};
}
// Owner-reviewed Entra authentication history is evidence, not a portal session receipt.
// SharePoint's authenticated creator must be the portal owner, not the employee.
export function parseEntraEvidenceItem(item,ownerOid){
 const {oid,at:reviewedAt}=verifiedIdentity(item),f=item?.fields;
 if(!guid.test(ownerOid||'')||oid!==ownerOid.toLowerCase()||!f||typeof f.AuditPayload!=='string')throw Error('Unverified Entra evidence reviewer.');
 const d=JSON.parse(f.AuditPayload);
 if(d?.version!==1||d.kind!=='entra-authentication-evidence'||d.source!=='Microsoft Entra interactive sign-in logs'||d.appId!=='24b7adfe-8225-4789-8449-67b5b0056f11'||!guid.test(d.id||'')||!guid.test(d.actorId||'')||f.Title!==oid+'-'+d.id.toLowerCase()+'-entra-evidence'||!Array.isArray(d.events)||d.events.length>500)throw Error('Invalid Entra evidence.');
 return d.events.map(e=>{
  if(!guid.test(e.requestId||'')||!validTime(e.at)||Date.parse(e.at)>Date.parse(reviewedAt)||!['success','failure','interrupted'].includes(e.outcome))throw Error('Invalid Entra authentication record.');
  return {actorId:d.actorId.toLowerCase(),requestId:e.requestId.toLowerCase(),at:e.at,outcome:e.outcome,reviewedAt};
 });
}
const etDay=value=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
export const PRESENCE_WINDOW_MS=12*60*1000;
export function summarizePortalActivity(result,{now=Date.now()}={}){
 const byPerson=new Map(),today=etDay(now);
 const person=oid=>{
  const key=oid.toLowerCase();
  if(!byPerson.has(key))byPerson.set(key,{at:null,source:'',lastLogin:null,lastLogout:null,lastTimeout:null,loginCount:0,logoutCount:0,timeoutCount:0,todayLogin:0,todayLogout:0,todayTimeout:0,entraCount:0,entraToday:0,entraFailures:0,lastEntra:null,sessions:new Map(),history:[]});
  return byPerson.get(key);
 };
 const setLatest=(p,key,at)=>{if(!p[key]||Date.parse(at)>Date.parse(p[key]))p[key]=at;};
 const seen=(p,at,source)=>{if(!p.at||Date.parse(at)>Date.parse(p.at)){p.at=at;p.source=source;}};
 const receipts=(result.access||[]).filter(x=>guid.test(x.actorId||'')&&validTime(x.at)).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 for(const receipt of receipts){
  const p=person(receipt.actorId),{event,at,sessionId}=receipt;
  if(!sessionId){
   if(!['opened','active'].includes(event))continue;
   seen(p,at,'Portal session');
   if(event==='opened')p.history.push({event:'legacy',at});
   continue;
  }
  if(!guid.test(sessionId)||!['login','resume','heartbeat','logout','timeout'].includes(event))continue;
  let session=p.sessions.get(sessionId);
  if(!session){session={id:sessionId,at:null,start:null,login:null,ended:null,endEvent:null};p.sessions.set(sessionId,session);}
  if(event==='logout'||event==='timeout'){
   // First confirmed end wins; retrying logout must never increase counts.
   if(session.ended)continue;
   session.ended=at;session.endEvent=event;
   const signout=event==='logout';
   if(signout){p.logoutCount++;if(etDay(at)===today)p.todayLogout++;setLatest(p,'lastLogout',at);}
   else{p.timeoutCount++;if(etDay(at)===today)p.todayTimeout++;setLatest(p,'lastTimeout',at);}
   p.history.push({event,at,sessionId});continue;
  }
  // A stale heartbeat cannot reopen a session that already ended.
  if(session.ended)continue;
  if(event==='login'&&!session.login){
   session.login=at;session.start=session.start||at;p.loginCount++;
   if(etDay(at)===today)p.todayLogin++;
   setLatest(p,'lastLogin',at);p.history.push({event,at,sessionId});
  }else if(event==='resume'&&!session.start){session.start=at;p.history.push({event,at,sessionId});}
  if(!session.at||Date.parse(at)>Date.parse(session.at))session.at=at;
  seen(p,at,'Portal session');
 }
 for(const event of result.events||[]){
  if(event.phase!=='succeeded'||!guid.test(event.actorId||'')||!validTime(event.at))continue;
  seen(person(event.actorId),event.at,'Successful asset operation');
 }
 const imported=new Set();
 for(const e of result.entra||[]){
  if(!guid.test(e.actorId||'')||!guid.test(e.requestId||'')||!validTime(e.at)||!['success','failure','interrupted'].includes(e.outcome)||imported.has(e.requestId))continue;
  imported.add(e.requestId);const p=person(e.actorId);
  p.history.push({event:'entra-'+e.outcome,at:e.at,source:'Microsoft Entra · reviewed history',requestId:e.requestId});
  if(e.outcome==='success'){p.entraCount++;if(etDay(e.at)===today)p.entraToday++;setLatest(p,'lastEntra',e.at);}else p.entraFailures++;
 }
 for(const p of byPerson.values()){
  p.history.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const sessions=[...p.sessions.values()];
  p.activeSessions=sessions.filter(x=>!x.ended&&x.at&&now-Date.parse(x.at)>=0&&now-Date.parse(x.at)<=PRESENCE_WINDOW_MS).length;
  const mostRecentEnd=sessions.filter(x=>x.ended).sort((a,b)=>Date.parse(b.ended)-Date.parse(a.ended))[0];
  const anyOpen=sessions.some(x=>!x.ended);
  p.status=p.activeSessions?'active':anyOpen?'unseen':mostRecentEnd?.endEvent==='logout'?'signed-out':mostRecentEnd?.endEvent==='timeout'?'timed-out':'historical';
  p.sessionCount=sessions.length;
 }
 return byPerson;
}
export function sharedAssetJournal(config,fetcher){
 const {siteId,listId}=config||{};
 const [host,sId,wId,...extra]=String(siteId||'').split(',');
 if(host?.toLowerCase()!=='tritonstonela.sharepoint.com'||!guid.test(sId||'')||!guid.test(wId||'')||extra.length||!guid.test(listId||''))throw Error('Shared asset audit list is not configured.');
 const base=GRAPH+'/sites/'+encodeURIComponent(siteId)+'/lists/'+encodeURIComponent(listId)+'/items';
 const request=(url,token,opts={},path=base)=>{
  const target=new URL(url),safe=new URL(path);
  if(target.origin!==safe.origin||decodeURIComponent(target.pathname)!==decodeURIComponent(safe.pathname)||target.username||target.password||target.hash)throw Error('Unexpected shared audit destination.');
  return fetcher(target.href,{...opts,redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+token,...opts.headers}});
 };
 return {
  async appendAccess(token,expectedOid,event='opened',sessionId){
   const legacy=['opened','active'].includes(event)&&sessionId===undefined;
   const tracked=['login','resume','heartbeat','logout','timeout'].includes(event)&&guid.test(sessionId||'');
   if(!guid.test(expectedOid||'')||(!legacy&&!tracked))throw Error('Invalid portal access receipt.');
   const oid=expectedOid.toLowerCase(),id=crypto.randomUUID().toLowerCase();
   const data=tracked?{version:2,kind:'portal-access',id,event,sessionId:sessionId.toLowerCase()}:{version:1,kind:'portal-access',id,event};
   const response=await request(base,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:{Title:oid+'-'+id+'-access',AuditPayload:JSON.stringify(data)}})});
   if(response.status!==201)throw Error('Portal access receipt was not confirmed ('+response.status+').');
   const item=await response.json(),identity=verifiedIdentity(item);
   if(!item.id||identity.oid!==oid)throw Error('Microsoft returned a different access receipt creator.');
   return {at:identity.at};
  },
  async append(token,event,expectedOid){
   if(!guid.test(expectedOid||''))throw Error('Sign in with an approved Triton account.');
   const data=normalizedAssetEvent(event),oid=expectedOid.toLowerCase();
   const Title=eventTitle(oid,data.id,data.phase);
   const response=await request(base,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:{Title,AuditPayload:JSON.stringify(data)}})});
   if(response.status!==201)throw Error('Shared audit append was not confirmed ('+response.status+').');
   const item=await response.json(),identity=verifiedIdentity(item);
   if(!item.id||identity.oid!==oid)throw Error('SharePoint returned a different creator. Do not repeat the operation; contact IT.');
   return item;
  },
  async activityDelta(token,{cursor,signal,ownerOid,checkSession=()=>true}={}){
   const delta=base+'/delta',initial=delta+'?$select=id,createdBy,createdDateTime,deleted&$expand=fields($select=Title,AuditPayload)&$top=100';
   let next=cursor||initial,final=null;const seen=new Set(),changes=new Map();
   while(next){
    if(!checkSession()||signal?.aborted)throw Error('Portal sign-in changed.');
    if(seen.has(next)||seen.size>=200)throw Error('Activity delta pagination incomplete.');
    seen.add(next);
    const r=await request(next,token,{signal},delta);
    if(!r.ok){const e=Error('Activity delta unavailable ('+r.status+').');e.status=r.status;throw e;}
    const data=await r.json();if(!Array.isArray(data.value))throw Error('Invalid activity delta.');
    for(const item of data.value){
     const key=String(item?.id||'');if(!key)throw Error('Missing activity item ID.');
     if(item.deleted){changes.set(key,null);continue;}
     try{
      if(typeof item?.fields?.Title==='string'&&item.fields.Title.endsWith('-entra-evidence'))changes.set(key,ownerOid?{entra:parseEntraEvidenceItem(item,ownerOid)}:null);
      else if(typeof item?.fields?.Title==='string'&&item.fields.Title.endsWith('-access'))changes.set(key,{access:parsePortalAccessItem(item)});
      else{const e=parseSharedListItem(item);changes.set(key,e.phase==='succeeded'?{operation:{actorId:e.actorId,at:e.at,phase:e.phase}}:null);}
     }catch{changes.set(key,{invalid:true});}
    }
    next=data['@odata.nextLink']||null;final=data['@odata.deltaLink']||null;
   }
   if(!checkSession()||signal?.aborted)throw Error('Portal sign-in changed.');
   if(!final)throw Error('Activity delta cursor missing.');
   const u=new URL(final),expected=new URL(delta);if(u.origin!==expected.origin||decodeURIComponent(u.pathname)!==decodeURIComponent(expected.pathname)||u.username||u.password||u.hash)throw Error('Unexpected activity cursor.');
   return {cursor:final,changes};
  },
  async read(token,{signal,ownerOid,checkSession=()=>true}={}){
   let next=base+'?$select=id,createdBy,createdDateTime&$expand=fields($select=Title,AuditPayload)&$top=100';
   const seen=new Set(),events=[],access=[],entra=[];let skipped=0;
   while(next){
    if(!checkSession()||signal?.aborted)throw Error('Portal sign-in changed.');
    if(seen.has(next))throw Error('Shared audit pagination repeated.');
    seen.add(next);
    const r=await request(next,token,{signal});if(!r.ok)throw Error('Shared audit history could not be read ('+r.status+').');
    const data=await r.json();if(!Array.isArray(data.value))throw Error('Invalid audit list result.');
    for(const item of data.value){try{
     if(typeof item?.fields?.Title==='string'&&item.fields.Title.endsWith('-entra-evidence')){if(ownerOid)entra.push(...parseEntraEvidenceItem(item,ownerOid));}
     else if(typeof item?.fields?.Title==='string'&&item.fields.Title.endsWith('-access'))access.push(parsePortalAccessItem(item));
     else events.push(parseSharedListItem(item));
    }catch{skipped++}}
    next=data['@odata.nextLink'];
   }
   if(!checkSession()||signal?.aborted)throw Error('Portal sign-in changed.');
   return {events,access,entra,skipped};
  }
 };
}
