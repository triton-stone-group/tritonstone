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
 if(data?.version!==1||data.kind!=='portal-access'||!guid.test(data.id||'')||!['opened','active'].includes(data.event)||fields.Title!==oid+'-'+data.id.toLowerCase()+'-access')throw Error('Invalid portal access receipt.');
 return {actorId:oid,actor,at,event:data.event};
}
export function summarizePortalActivity(result){
 const byPerson=new Map();
 const put=(actorId,at,source)=>{
  if(!guid.test(actorId||'')||!validTime(at))return;
  const key=actorId.toLowerCase(),previous=byPerson.get(key);
  if(!previous||Date.parse(at)>Date.parse(previous.at))byPerson.set(key,{at,source});
 };
 for(const receipt of result.access||[])put(receipt.actorId,receipt.at,'Portal session');
 for(const event of result.events||[])if(event.phase==='succeeded')put(event.actorId,event.at,'Successful asset operation');
 return byPerson;
}
export function sharedAssetJournal(config,fetcher){
 const {siteId,listId}=config||{};
 const [host,sId,wId,...extra]=String(siteId||'').split(',');
 if(host?.toLowerCase()!=='tritonstonela.sharepoint.com'||!guid.test(sId||'')||!guid.test(wId||'')||extra.length||!guid.test(listId||''))throw Error('Shared asset audit list is not configured.');
 const base=GRAPH+'/sites/'+encodeURIComponent(siteId)+'/lists/'+encodeURIComponent(listId)+'/items';
 const request=(url,token,opts={})=>{
  const target=new URL(url),safe=new URL(base);
  if(target.origin!==safe.origin||target.pathname!==safe.pathname||target.username||target.password||target.hash)throw Error('Unexpected shared audit destination.');
  return fetcher(target.href,{...opts,redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+token,...opts.headers}});
 };
 return {
  async appendAccess(token,expectedOid,event='opened'){
   if(!guid.test(expectedOid||'')||!['opened','active'].includes(event))throw Error('Invalid portal access receipt.');
   const oid=expectedOid.toLowerCase(),id=crypto.randomUUID().toLowerCase();
   const data={version:1,kind:'portal-access',id,event};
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
  async read(token,{signal,checkSession=()=>true}={}){
   let next=base+'?$select=id,createdBy,createdDateTime&$expand=fields($select=Title,AuditPayload)&$top=100';
   const seen=new Set(),events=[],access=[];let skipped=0;
   while(next){
    if(!checkSession()||signal?.aborted)throw Error('Portal sign-in changed.');
    if(seen.has(next))throw Error('Shared audit pagination repeated.');
    seen.add(next);
    const r=await request(next,token,{signal});if(!r.ok)throw Error('Shared audit history could not be read ('+r.status+').');
    const data=await r.json();if(!Array.isArray(data.value))throw Error('Invalid audit list result.');
    for(const item of data.value){try{
     if(typeof item?.fields?.Title==='string'&&item.fields.Title.endsWith('-access'))access.push(parsePortalAccessItem(item));
     else events.push(parseSharedListItem(item));
    }catch{skipped++}}
    next=data['@odata.nextLink'];
   }
   if(!checkSession()||signal?.aborted)throw Error('Portal sign-in changed.');
   return {events,access,skipped};
  }
 };
}
