// Read-only Microsoft Graph v1.0 device evidence. Nothing is persisted, exported,
// or written back to the asset inventory. Request only the fields needed by the UI.
const endpoint='https://graph.microsoft.com/v1.0/deviceManagement/managedDevices';
const fields=['id','serialNumber','imei','manufacturer','model','operatingSystem','osVersion','managementAgent','deviceRegistrationState','enrolledDateTime','lastSyncDateTime','complianceState','managedDeviceOwnerType'];
const txt=value=>typeof value==='string'?value.trim().slice(0,150):'';
const serial=value=>{const s=txt(value).toUpperCase();return /^[A-Z0-9-]{4,64}$/.test(s)&&! /^(?:UNKNOWN|NOT-AVAILABLE|NONE|NULL|N-A|UNSPECIFIED|0+|123456789|DEFAULTSTRING|TOBEFILLEDBYOEM)$/.test(s)?s:'';};
const imei=value=>{const i=txt(value);return /^\d{14,16}$/.test(i)&&!/^0+$/.test(i)?i:'';};
const timestamp=value=>{const t=Date.parse(txt(value));return Number.isFinite(t)&&t>=Date.UTC(2000,0,1)&&t<=Date.now()+300000?t:null;};
const date=value=>{const t=timestamp(value);return t?new Date(t).toLocaleString('en-US',{dateStyle:'short',timeStyle:'short'}):'';};
function add(map,k,v){if(!k)return;const bucket=map.get(k)||[];bucket.push(v);map.set(k,bucket);}
export function indexPortalIdentifiers(records){
  const serials=new Map(),imeis=new Map();
  for(const record of records){add(serials,serial(record.serial),record);add(imeis,imei(record.imei),record);}
  return {serials,imeis};
}
export function indexIntuneDevices(devices){
  const serials=new Map(),imeis=new Map(),ids=new Set();
  for(const raw of devices){
    if(!raw||typeof raw!=='object'||Array.isArray(raw)||!txt(raw.id)||ids.has(txt(raw.id)))throw Error('Invalid or duplicated Intune device record');
    const d=Object.fromEntries(fields.map(k=>[k,txt(raw[k])]));
    ids.add(d.id);add(serials,serial(d.serialNumber),d);add(imeis,imei(d.imei),d);
  }
  return {serials,imeis,count:ids.size};
}
export async function readIntuneInventory({fetcher=fetch,getToken,signal,interactive=false}){
  const token=await getToken(interactive);
  if(typeof token!=='string'||!token)throw Error('Intune authorization unavailable');
  signal?.throwIfAborted();
  let next=endpoint+'?'+new URLSearchParams({'$select':fields.join(','),'$top':'100'});
  const visited=new Set(),devices=[];
  while(next){
    signal?.throwIfAborted();
    const url=new URL(next);
    if(url.origin!=='https://graph.microsoft.com'||url.pathname.toLowerCase()!=='/v1.0/devicemanagement/manageddevices'||url.username||url.password||url.hash||visited.has(url.href)||visited.size>=100)throw Error('Invalid Intune pagination');
    visited.add(url.href);
    const reply=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
    if(!reply.ok)throw Error('Intune read failed ('+reply.status+')');
    const body=await reply.json();signal?.throwIfAborted();
    if(!Array.isArray(body?.value)||devices.length+body.value.length>10000)throw Error('Invalid Intune inventory result');
    for(const raw of body.value){
      if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid Intune device record');
      devices.push(Object.fromEntries(fields.map(k=>[k,txt(raw[k])])));
    }
    const link=body['@odata.nextLink'];
    if(link!=null&&typeof link!=='string')throw Error('Invalid Intune pagination');
    next=link||'';
  }
  // A complete accessible inventory is required for a "no match" result.
  return {...indexIntuneDevices(devices),time:Date.now()};
}
const positiveAgents=new Set(['mdm','easmdm','intuneclient','configurationmanagerclientmdm','configurationmanagerclientmdmeas','googleclouddevicepolicycontroller']);
const nonMdmAgents=new Set(['eas','configurationmanagerclient','configurationmanagerclienteas']);
export function intuneQuickLook(record,result,local){
  const make=(value,tone,note,filter='review',match=null)=>({value,tone,note,filter,match});
  if(!result)return make('Intune lookup unavailable','attention','Could not verify enrollment');
  const s=serial(record.serial),i=imei(record.imei);
  if(!s&&!i)return make('No usable device ID','attention','Serial / IMEI required');
  if(s&&(local.serials.get(s)||[]).length>1||i&&(local.imeis.get(i)||[]).length>1)return make('Device ID needs review','attention','Duplicate portal identifier');
  const sm=s?result.serials.get(s)||[]:[],im=i?result.imeis.get(i)||[]:[];
  if(sm.length>1||im.length>1||sm.length&&im.length&&sm[0]!==im[0])return make('Intune match needs review','attention','Conflicting or duplicate identifiers');
  const d=sm[0]||im[0]||null;
  if(!d)return make('No Intune match','negative','Not found in accessible Intune inventory','unmatched');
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
