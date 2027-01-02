// Read-only Intune device evidence from Graph or a protected SharePoint snapshot.
// Never write to Intune or the asset inventory; consume only projected UI fields.
const endpoint='https://graph.microsoft.com/v1.0/deviceManagement/managedDevices';
const fields=['id','serialNumber','imei','manufacturer','model','operatingSystem','osVersion','managementAgent','deviceRegistrationState','enrolledDateTime','lastSyncDateTime','complianceState','managedDeviceOwnerType'];
export function intuneReadError(error){
  const code=typeof error?.intuneCode==='string'?error.intuneCode:'unknown';
  const notes={
    'session':'Portal owner session changed; sign in again',
    'auth-account':'Microsoft returned an unexpected organization/account',
    'auth-scope':'Microsoft did not issue the required Intune scope',
    'auth-interaction':'Microsoft needs an interactive administrator sign-in',
    'auth-cancel':'Microsoft sign-in was cancelled',
    'auth-popup':'Microsoft sign-in popup was blocked or interrupted',
    'auth-network':'Microsoft authentication was unreachable',
    'auth-other':'Microsoft authentication failed',
    'graph-400':'Microsoft Graph rejected the inventory query (400)',
    'graph-401':'Microsoft Graph rejected the access token (401)',
    'graph-403':'Microsoft Graph denied this account access (403)',
    'graph-429':'Microsoft Graph is throttling requests (429)',
    'graph-other':'Microsoft Graph inventory request failed',
    'invalid-response':'Microsoft Graph returned an incomplete or invalid inventory',
    'network':'Microsoft Graph could not be reached',
    'unknown':'Could not verify enrollment'
  };
  const microsoftCode=/^AADSTS\d{4,10}$/.test(error?.microsoftCode||'')?' · '+error.microsoftCode:'';
  return {errorCode:Object.hasOwn(notes,code)?code:'unknown',note:(notes[code]||notes.unknown)+microsoftCode};
}
const fail=(code,message)=>Object.assign(Error(message),{intuneCode:code});
const txt=value=>typeof value==='string'?value.trim().slice(0,150):'';
const serial=value=>{const s=txt(value).toUpperCase();return /^[A-Z0-9-]{4,64}$/.test(s)&&! /^(?:UNKNOWN|NOT-AVAILABLE|NONE|NULL|N-A|UNSPECIFIED|0+|123456789|DEFAULTSTRING|TOBEFILLEDBYOEM)$/.test(s)?s:'';};
// Numeric Surface serials may have lost leading zeroes in the source workbook.
const numericSerial=value=>/^\d{4,64}$/.test(value)&&!/^0+$/.test(value)?value.replace(/^0+/,''):'';
const surfaceModel=value=>txt(value).toLowerCase().replace(/\s+/g,' ');
const surfaceMaker=value=>/^microsoft(?: corporation)?$/i.test(txt(value));
const imei=value=>{const i=txt(value);return /^\d{14,16}$/.test(i)&&!/^0+$/.test(i)?i:'';};
const timestamp=value=>{const t=Date.parse(txt(value));return Number.isFinite(t)&&t>=Date.UTC(2000,0,1)&&t<=Date.now()+300000?t:null;};
const date=value=>{const t=timestamp(value);return t?new Date(t).toLocaleString('en-US',{dateStyle:'short',timeStyle:'short'}):'';};
function add(map,k,v){if(!k)return;const bucket=map.get(k)||[];bucket.push(v);map.set(k,bucket);}
export function indexPortalIdentifiers(records){
  const serials=new Map(),imeis=new Map(),numericSerials=new Map();
  for(const record of records){const s=serial(record.serial);add(serials,s,record);add(numericSerials,numericSerial(s),record);add(imeis,imei(record.imei),record);}
  return {serials,imeis,numericSerials};
}
export function indexIntuneDevices(devices){
  const serials=new Map(),imeis=new Map(),numericSerials=new Map(),ids=new Set();
  for(const raw of devices){
    if(!raw||typeof raw!=='object'||Array.isArray(raw)||!txt(raw.id)||ids.has(txt(raw.id)))throw fail('invalid-response','Invalid or duplicated Intune device record');
    const d=Object.fromEntries(fields.map(k=>[k,txt(raw[k])]));
    ids.add(d.id);const s=serial(d.serialNumber);add(serials,s,d);add(numericSerials,numericSerial(s),d);add(imeis,imei(d.imei),d);
  }
  return {serials,imeis,numericSerials,count:ids.size};
}
export async function readIntuneInventory({fetcher=fetch,getToken,signal,interactive=false}){
  const token=await getToken(interactive);
  if(typeof token!=='string'||!token)throw fail('auth-scope','Intune authorization unavailable');
  signal?.throwIfAborted();
  let next=endpoint+'?'+new URLSearchParams({'$select':fields.join(','),'$top':'100'});
  const visited=new Set(),devices=[];
  while(next){
    signal?.throwIfAborted();
    const url=new URL(next);
    if(url.origin!=='https://graph.microsoft.com'||url.pathname.toLowerCase()!=='/v1.0/devicemanagement/manageddevices'||url.username||url.password||url.hash||visited.has(url.href)||visited.size>=100)throw fail('invalid-response','Invalid Intune pagination');
    visited.add(url.href);
    let reply;
    try{reply=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});}
    catch(error){signal?.throwIfAborted();throw fail('network','Intune network request failed');}
    if(!reply.ok)throw fail([400,401,403,429].includes(reply.status)?'graph-'+reply.status:'graph-other','Intune read failed');
    let body;try{body=await reply.json();}catch{throw fail('invalid-response','Invalid Intune JSON');}signal?.throwIfAborted();
    if(!Array.isArray(body?.value)||devices.length+body.value.length>10000)throw fail('invalid-response','Invalid Intune inventory result');
    for(const raw of body.value){
      if(!raw||typeof raw!=='object'||Array.isArray(raw))throw fail('invalid-response','Invalid Intune device record');
      devices.push(Object.fromEntries(fields.map(k=>[k,txt(raw[k])])));
    }
    const link=body['@odata.nextLink'];
    if(link!=null&&typeof link!=='string')throw fail('invalid-response','Invalid Intune pagination');
    next=link||'';
  }
  // A complete accessible inventory is required for a "no match" result.
  return {...indexIntuneDevices(devices),time:Date.now(),source:'live'};
}

export const INTUNE_MAX_AGE_MS=36*3600000;
export function parseIntuneSnapshot(data,now=Date.now()){
  const time=Date.parse(data?.refreshedUtc);
  if(data?.schema!==1||data.source!=='intune'||data.complete!==true||!Number.isFinite(time)||
     time<Date.UTC(2000,0,1)||time>now+300000||!Array.isArray(data.devices)||
     data.devices.length<1||data.devices.length>10000||data.total!==data.devices.length)
    throw fail('invalid-response','Invalid Intune snapshot');
  const ids=new Set();
  for(const d of data.devices){
    if(!d||typeof d!=='object'||Array.isArray(d)||!intuneDeviceHref(d.id)||
       ids.has(d.id.toLowerCase())||fields.some(k=>typeof d[k]!=='string'||d[k].length>150))
      throw fail('invalid-response','Invalid Intune snapshot record');
    ids.add(d.id.toLowerCase());
  }
  return {...indexIntuneDevices(data.devices),time,stale:now-time>INTUNE_MAX_AGE_MS,source:'snapshot'};
}
export async function readIntuneSnapshot({getMetadata,fetcher=fetch,signal}){
  signal?.throwIfAborted();
  const metadata=await getMetadata();
  if(!metadata.ok)throw fail('invalid-response','Intune snapshot unavailable');
  const file=await metadata.json();
  if(file?.name!=='intune-snapshot.json'||typeof file['@microsoft.graph.downloadUrl']!=='string')
    throw fail('invalid-response','Invalid Intune snapshot metadata');
  const url=new URL(file['@microsoft.graph.downloadUrl']);
  if(url.protocol!=='https:'||url.hostname!=='tritonstonela.sharepoint.com'||url.username||url.password||url.port||url.hash)
    throw fail('invalid-response','Unexpected protected download location');
  const reply=await fetcher(url.href,{method:'GET',signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if(!reply.ok)throw fail('invalid-response','Intune snapshot unavailable');
  const data=await reply.json();signal?.throwIfAborted();
  return parseIntuneSnapshot(data);
}

export function intuneEvidenceHealth(result,now=Date.now()){
  if(!result||result.errorCode||!Number.isFinite(result.time))return {tone:'attention',label:'Unavailable',note:result?.note||'No successful Intune read'};
  const stamp=new Date(result.time).toLocaleString('en-US',{timeZone:'America/New_York',dateStyle:'medium',timeStyle:'short'})+' ET';
  if(result.source==='snapshot'){
    const stale=result.stale||now-result.time>INTUNE_MAX_AGE_MS;
    return {tone:stale?'attention':'positive',label:stale?'Daily sync overdue':'Daily snapshot current',note:'Last successful sync · '+stamp};
  }
  return {tone:'positive',label:'Live session connected',note:'Last successful lookup · '+stamp+' · Daily sync not verified'};
}
export function intuneReviewGroups(records,result,local,hasOtherMdm=()=>false){
  if(!result||result.errorCode||result.stale||result.source==='snapshot'&&Date.now()-result.time>INTUNE_MAX_AGE_MS)return null;
  const groups={enrolled:[],explicitNegative:[],identifierReview:[],otherMdm:[],computerReview:[],otherNoMatch:[]};
  for(const record of records){
    const lookup=intuneQuickLook(record,result,local);
    if(lookup.filter==='positive')groups.enrolled.push(record);
    else if(lookup.filter==='negative')groups.explicitNegative.push(record);
    else if(lookup.filter==='review')groups.identifierReview.push(record);
    else if(hasOtherMdm(record))groups.otherMdm.push(record);
    else if(/^(Laptops|Desktops)$/i.test(record.category||'')&&!/chromebook|chrome\s*os|macbook|\bimac\b|mac mini/i.test([record.model,record.type,record.os,record.title].join(' ')))groups.computerReview.push(record);
    else groups.otherNoMatch.push(record);
  }
  return groups;
}
const positiveAgents=new Set(['mdm','easmdm','intuneclient','configurationmanagerclientmdm','configurationmanagerclientmdmeas','googleclouddevicepolicycontroller']);
const nonMdmAgents=new Set(['eas','configurationmanagerclient','configurationmanagerclienteas']);
export function intuneQuickLook(record,result,local){
  const verified=result?.source==='snapshot'&&Number.isFinite(result.time)?' · Verified '+date(new Date(result.time).toISOString()):'';
  const make=(value,tone,note,filter='review',match=null)=>({value,tone,note:note+verified,filter,match});
  if(!result||result.errorCode)return make('Intune lookup unavailable','attention',result?.note||'Could not verify enrollment');
  if(result.source==='snapshot'&&(result.stale||Date.now()-result.time>INTUNE_MAX_AGE_MS))return make('Intune snapshot overdue','attention','Daily verification overdue');
  const s=serial(record.serial),i=imei(record.imei);
  if(!s&&!i)return make('No usable device ID','attention','Serial / IMEI required');
  if(s&&(local.serials.get(s)||[]).length>1||i&&(local.imeis.get(i)||[]).length>1)return make('Device ID needs review','attention','Duplicate portal identifier');
  const sm=s?result.serials.get(s)||[]:[],im=i?result.imeis.get(i)||[]:[];
  if(sm.length>1||im.length>1||sm.length&&im.length&&sm[0]!==im[0])return make('Intune match needs review','attention','Conflicting or duplicate identifiers');
  const d=sm[0]||im[0]||null;
  if(!d&&s&&surfaceMaker(record.manufacturer)&&/^surface\b/.test(surfaceModel(record.model))){
    const key=numericSerial(s),candidates=key?result.numericSerials?.get(key)||[]:[];
    const c=candidates.length===1?candidates[0]:null;
    if(c&&(local.numericSerials?.get(key)||[]).length===1&&serial(c.serialNumber)!==s&&surfaceMaker(c.manufacturer)&&surfaceModel(c.model)===surfaceModel(record.model)&&(!i||!imei(c.imei)||i===imei(c.imei)))
      return make('Possible leading-zero serial match','attention','Unique Microsoft Surface model and numeric serial candidate; verify original serial. Enrollment not confirmed.');
  }
  if(!d)return make('No Intune match','attention','Not found in accessible Intune inventory; enrollment not established','unmatched');
  if(s&&serial(d.serialNumber)&&s!==serial(d.serialNumber)||i&&imei(d.imei)&&i!==imei(d.imei))return make('Intune ID mismatch','attention','Serial / IMEI differs');
  const method=sm.length&&im.length?'Serial + IMEI':sm.length?'Serial':'IMEI';
  const agent=d.managementAgent.toLowerCase(),registration=d.deviceRegistrationState.toLowerCase();
  const sync=date(d.lastSyncDateTime);
  const compliance={compliant:'Compliant',noncompliant:'Noncompliant',conflict:'Compliance conflict',error:'Compliance error',ingraceperiod:'Grace period'}[d.complianceState.toLowerCase()]||'';
  const note=[method+' match',sync?'Last sync '+sync:'Last sync not reported',compliance].filter(Boolean).join(' · ');
  if(registration==='revoked')return make('Registration revoked','negative',note,'negative',d);
  if(registration==='notregisteredpendingenrollment'||registration==='approvalpending')return make('Enrollment pending','attention',note,'review',d);
  if(nonMdmAgents.has(agent))return make('Not Intune MDM','negative',note,'negative',d);
  if(registration==='notregistered'||registration==='keyconflict'||registration==='certificatereset')return make('Registration needs review','attention',note,'review',d);
  if(positiveAgents.has(agent)&&timestamp(d.enrolledDateTime))return make('Enrolled','positive',note,'positive',d);
  return make('Device found · review','attention',note,'review',d);
}

// Exact route observed in the authenticated Intune console. Only actual Graph IDs
// from an unambiguous match are eligible; this does not include serials in URLs.
export function intuneDeviceHref(id){
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(txt(id))?'https://intune.microsoft.com/?ref=AdminCenter#view/Microsoft_Intune_ManagedDevices/ManagedDeviceMenu.MenuView/~/overview/managedDeviceId/'+encodeURIComponent(id.trim()):'';
}
