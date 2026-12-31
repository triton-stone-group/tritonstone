import {groupDefinitions,protectedViews,sharedFiles,availableGrants,defaultGrants,normalizeGrants} from './permissions.mjs?v=equipment-unified261231j';
const GRAPH='https://graph.microsoft.com/v1.0';
const TENANT='55bb229b-0a24-496b-bc7d-cf904d95086a';
const OWNER='thumphrey@tritonstone.com';
const OWNER_DRIVE='b!Ui8AVCnB9UeuKopw8Gsptd3QzsL-1JNBpyeT4L6baUffUGza1QWNRbX7sqOg_047';
const FILE='Triton Portal Access - Asset Operator.json';
const ACCESS_ITEM='01QUAJLDI3J63HEMQF7JCZCZ5YUI34YFBI';
const ownPath='/me/drive/items/'+encodeURIComponent(ACCESS_ITEM);
const accessPath='/drives/'+encodeURIComponent(OWNER_DRIVE)+'/items/'+encodeURIComponent(ACCESS_ITEM);
const workEmail=v=>/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@tritonstone\.com$/i.test(String(v||''));
const fold=v=>String(v||'').trim().toLowerCase();
const guid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v||''));
const ownItem=id=>'/me/drive/items/'+encodeURIComponent(id);
const sharedItem=id=>'/drives/'+encodeURIComponent(OWNER_DRIVE)+'/items/'+encodeURIComponent(id);

async function graph(path,token,signal,init={}){
  const url=path.startsWith('https://')?new URL(path):new URL(GRAPH+path);
  if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith('/v1.0/'))throw Error('Unexpected Microsoft Graph address.');
  const response=await fetch(url.href,{...init,headers:{Authorization:'Bearer '+token,...init.headers},cache:'no-store',signal});
  signal?.throwIfAborted();
  return response;
}
async function json(path,token,signal,init={}){
  const res=await graph(path,token,signal,init);
  if(!res.ok)throw Error('Microsoft Graph returned '+res.status+'.');
  return res.status===204?null:res.json();
}
async function pages(path,token,signal){
  const result=[];let next=path;
  for(let i=0;next&&i<20;i++){
    const data=await json(next,token,signal);if(!Array.isArray(data.value))throw Error('Microsoft permissions response was incomplete.');
    result.push(...data.value);next=data['@odata.nextLink'];
  }
  if(next)throw Error('Permission roster too large to verify safely.');
  return result;
}
export function directNamedRead(p){
  // Do not accept anonymous, organization-wide, group, inherited or write permissions.
  if(!p||(p.inheritedFrom&&Object.keys(p.inheritedFrom).length>0)||p.link||!Array.isArray(p.roles)||p.roles.length!==1||p.roles[0]!=='read')return false;
  if(p.expirationDateTime&&(!Number.isFinite(Date.parse(p.expirationDateTime))||Date.parse(p.expirationDateTime)<=Date.now()))return false;
  const ident=p.grantedToV2||p.grantedTo;
  return !!(ident?.user||ident?.siteUser)&&!ident.group&&!ident.siteGroup;
}
function identity(p){
  const i=p.grantedToV2||p.grantedTo||{};
  const user=i.user||{}, site=i.siteUser||{};
  const login=String(site.loginName||'').split('|').at(-1);
  return {id:guid(user.id)?fold(user.id):'',email:fold(user.email||site.email||(workEmail(login)?login:'')||p.invitation?.email),name:user.displayName||site.displayName||''};
}
export function matchesViewer(p,account){
  if(!directNamedRead(p)||fold(account?.tenantId)!==TENANT||!workEmail(account?.username)||!guid(account?.localAccountId))return false;
  const who=identity(p);
  // An ID disagreement never falls back to a matching email.
  return who.id?who.id===fold(account.localAccountId):!!who.email&&who.email===fold(account.username);
}
// Microsoft protects this file with named read-only grants. Its private roster also
// binds the grant to the immutable directory object ID; readers need no permission
// to enumerate sharing permissions (Graph does not guarantee that to non-owners).
async function readPrivateRoster(item,signal){
  const value=item['@microsoft.graph.downloadUrl'];
  if(!value||new URL(value).protocol!=='https:')throw Error('ROSTER_DOWNLOAD_UNAVAILABLE');
  const download=await fetch(value,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});
  if(!download.ok)throw Error('ROSTER_DOWNLOAD_'+download.status);
  const data=await download.json();
  if(data.schema!==2||data.tenant!==TENANT||!Array.isArray(data.operatorIds)||!data.operatorIds.every(guid))throw Error('ROSTER_FORMAT');
  const ids=new Set(data.operatorIds.map(fold)),grants=new Map();
  if(data.grants!==undefined){
    if(!data.grants||typeof data.grants!=='object'||Array.isArray(data.grants))throw Error('ROSTER_FORMAT');
    for(const [id,value] of Object.entries(data.grants)){
      if(!guid(id)||!ids.has(fold(id)))throw Error('ROSTER_FORMAT');
      grants.set(fold(id),normalizeGrants(value));
    }
  }
  const shares=new Map();
  if(data.shares!==undefined){
    if(!data.shares||typeof data.shares!=='object'||Array.isArray(data.shares))throw Error('ROSTER_FORMAT');
    for(const [id,entries] of Object.entries(data.shares)){
      if(!guid(id)||!ids.has(fold(id))||!entries||typeof entries!=='object'||Array.isArray(entries))throw Error('ROSTER_FORMAT');
      const owned={};
      for(const [key,entry] of Object.entries(entries)){
        if(!Object.hasOwn(sharedFiles,key)||!entry||typeof entry.itemId!=='string'||typeof entry.permissionId!=='string'||typeof entry.managed!=='boolean'||!entry.itemId||!entry.permissionId)throw Error('ROSTER_FORMAT');
        owned[key]={itemId:entry.itemId,permissionId:entry.permissionId,managed:entry.managed};
      }
      shares.set(fold(id),owned);
    }
  }
  ids.grants=grants;ids.shares=shares;return ids;
}
export async function resolveViewerAccess(account,token,signal,{details=false}={}){
  if(fold(account?.tenantId)!==TENANT||!workEmail(account?.username)||!guid(account?.localAccountId))return false;
  const response=await graph(accessPath,token,signal);
  if(!response.ok)throw Error('ROSTER_ACCESS_'+response.status);
  const item=await response.json();
  if(item.name!==FILE||!item.file||item.id!==ACCESS_ITEM||item.parentReference?.driveId!==OWNER_DRIVE)throw Error('ROSTER_IDENTITY');
  const roster=await readPrivateRoster(item,signal),id=fold(account.localAccountId);
  if(!roster.has(id))return false;
  return details?{grants:roster.grants.get(id)||defaultGrants(account.username),sources:Object.fromEntries(Object.entries(roster.shares.get(id)||{}).map(([key,entry])=>[key,entry.itemId]))}:true;
}
async function syncPrivateRoster(token,signal,{item,viewers,manifest},update){
  ensureOwned(item);
  const ids=viewers.map(v=>v.id);
  if(!ids.every(guid)||!item.eTag)throw Error('The Microsoft roster contains an unverified employee or version.');
  if(!manifest)throw Error('The current sign-in roster must be verified before changing permissions.');
  const grants=Object.fromEntries(viewers.map(v=>[fold(v.id),normalizeGrants(update?.id===fold(v.id)?update.grants:manifest.grants?.get(fold(v.id))||defaultGrants(v.email))]));
  const shares=Object.fromEntries(viewers.map(v=>[fold(v.id),update?.id===fold(v.id)&&update.shares!==undefined?update.shares:manifest.shares?.get(fold(v.id))||{}]));
  const body=JSON.stringify({schema:2,tenant:TENANT,operatorIds:[...new Set(ids.map(fold))].sort(),grants,shares});
  await json(ownItem(item.id)+'/content',token,signal,{method:'PUT',headers:{'Content-Type':'application/json','If-Match':item.eTag},body});
  const fresh=await readAccess(token,signal), actual=fresh.manifest;
  if(!actual||actual.size!==ids.length||ids.some(id=>!actual.has(fold(id))||JSON.stringify(actual.grants?.get(fold(id)))!==JSON.stringify(grants[fold(id)])))throw Error('The private sign-in roster update could not be verified.');
  if(ids.some(id=>JSON.stringify(actual.shares?.get(fold(id))||{})!==JSON.stringify(shares[fold(id)])))throw Error('Source sharing metadata could not be verified.');
  return fresh;
}
// Only explicitly cataloged company-operation JSON files, not folders or the owner mailbox.
async function sourceItem(key,token,signal){
 const name=sharedFiles[key];if(!name)throw Error('Unexpected source grant.');
 const item=await json('/me/drive/root:/'+['Triton Management Portal','_System Administration',name].map(encodeURIComponent).join('/'),token,signal);
 if(item.name!==name||!item.id||!item.file||item.parentReference?.driveId!==OWNER_DRIVE)throw Error('Cannot verify the exact '+name+' source file.');
 return item;
}
const sourcePermission=(p,id)=>directNamedRead(p)&&identity(p).id===id;
const sourcePath=name=>'/me/drive/root:/'+['Triton Management Portal','_System Administration',name].map(encodeURIComponent).join('/');
const mapFile=sharedFiles['asset:locations'];
const mapFields=Object.freeze(['Branch','Code','City','State','Address','Region','Type','Status','Photo URL','Latitude','Longitude']);
export function makeBranchMap(records){
 if(!Array.isArray(records)||!records.length)throw Error('Branch directory is empty or invalid; the shared map was not replaced.');
 return {schema:1,records:records.map((record,index)=>{
  if(!record||!record.values||typeof record.values!=='object')throw Error('Invalid branch record.');
  const values=Object.fromEntries(mapFields.map(key=>[key,String(record.values[key]??'')]));
  if(values['Photo URL']){try{const url=new URL(values['Photo URL']);if(url.protocol!=='https:'||url.username||url.password||[...url.searchParams.keys()].some(k=>/^(?:access_token|token|sig|authkey|key|api_key|client_secret)$/i.test(k)))values['Photo URL']='';}catch{values['Photo URL']='';}}
  return {id:'branch-'+(index+1),values};
 })};
}
async function readExactCompanyFile(item,expected,signal){
 if(item.name!==expected||!item.id||!item.file||item.parentReference?.driveId!==OWNER_DRIVE||!item.eTag)throw Error('Cannot verify the exact '+expected+' file.');
 const url=item['@microsoft.graph.downloadUrl'];
 if(!url||new URL(url).protocol!=='https:')throw Error('Company file download unavailable.');
 const response=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});
 if(!response.ok)throw Error('Company file download failed.');
 return response.json();
}
// Only owner-drive map data is written. Explicitly allowlist location fields; never publish the private branch directory.
export async function publishLocationsMap(token,signal){
 const directory=await json(sourcePath('operations-branches.json'),token,signal);
 const data=await readExactCompanyFile(directory,'operations-branches.json',signal);
 const projected=makeBranchMap(data.records),body=JSON.stringify(projected);
 const path=sourcePath(mapFile);
 const existing=await graph(path,token,signal);
 if(existing.ok){
  const item=await existing.json(),old=await readExactCompanyFile(item,mapFile,signal);
  const roster=await readAccess(token,signal);
  if(!roster.manifest)throw Error('Verify the access roster before updating the shared map.');
  const allowed=new Set(roster.viewers.filter(v=>roster.manifest.has(fold(v.id))&&(roster.manifest.grants.get(fold(v.id))||defaultGrants(v.email)).includes('asset:locations')).map(v=>fold(v.id)));
  const permissions=await pages(ownItem(item.id)+'/permissions',token,signal);
  if(permissions.some(p=>!p.roles?.includes('owner')&&(!directNamedRead(p)||!allowed.has(identity(p).id))))throw Error('The map has unexpected Microsoft file sharing. Review access before updating it.');
  if(JSON.stringify(old)===body)return {item,records:projected.records.length};
  await json(ownItem(item.id)+'/content',token,signal,{method:'PUT',headers:{'Content-Type':'application/json','If-Match':item.eTag},body});
 }else if(existing.status===404){
  const parent=directory.parentReference?.id;
  if(!parent)throw Error('The private branch storage folder could not be verified.');
  const parentPermissions=await pages(ownItem(parent)+'/permissions',token,signal);
  if(parentPermissions.some(p=>!p.roles?.includes('owner')))throw Error('The branch storage folder is shared; the map was not created. Review private folder permissions.');
  await json(path+':/content?@microsoft.graph.conflictBehavior=fail',token,signal,{method:'PUT',headers:{'Content-Type':'application/json','If-None-Match':'*'},body});
 }else throw Error('Locations map could not be verified ('+existing.status+').');
 const item=await sourceItem('asset:locations',token,signal);
 const actual=await readExactCompanyFile(item,mapFile,signal);
 if(JSON.stringify(actual)!==body)throw Error('The shared Locations map update could not be verified.');
 return {item,records:projected.records.length};
}

export async function verifySourceShares(token,signal,person,values,previous,created){
 const id=fold(person.id),shares={...previous};
 for(const key of values.filter(x=>Object.hasOwn(sharedFiles,x))){
   const item=await sourceItem(key,token,signal),path=ownItem(item.id)+'/permissions';
   const before=await pages(path,token,signal);
   let match=before.find(p=>sourcePermission(p,id));
   if(match){shares[key]={itemId:item.id,permissionId:match.id,managed:key==='asset:locations'||(previous[key]?.itemId===item.id&&previous[key]?.permissionId===match.id&&previous[key]?.managed===true)};continue;}
   // Never modify a broader grant; add only a named, read-only permission without email.
   await json(ownItem(item.id)+'/invite',token,signal,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipients:[{objectId:id}],roles:['read'],requireSignIn:true,sendInvitation:false,retainInheritedPermissions:true})});
   match=(await pages(path,token,signal)).find(p=>sourcePermission(p,id));
   if(!match?.id)throw Error('Microsoft did not verify the named read permission for '+item.name+'. Review the file sharing before retrying.');
   shares[key]={itemId:item.id,permissionId:match.id,managed:true};created[key]=shares[key];
 }
 return shares;
}
export async function removeManagedShares(token,signal,person,shares,keep){
 const remaining={...shares},id=fold(person.id);
 for(const [key,entry] of Object.entries(shares)){
   if(keep.includes(key))continue;
   if(entry.managed){
     const item=await sourceItem(key,token,signal);
     if(item.id!==entry.itemId)throw Error('Source identity changed; review the old file sharing manually.');
     const path=ownItem(item.id)+'/permissions',permissions=await pages(path,token,signal);
     const exact=permissions.find(p=>p.id===entry.permissionId);
     if(exact&&!sourcePermission(exact,id))throw Error('A source grant changed. Review file sharing manually.');
     if(exact){await json(path+'/'+encodeURIComponent(exact.id),token,signal,{method:'DELETE'});
       if((await pages(path,token,signal)).some(p=>p.id===exact.id))throw Error('Source grant removal was not verified.');}
   }
   delete remaining[key];
 }
 return remaining;
}
function safeRoster(permissions){
  for(const p of permissions){
    if(p.roles?.includes('owner'))continue;
    if(!directNamedRead(p))throw Error('This access file has an inherited, link-based, group or non-read permission. Review Microsoft sharing settings before adding or removing users.');
  }
  const owners=permissions.filter(p=>p.roles?.includes('owner'));
  if(owners.length!==1||identity(owners[0]).email!==OWNER)throw Error('The Microsoft access file owner could not be verified.');
  const viewers=permissions.filter(directNamedRead).map(p=>({...identity(p),permissionId:p.id}));
  return viewers;
}
function ensureOwned(item){
  if(item.name!==FILE||!item.file||item.id!==ACCESS_ITEM||item.parentReference?.driveId!==OWNER_DRIVE)throw Error('The private access file cannot be verified.');
  return item;
}
async function readAccess(token,signal){
  const response=await graph(ownPath,token,signal);
  if(response.status===404)throw Error('Private access roster unavailable. Contact the portal owner.');
  if(!response.ok)throw Error('Could not read the private access roster ('+response.status+').');
  const item=ensureOwned(await response.json());
  const permissions=await pages(ownItem(item.id)+'/permissions',token,signal);
  let manifest=null;try{manifest=await readPrivateRoster(item,signal)}catch(e){signal?.throwIfAborted();}
  return {item,viewers:safeRoster(permissions),manifest};
}
async function ensureAccess(token,signal){return readAccess(token,signal);}
function ui(parent,tag,value='',cls=''){const n=document.createElement(tag);n.textContent=value;n.className=cls;parent.append(n);return n;}
export async function mountUserAccess(view,{account,signal,getReadToken,getWriteToken,getDirectoryToken,getActivity,isCurrent,startImpersonator}){
  if(fold(account?.username)!==OWNER||fold(account?.tenantId)!==TENANT||!isCurrent())return;
  const check=()=>{signal.throwIfAborted();if(!isCurrent())throw Error('Administrator session changed.');};
  const sheet=ui(view,'section','','access-workspace');
  const style=ui(sheet,'style');
  style.textContent=`
  .access-workspace{display:grid;gap:16px;max-width:1300px;margin:0 auto;color:#152f4c;font-size:14px}
  .access-workspace [hidden]{display:none!important}
  .access-entra,.access-workspace .access-name{font-size:.93rem;font-weight:700;color:#174d82;background:transparent;border:0;border-radius:4px;text-decoration:underline;text-underline-offset:3px;padding:2px 0;min-height:0;text-align:left}
  .grant-panel{border:1px solid #c9d5e4;padding:14px;border-radius:9px;background:#f7faff;margin:12px 0;color:#18324d}
  .grant-panel summary{cursor:pointer;font-weight:700;color:#174d82;padding:4px 0}.grant-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}
  .grant-module{border:1px solid #d4e0ec;border-radius:7px;padding:12px;background:white}.grant-option{display:flex;gap:8px;align-items:center;padding:5px 0;font-size:.93rem;color:#18324d}.grant-option input{width:16px;height:16px;accent-color:#2463aa;flex:none}.grant-option small{color:#64748b;margin-left:auto;font-size:.73rem;white-space:nowrap}.grant-tabs{padding-left:18px}.grant-all{border-bottom:1px solid #dce4ed;margin-bottom:6px}.grant-module>strong{display:block;margin:4px 0 8px}@media(max-width:720px){.grant-grid{grid-template-columns:1fr}}
  .access-workspace h1,.access-workspace h2,.access-workspace h3,.access-workspace p{margin:0;color:inherit}
  .access-workspace .access-header{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;color:#f1f7ff}.access-header p{font-size:15px;color:#c6d9f6!important;margin-top:8px;max-width:720px}
  .access-workspace .access-panel{background:#f7fbff;border:1px solid #d1deed;border-radius:12px;padding:18px 20px;display:grid;gap:12px;min-width:0}
  .access-workspace .access-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
  .access-workspace .access-stat{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #d6e1ee;border-radius:9px;padding:12px 14px;color:#184068;min-width:0}
  .access-workspace .access-stat-copy{display:grid;gap:3px;min-width:0}
  .access-workspace .access-gauge{display:grid;place-items:center;flex-shrink:0;width:58px;height:58px;border-radius:50%;background:conic-gradient(#19845e var(--usage,0%),#dde7f1 0);position:relative}
  .access-workspace .access-gauge::before{content:'';position:absolute;inset:7px;border-radius:50%;background:#fff}
  .access-workspace .access-gauge span{position:relative;font-size:12px;color:#28516f;font-weight:800}
  .access-workspace .access-kicker{font-size:12px;color:#bed6eb}
  .access-workspace .access-live{display:flex;align-items:center;gap:8px;white-space:normal;color:#d4e7fb;font-size:13px}
  .access-workspace .access-live-dot{width:9px;height:9px;border-radius:50%;background:#57c89b;box-shadow:0 0 0 3px #57c89b28;flex:none}
  .access-workspace .access-live-dot.paused{background:#f0c572;box-shadow:none}
  .access-workspace .access-stat strong{font-size:27px;line-height:1.1;color:#123657}.access-stat span{font-size:14px;font-weight:600}
  .access-workspace .access-row{display:grid;grid-template-columns:minmax(170px,1.3fr) minmax(100px,.7fr) minmax(90px,.6fr) minmax(160px,1.1fr) minmax(145px,1fr) auto;gap:10px;align-items:center;padding:14px 4px;border-bottom:1px solid #dbe5ef}
  .access-workspace .access-row.candidate{grid-template-columns:minmax(180px,1.4fr) minmax(100px,1fr) minmax(110px,1fr) auto}
  .access-row:last-child{border-bottom:0}.access-workspace .access-person{display:grid;gap:3px;overflow-wrap:anywhere}
  .access-person small,.access-muted{font-size:13px;color:#526b82!important}.access-cell{font-size:14px;line-height:1.45}
  .access-workspace .access-badge{background:#d9eadd;border:1px solid #b6d6bd;color:#224d2b!important;border-radius:99px;font-weight:700;padding:5px 10px;display:inline-block;width:max-content}
  .access-workspace .access-session{display:grid;gap:5px;justify-items:start;min-width:0}
  .access-workspace .access-session .access-badge{max-width:100%;width:auto;white-space:normal;font-size:13px;line-height:1.35}
  .access-workspace .access-badge.pending{background:#fff0cf;border-color:#ead5a4;color:#76531b!important}
  .access-workspace .access-badge.unknown{background:#e5eaf1;border-color:#ccd7e5;color:#435770!important}
  .access-workspace .access-badge.recent{background:#d7eddf;border-color:#aed7bd;color:#16552f!important}
  .access-workspace .access-session small{font-size:12px;color:#526b82;line-height:1.4}
  .access-workspace button{border:1px solid #c2d1e2;background:#fff;color:#1b4267;border-radius:6px;padding:8px 12px;font-size:13px;font-weight:650;cursor:pointer;white-space:normal}
  .access-workspace button:hover{background:#edf4fc;border-color:#85a9cc}
  .access-workspace button.primary{background:#1e4e80;color:white;border-color:#1e4e80}.access-workspace button.danger{background:white;color:#8d2630;border-color:#e1c3c7}.access-workspace button:disabled{opacity:.55;cursor:not-allowed}
  .access-workspace button.activity-link{border:0;background:transparent;padding:8px 4px;color:#164e81;text-decoration:underline;text-underline-offset:3px}
  .access-workspace .access-row.selected{background:#e9f1fc}
  .access-workspace .access-detail{border-top:3px solid #2f679a}
  .access-workspace .access-title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
  .access-workspace .activity-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
  .access-workspace .activity-stat{background:#eff4fa;border:1px solid #d6e0ec;border-radius:7px;padding:10px;display:grid;gap:4px}
  .access-workspace .activity-stat strong{font-size:20px;color:#123657;overflow-wrap:anywhere}
  .access-workspace .activity-stat span{font-size:12px;color:#526b82}
  .access-workspace .activity-timeline{display:grid;gap:0;border:1px solid #d9e2ec;border-radius:8px;overflow:hidden;max-height:340px;overflow-y:auto}
  .access-workspace .activity-entry{display:grid;grid-template-columns: minmax(130px,1fr) minmax(160px,1fr);align-items:center;padding:10px 12px;border-bottom:1px solid #dce5ef;gap:8px}
  .access-workspace .activity-entry:last-child{border-bottom:0}
  .access-workspace .activity-entry time{font-size:13px;color:#3d5773}
  .access-workspace select{background:white;color:#183758;border:1px solid #b7c9de;border-radius:6px;padding:8px 10px;font-size:13px}
  .access-workspace input:not([type=checkbox]):not([type=radio]){background:white;color:#142e4d;border:1px solid #a5bbd4;border-radius:9px;padding:10px 12px;font-size:15px;min-width:0;width:100%}
  .access-workspace .access-field{display:grid;gap:6px;flex:1 1 260px}.access-field label{font-size:14px;font-weight:700}
  .access-workspace .access-form-row{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}.access-workspace .access-toolbar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .access-workspace .access-status{font-size:14px;line-height:1.5;color:#244660;white-space:pre-wrap}.access-workspace .access-status.error{color:#962e35!important}
  @media(max-width:1100px){.access-workspace .access-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.access-workspace .access-row,.access-workspace .access-row.candidate{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.access-workspace .access-person,.access-workspace .access-session{grid-column:1/-1}.access-workspace .access-row.header{display:none}}
  @media(max-width:560px){.access-workspace .access-panel{padding:12px}.access-workspace .access-stat{padding:9px;gap:6px}.access-workspace .access-gauge{width:44px;height:44px}.access-workspace .activity-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.access-workspace .activity-entry{grid-template-columns:1fr}.access-workspace .access-stat strong{font-size:22px}}

  /* Enterprise access console: compact metrics, control strip and a real roster grid. */
  .access-workspace{max-width:1500px;gap:14px;font-size:14px}
  .access-workspace .access-header{padding:4px 2px 6px;align-items:center}
  .access-workspace .access-header h1{font-size:clamp(1.55rem,2.3vw,2rem);font-weight:720;letter-spacing:-.025em}
  .access-workspace .access-header p{margin-top:4px;font-size:.89rem}
  .access-workspace .access-live{font-size:.8rem;gap:7px}
  .access-workspace .access-live-dot{width:7px;height:7px;box-shadow:none}
  .access-workspace .access-panel{padding:16px 20px;border-radius:8px;background:#fbfdff;gap:13px}
  .access-workspace .access-summary-panel{padding:0;background:#173351;border:1px solid #4c6686;overflow:hidden}
  .access-workspace .access-stats{gap:0;grid-template-columns:repeat(4,minmax(0,1fr))}
  .access-workspace .access-stat{position:relative;display:flex;align-items:stretch;flex-direction:column;justify-content:center;gap:7px;border:0;border-right:1px solid #4a6281;border-radius:0;padding:17px 23px;background:transparent;color:#dce9f7;min-height:100px}
  .access-workspace .access-stat:last-child{border-right:0}
  .access-workspace .access-stat-copy{gap:4px;order:0}
  .access-workspace .access-stat strong{font-size:31px;line-height:1;color:#fff;font-weight:670;letter-spacing:-.025em;font-variant-numeric:tabular-nums}
  .access-workspace .access-stat-copy span{color:#ccdaea;font-size:.78rem;font-weight:500}
  .access-workspace .access-gauge{order:1;display:block;border-radius:2px;width:calc(100% - 39px);height:4px;background:#45617e;margin:1px 0 3px}
  .access-workspace .access-gauge::before{inset:0 auto 0 0;width:var(--usage,0%);border-radius:2px;background:#63c7ad}
  .access-workspace .access-gauge span{position:absolute;inset:-8px auto auto calc(100% + 7px);font-size:11px;font-weight:650;color:#cfdfec;white-space:nowrap;font-variant-numeric:tabular-nums}
  .access-workspace .access-roster{padding:0;gap:0;overflow:hidden}
  .access-workspace .access-roster-heading{padding:16px 20px 13px;border-bottom:1px solid #dce5ef}
  .access-workspace .access-roster-heading h2{font-size:1.13rem;font-weight:700;letter-spacing:-.013em}
  .access-workspace .access-roster-heading .access-toolbar{gap:7px}
  .access-workspace .access-roster-controls{padding:10px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:#f3f7fb;border-bottom:1px solid #dce5ef}
  .access-workspace .access-roster-status{display:flex;flex-wrap:wrap;align-items:center;gap:5px 14px;padding:10px 20px;border-bottom:1px solid #dce5ef;background:#f9fbfd}
  .access-workspace .access-roster-status .access-status{font-size:.81rem;font-weight:650}
  .access-workspace .access-roster-status .access-muted{font-size:.77rem}
  .access-workspace .access-roster-filter{display:flex;gap:10px;align-items:center;flex-wrap:wrap;flex:1;min-width:0}
  .access-workspace .access-roster-filter input{width:min(280px,100%);height:34px;min-height:34px;border-radius:5px;padding:6px 10px;font-size:.84rem;background:#fff}
  .access-workspace .access-roster-count{font-size:.77rem;color:#526b82;font-variant-numeric:tabular-nums;white-space:nowrap}
  .access-workspace .access-table-scroller{overflow-x:auto;min-width:0}
  .access-workspace .access-table{min-width:840px}
  .access-workspace .access-table .access-row{grid-template-columns:minmax(188px,1.3fr) minmax(116px,.76fr) minmax(112px,.7fr) minmax(160px,1.12fr) minmax(164px,1fr) minmax(83px,.42fr);gap:14px;padding:12px 20px;min-height:65px;align-items:center}
  .access-workspace .access-table .access-row.header{display:grid;min-height:34px;padding-block:9px;background:#e8eff7;color:#486078;font-size:.73rem;font-weight:700;letter-spacing:.02em;text-transform:uppercase;border-bottom:1px solid #c8d5e5}
  .access-workspace .access-table .access-row:nth-child(odd):not(.header){background:#f7faff}
  .access-workspace .access-table .access-row:hover:not(.header),.access-workspace .access-table .access-row.selected{background:#eaf2fc}
  .access-workspace .access-table .access-person,.access-workspace .access-table .access-session{grid-column:auto}
  .access-workspace .access-person{gap:2px}
  .access-workspace .access-person small,.access-workspace .access-session small{color:#536b82!important;font-size:.75rem}
  .access-workspace .access-cell{font-size:.83rem;font-variant-numeric:tabular-nums}
  .access-workspace .access-badge,.access-workspace .access-badge.pending,.access-workspace .access-badge.unknown,.access-workspace .access-badge.recent{display:inline-flex;align-items:center;gap:6px;background:transparent;border:0;border-radius:0;padding:0;font-size:.78rem;line-height:1.35;font-weight:650;color:#246342!important}
  .access-workspace .access-badge::before{content:'';width:7px;height:7px;border-radius:50%;background:#318260;flex:none}
  .access-workspace .access-badge.pending{color:#8a6017!important}.access-workspace .access-badge.pending::before{background:#cb9434}
  .access-workspace .access-badge.unknown{color:#65778a!important}.access-workspace .access-badge.unknown::before{background:#8594a6}
  .access-workspace .access-badge.recent{color:#17633c!important}
  .access-workspace .access-session{gap:3px}
  .access-workspace button,.access-workspace select,.access-workspace .access-entra{min-height:34px;padding:6px 11px;border-radius:5px;font-size:.8rem;font-weight:600;line-height:1.3;white-space:normal}
  .access-workspace button.primary{background:#234d80;border-color:#234d80;color:#fff}
  .access-workspace button.primary:hover{background:#1b3e68;border-color:#1b3e68}
  .access-workspace button.access-name{min-height:0;padding:0;background:transparent;color:#164c80;border:0;font-size:.88rem;font-weight:700;text-decoration:none}
  .access-workspace button.access-name:hover,.access-workspace button.activity-link:hover{text-decoration:underline;text-underline-offset:3px;background:transparent}
  .access-workspace button.activity-link{min-height:28px;padding:3px 0;text-align:left;border:0;background:transparent;font-size:.79rem;font-weight:650;text-decoration:none;color:#1b527f}
  .access-workspace .access-admin-note{border-top:1px solid #dce5ef;padding:10px 20px;color:#51677e;font-size:.78rem}
  .access-workspace .access-admin-note summary{cursor:pointer;font-weight:650;color:#355775}
  .access-workspace .access-admin-note p{padding-top:6px;color:#51677e}
  .access-workspace .access-entra{display:inline-flex;align-items:center;justify-content:center;min-height:34px;text-decoration:none;border:1px solid #c3d0df;background:#fff;color:#345674}
  .access-workspace .access-entra:hover{background:#edf4fc}
  .access-workspace .access-detail{border-top:2px solid #2f679a;gap:16px}
  .access-workspace .access-detail h2{font-size:1.18rem}
  .access-workspace .activity-stats{gap:0;border:1px solid #d6e1ee;border-radius:6px;overflow:hidden}
  .access-workspace .activity-stat{background:#f6f9fd;border:none;border-right:1px solid #d6e1ee;border-bottom:1px solid #d6e1ee;border-radius:0;padding:13px}
  .access-workspace .activity-stat strong{font-size:1rem;font-weight:680;font-variant-numeric:tabular-nums}
  .access-workspace .grant-panel{border-radius:5px;margin:0;background:#fff}
  .access-workspace .grant-module{border-radius:4px}
  .access-workspace .grant-option input{min-height:0}

  /* Permission controls are intentionally excluded from the full-width text-input styles. */
  #view .access-workspace .grant-panel{min-width:0;max-width:100%;box-sizing:border-box;padding:14px 16px}
  #view .access-workspace .grant-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));align-items:start;gap:12px;margin:12px 0;min-width:0;max-width:100%}
  #view .access-workspace .grant-module{min-width:0;max-width:100%;padding:10px 12px;box-sizing:border-box;background:#fff;border:1px solid #d2deeb;border-radius:7px}
  #view .access-workspace .grant-option{box-sizing:border-box;display:grid;grid-template-columns:20px minmax(0,1fr);align-items:center;gap:3px 10px;min-height:36px;min-width:0;max-width:100%;width:100%;padding:5px 6px;margin:0;color:#1c3a56;font-size:14px;line-height:1.35;cursor:pointer;border-radius:4px;text-align:left}
  #view .access-workspace .grant-option:has(input:checked){background:#eef5fc}
  #view .access-workspace .grant-option:hover{background:#e8f0fa}
  #view .access-workspace .grant-option input[type=checkbox]{appearance:auto;box-sizing:border-box;display:block;grid-column:1;grid-row:1;width:18px!important;min-width:18px!important;max-width:18px!important;height:18px!important;min-height:18px!important;max-height:18px!important;flex:none;justify-self:start;align-self:center;margin:0!important;padding:0!important;border:0;border-radius:2px;accent-color:#2762a8;color-scheme:light;cursor:pointer}
  #view .access-workspace .grant-option>span,#view .access-workspace .grant-option>strong{grid-column:2;min-width:0;max-width:100%;display:block;white-space:normal;overflow-wrap:anywhere;text-align:left}
  #view .access-workspace .grant-option>small{grid-column:2;align-self:start;justify-self:start;display:block;margin:0;min-width:0;max-width:100%;white-space:normal;color:#536e85;font-size:11px;line-height:1.3}
  #view .access-workspace .grant-tabs{display:grid;gap:3px;padding:4px 0 0;min-width:0}
  #view .access-workspace .grant-all{grid-template-columns:20px minmax(0,1fr) auto;padding:7px 6px 10px;border-bottom:1px solid #d6e2f0;border-radius:0;margin-bottom:4px;min-height:42px;font-weight:700}
  #view .access-workspace .grant-all>small{grid-column:3;grid-row:1;align-self:center;justify-self:end;font-size:11px;padding:3px 6px;border:1px solid #ccdcec;border-radius:4px;color:#345672;background:#f4f8fc;white-space:nowrap;font-variant-numeric:tabular-nums}
  #view .access-workspace .grant-toolbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:9px;padding:10px 12px;margin:12px 0 0;border:1px solid #d5e1ed;border-radius:5px;background:#f5f8fc}
  #view .access-workspace .grant-toolbar .grant-summary-count{font-weight:650;font-size:13px;color:#244d77}
  #view .access-workspace .grant-toolbar-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  #view .access-workspace .grant-module.grant-protected{background:#f5f8fc;color:#405972}
  #view .access-workspace .grant-protected h3{font-size:13px;font-weight:700;margin:7px 0 2px}
  #view .access-workspace .grant-protected p{font-size:12px;line-height:1.45;overflow-wrap:anywhere}
  @media(max-width:650px){#view .access-workspace .grant-panel{padding:10px}#view .access-workspace .grant-grid{grid-template-columns:minmax(0,1fr)}#view .access-workspace .grant-toolbar{padding:9px}#view .access-workspace .grant-option{min-height:42px}}

  .access-workspace .access-no-results{padding:22px;color:#58718a;font-size:.86rem}
  @media(max-width:850px){.access-workspace .access-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.access-workspace .access-stat{padding:15px;min-height:86px}.access-workspace .access-stat:nth-child(2){border-right:0}.access-workspace .access-stat:nth-child(-n+2){border-bottom:1px solid #4a6281}.access-workspace .access-roster-heading,.access-workspace .access-roster-controls,.access-workspace .access-roster-status,.access-workspace .access-admin-note{padding-inline:12px}.access-workspace .access-stat strong{font-size:26px}}
  `;
  const head=ui(sheet,'header','','access-header'),headText=ui(head,'div');
  ui(headText,'h1','User Access');ui(headText,'p','Manage employee access and monitor portal sessions.');
  const live=ui(head,'div','','access-live'),liveDot=ui(live,'span','','access-live-dot'),liveText=ui(live,'span','Connecting…');
  const roleCard=ui(sheet,'section','','access-panel access-summary-panel'),stats=ui(roleCard,'div','','access-stats');
  let gauge,gaugeText;
  const tiles=['Active / recently seen','Approved accounts','Sign-ins today','Sign-outs today'].map((t,index)=>{const d=ui(stats,'div','','access-stat');if(index===0){gauge=ui(d,'div','','access-gauge');gaugeText=ui(gauge,'span','—');}
    const copy=ui(d,'div','','access-stat-copy');const v=ui(copy,'strong','—');ui(copy,'span',t);return v;});
  const roster=ui(sheet,'section','','access-panel access-roster'),toolbar=ui(roster,'div','','access-toolbar access-roster-heading');
  ui(toolbar,'h2','Access roster');const actions=ui(toolbar,'div','','access-toolbar'),refresh=ui(actions,'button','Refresh'),addToggle=ui(actions,'button','Add employee','primary');
  const syncMap=ui(actions,'button','Sync Locations map');syncMap.title='Update the read-only branch map for every approved Locations user';
  const entra=ui(actions,'a','Microsoft approvals','access-entra');entra.href='https://entra.microsoft.com/#view/Microsoft_AAD_IAM/ManagedAppMenuBlade/~/Permissions/appId/24b7adfe-8225-4789-8449-67b5b0056f11/objectId/8b75432a-2769-45d3-9e5c-dd803ac6e13d';entra.target='_blank';entra.rel='noopener noreferrer';entra.title='Open Entra: Enterprise apps > Admin consent requests';
  const filterRow=ui(roster,'div','','access-roster-controls'),filterHost=ui(filterRow,'div','','access-roster-filter');
  const rosterSearch=ui(filterHost,'input');rosterSearch.type='search';rosterSearch.placeholder='Search employees…';rosterSearch.setAttribute('aria-label','Search employee access roster');
  const rosterCount=ui(filterHost,'span','','access-roster-count');
  const statusStrip=ui(roster,'div','','access-roster-status');
  const status=ui(statusStrip,'p','Reading Microsoft access permissions…','access-status');status.setAttribute('role','status');
  const activityStatus=ui(statusStrip,'p','Checking session activity…','access-muted');
  const tableScroll=ui(roster,'div','','access-table-scroller'),results=ui(tableScroll,'div','','access-table');results.setAttribute('role','table');results.setAttribute('aria-label','Employee access roster');
  const consentDetails=ui(roster,'details','','access-admin-note');ui(consentDetails,'summary','Microsoft consent and access policy');ui(consentDetails,'p','Microsoft app consent was verified on December 31, 2026. Existing delegated permissions have organization-wide admin consent. Named employees must still have their work account and private roster grant.');
  const detail=ui(sheet,'section','','access-panel access-detail');detail.hidden=true;
  const add=ui(sheet,'section','','access-panel');add.hidden=true;
  addToggle.onclick=()=>{add.hidden=!add.hidden;addToggle.textContent=add.hidden?'Add employee':'Hide employee form';if(!add.hidden)add.scrollIntoView({behavior:'smooth',block:'nearest'});};ui(add,'h2','Add a person');ui(add,'p','Find a Triton employee by work email. New employees start with standard Asset Management access. Click their name after adding them to choose individual sections and approved company-file access. Owner-only tools and private files stay protected.','access-muted');
  const form=ui(add,'div','','access-form-row'),field=ui(form,'div','','access-field'),emailLabel=ui(field,'label','Work email');
  const email=ui(field,'input');email.type='email';email.placeholder='employee@tritonstone.com';email.id='portal-access-email';emailLabel.htmlFor=email.id;email.autocomplete='off';
  const find=ui(form,'button','Find employee','primary'),candidateBox=ui(add,'div'),notice=ui(add,'p','','access-status');notice.setAttribute('role','status');
  let candidate=null,busy=false,snapshot=null,verified=false,activity=null,activityState='loading',activityBusy=false,selectedId='',historyRange='today',historyLimit=40,lastRosterCheck=0;
  const grantDrafts=new Map(),grantMessages=new Map(),grantOpen=new Set();
  const currentGrants=person=>snapshot?.manifest?.grants?.get(fold(person.id))||defaultGrants(person.email);
  async function saveGrants(person,values,original){
    if(busy||!verified||person.owner)return;busy=true;const id=fold(person.id);
    try{check();const grants=normalizeGrants(values);const token=await getWriteToken();check();const fresh=await readAccess(token,signal);
      if(!fresh.manifest?.has(id)||!fresh.viewers.some(v=>fold(v.id)===id))throw Error('Employee access changed. Refresh and try again.');
      const actual=fresh.manifest.grants?.get(id)||defaultGrants(person.email);
      if(JSON.stringify(normalizeGrants(actual))!==JSON.stringify(original))throw Error('Permissions changed in another session. Refresh and review.');
      const beforeShares=fresh.manifest.shares?.get(id)||{};
      const files=grants.filter(k=>Object.hasOwn(sharedFiles,k));
      const changedFiles=files.filter(k=>!actual.includes(k));
      if(changedFiles.length&&!window.confirm('Grant '+person.name+' named read-only access to '+changedFiles.map(k=>sharedFiles[k]).join(', ')+'? This shares only those company records, not your OneDrive folder or Outlook. No invitation email will be sent.'))return;
      if(files.includes('asset:locations'))await publishLocationsMap(token,signal);
      // First revoke access to removed sources; then verify named read access to selected sources.
      const remaining=await removeManagedShares(token,signal,person,beforeShares,files);
      const created={};
      try{
        const shares=await verifySourceShares(token,signal,person,files,remaining,created);
        snapshot=await syncPrivateRoster(token,signal,fresh,{id,grants,shares});
      }catch(error){
        // A stale roster or failed multi-file grant must not leave new file permissions accessible.
        try{await removeManagedShares(token,signal,person,created,[]);}catch{throw Error('Roster save could not be verified and new file sharing needs manual review.');}
        throw error;
      }
      verified=true;grantDrafts.delete(id);grantMessages.set(id,'Permissions saved and verified. Active sessions recheck within five minutes.');
    }catch(e){grantMessages.set(id,e.message||'Permissions could not be verified.');}finally{busy=false;render();}
  }
  const setStatus=(t,error=false)=>{status.textContent=t;status.classList.toggle('error',error);};
  const setNotice=(t,error=false)=>{notice.textContent=t;notice.classList.toggle('error',error);};
  const formatTime=at=>at?new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/New_York'}).format(new Date(at))+' ET':'—';
  const today=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  const profile=person=>activity?.people?.get(fold(person.id||person.localAccountId));
  const ownerPerson=()=>({id:account.localAccountId,name:account.name||'Todd Humphrey',email:OWNER,owner:true});
  const people=()=>[ownerPerson(),...(snapshot?.viewers||[])];
  const approvedPeople=()=>verified&&snapshot?.manifest?people().filter(x=>x.owner||snapshot.manifest.has(fold(x.id))):null;
  const sessionLabel=(person,actual)=>{
    if(person.owner)return ['Signed in · this tab','recent'];
    if(!verified||!snapshot?.manifest?.has(fold(person.id)))return ['Access not verified','unknown'];
    if(activityState!=='ready')return [activityState==='loading'?'Checking activity…':'Activity unavailable','unknown'];
    if(!actual)return [activity?.skipped?'History incomplete':'No session receipt','pending'];
    if(!actual.at&&actual.lastEntra)return ['Microsoft sign-in verified','pending'];
    return actual.status==='active'?['Active session','recent']:actual.status==='signed-out'?['Signed out','unknown']:actual.status==='timed-out'?['Timed out','unknown']:actual.status==='unseen'?['No recent signal','pending']:['Access confirmed',''];
  };
  const drawSession=(row,person)=>{
    const cell=ui(row,'div','','access-session'),actual=profile(person),[label,style]=sessionLabel(person,actual);
    ui(cell,'span',label,'access-badge '+style);
    ui(cell,'small',actual?.at?'Last seen: '+formatTime(actual.at):actual?.lastEntra?'No portal heartbeat · Entra '+formatTime(actual.lastEntra):person.owner?'Current browser session':'No verified portal session yet');
  };
  async function removePerson(x){
    if(busy||!verified||x.owner||!x.permissionId||!window.confirm('Remove portal access for '+(x.name||x.email||'this Microsoft user')+'? Portal-created named source-file grants will be removed. Pre-existing Microsoft permissions will not be changed.'))return;
    busy=true;
    try{check();const token=await getWriteToken();check();const fresh=await readAccess(token,signal);const match=fresh.viewers.find(z=>z.permissionId===x.permissionId&&z.id===x.id&&z.email===x.email);
      if(!match||!fresh.item)throw Error('The roster changed. Refresh before removing access.');
      await removeManagedShares(token,signal,x,fresh.manifest?.shares?.get(fold(x.id))||{},[]);
      await json(ownItem(fresh.item.id)+'/permissions/'+encodeURIComponent(x.permissionId),token,signal,{method:'DELETE'});
      const after=await readAccess(token,signal);if(after.viewers.some(z=>z.permissionId===x.permissionId))throw Error('Removal was not verified. Refresh before retrying.');
      snapshot=await syncPrivateRoster(token,signal,after);verified=true;selectedId='';setStatus('Access removed. Current operator sessions recheck access periodically.');
    }catch(e){setStatus(e.message||'Access removal failed.',true);verified=false;}finally{busy=false;render();}
  }
  function renderPermissions(parent,person){
    if(person.owner)return;
    const id=fold(person.id),stored=normalizeGrants(currentGrants(person));
    const panel=ui(parent,'details','','grant-panel');panel.open=grantOpen.has(id);
    panel.ontoggle=()=>{if(panel.open)grantOpen.add(id);else grantOpen.delete(id);};
    ui(panel,'summary','Portal permissions');ui(panel,'p','Choose a whole section or individual tabs. Read-only business views use each employee’s Microsoft permissions. The portal never grants access to an entire OneDrive or mailbox.','access-muted');
    const draft=grantDrafts.get(id)||{original:stored,values:[...stored]},grid=ui(panel,'div','','grant-grid'),boxes=new Map(),groups=[];
    const refreshSelection=()=>{for(const {all,keys,counter} of groups){const checked=keys.filter(k=>boxes.get(k).checked).length;all.checked=checked===keys.length;all.indeterminate=checked>0&&checked!==keys.length;counter.textContent=checked+' / '+keys.length;}selectionCount.textContent=draft.values.length+' of '+availableGrants.length+' permissions selected';save.disabled=busy||!verified||!draft.values.length||JSON.stringify(draft.values)===JSON.stringify(draft.original);};
    const update=()=>{draft.values=availableGrants.filter(k=>boxes.get(k)?.checked);grantDrafts.set(id,draft);refreshSelection();};
    const option=(host,key,name)=>{const label=ui(host,'label','','grant-option'),box=ui(label,'input');box.type='checkbox';box.disabled=busy||!verified;box.checked=draft.values.includes(key);ui(label,'span',name);if(Object.hasOwn(sharedFiles,key))ui(label,'small','Named file read');boxes.set(key,box);box.onchange=update;};
    for(const [title,choices] of groupDefinitions){
      const group=ui(grid,'div','','grant-module'),allLabel=ui(group,'label','','grant-option grant-all'),all=ui(allLabel,'input');all.type='checkbox';all.disabled=busy||!verified;ui(allLabel,'strong',title);all.setAttribute('aria-label','Select all '+title+' permissions');const counter=ui(allLabel,'small','');
      const keys=choices.map(([key])=>key);groups.push({all,keys,counter});
      const list=ui(group,'div','','grant-tabs');for(const [key,label] of choices)option(list,key,label);
      all.onchange=()=>{for(const key of keys)boxes.get(key).checked=all.checked;update();};
    }
    const locked=ui(grid,'div','','grant-module grant-protected');ui(locked,'strong','Protected owner functions');for(const [title,description] of protectedViews){ui(locked,'h3',title);ui(locked,'p',description,'access-muted');}
    const foot=ui(panel,'div','','grant-toolbar'),selectionCount=ui(foot,'span','','grant-summary-count');selectionCount.setAttribute('aria-live','polite');
    const actions=ui(foot,'div','','grant-toolbar-actions'),reset=ui(actions,'button','Reset'),save=ui(actions,'button','Save permissions','primary');
    panel.insertBefore(foot,grid);
    save.onclick=()=>void saveGrants(person,draft.values,draft.original);
    reset.onclick=()=>{grantDrafts.delete(id);grantMessages.delete(id);renderDetail();};
    if(grantMessages.has(id))ui(panel,'p',grantMessages.get(id),'access-status');
    refreshSelection();
  }
  let previewPending=false;
  async function viewAsEmployee(person,diagnosticsOnly=false){
    if(previewPending||!verified||person.owner)return;
    previewPending=true;renderDetail();
    const id=fold(person.id);
    try{
      check();const token=await getReadToken(false);check();
      const fresh=await readAccess(token,signal);check();
      const target=fresh.viewers.find(v=>fold(v.id)===id);
      if(!target||!fresh.manifest?.has(id))throw Error('The employee no longer has verified portal access. Refresh the roster.');
      const grants=normalizeGrants(fresh.manifest.grants?.get(id)||defaultGrants(target.email));
      const entries=fresh.manifest.shares?.get(id)||{},sourceStatus={},sources={};
      for(const key of grants.filter(k=>Object.hasOwn(sharedFiles,k))){
        try{
          const item=await sourceItem(key,token,signal);
          const named=(await pages(ownItem(item.id)+'/permissions',token,signal)).find(p=>sourcePermission(p,id));
          check();
          const exact=named&&entries[key]?.itemId===item.id&&entries[key]?.permissionId===named.id;
          if(exact)sources[key]=item.id;
          sourceStatus[key]=exact
            ?'Named read-only file grant and saved source reference verified.'
            :named?'Named read-only grant exists, but the saved source reference is missing or different. Review and save permissions.'
            :'No exact named read-only file grant was confirmed. Review file sharing.';
        }catch(e){check();sourceStatus[key]='Could not verify Microsoft file sharing. The employee’s actual data access remains unconfirmed.';}
      }
      if(!diagnosticsOnly){if(typeof startImpersonator!=='function')throw Error('Impersonator unavailable; refresh the portal.');await startImpersonator({person:target,grants,sources});return;}
      const {openEmployeePreview}=await import('./employee-preview.mjs?v=equipment-unified261231j');check();
      openEmployeePreview({person:target,grants,sourceStatus,checkedAt:new Date(),signal,isCurrent});
    }catch(e){if(!signal.aborted&&isCurrent())setStatus(e.message||'Employee permission preview unavailable.',true);}
    finally{previewPending=false;if(!signal.aborted&&isCurrent())renderDetail();}
  }
  const eventsLabel={login:'Signed in',resume:'Existing session confirmed',logout:'Signed out',timeout:'Session timed out',legacy:'Earlier portal access','entra-success':'Microsoft authentication succeeded','entra-failure':'Microsoft authentication failed','entra-interrupted':'Microsoft authentication interrupted'};
  function renderDetail(){
    const person=people().find(x=>fold(x.id)===selectedId);
    detail.hidden=!person;if(!person){detail.replaceChildren();return;}
    const actual=profile(person),known=activityState==='ready'||!!activity,counts=actual||{};
    detail.replaceChildren();const head=ui(detail,'div','','access-title-row'),copy=ui(head,'div');
    ui(copy,'h2',person.name||person.email);ui(copy,'p',(person.email||'')+' · '+(person.owner?'Portal owner':'Portal employee'),'access-muted');
    const profileActions=ui(head,'div','','access-toolbar');
    if(!person.owner){
      const preview=ui(profileActions,'button',previewPending?'Checking permissions…':'Impersonator','primary');
      preview.type='button';preview.disabled=previewPending||!verified||!snapshot?.manifest?.has(fold(person.id));
      preview.title='Open the actual portal with this employee’s saved permissions in read-only administrator mode.';
      preview.onclick=()=>void viewAsEmployee(person);
      const diagnose=ui(profileActions,'button','Permission diagnostics');diagnose.type='button';diagnose.disabled=preview.disabled;diagnose.onclick=()=>void viewAsEmployee(person,true);
    }
    const close=ui(profileActions,'button','Close');close.onclick=()=>{selectedId='';render();};
    renderPermissions(detail,person);
    const grid=ui(detail,'div','','activity-stats');
    const items=[['Recorded logins',known?counts.loginCount||0:'—'],['Recorded logouts',known?counts.logoutCount||0:'—'],['Recorded timeouts',known?counts.timeoutCount||0:'—'],['Last recorded login',formatTime(counts.lastLogin)],['Last recorded logout',formatTime(counts.lastLogout)],['Last confirmed activity',formatTime(counts.at)],['Microsoft sign-in events (reviewed)',known?counts.entraCount||0:'—'],['Last Microsoft sign-in (reviewed)',formatTime(counts.lastEntra)]];
    for(const [label,value] of items){const box=ui(grid,'div','','activity-stat');ui(box,'strong',String(value));ui(box,'span',label);}
    const controls=ui(detail,'div','','access-toolbar'),summary=ui(controls,'strong',known?(counts.todayLogin||0)+' login'+((counts.todayLogin||0)===1?'':'s')+' · '+(counts.todayLogout||0)+' logout'+((counts.todayLogout||0)===1?'':'s')+' today':'Session history');
    const range=ui(controls,'select');range.setAttribute('aria-label','Activity history range');for(const [value,label] of [['today','Today'],['7','Last 7 days'],['30','Last 30 days'],['all','All recorded']])range.add(new Option(label,value));range.value=historyRange;
    range.onchange=()=>{historyRange=range.value;historyLimit=40;renderDetail();};
    const events=(counts.history||[]).filter(e=>historyRange==='all'||(historyRange==='today'?today.format(new Date(e.at))===today.format(new Date()):Date.parse(e.at)>=Date.now()-Number(historyRange)*86400000));
    const list=ui(detail,'div','','activity-timeline');
    if(!events.length)ui(list,'div',known?'No recorded session events in this period.':'History has not been verified.','activity-entry');
    for(const e of events.slice(0,historyLimit)){const entry=ui(list,'div','','activity-entry');const eventLabel=ui(entry,'div');ui(eventLabel,'strong',eventsLabel[e.event]||'Portal access');if(e.source)ui(eventLabel,'small',e.source,'access-muted');const time=ui(entry,'time',formatTime(e.at));time.dateTime=e.at;}
    if(events.length>historyLimit){const more=ui(detail,'button','Show more');more.onclick=()=>{historyLimit+=40;renderDetail();};}
    ui(detail,'p','Login/logout totals count recorded portal sessions only. Reviewed Microsoft Entra authentications are shown separately: they confirm successful authentication, not a live portal session or a logout. A browser closure can end a session without a recorded logout.','access-muted');
    if(!person.owner){const footer=ui(detail,'div','','access-toolbar');ui(footer,'span','Permission management','access-muted');const remove=ui(footer,'button','Remove access','danger');remove.disabled=busy||!verified;remove.onclick=()=>void removePerson(person);}
  }
  const render=()=>{
    const query=fold(rosterSearch.value),shown=people().filter(p=>!query||fold((p.name||'')+' '+(p.email||'')).includes(query));
    rosterCount.textContent=shown.length+' of '+people().length+' accounts';
    results.replaceChildren();const hdr=ui(results,'div','','access-row header');hdr.setAttribute('role','row');
    for(const label of ['Person','Role','Approval','Session','Last sign-in','History'])ui(hdr,'strong',label).setAttribute('role','columnheader');
    if(!shown.length)ui(results,'p','No employees match your search.','access-no-results');
    for(const person of shown){
      const row=ui(results,'div','','access-row'+(fold(person.id)===selectedId?' selected':''));row.setAttribute('role','row');
      const info=ui(row,'div','','access-person');const nameButton=ui(info,'button',person.name||person.email||'Microsoft user','access-name');nameButton.type='button';nameButton.onclick=()=>{selectedId=fold(person.id);if(!person.owner)grantOpen.add(selectedId);render();detail.scrollIntoView({behavior:'smooth',block:'nearest'});};ui(info,'small',person.email||'Verified Microsoft identity');
      ui(row,'span',person.owner?'Portal owner':'Portal employee','access-cell');
      const allowed=verified&&snapshot?.manifest?.has(fold(person.id));
      ui(row,'span',person.owner?'Protected':allowed?'Approved':'Not verified','access-badge'+(person.owner||allowed?'':' pending'));
      drawSession(row,person);
      const login=ui(row,'div','','access-session');const personActivity=profile(person);ui(login,'span',formatTime(personActivity?.lastLogin||personActivity?.lastEntra),'access-cell');if(!personActivity?.lastLogin&&personActivity?.lastEntra)ui(login,'small','Microsoft Entra · reviewed history');
      const historyCell=ui(row,'div');const button=ui(historyCell,'button','View activity','activity-link');button.type='button';button.onclick=()=>{selectedId=fold(person.id);historyRange='today';historyLimit=40;render();detail.scrollIntoView({behavior:'smooth',block:'nearest'});};for(const cell of row.children)cell.setAttribute('role','cell');
    }
    const approved=approvedPeople(),fresh=activityState==='ready',allProfiles=[...(activity?.people?.values()||[])];
    const activeCount=fresh&&approved?approved.filter(p=>p.owner||profile(p)?.status==='active').length:null;
    tiles[0].textContent=activeCount===null?'—':String(activeCount);tiles[1].textContent=approved?String(approved.length):'—';
    tiles[2].textContent=fresh?String(allProfiles.reduce((total,p)=>total+p.todayLogin,0)):'—';tiles[3].textContent=fresh?String(allProfiles.reduce((total,p)=>total+p.todayLogout,0)):'—';
    const percent=activeCount!==null&&approved?.length?Math.round(activeCount/approved.length*100):0;gauge.style.setProperty('--usage',percent+'%');gaugeText.textContent=activeCount!==null&&approved?.length?percent+'%':'—';
    renderDetail();
  };
  async function pollActivity({initial=false}={}){
    if(activityBusy||signal.aborted||!isCurrent()||(!initial&&(busy||document.hidden)))return;
    activityBusy=true;
    try{const next=await getActivity(signal);check();activity=next;activityState='ready';liveDot.classList.remove('paused');liveText.textContent='Live · '+(activity.mode==='full'?'60':'30')+'s update';
      activityStatus.textContent=(activity.skipped?'Some records could not be verified. ':'')+'Last checked '+formatTime(activity.updatedAt)+' · sessions are recent if seen within 12 minutes.';
    }catch(e){if(!signal.aborted&&isCurrent()){activityState=activity?'stale':'error';liveDot.classList.add('paused');liveText.textContent='Live update paused';activityStatus.textContent='Activity could not be refreshed. Approval status remains separate'+(activity?.updatedAt?' · last checked '+formatTime(activity.updatedAt):'')+'.';}}
    finally{activityBusy=false;if(!signal.aborted&&isCurrent()&&(!busy||initial))render();}
  }
  async function load(interactive=false){
    if(busy||activityBusy||signal.aborted)return;busy=true;refresh.disabled=true;find.disabled=true;
    try{check();const token=await getReadToken(interactive);check();snapshot=await readAccess(token,signal);verified=true;lastRosterCheck=Date.now();render();
      const matches=!!snapshot.manifest&&snapshot.viewers.every(x=>snapshot.manifest.has(fold(x.id)))&&snapshot.manifest.size===snapshot.viewers.length;
      setStatus(matches?'Microsoft access roster verified.':'Microsoft grants and the private sign-in roster do not match. Review before relying on approval status.',!matches);
      await pollActivity({initial:true});}
    catch(e){if(!signal.aborted){verified=false;render();setStatus(e.message||'Could not verify access roster.',true);}}
    finally{busy=false;refresh.disabled=false;find.disabled=!verified;}
  }
  refresh.onclick=()=>void load(true);

  syncMap.onclick=async()=>{
    if(busy||!verified)return;
    busy=true;syncMap.disabled=true;setStatus('Verifying the private branch map and named Locations permissions…');
    try{
      check();const token=await getWriteToken();check();
      let fresh=await readAccess(token,signal);
      if(!fresh.manifest||fresh.viewers.some(v=>!fresh.manifest.has(fold(v.id)))||fresh.manifest.size!==fresh.viewers.length)throw Error('The private access roster must match Microsoft before syncing Locations.');
      // Remove only portal-managed map shares from users whose Locations permission has been removed.
      for(const person of fresh.viewers){
        const id=fold(person.id),grants=fresh.manifest.grants.get(id)||defaultGrants(person.email),prior=fresh.manifest.shares.get(id)||{};
        if(!grants.includes('asset:locations')&&prior['asset:locations']){
          const shares=await removeManagedShares(token,signal,person,prior,Object.keys(prior).filter(k=>k!=='asset:locations'));
          fresh=await syncPrivateRoster(token,signal,fresh,{id,grants,shares});
        }
      }
      const updated=await publishLocationsMap(token,signal);let assigned=0;
      for(const person of fresh.viewers){
        check();const id=fold(person.id),grants=fresh.manifest.grants.get(id)||defaultGrants(person.email);
        if(!grants.includes('asset:locations'))continue;
        const prior=fresh.manifest.shares.get(id)||{},created={};
        try{
          const shares=await verifySourceShares(token,signal,person,['asset:locations'],prior,created);
          if(JSON.stringify(prior)!==JSON.stringify(shares))fresh=await syncPrivateRoster(token,signal,fresh,{id,grants,shares});
          assigned++;
        }catch(e){try{await removeManagedShares(token,signal,person,created,[])}catch{}throw e;}
      }
      snapshot=fresh;verified=true;setStatus('Locations map verified · '+updated.records+' branch records · '+assigned+' approved employees. No invitation emails sent.');
    }catch(e){if(!signal.aborted)setStatus(e.message||'Locations map sync could not be verified.',true);}
    finally{busy=false;syncMap.disabled=false;if(!signal.aborted&&isCurrent())render();}
  };

  const auto=()=>{
    if(document.hidden||signal.aborted||busy||activityBusy||!isCurrent())return;
    if(Date.now()-lastRosterCheck>=5*60*1000)void load(false);else void pollActivity();
  };
  const timer=setInterval(auto,30000);document.addEventListener('visibilitychange',auto);
  signal.addEventListener('abort',()=>{clearInterval(timer);document.removeEventListener('visibilitychange',auto);},{once:true});
  email.oninput=()=>{candidate=null;candidateBox.replaceChildren();setNotice('');};
  find.onclick=async()=>{
    if(busy||!verified)return;
    const entered=fold(email.value);
    if(!workEmail(entered)||entered===OWNER){setNotice('Enter a different Triton work email address.',true);return;}
    candidate=null;candidateBox.replaceChildren();busy=true;find.disabled=true;
    try{check();const token=await getDirectoryToken();check();const data=await json('/users/'+encodeURIComponent(entered)+'?$select=id,displayName,userPrincipalName,mail',token,signal);
      if(!guid(data.id)||fold(data.userPrincipalName)!==entered||!workEmail(data.userPrincipalName)||/\badmin account\b/i.test(data.displayName||''))throw Error('No exact Triton directory account was verified.');
      candidate={id:fold(data.id),email:entered,name:data.displayName||entered};const chosen=candidate;
      const card=ui(candidateBox,'div','','access-row candidate');const p=ui(card,'div','','access-person');ui(p,'strong',candidate.name);ui(p,'small',candidate.email);
      ui(card,'span','Portal employee','access-cell');ui(card,'span','Ready to grant','access-muted');const grant=ui(card,'button','Grant access','primary');
      grant.onclick=async()=>{
        if(busy||candidate!==chosen||!verified||!window.confirm('Grant '+chosen.name+' ('+chosen.email+') Asset Management operator access? This uses their own SharePoint permissions; all portal changes require an audit entry.'))return;
        busy=true;grant.disabled=true;find.disabled=true;
        try{check();const writeToken=await getWriteToken();check();const fresh=await ensureAccess(writeToken,signal);
          if(fresh.viewers.some(v=>v.id===chosen.id||v.email===chosen.email)){snapshot=await syncPrivateRoster(writeToken,signal,fresh);render();setNotice('This person already has operator access. Sign-in roster verified.');return;}
          const defaultAccess=defaultGrants(chosen.email);if(defaultAccess.includes('asset:locations'))await publishLocationsMap(writeToken,signal);
          const response=await json(ownItem(fresh.item.id)+'/invite',writeToken,signal,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipients:[{objectId:chosen.id}],roles:['read'],requireSignIn:true,sendInvitation:false,retainInheritedPermissions:true})});
          const after=await readAccess(writeToken,signal);if(!after.viewers.some(v=>v.id===chosen.id||v.email===chosen.email))throw Error('Microsoft did not confirm the named grant. Refresh before retrying.');
          const created={};try{const shares=await verifySourceShares(writeToken,signal,chosen,defaultAccess,{},created);snapshot=await syncPrivateRoster(writeToken,signal,after,{id:fold(chosen.id),grants:defaultAccess,shares});}catch(e){try{await removeManagedShares(writeToken,signal,chosen,created,[])}catch{}throw e;}verified=true;render();candidate=null;candidateBox.replaceChildren();email.value='';setNotice('Operator permission verified for '+chosen.name+'. They must also have SharePoint inventory and audit permissions before making changes.');
        }catch(e){verified=false;setNotice(e.message||'Grant was not confirmed. Refresh the roster.',true);render();}
        finally{busy=false;grant.disabled=false;find.disabled=!verified;}
      };
    }catch(e){setNotice(e.message||'Directory lookup failed.',true);}
    finally{busy=false;find.disabled=!verified;}
  };
  rosterSearch.oninput=render;
  render();await load();
}
