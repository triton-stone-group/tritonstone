import {makeAuditedFetch,readJournal} from '../portal-audit.mjs?v=entra-history261231h';
import {consolidateReconciliation,apiReviewCases,readApiDecisions,buildInventoryCases} from './reconciliation-center.mjs?v=verified-270102b';
import {reconcileFleet} from './fleet-reconciliation.mjs?v=270102';
const fetch=makeAuditedFetch("Asset Management");
const integrationBrandBase=new URL('../assets/integration-brands/',import.meta.url);
import {auditKey,makeAssetEvent,readAssetEvents,assetRow,assetRowsSignature,renderAssetAudit,renderDeviceHistory,sourceLifecycleStatus,currentLifecycleStatus,lifecycleStatuses} from './asset-audit.mjs?v=stock261231b';
import {equipmentCapabilities} from '../admin/permissions.mjs?v=equipment-unified261231j';
import {isUnassignedStock,availableInventory} from './stock-classification.mjs?v=stock261231b';
import {mountStockReturn,canReturnToStock,verifyStockReturnRows} from './return-to-stock.mjs?v=stock261229a';
import {mountBranchMap} from './branch-map.mjs?v=card-jump261229';
import {makeWirelessState,mountWirelessReview,makeInventoryReviewState,mountInventoryQuality,validateReportManifest,findingCategory,inventoryResearch,inventoryCheckpoint,makeReviewCheckpoint,reviewStates,readBilling} from './wireless-reconciliation.mjs?v=reconciliation-center-270102';
import {financials,portfolioMetrics} from './financials.mjs?v=universal261231a';
import {snapshot,serviceEnd,presentDell} from './dell-snapshot.mjs';
import {monthlyExports, sharePointArchive} from '../knowbe4/history.mjs?v=2';
import {deviceViewer, deviceViewerStyles} from './device-viewer.mjs?v=verifieddocs261231';
import {showProductPhoto} from './product-photo-render.mjs?v=applepairs1';
import {quickMetadata,snapshotQuickLook,consoleShortcut} from './quick-look.mjs?v=270102-est';
import {parseAttSnapshot,indexAttPortalIdentifiers,attQuickLook} from './att-inventory.mjs?v=270101a';
import {recentAssetTitle,recentAssetSummary,recentShipmentSummary,makeRecentShipmentMatcher} from './recent-activity.mjs?v=270101a';
import {readIntuneInventory,readIntuneSnapshot,indexPortalIdentifiers,intuneQuickLook,intuneDeviceHref,intuneReadError,intuneEvidenceHealth,intuneReviewGroups} from './intune-inventory.mjs?v=270102-serial-review';
import {labelLink,makeQrCanvas} from '../operations/qr.mjs?v=360261223a';
import {renderDeviceConfiguration,verifiedModelDocumentation} from './device-configuration.mjs?v=verifieddocs261231';
import {openDellConfiguration} from './dell-configuration.mjs?v=private261217';
import {
  mergeAssets,
  filterAssets as baseFilterAssets, assetMatcher as baseAssetMatcher, accountSearchMatcher, assetResultWindow, fleetSearchResults,
  normalize,
  deviceType,
  validEid,
  valid
} from './inventory-model.mjs?v=account-search-270101c';

const easternDayFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const recentDay = at => easternDayFormatter.format(new Date(at));
const recentTime = at => new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}).format(new Date(at));
const recentDate = at => new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'long',month:'short',day:'numeric',year:'numeric'}).format(new Date(at));
const recentStamp = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '';
const recentText = value => String(value??'').trim();
function buildRecentActivity(records,events,shipments){
  const byKey=new Map(),out=[],seen=new Set(),matchShipment=makeRecentShipmentMatcher(records);
  for(const record of records){if(!record.key)continue;const matches=byKey.get(record.key)||[];matches.push(record);byKey.set(record.key,matches);}
  const add=(item,key)=>{if(!item.at||seen.has(key))return;seen.add(key);out.push(item);};
  for(const event of events){
    const at=recentStamp(event.at),matches=byKey.get(event.key)||[],record=matches.length===1?matches[0]:null;
    const changes=Object.entries(event.fields||{}).map(([key,value])=>key+': '+(recentText(value?.before)?recentText(value.before)+' → ':'')+recentText(value?.after));
    const action=recentText(event.action)||'Asset updated';
    const title=recentAssetTitle(record,event.asset||'Asset record');
    const reference=record&&valid(record.tag)?'Asset '+record.tag:recentText(event.asset);
    const detail=[reference,...changes,event.note&&event.note!=='Reason not recorded'?event.note:'',event.actor&&event.actor!=='Not recorded'?'By '+event.actor:''].filter(Boolean).join(' · ');
    add({at,kind:'asset',action,title,detail,summary:recentAssetSummary(record,event),record},'asset|'+(event.id||[event.key,at,action,detail].join('|')));
  }
  for(const shipment of shipments){
    const v=shipment?.values;if(!v||typeof v!=='object')continue;
    const tracking=recentText(v['Tracking / PRO']),direction=/^(incoming|outgoing)$/i.test(recentText(v.Direction))?recentText(v.Direction):'Direction not recorded';
    const record=matchShipment(shipment),title=recentText(v.Reference)||tracking||'Shipment record';
    const shipmentItem=(at,action,status,detail)=>({at,kind:'shipment',action,title,detail,tracking,direction,record,summary:recentShipmentSummary(v,status)});
    const detail=[tracking,direction,v.Carrier,v.Origin&&'From '+v.Origin,v.Destination&&'To '+v.Destination].filter(Boolean).join(' · ');
    const id=tracking.toUpperCase()||shipment.id||detail;
    const carrierAt=new Set();
    for(const event of Array.isArray(shipment.wwexEvents)?shipment.wwexEvents:[]){
      const at=recentStamp(event?.at),status=recentText(event?.status);if(!at||!status)continue;
      carrierAt.add(at);add(shipmentItem(at,status,'',detail),'shipment|'+id+'|'+at+'|'+status.toLowerCase());
    }
    const carrier=recentStamp(v['Carrier update']),carrierStatus=recentText(v['Carrier status']);
    if(carrier&&carrierStatus&&!carrierAt.has(carrier)){carrierAt.add(carrier);add(shipmentItem(carrier,carrierStatus,'',detail),'shipment|'+id+'|'+carrier+'|'+carrierStatus.toLowerCase());}
    const updated=recentStamp(v['Last update']);
    if(updated&&!carrierAt.has(updated))add(shipmentItem(updated,'Shipment record updated',v.Status,[detail,v.Status&&'Recorded status: '+v.Status].filter(Boolean).join(' · ')),'shipment|'+id+'|'+updated+'|record');
  }
  return out.sort((a,b)=>b.at.localeCompare(a.at));
}
function filterRecentActivity(items,{range='30',kind='all',query='',start='',end='',now=new Date()}={}){
  const today=recentDay(now),offset=n=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10)};
  const from=range==='custom'?start:range==='all'?'':range==='yesterday'?offset(1):offset(Math.max(0,Number(range)-1));
  const to=range==='custom'?end:range==='yesterday'?offset(1):range==='all'?'':today;
  const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(item=>{const day=recentDay(item.at);return (!from||day>=from)&&(!to||day<=to)&&(kind==='all'||item.kind===kind||kind==='returned'&&item.kind==='asset'&&item.action==='Returned to inventory'||kind==='outgoing'&&item.kind==='shipment'&&/^outgoing$/i.test(item.direction))&&words.every(w=>[item.action,item.title,item.detail,item.summary,item.record?.title,item.record?.tag,item.record?.serial].join(' ').toLowerCase().includes(w));});
}

// Employee identity is a display/search layer only. Device IDs, raw assignments,
// branch codes, audit keys and workbook rows remain unchanged.
const employeeWords=value=>{
  let name=String(value||'').trim();
  const commas=name.split(',').map(x=>x.trim());
  if(commas.length>1&&commas[1])name=[commas[1],commas[0],...commas.slice(2)].join(' ');
  return name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/['’]/g,'').match(/[\p{L}\p{N}]+/gu)||[];
};
const employeeNameKey=value=>employeeWords(value).join(' ');
const isPersonAssignment=value=>!isUnassignedStock(value);
const nicknameFamilies=[
  ['jeffrey','jeffery','jeff'],['matthew','matt'],['joshua','josh'],['michael','mike'],
  ['robert','rob','bob','bobby'],['william','will','bill','billy'],['james','jim','jimmy'],
  ['richard','rick','dick','rich','ric'],['daniel','dan','danny'],['nicholas','nick','nic'],
  ['christopher','chris'],['anthony','tony'],['benjamin','ben'],['joseph','joe','joey'],
  ['jonathan','jon'],['stephen','steve','steven'],['thomas','tom','tommy'],['timothy','tim'],
  ['edward','ed','eddie'],['andrew','andy'],['patrick','pat'],['alexander','alex'],
  ['elizabeth','liz','beth','lizzy'],['katherine','kathryn','catherine','cathryn','kathy','cathy','kate','katie'],
  ['jennifer','jen','jenny'],['rebecca','becky','becca'],['samantha','sam'],['victoria','vicky'],
  ['susan','sue'],['deborah','deb','debbie'],['christine','christina','chris'],['patricia','pat','patty'],
  ['mitchell','mitch'],['ronald','ron'],['donald','don'],['lawrence','larry'],['charles','charlie','chuck'],
  ['gregory','greg'],['kenneth','ken','kenny'],['samuel','sam'],['zachary','zach','zack'],
  ['margaret','maggie','meg','peggy'],['teresa','theresa','terry'],['kristina','kris'],['jean','jeanie']
];
const firstNames=value=>new Set([value,...nicknameFamilies.filter(g=>g.includes(value)).flat()]);
const employeeShape=value=>{
  const parts=employeeWords(value),suffix=/^(jr|sr|ii|iii|iv)$/.test(parts.at(-1)||'')?parts.pop():'';
  return {parts,first:parts[0]||'',last:parts.at(-1)||'',middle:parts.slice(1,-1),suffix};
};
const middleCompatible=(a,b)=>!a.length||!b.length||
  (a.length<=b.length?a:b).every((word,i)=>{const other=(a.length<=b.length?b:a)[i];return word===other||((word.length===1||other.length===1)&&word[0]===other[0])});
const compatibleName=(candidate,actual,{nickname=true,preferred=true}={})=>{
  const a=employeeShape(candidate),b=employeeShape(actual);
  if(a.parts.length<2||b.parts.length<2)return employeeNameKey(candidate)===employeeNameKey(actual);
  if(a.last!==b.last||(a.suffix&&b.suffix&&a.suffix!==b.suffix))return false;
  if((a.first===b.first||(nickname&&firstNames(a.first).has(b.first)))&&middleCompatible(a.middle,b.middle))return true;
  return preferred&&!b.middle.length&&a.middle.some(word=>word.length>1&&(word===b.first||firstNames(word).has(b.first)));
};
// Directory work-email aliases can corroborate a former or alternate last name.
// A different middle name requires direct matching email evidence, not a guess.
const emailNameCompatible=(employee,actual)=>{
  const a=employeeShape(employee.name),b=employeeShape(actual);
  if(!employee.email||a.parts.length<2||b.parts.length!==2||a.last===b.last||!firstNames(a.first).has(b.first))return false;
  const local=employee.email.split('@')[0].replace(/[^a-z0-9]/g,'');
  return [...firstNames(a.first)].some(first=>local===first[0]+b.last||local===first+b.last);
};
const emailCorroboratedName=(employee,actual)=>{
  const a=employeeShape(employee.name),b=employeeShape(actual);
  return compatibleName(employee.name,actual)||emailNameCompatible(employee,actual)||
    (a.parts.length>=2&&b.parts.length>=2&&firstNames(a.first).has(b.first)&&a.last===b.last);
};
const displayEmployee=value=>{
  const raw=String(value||'').trim(),parts=raw.split(',').map(x=>x.trim());
  const name=parts.length>1&&parts[1]?[parts[1],parts[0],...parts.slice(2)].join(' '):raw;
  return name===name.toUpperCase()||name===name.toLowerCase()?name.toLowerCase().replace(/(^|[\s'-])\p{L}/gu,x=>x.toUpperCase()):name;
};
const workEmail=value=>{const email=String(value||'').trim().toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:''};
function employeeRecordEmails(row){
  const name=employeeNameKey(row.person);
  return [...new Set((row.sources||[]).filter(source=>employeeNameKey(get(source,'name','employee name','assigned to'))===name)
    .map(source=>workEmail(get(source,'work email','work contact: work email','email'))).filter(Boolean))];
}
function employeeAliasForms(name){
  const a=employeeShape(name),forms=new Set([displayEmployee(name)]);
  if(a.parts.length<2)return [...forms];
  for(const first of firstNames(a.first)){
    forms.add([first,a.last,a.suffix].filter(Boolean).join(' '));
    if(a.middle.length){forms.add([first,...a.middle,a.last,a.suffix].filter(Boolean).join(' '));forms.add([first,...a.middle.map(x=>x[0]),a.last,a.suffix].filter(Boolean).join(' '))}
  }
  for(const middle of a.middle.filter(x=>x.length>1))for(const first of firstNames(middle))forms.add([first,a.last,a.suffix].filter(Boolean).join(' '));
  return [...forms];
}
// Display preferences are private, append-only settings in the existing shared
// portal workbook. They never change employee IDs or device assignments.
const preferredPrefix='employee-display:';
const preferenceKey=email=>preferredPrefix+workEmail(email);
const validPreferredName=value=>typeof value==='string'&&value.trim().length<=100&&(!value.trim()||/^[\p{L}\p{M}][\p{L}\p{M}\s.'’,-]*$/u.test(value.trim()));
export function readPreferredNames(rows=[]){
  const names=new Map();
  for(const [key,fields] of rows.slice(1)){
    if(typeof key!=='string'||!key.startsWith(preferredPrefix))continue;
    const email=workEmail(key.slice(preferredPrefix.length));
    if(!email)continue;
    const change=JSON.parse(fields);
    if(!validPreferredName(change?.preferredDisplayName))continue;
    const name=change.preferredDisplayName.trim();
    if(name)names.set(email,name);else names.delete(email);
  }
  return names;
}
export function groupEmployeeAssets(records,directory=[],preferredNames=new Map()){
  const entries=[],known=new Map(),byName=new Map(),byWorkEmail=new Map(),byLast=new Map(),byFormerName=new Map();
  const index=(map,key,item)=>{if(!key)return;const items=map.get(key)||[];items.push(item);map.set(key,items);};
  for(const d of directory){
    if(!d?.name)continue;
    const name=displayEmployee(d.name),email=workEmail(d.email),key=email?'directory:'+email+':'+employeeNameKey(name):'directory:'+employeeNameKey(name);
    if(known.has(key))continue;
    const item={key,name,email,location:String(d.location||'').trim(),forms:employeeAliasForms(name)};
    known.set(key,item);entries.push(item);
    const shape=employeeShape(name);
    index(byName,employeeNameKey(name),item);index(byWorkEmail,email,item);
    if(shape.parts.length>=2){
      index(byLast,shape.last,item);
      if(email){
        const local=email.split('@')[0].replace(/[^a-z0-9]/g,''),firsts=firstNames(shape.first);
        const lastNames=new Set();
        for(const first of firsts)for(const prefix of [first[0],first]){
          if(prefix&&local.startsWith(prefix)&&local.length>prefix.length)lastNames.add(local.slice(prefix.length));
        }
        for(const first of firsts)for(const last of lastNames)index(byFormerName,first+'|'+last,item);
      }
    }
  }
  // Only unambiguous directory aliases are exposed as search aliases.
  const aliasOwners=new Map();
  for(const d of entries)for(const alias of d.forms){const k=employeeNameKey(alias);if(!aliasOwners.has(k))aliasOwners.set(k,new Set());aliasOwners.get(k).add(d.key)}
  const groups=new Map(),unresolved=new Map();
  function assign(row,key,name,location='',review='',aliases=[]){
    if(!groups.has(key))groups.set(key,{name,location,review,aliases:new Set(aliases),rows:[]});
    const group=groups.get(key);group.rows.push(row);group.aliases.add(row.person);
    if(review)group.review=review;
  }
  const distinctKey=(row,n)=>'review:'+n;
  for(const [n,row] of records.entries()){
    delete row.employeeKey;delete row.employeeName;delete row.employeeAliases;delete row.employeeLocation;delete row.employeeReview;delete row.employeeDirectoryEmail;delete row.employeeDirectoryName;
    if(!isPersonAssignment(row.person))continue;
    const raw=row.person,key=employeeNameKey(raw),shape=employeeShape(raw),emails=employeeRecordEmails(row);
    if(emails.length>1){assign(row,distinctKey(row,n),displayEmployee(raw),'','Conflicting employee email addresses; verify assignment.');continue}
    const byEmail=emails.length===1?(byWorkEmail.get(emails[0])||[]):[];
    const exact=byName.get(key)||[];
    // Exact identities are decisive before fuzzy matching. Only same-last-name
    // or plausible first-name/email candidates can satisfy the legacy predicates.
    // The indexes exist only within this reconciliation, not across signed-in users.
    const candidates=()=>{
      if(shape.parts.length<2)return exact;
      const possible=new Set([...(byLast.get(shape.last)||[]),...(shape.parts.length===2?(byFormerName.get(shape.first+'|'+shape.last)||[]):[])]);
      return [...possible].filter(d=>compatibleName(d.name,raw)||emailNameCompatible(d,raw));
    };
    let selected=null;
    if(byEmail.length>1){assign(row,distinctKey(row,n),displayEmployee(raw),'','More than one directory employee uses this email; verify assignment.');continue}
    if(byEmail.length===1){
      if(!emailCorroboratedName(byEmail[0],raw)){assign(row,distinctKey(row,n),displayEmployee(raw),'','Name and employee email disagree; verify assignment.');continue}
      selected=byEmail[0];
    }else if(exact.length===1)selected=exact[0];
    else {
      const possible=exact.length?exact:candidates();
      if(possible.length===1)selected=possible[0];
      else if(possible.length>1){assign(row,distinctKey(row,n),displayEmployee(raw),'','More than one employee matches this name; verify assignment.');continue}
    }
    if(selected){
      if(emails.length&&selected.email&&selected.email!==emails[0]){assign(row,distinctKey(row,n),displayEmployee(raw),'','Employee email differs from directory; verify assignment.');continue}
      const email=selected.email&&byWorkEmail.get(selected.email)?.length===1?selected.email:'';
      const preferred=email&&preferredNames.get(email);
      if(email){row.employeeDirectoryEmail=email;row.employeeDirectoryName=selected.name;}
      assign(row,selected.key,preferred||selected.name,selected.location,'',selected.forms.filter(alias=>aliasOwners.get(employeeNameKey(alias))?.size===1));continue
    }
    const base=shape.parts.length<2?key:[shape.first,shape.last,shape.suffix].join(' ');
    if(!unresolved.has(base))unresolved.set(base,[]);
    unresolved.get(base).push({row,n,key,shape,emails});
  }
  // Without a unique directory match, join only normalized exact names or
  // compatible middle initials with no competing middle names or work emails.
  for(const [base,items] of unresolved){
    const emailSet=new Set(items.flatMap(x=>x.emails));
    const conflicting=items.some(a=>items.some(b=>!middleCompatible(a.shape.middle,b.shape.middle)))||emailSet.size>1;
    const pool=conflicting?items.map(x=>[x]):[items];
    for(const candidates of pool){
      const ordered=[...candidates].sort((a,b)=>b.shape.parts.length-a.shape.parts.length||Number(b.row.person!==b.row.person.toUpperCase())-Number(a.row.person!==a.row.person.toUpperCase()));
      const chosen=displayEmployee(ordered[0].row.person);
      for(const item of candidates)assign(item.row,conflicting?distinctKey(item.row,item.n):'observed:'+base,chosen,'',conflicting?'Conflicting names or email addresses; verify assignment.':'');
    }
  }
  for(const [key,group] of groups){
    const aliases=[...group.aliases,group.name];
    for(const row of group.rows){row.employeeKey=key;row.employeeName=group.name;row.employeeAliases=aliases;row.employeeLocation=group.location;row.employeeReview=group.review}
  }
  return records;
}
function employeeSearchMatcher(records,query){
  const raw=String(query).trim(),words=employeeWords(raw);
  if(!words.length)return null;
  const compactName=raw.length>=3&&/^[\p{L}][\p{L}\p{M}\p{N}]+$/u.test(raw)?compact(raw):'';
  const runTogether=row=>!!compactName&&isPersonAssignment(row.person)&&[row.person,row.employeeName,...(row.employeeAliases||[])].some(alias=>alias&&compact(alias).startsWith(compactName));
  if(!/^[\p{L}\p{M}\s.,’'-]+$/u.test(raw))return records.some(runTogether)?runTogether:null;
  const match=row=>isPersonAssignment(row.person)&&(row.employeeAliases||[row.person]).some(alias=>{
    const parts=employeeWords(alias);return words.every(word=>parts.includes(word));
  });
  if(records.some(match))return match;
  const partial=row=>isPersonAssignment(row.person)&&[...new Set([row.person,row.employeeName,...(row.employeeAliases||[])].filter(Boolean))].some(alias=>{
    const parts=employeeWords(alias);return words.every(word=>parts.some(part=>part.startsWith(word)));
  });
  return records.some(partial)?partial:records.some(runTogether)?runTogether:null;
}
function assetMatcher(records,query){
  if(!String(query||'').trim())return ()=>true;
  const employee=employeeSearchMatcher(records,query);
  const account=accountSearchMatcher(records,query);
  if(employee||account)return row=>!!employee?.(row)||!!account?.(row);
  const expanded=records.flatMap(row=>[...new Set([row.person,row.employeeName,...(row.employeeAliases||[])].filter(Boolean))].map(person=>({...row,person})));
  const match=baseAssetMatcher(expanded.length?expanded:records,query);
  return row=>match(row)||[...new Set([row.employeeName,...(row.employeeAliases||[])].filter(Boolean))].some(person=>match({...row,person}));
}
function filterAssets(records,filters){
  const matching=assetMatcher(records,filters.query),id=compact(filters.query);
  const result=baseFilterAssets(records.filter(matching),{...filters,query:''});
  if(id)result.sort((a,b)=>Number(b.identifiers.includes(id))-Number(a.identifiers.includes(id)));
  return result;
}
let employeeDirectoryCache=null;
if(typeof window!=='undefined')window.addEventListener('triton-session-ended',()=>{employeeDirectoryCache=null});
async function readEmployeeDirectory(settings,signal){
  const owner=settings.userId+':'+fold(settings.account);
  if(employeeDirectoryCache?.owner===owner&&Date.now()-employeeDirectoryCache.time<300000)return employeeDirectoryCache.rows;
  const archive=sharePointArchive(signal,settings.userId||settings.account),token=await settings.getToken(false);
  const month=monthlyExports(await archive.list(token))[0];
  if(!month?.file)throw Error('No employee directory workbook was found.');
  const [blob,{parseOffThread}]=await Promise.all([archive.download(month.file,token),import('../workbook-worker.mjs?v=directory-search-270101')]);
  signal.throwIfAborted();
  // Parsing Excel and extracting the active employee list can take seconds.
  // Keep it off the UI thread; if the worker fails, retain conservative raw
  // assignment search rather than freezing the dashboard with a sync fallback.
  const extracted=await parseOffThread('employee-directory',await blob.arrayBuffer(),signal);
  const rows=extracted.map(row=>({name:displayEmployee(row.name),email:row.email,location:row.location}));
  if(!rows.length)throw Error('No employee directory names were found.');
  signal.throwIfAborted();employeeDirectoryCache={owner,time:Date.now(),rows};return rows;
}

// Business reporting groups stay separate from the inventory's technical fields.
function describeAsset(r){
  if(/\boptiplex\b/i.test(r.model||''))r.type=deviceType(r.type,r.model);
  const form=fold(r.type);
  r.category=/laptop|notebook|2[- ]?in[- ]?1|convertible|detachable/.test(form)?'Laptops':
    /desktop|tower|all[- ]in[- ]one|micro pc/.test(form)?'Desktops':
    /tablet|ipad/.test(form)?'Tablets':
    /smartphone|iphone|\bphone\b/.test(form)?'Phones':
    !valid(form)||form==='unclassified'?'Requires Review':r.type;
  const model=String(r.model||'').trim().replace(/\s+/g,' ');
  r.modelGroup=!valid(model)||/don.t contact/i.test(model)?'Model not recorded':
    r.manufacturer==='Dell'&&r.category==='Laptops'?model.replace(/^Dell\s+/i,'').replace(/\s+(?:2n1|2[- ]?in[- ]?1)$/i,''):model;
  if(r.search!==undefined){
    const keywords=fold([r.category,r.modelGroup,r.type,/2-in-1/.test(r.type)?'convertible 2in1 2n1':''].join(' '));
    if(!r.search.endsWith(keywords))r.search+=' '+keywords;
  }
  return r;
}
const productPhotos = new Map([
  ["dell:optiplex 3080 micro",{"name":"OptiPlex 3080 Micro","image":"https://www.refurbit.com/cdn/shop/files/DellOptiplex3080Micromainimage.jpg?v=1741970864","source":"https://www.refurbit.com/products/dell-optiplex-3080-micro-desktop-intel-core-i5-16gb-ram-512gb-ssd-win11-pro-renewed"}],
  ["dell:optiplex 3020 small form factor",{"name":"OptiPlex 3020 Small Form Factor","image":"https://media.takealot.com/covers_images/9b90bbc3aaf04524aac96c81bbffbe7a/s-zoom.file","source":"https://www.takealot.com/certified-pre-owned-dell-optiplex-3020-sff-intel-i3-4th-gen-4-25/PLID100784046"}],
  ["dell:optiplex 9020 small form factor",{"name":"OptiPlex 9020 Small Form Factor","image":"https://shop.secondbuy.de/thumbnail/f3/d0/8c/1700055884/optiplex_9020_2500x2500_1_1280x1280.jpg","source":"https://www.secondbuy.de/pc/dell-inc./dell-inc.-optiplex-9020-SISSK14760M"}],
  ["dell:optiplex 7020 micro", {name:"OptiPlex Micro 7020",image:"https://www.sklep-dell.pl/media/products/8c157fdd2cb852a3aa68e00d01f093a5/images/thumbnail/large_Optiplex-7020-mff.png?lm=1737952453",source:"https://www.dell.com/support/product-details/en-us/product/optiplex-7020-micro/overview"}],
  ["dell:optiplex micro 7020", {name:"OptiPlex Micro 7020",image:"https://www.sklep-dell.pl/media/products/8c157fdd2cb852a3aa68e00d01f093a5/images/thumbnail/large_Optiplex-7020-mff.png?lm=1737952453",source:"https://www.dell.com/support/product-details/en-us/product/optiplex-7020-micro/overview"}],
  ["hp:hp fortis g1i 14-inch chromebook enterprise", {name:"HP Fortis G1i 14-inch Chromebook Enterprise (B6AX4UT)",image:"https://hp.widen.net/content/ojvqxccwyq/png/ojvqxccwyq.png?w=400&h=400&dpi=72&color=ffffff00",source:"https://support.hp.com/us-en/product/hp-fortis-g1i-14-inch-chromebook-enterprise/2102738052/model/2102738059"}],
  ["dell:pro micro qcm1250", {name:"Dell Pro Micro QCM1250",image:"https://dealtargets.com/cdn/shop/files/V6TNK.jpg?crop=center&height=1200&v=1744897934&width=1200",source:"https://dealtargets.com/products/dell-v6tnk-dell-pro-micro-qcm1250"}],
  ["microsoft:surface laptop go 2", {"name":"Surface Laptop Go 2","image":"https://support.microsoft.com/en-us/surface/media/surface-laptop-go-2-open.png","source":"https://support.microsoft.com/en-us/surface/models/surface-laptop-go-2-features"}],
  ["microsoft:surface laptop go 3", {"name":"Surface Laptop Go 3","image":"https://support.microsoft.com/en-us/surface/media/surface-laptop-go-3-front.png","source":"https://support.microsoft.com/en-us/surface/models/surface-laptop-go-3-features"}],
  ["microsoft:surface laptop go", {"name":"Surface Laptop Go","image":"https://support.microsoft.com/en-us/surface/media/dc927bda-3632-2226-9291-8e2cddbf7e62.png","source":"https://support.microsoft.com/en-us/surface/models/surface-laptop-go-1st-gen-specs-and-features"}],
  ["microsoft:surface laptop 4", {"name":"Surface Laptop 4","image":"https://support.microsoft.com/en-us/surface/media/surfacelaptop4-front.png","source":"https://support.microsoft.com/en-us/surface/models/surface-laptop-4-features"}],
  ["microsoft:surface laptop 4 15-inch", {"name":"Surface Laptop 4","image":"https://support.microsoft.com/en-us/surface/media/surfacelaptop4-front.png","source":"https://support.microsoft.com/en-us/surface/models/surface-laptop-4-features"}],
  ["microsoft:surface go 2", {"name":"Surface Go 2","image":"https://support.microsoft.com/en-us/surface/media/surface-go-2-call-out.png","source":"https://support.microsoft.com/en-us/surface/models/surface-go-2-specs-and-features"}],
  ["microsoft:surface go 3", {"name":"Surface Go 3","image":"https://support.microsoft.com/en-us/surface/media/surfacego3callout.png","source":"https://support.microsoft.com/en-us/surface/models/surface-go-3-features"}],
  ["hp:hp envy 17-ch2747nr", {"name":"HP ENVY 17-ch2747nr (6Y042UA)","image":"https://hp.widen.net/content/92kohhpdhu/png/92kohhpdhu.png?w=400&h=400&dpi=72&color=ffffff00","source":"https://support.hp.com/us-en/product/troubleshooting/hp-envy-17-laptop-pc-17-ch2000/model/2101006164?sku=6Y042UA"}],
  ["dell:latitude 5440", {"name":"Dell Latitude 5440","image":"https://www.firstshop.co.za/cdn/shop/files/210-bfzy-3400006579663-5-windows-laptops-1167856369.jpg?v=1747644902&width=1000","source":"https://www.firstshop.co.za/products/dell-latitude-5440-14-inch-fhd-laptop-intel-core-i5-1345u-512gb-ssd-8gb-ram-win-11-pro-326548"}]
]);
const applePhotos = [
  {"image":"https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad-mini/ipad-mini-2026-colors.png","models":["A3595","A3596","A3597"],"source":"https://support.apple.com/en-gb/108043","name":"iPad mini (A20 Pro)"},
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-18-pro-colors.png",
    "models": [
      "A3472",
      "A3713",
      "A3715",
      "A3714"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 18 Pro"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-17-pro-max-colors.png",
    "models": [
      "A3257",
      "A3525",
      "A3527",
      "A3526"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 17 Pro Max"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-17-pro-colors.png",
    "models": [
      "A3256",
      "A3522",
      "A3524",
      "A3523"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 17 Pro"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-16-pro-max-colors.png",
    "models": [
      "A3084",
      "A3295",
      "A3297",
      "A3296"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 16 Pro Max"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-16-pro-colors.png",
    "models": [
      "A3083",
      "A3292",
      "A3294",
      "A3293"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 16 Pro"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-16-plus-colors.png",
    "models": [
      "A3082",
      "A3289",
      "A3291",
      "A3290"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 16 Plus"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/fall-2023-iphone-colors-iphone-15-pro-max.png",
    "models": [
      "A2849",
      "A3105",
      "A3108",
      "A3106"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 15 Pro Max"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/fall-2023-iphone-colors-iphone-15-pro.png",
    "models": [
      "A2848",
      "A3101",
      "A3104",
      "A3102"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 15 Pro"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-14-pro-max-colors.png",
    "models": [
      "A2651",
      "A2893",
      "A2896",
      "A2895",
      "A2894"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 14 Pro Max"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-14-pro-colors.png",
    "models": [
      "A2650",
      "A2889",
      "A2892",
      "A2891",
      "A2890"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 14 Pro"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/2022-spring-iphone13-pro-colors.png",
    "models": [
      "A2483",
      "A2636",
      "A2639",
      "A2640",
      "A2638"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 13 Pro"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-12-pro-max/iphone12-pro-max-colors.jpg",
    "models": [
      "A2342",
      "A2410",
      "A2412",
      "A2411"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 12 Pro Max"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/iphone/2021-iphone12-colors.png",
    "models": [
      "A2172",
      "A2402",
      "A2404",
      "A2403"
    ],
    "source": "https://support.apple.com/en-us/108044",
    "name": "iPhone 12"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/2021-ipad-pro-11-colors.png",
    "models": [
      "A2377"
    ],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad Pro 11-inch (3rd generation)"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/ios13-4-ipad-pro-4gen-12-9-in.png",
    "models": [
      "A2229",
      "A2232"
    ],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad Pro 12.9-inch (4th generation)"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/ios11-ipad-pro-12-in.png",
    "models": ["A1670", "A1671", "A1821"],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad Pro 12.9-inch (2nd generation)"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/identify-ipad-pro-9-7.png",
    "models": [
      "A1673",
      "A1675"
    ],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad Pro (9.7-inch)"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/ipad-air-3gen.png",
    "models": [
      "A2152",
      "A2123",
      "A2153"
    ],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad Air (3rd generation)"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/identify-ipad-air2.png",
    "models": [
      "A1566"
    ],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad Air 2"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/identify-ipad-mini2.png",
    "models": [
      "A1489"
    ],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad mini 2"
  },
  {
    "image": "https://cdsassets.apple.com/live/7WUAS350/images/ipad/ipad/ipad-8th-gen-colors.png",
    "models": [
      "A2270",
      "A2428",
      "A2429",
      "A2430"
    ],
    "source": "https://support.apple.com/en-us/108043",
    "name": "iPad (8th generation)"
  }
];
const applePhotosByNumber = new Map(applePhotos.flatMap(photo=>photo.models.map(number=>[number.toLowerCase(),photo])));
const applePhotosByName = new Map(applePhotos.map(photo=>[photo.name.toLowerCase(),photo]));
const appleModelAliases = new Map([
  ['ipad pro (12.9-inch) (4th generation)','ipad pro 12.9-inch (4th generation)'],
  ['ipad (10.2-inch, 8th generation)','ipad (8th generation)'],
  ['ipad pro 11" 3rd generation','ipad pro 11-inch (3rd generation)'],
  ['ipad pro with wi-fi + cellular (9.7-inch, 1st generation) (128 gb space gray)','ipad pro (9.7-inch)']
]);
const galaxyA9Photo = {"name":"Samsung Galaxy Tab A9+ 5G (SM-X218U)","image":"https://multimedia.bbycastatic.ca/multimedia/products/1500x1500/181/18196/18196431.jpeg","source":"https://www.bestbuy.ca/en-ca/product/samsung-galaxy-tab-a9-5g-sm-x218u-tablet-11-wuxga/18196431"};
function displayPhone(value) {
  const raw = String(value ?? '').trim();
  const digits = raw.replace(/\D/g,'');
  if (!valid(raw) || digits.length < 7 || /^0+$/.test(digits)) return '';
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return national.length === 10 ? `(${national.slice(0,3)}) ${national.slice(3,6)}-${national.slice(6)}` : raw;
}

function exactProductPhoto(record) {
  const manufacturer = fold(record.manufacturer);
  const model = fold(record.model).replace(/\s+/g,' ');
  if (manufacturer === 'samsung' && model === 'sm-x218u') return galaxyA9Photo;
  if (manufacturer === 'apple') {
    const number = /\b(a\d{4})\b/.exec(model)?.[1];
    const name = model.replace(/\s*\(a\d{4}\)\s*$/, '');
    const photo = applePhotosByName.get(appleModelAliases.get(name)||name);
    if (!number) return photo && !/colors\./i.test(photo.image) ? photo : null;
    const numberedPhoto = applePhotosByNumber.get(number);
    return numberedPhoto===photo || (numberedPhoto && /^(ipad|ipad air)$/.test(name)) ? (numberedPhoto && !/colors\./i.test(numberedPhoto.image) ? numberedPhoto : null) : null;
  }
  const bareModel = model.replace(/\s+\([^()]+\)$/, '');
  const key = manufacturer === 'dell' ? bareModel.replace(/^dell\s+/, '') : bareModel;
  return productPhotos.get(manufacturer+':'+key);
}
// Model cards use the existing curated product catalogue. Apple's color lineup
// photos are valid reference imagery here, not an exact color of an assigned unit.
function equipmentProduct(record) {
  const model=fold(record.model).replace(/\s+/g,' ');
  if(fold(record.manufacturer)==='apple'){
    const number=/\b(a\d{4})\b/.exec(model)?.[1];
    const name=model.split(/\s*\(?a\d{4}\)?\b/)[0].trim();
    const byName=applePhotosByName.get(appleModelAliases.get(name)||name);
    const byNumber=number&&applePhotosByNumber.get(number);
    if(number){
      if(byNumber&&(byName===byNumber||!name||/^(iphone|ipad|ipad air|ipad mini|ipad pro)$/.test(name)))return byNumber;
      return null; // Do not label conflicting model identifiers as another product.
    }
    return byName||null;
  }
  return exactProductPhoto(record)||null;
}
const equipmentReferencePhotos=new Map([
  [
    "dell:dell pro micro desktop",
    {
      "name": "Dell Pro Micro Desktop",
      "image": "https://i.dell.com/assetlink/img/global/dell-pro-qcm1255-micro-desktop-c-00015lf000-bk-dl16ek8-large.png?size=300%2C300",
      "source": "https://www.dell.com/en-us/shopping/windows-desktops",
      "reference": true
    }
  ],
  [
    "dell:pro 16",
    {
      "name": "Dell Pro 16",
      "image": "https://static-media.laptopoutlet.co.uk/catalog/product/7/6/7685174e2097d61852be82bda9314c74.jpg?height=650",
      "source": "https://www.laptopoutlet.co.uk/dell-pro-pc16250-laptop-intel-jy4fk.html",
      "alternates": ["https://ardes.bg/uploads/original/dell-pro-16-pc16250-636758.jpg","https://images.tcdn.com.br/img/img_prod/740836/notebook_dell_pro_16_pc16250_i7_150u_16gb_ssd_512gb_tela_16_windows_11_pro_25029_2_db6eb4b968a57d32c0853e59e6908ef1.jpg"],
      "reference": true
    }
  ],
  [
    "dell:optiplex 7020",
    {
      "name": "Dell OptiPlex 7020 (tower reference)",
      "image": "https://tienda.ietres.com/media/catalog/product/cache/81c729132649484cb6d742515cd80d6c/d/e/dell-optiplex-7020-torre_01_1200x1200_1.jpg",
      "source": "https://tienda.ietres.com/dell-sobremesa-optiplex-7020-torre-02w5d",
      "reference": true
    }
  ],
  [
    "dell:pro 14",
    {
      "name": "Dell Pro 14",
      "image": "https://cdn.comparez-malin.fr/img/dell/2025/41129/dell-pro-14-pc14250-2.jpg",
      "source": "https://www.comparez-malin.fr/informatique/pc-portable/dell-pro-14-pc14250-core-5-16-go-512-go-w11-pro-bts013-pc14250-fr.html",
      "reference": true
    }
  ],
  [
    "dell:dell pro 24 aio plus desktop",
    {
      "name": "Dell Pro 24 All-in-One Plus",
      "image": "https://i.dell.com/is/image/DellContent/content/dam/ss2/product-images/dell-client-products/desktops/dell-pro/qb24250/media-gallery/desktop-aio-dell-pro-qb24250-gy-gallery-1.psd?chrss=full&fmt=png-alpha&hei=480&pscan=auto&qlt=100%2C1&resMode=sharp2&scl=1&size=472%2C480&wid=472",
      "source": "https://www.dell.com/es-es/shop/sobremesas-y-estaciones-de-trabajo/sobremesa-dell-pro-24-all-in-one-plus/spd/dell-pro-qb24250-aio",
      "reference": true
    }
  ],
  [
    "dell:latitude 3340",
    {
      "name": "Dell Latitude 3340",
      "image": "https://cdn.cs.1worldsync.com/a1/00/a100580b-8c89-4572-b946-9f786b85f784.jpg",
      "source": "https://www.shi.ca/product/48215332/Dell-Latitude-3340-%28Version-2024%29",
      "reference": true
    }
  ],
  [
    "dell:latitude 3540",
    {
      "name": "Dell Latitude 3540",
      "image": "https://spacenet.tn/146832-large_default/pc-portable-dell-latitude-3540-i5-13gen-8-go-256go-ssd-noir.jpg",
      "source": "https://spacenet.tn/pc-portable-tunisie/57708-pc-portable-dell-latitude-3540-i5-13gen-8-go-256go-ssd-noir.html",
      "reference": true
    }
  ],
  [
    "dell:latitude 5550",
    {
      "name": "Dell Latitude 5550",
      "image": "https://i5.walmartimages.com/seo/Dell-Latitude-5000-5550-15-6-Full-HD-Intel-Core-Ultra-5-125U-4-3-GHz-12-Core-16GB-Ram-512-GB-SSD-Intel-Graphics-Windows-11-Pro-Gray-Notebook_93fcc153-f24a-4f34-bc8a-d434edabf278.23e7ce6da8b14324803c0b92738b5557.jpeg?odnBg=FFFFFF&odnHeight=768&odnWidth=768",
      "source": "https://www.walmart.com/ip/Dell-Latitude-5000-5550-15-6-Full-HD-Intel-Core-Ultra-5-125U-4-3-GHz-12-Core-16GB-Ram-512-GB-SSD-Intel-Graphics-Windows-11-Pro-Gray-Notebook/5517412087",
      "reference": true
    }
  ],
  [
    "dell:latitude 5350",
    {
      "name": "Dell Latitude 5350",
      "image": "https://cdn2.electronicscrazy.sg/Productimage/2025-05-1403-29-2612.webp",
      "source": "https://www.electronicscrazy.sg/dell-latitude-5350-laptop-13-3-inches-full-hd-display-intel-core-u5-125u-16gb-ram-512gb-ssd-windows-11-pro-convertible-2-in-1-notebook/",
      "reference": true
    }
  ],
  [
    "dell:latitude 5450",
    {
      "name": "Dell Latitude 5450",
      "image": "https://imagecdn.jw.com.au/media/catalog/product/3/d/3d912516aff444f13f71decb8559dd2cfe70889b.jpg?height=514&image-type=image&store=default&width=514",
      "source": "https://www.jw.com.au/product/dell-latitude-5450-14-fhd-u5-125u-16gb-512-w11p",
      "reference": true
    }
  ],
  [
    "dell:latitude 3520",
    {
      "name": "Dell Latitude 3520",
      "image": "https://www.firstshop.co.za/cdn/shop/products/n063l352015emea-ref-traditional-laptops-34799785443492.png?v=1662729245",
      "source": "https://www.firstshop.co.za/products/dell-latitude-3520-15-6-inch-fhd-laptop-intel-core-i5-1135g7-512gb-ssd-8gb-ram-win11-pro-n063l352015emea_ref-154621",
      "reference": true
    }
  ],
  [
    "dell:latitude 5520",
    {
      "name": "Dell Latitude 5520",
      "image": "https://www.ibocare.nl/image/cache/catalog/producten/dell-latitude-5520-4-1200x1200.jpg",
      "source": "https://www.ibocare.nl/dell-latitude-5520",
      "reference": true
    }
  ],
  [
    "dell:latitude 7450",
    {
      "name": "Dell Latitude 7450",
      "image": "https://www.firstshop.co.za/cdn/shop/files/n032l745014emea-windows-laptops-59695209611631.jpg?v=1738285295&width=1200",
      "source": "https://www.firstshop.co.za/products/dell-latitude-7450-14-inch-fhd-laptop-intel-core-ultra-7-155u-1tb-ssd-16gb-ram-win-11-pro-317080",
      "reference": true
    }
  ],
  [
    "dell:latitude 3330",
    {
      "name": "Dell Latitude 3330",
      "image": "https://uploads-ssl.webflow.com/6330840fd726c770a6cfdd2e/634fa057806ba5cd43b01dbf_Dell%20Latitude%203330.png",
      "source": "https://www.comprint.co.in/product/dell-latitude-3330",
      "reference": true
    }
  ],
  [
    "dell:latitude 3350",
    {
      "name": "Dell Latitude 3350",
      "image": "https://i.ebayimg.com/images/g/xzkAAOSwlhBgmMRP/s-l640.jpg",
      "source": "https://www.ebay.com/p/1166277947",
      "reference": true
    }
  ],
  [
    "dell:latitude 3590",
    {
      "name": "Dell Latitude 3590",
      "image": "https://www.untech.com.au/cdn/shop/files/dell-inc-latitude-3590-156-fhd-i5-8250u-16gb-ram-256-gb-ssd-w11-305260_1600x.png?v=1748354814",
      "source": "https://www.untech.com.au/products/dell-latitude-3590-15-6-fhd-i5-8250u",
      "reference": true
    }
  ],
  [
    "dell:latitude e5450",
    {
      "name": "Dell Latitude E5450",
      "image": "https://c1.neweggimages.com/productimage/nb1280/A6YCD2109151BRHSN.jpg",
      "source": "https://www.newegg.com/dell-latitude-14-0-non-touch-screen-intel-core-i7-5600u-intel-hd-graphics-5500-16gb-memory-500-gb-ssd-black-silver/p/1TS-000A-0JBT3",
      "reference": true
    }
  ],
  [
    "apple:macbook air 13.6-inch (a2681)",
    {
      "name": "MacBook Air 13.6-inch (A2681)",
      "image": "https://i.ebayimg.com/images/g/H~cAAeSweIJo5bA8/s-l1200.jpg",
      "source": "https://www.ebay.com/itm/365908684240",
      "reference": true
    }
  ],
  [
    "dell:dell pro 24 all-in-one qc24250",
    {
      "name": "Dell Pro 24 All-in-One QC24250",
      "image": "https://forcecom.kz/upload/iblock/049/1i3y5nj6gkbtgqzlsxno3gwp0oqk00lz.jpg",
      "source": "https://forcecom.kz/catalog/monobloki/model/600503/",
      "reference": true
    }
  ],
  [
    "apple:macbook pro 14\"",
    {
      "name": "MacBook Pro 14-inch (reference generation)",
      "image": "https://sotohit.ru/d/macbook_pro_14_2023_serebristyi.png",
      "source": "https://sotohit.ru/internet-magazin2/product/noutbuk-apple-macbook-pro-14-2024-silver-mx2e3",
      "reference": true
    }
  ],
  [
    "dell:optiplex 3080",
    {
      "name": "Dell OptiPlex 3080 (tower reference)",
      "image": "https://www.promoinfo.com.br/img/anuncios/271398.jpg",
      "source": "https://www.promoinfo.com.br/anuncios/MostraProduto/271398/computador-desktop-dell-i5-/-8gb-ram-/-1tb-hd",
      "reference": true
    }
  ],
  [
    "hp:hp notebook 15-dy1043dx (192l0ua)",
    {
      "name": "HP Notebook 15-dy1043dx",
      "image": "https://markcomp.az/uploads/posts/2021-02/1613907494_81dhoou8ol._ac_sl1500_.jpg",
      "source": "https://markcomp.az/noutbuklar/1088-hp-laptop-15-dy1043dx-intel-core-i5-1035g1-156-hd-touch-screen-ram-12-gb-intel-uhd-graphics-ssd-256-gb-nvme-156-hd-touch-screen-windows-10-license.html",
      "reference": true
    }
  ],
  [
    "dell:optiplex micro 3000",
    {
      "name": "Dell OptiPlex 3000 Micro",
      "image": "https://img.bobshop.co.za/image/upload/f_auto%2Cq_auto%3Aeco%2Cd_notfound.png/user_images/149/992149/240426085608_2.jpg",
      "source": "https://www.bobshop.co.za/dell-optiplex-3000-micro-i5-12500t-16gb-256gb-wifi-windows-pro-warranty/p/668536613",
      "reference": true
    }
  ],
  [
    "microsoft:surface pro 7+",
    {
      "name": "Microsoft Surface Pro 7+",
      "image": "https://e-katalog.pl/jpg_zoom1/2107116.jpg",
      "source": "https://e-katalog.pl/MICROSOFT-SURFACE-PRO-7-PLUS-128GB.htm",
      "reference": true
    }
  ],
  [
    "dell:optiplex 3280 aio",
    {
      "name": "Dell OptiPlex 3280 All-in-One",
      "image": "https://cdn.cs.1worldsync.com/bc/bb/bcbbb5c4-62a6-43a3-a944-f0ad7097aeb2.jpg",
      "source": "https://www.publicsector.shidirect.com/product/44257066/Dell-OptiPlex-3280-All-In-One",
      "reference": true
    }
  ],
  [
    "dell:optiplex 3020",
    {
      "name": "Dell OptiPlex 3020 (reference configuration)",
      "image": "https://i5.walmartimages.com/asr/c6f8c1fe-10bb-4dae-8da1-55d0972643e1.8759f4b2970f1f9d1aebc377e9a93f37.jpeg?odnBg=FFFFFF&odnHeight=640&odnWidth=640",
      "source": "https://www.walmart.ca/en/ip/Refurbished-Dell-Optiplex-Desktop-Intel-i3-4130-3020/6000200351309?athbdg=L1600&classType=REGULAR",
      "reference": true
    }
  ],
  [
    "cradlepoint:lm960a18",
    {
      "name": "LM960A18 modem module",
      "image": "https://portal.powertec.com.au/sites/default/files/styles/scale_square_650/public/2024-05/telit-lm960-lte-category-18-modem-module.png.webp?itok=PJhdWKwI",
      "source": "https://portal.powertec.com.au/equipment/it-networking/network-devices/wireless-modules/telit-lm960a18",
      "reference": true
    }
  ],
  [
    "dell:optiplex 5400 aio",
    {
      "name": "Dell OptiPlex 5400 All-in-One",
      "image": "https://www.anhoch.com/storage/media/aiodo5400-16gb.jpg",
      "source": "https://www.anhoch.com/products/all-in-one-pc-dell-optiplex-5400-i512500-16gb256gb24-fullhdpro-kb-plus-mouse-7821",
      "reference": true
    }
  ],
  [
    "dell:precision 3540",
    {
      "name": "Dell Precision 3540",
      "image": "https://www.usanotebook.hu/termekek/Dell-Precision-3540-68693B.jpg",
      "source": "https://www.usanotebook.hu/laptop/dell-precision-3540-n021p3540emea/P68693",
      "reference": true
    }
  ],
  [
    "dell:optiplex 9020",
    {
      "name": "Dell OptiPlex 9020 (small-form-factor reference)",
      "image": "https://www.dell.com/community/assets/community/687062f5-603c-4f5f-ab9d-31aa7cacb376/71uP5UtVUKS-780466da-6944-4fea-8e7d-26780bf32cf8-209013145.jpg",
      "source": "https://www.dell.com/community/en/conversations/optiplex-desktops/my-optiplex-9020/688953fb77e0591bad93d84c",
      "reference": true
    }
  ],
  [
    "cisco:nim-4g-lte-na",
    {
      "name": "Cisco NIM-4G-LTE-NA",
      "image": "https://serverorbit.com/images/detailed/225/NIM-4G-LTE-NA-Cisco-Ethernet-Interface-Module.jpg",
      "source": "https://serverorbit.com/buy-cisco-nim-4g-lte-na-wireless-network-interface-module/",
      "reference": true
    }
  ],
  [
    "dell:optiplex micro 7010",
    {
      "name": "Dell OptiPlex 7010 Micro",
      "image": "https://img.bobshop.co.za/f_auto%2Cc_fit%2Cw_900%2Ch_900%2Cd_notfound.png/user/5046419/7010_B_VGriThRqW.jpg",
      "source": "https://www.bobshop.co.za/dell-optiplex7010-micro-core-i5-13th-gen-16gb-ram-512gb-ssd-windows-11-pro/p/676532965",
      "reference": true
    }
  ],
  [
    "cradlepoint:w1850-5gb",
    {
      "name": "Cradlepoint W1850 5G Adapter",
      "image": "https://cmo-online.com/cdn/shop/files/1.jpg?v=1722255589",
      "source": "https://cmo-online.com/products/cradlepoint-w1850-adapter-5gb-modem-1-yr-netcloud-branch-5g-adapter-essentials",
      "reference": true
    }
  ],
  [
    "dell:dell optiplex micro 7010",
    {
      "name": "Dell OptiPlex 7010 Micro",
      "image": "https://img.bobshop.co.za/f_auto%2Cc_fit%2Cw_900%2Ch_900%2Cd_notfound.png/user/5046419/7010_B_VGriThRqW.jpg",
      "source": "https://www.bobshop.co.za/dell-optiplex7010-micro-core-i5-13th-gen-16gb-ram-512gb-ssd-windows-11-pro/p/676532965",
      "reference": true
    }
  ],
  [
    "dell:dell pro plus 24 aio desktop",
    {
      "name": "Dell Pro 24 All-in-One Plus",
      "image": "https://i.dell.com/is/image/DellContent/content/dam/ss2/product-images/dell-client-products/desktops/dell-pro/qb24250/media-gallery/desktop-aio-dell-pro-qb24250-gy-gallery-1.psd?chrss=full&fmt=png-alpha&hei=480&pscan=auto&qlt=100%2C1&resMode=sharp2&scl=1&size=472%2C480&wid=472",
      "source": "https://www.dell.com/es-es/shop/sobremesas-y-estaciones-de-trabajo/sobremesa-dell-pro-24-all-in-one-plus/spd/dell-pro-qb24250-aio",
      "reference": true
    }
  ]
]
);
const recoveredProductPhotos=new Map(Object.entries({"dell:optiplex 7020":{"name":"Dell OptiPlex 7020 · tower","image":"https://tienda.ietres.com/media/catalog/product/cache/81c729132649484cb6d742515cd80d6c/d/e/dell-optiplex-7020-torre_01_1200x1200_1.jpg","source":"https://tienda.ietres.com/dell-sobremesa-optiplex-7020-torre-02w5d","reference":true,"cacheKey":"dell:optiplex 7020"},"dell:precision 3540":{"name":"Dell Precision 3540","image":"https://media.ldlc.com/r1600/ld/products/00/05/56/65/LD0005566522_2.jpg","source":"https://www.ldlc.com/fiche/PB00287122.html","reference":true,"cacheKey":"dell:precision 3540","alternates":["https://cdn11.bigcommerce.com/s-7469yraruq/images/stencil/original/products/18193/117625/71_dJHN3iHL._AC_SL1500___57951.1742242401.1280.1280__25304.1744652697.jpg"]},"microsoft:surface pro 7+":{"name":"Microsoft Surface Pro 7+","image":"https://files.refurbed.com/ii/microsoft-surface-pro-7-plus-i7-1670504838.jpg","source":"https://www.refurbed.nl/p/microsoft-surface-pro-7-plus-i7/","reference":true,"cacheKey":"microsoft:surface pro 7+","alternates":["https://nz.renewd.com.au/cdn/shop/files/Untitleddesign-2024-05-15T110210.420_c00b9b3a-0179-4292-a212-b826df34c726_1024x1024.png?v=1715735304"]},"dell:optiplex 5400 aio":{"name":"Dell OptiPlex 5400 All-in-One","image":"https://i.dell.com/is/image/DellContent/content/dam/ss2/products/desktops-and-all-in-ones/optiplex/5400-aio/spi/ng/desktop-aio-optiplex-24-5400-relsize-500-ng.psd?fmt=png-alpha&hei=385&wid=500","source":"https://www.dell.com/support/product-details/en-us/product/optiplex-5400-aio/drivers","reference":true,"cacheKey":"dell:optiplex 5400 aio","alternates":["https://cdn.cs.1worldsync.com/e8/c0/e8c058b5-6026-4527-b2e5-a1ede6d87200.jpg"]},"dell:optiplex 7010":{"name":"Dell OptiPlex 7010 · tower","image":"https://altex.com/cdn/shop/files/dell-v1gd6-optiplex-7010-desktop-tower-computer-intel-core-i7-13700-16gb-memory-512gb-ssd-black-662262.jpg?v=1733276113&width=2048","source":"https://altex.com/products/dell-v1gd6-optiplex-7010-desktop-tower-computer-intel-core-i7-13700-16gb-512gb-ssd-black","reference":true,"cacheKey":"dell:optiplex 7010"},"hp:hp chromebook (lte)":{"name":"HP Chromebook · family reference","image":"https://i5.walmartimages.com/seo/HP-Chromebook-14-G7-14-Chromebook-HD-1366-x-768-Intel-Celeron-N4500-Dual-core-2-Core-4-GB-RAM-32-GB-Flash-Memory-Black_fe543c35-db9f-4d69-80d0-e26ba0908baa.e39e2775b11c44d019e09d036538699f.jpeg","source":"https://business.walmart.com/ip/HP-Chromebook-14-G7-14-Chromebook-HD-1366-x-768-Intel-Celeron-N4500-Dual-core-2-Core-4-GB-RAM-32-GB-Flash-Memory-Black/17817124801","reference":true,"cacheKey":"hp:hp chromebook (lte)","family":true},"apple:ipad pro 2nd gen":{"name":"iPad Pro · family reference","image":"https://devicehd.com/img_dir/tablets/apple-ipad-pro-12dtt9-inch-2nd-generation-2017-1.png","source":"https://devicehd.com/tablets/cn/product/63e961ac53a85104648ec2e4/","reference":true,"cacheKey":"apple:ipad pro 2nd gen","family":true}}));
for(const [key,product] of recoveredProductPhotos)equipmentReferencePhotos.set(key,product);
for(const [key,example] of Object.entries({"dell:optiplex micro":"dell:optiplex micro 7010","dell:optiplex aio":"dell:optiplex 5400 aio","dell:optiplex aio +":"dell:optiplex 5400 aio","microsoft:surface pro":"microsoft:surface pro 7+","microsoft:surface pro go":"microsoft:surface pro 7+","apple:macbook":"apple:macbook air 13.6-inch (a2681)"})){
 const product=equipmentReferencePhotos.get(example);
 if(product)equipmentReferencePhotos.set(key,{...product,family:true,reference:true,name:product.name+' · family example'});
}
// Reviewed against model-specific product listings; cached images work even when third-party hosts fail.
const reviewedPhotoSources=[{"key":"dell:latitude 5520","url":"https://wisetekstore.com/cdn/shop/files/LATITUDE5520_11662acf-1929-4f79-81e1-c71d4e367e9f.png?v=1771499687&width=1500","source":"https://wisetekstore.com/products/dell-latitude-5520-i5-1145g7-2-60-ghz-15-6-english-keyboard"},{"key":"microsoft:surface laptop 4","url":"https://media-cdn.bnn.in.th/112526/Microsoft-Laptop4-Platinum--1-square_medium.jpg","source":"https://www.bnn.in.th/th/p/notebook/thin-light-notebook/microsoft-surface/microsoft-laptop4-13in-r5se16gb256-platinum-thailand-7ip-00022-889842742961_dxl8k0"},{"key":"microsoft:surface laptop go 3","url":"https://media.ldlc.com/r1600/ld/products/00/06/08/97/LD0006089786_0006100942.jpg","source":"https://www.ldlc.com/en/product/PB00589685.html"},{"key":"microsoft:surface laptop go 2","url":"https://smadshop.md/image/cache/product/kompyuternaya-tehnika/noutbuki/microsoft/noutbuk-microsoft-surface-laptop-go-2-intel-core-i5-1135g7-8gb-lpddr4x-128gb-platinum-750x750.jpg","source":"https://smadshop.md/kompyuternaya-tehnika/microsoft-surface-laptop-go-2-intel-core-i5-1135g-8gb-lpddr4x-128gb-plati-noutbuk-surface-laptop-go-.html"},{"key":"microsoft:surface laptop go","url":"https://www.mobileciti.com.au/media/catalog/product/m/i/microsoft-surface-laptop-go-12-5-platinum-main_2_1.jpg?height=265&image-type=image&store=mobileciti&width=265","source":"https://www.mobileciti.com.au/microsoft-surface-laptop-go-12-4-i5-256gb-8gb-21m-00016-platinum"},{"key":"microsoft:surface go 2","url":"https://cdn11.bigcommerce.com/s-je364a6h/images/stencil/1280x1280/products/238532/192125/79644152_5706373626__26729.1662749712.jpg?c=2&imbypass=on","source":"https://computerdealsdirect.com/microsoft-surface-go-2-tablet-intel-pentium-4gb-ram-64gb-ssd-10-5-touch-windows-10-pro-stz-00001/?srsltid=AfmBOooLLrtIC-weYsmFi0mWVMov0046Cl9vVzgj1K228DdjbGgaErlv"},{"key":"microsoft:surface go 3","url":"https://i5.walmartimages.com/seo/Microsoft-Surface-Go-3-10-5-Pixel-Sense-Display-10-Point-Multi-touch-Intel-Pentium-Gold-6500Y-4GB-RAM-64GB-eMMC-Platinum-Windows-11-8V6-00001_03c34a6a-6033-4619-86ac-3acca4aa3757.6639fd3f3c76aaf050af589a4728e310.jpeg","source":"https://www.ubuy.kr/en/product/416Y2BHZ6-microsoft-surface-go-3-10-5-pixel-sense-display-10-point-multi-touch-intelpentium-gold-6500y-4gb-ram-64gb-emmc-platinum-windows-11-8v6-00001"}];
for(const {key,url,source} of reviewedPhotoSources){
  const catalog=key.startsWith('microsoft:')?productPhotos:equipmentReferencePhotos;
  const prior=catalog.get(key);
  if(prior)catalog.set(key,{...prior,image:url,source:prior.source||source,photoSource:source,auditKey:key,alternates:[prior.image,...(prior.alternates||[])]});
}
// Exact Dell models identified by service-tag-matched TechDirect lookups.
for(const [key,product] of [["dell:inspiron 3847",{"name":"Dell Inspiron 3847","image":"https://img.it-sale.ro/cache/catalog/Alex/Produse/calculatoare/dell-3847/calculator-second-hand-dell-inspiron-3847-tower-intel-core-i3-4130-3-40ghz-8gb-ddr3-50-6dffba460e96808949a5ae43983239c4-66188-750x750.jpg","source":"https://www.interlink.ro/calculator-dell-inspiron-3847-tower-intel-core-i3-41-second-hand-p66188","reference":true,"auditKey":"dell:inspiron 3847","reconciled":true}],["dell:dell pro 13 plus pb13255",{"name":"Dell Pro 13 Plus PB13255 2-in-1","image":"https://macstores.vn/wp-content/uploads/2025/04/dell-pro-13-plus-pb13255-2-in-1-1.jpg","source":"https://macstores.vn/dell-pro-13-plus-pb13255-2-in-1-2025-amd-ryzen-5-220-ram-16gb-ssd-512gb-fhd-plus.html","reference":true,"auditKey":"dell:dell pro 13 plus pb13255","reconciled":true}],["dell:optiplex 7420 aio plus",{"name":"Dell OptiPlex 7420 All-in-One Plus","image":"https://i.dell.com/is/image/DellContent/content/dam/ss2/product-images/dell-client-products/desktops/optiplex-desktops/optiplex-d13-aio/spi-13-5-plus/ng/desktop-aio-optiplex-7420-plus-km5221w-cart-checkout-480-front.png?fmt=png-alpha&hei=480&wid=480","source":"https://www.dell.com/support/product-details/fr-ca/product/optiplex-7420-plus-aio/overview","reference":true,"auditKey":"dell:optiplex 7420 aio plus","reconciled":true}],["dell:optiplex 7420 aio 35w",{"name":"Dell OptiPlex 7420 All-in-One 35W","image":"https://assets.elive.co.nz/images/products/dell-optiplex-7420-35w-all-in-one-desktop-n005o7420aionz-1.jpg","source":"https://www.elive.co.nz/product/dell-optiplex-7420-35w-all-in-one-desktop-n005o7420aionz","reference":true,"auditKey":"dell:optiplex 7420 aio 35w","reconciled":true}]])equipmentReferencePhotos.set(key,product);
equipmentReferencePhotos.delete('microsoft:surface pro go'); // Conflicting family names: do not guess a model.
for(const key of ['dell:optiplex 7020','dell:optiplex 7010','dell:optiplex 3080','dell:optiplex 3020','dell:optiplex 9020']){
  const p=equipmentReferencePhotos.get(key);if(p)equipmentReferencePhotos.set(key,{...p,chassis:true,reference:true});
}
async function imageCacheFallback(product){
 if(!product?.cacheKey)return '';
 try{return (await import('./product-photo-cache.mjs?v=photos261229')).cachedProductPhotos.get(product.cacheKey)||'';}catch{return '';}
}
function equipmentPhotoReference(record){
  if(equipmentModelConflict(record)){const id=/\b(a\d{4})\b/i.exec(record.model)?.[1];const p=id&&applePhotosByNumber.get(id.toLowerCase());return p?{...p,reference:true,identifierReference:true}:null;}
  const maker=fold(record.manufacturer),raw=fold(record.modelGroup||record.model);
  const direct=equipmentReferencePhotos.get(maker+':'+raw)||equipmentReferencePhotos.get(maker+':'+fold(record.model));if(direct)return direct;
  const key=value=>fold(value).replace(/^dell\s+/,'').replace(/\b(optiplex)\s+(\d+)\s+micro\b/,'$1 micro $2').replace(/\b2n1\b|\b2-in-1\b/g,'2 in 1').replace(/[^a-z0-9]/g,'');
  const matches=[...equipmentReferencePhotos].filter(([label])=>label.startsWith(maker+':')&&key(label.slice(maker.length+1))===key(raw)).map(([,photo])=>photo);
  return matches.length&&matches.every(photo=>photo.image===matches[0].image)?matches[0]:null;
}
function equipmentModelConflict(record){
  if(fold(record.manufacturer)!=='apple')return false;
  const model=fold(record.model),number=/\b(a\d{4})\b/.exec(model)?.[1];
  const name=model.split(/\s*\(?a\d{4}\)?\b/)[0].trim();
  const byName=applePhotosByName.get(appleModelAliases.get(name)||name),byNumber=number&&applePhotosByNumber.get(number);
  return Boolean(byName&&byNumber&&byName!==byNumber);
}
function equipmentModel(record){
  const product=equipmentProduct(record);
  const raw=record.modelGroup||'Model not recorded';
  if(fold(record.manufacturer)==='dell'&&/^(?:dell )?optiplex (?:micro 7010|7010 micro)$/i.test(raw))return 'OptiPlex Micro 7010';
  return product?.name||raw;
}
function equipmentModelKey(record){
  return JSON.stringify([record.manufacturer||'Unclassified',fold(equipmentModel(record))]);
}
function equipmentCategory(record){
  if(record.category==='Phones'&&record.manufacturer==='Apple')return 'iPhones';
  return record.category||'Requires Review';
}
function equipmentModelOrder(a,b){
  const phone=name=>/^iphone\s+(\d+)\b/i.exec(name);
  const ap=phone(a.name),bp=phone(b.name);
  if(ap&&bp){
    const generation=Number(bp[1])-Number(ap[1]);
    const variant=name=>/pro max/i.test(name)?4:/pro/i.test(name)?3:/plus/i.test(name)?2:/mini/i.test(name)?0:1;
    if(generation)return generation;
    if(variant(a.name)!==variant(b.name))return variant(b.name)-variant(a.name);
  }
  if(a.name==='Model not recorded')return b.name==='Model not recorded'?0:1;
  if(b.name==='Model not recorded')return -1;
  return b.name.localeCompare(a.name,undefined,{numeric:true,sensitivity:'base'});
}
function equipmentGroups(items){
  const grouped=new Map();
  for(const record of items){
    const key=equipmentModelKey(record);
    if(!grouped.has(key))grouped.set(key,{key,name:equipmentModel(record),manufacturer:record.manufacturer||'Unclassified',items:[],product:null,modelConflict:false});
    const group=grouped.get(key);
    group.items.push(record);
    group.product ||= equipmentProduct(record)||equipmentPhotoReference(record);
    group.modelConflict ||= equipmentModelConflict(record);
  }
  const laptops=items.length>0&&items.every(record=>equipmentCategory(record)==='Laptops');
  return [...grouped.values()].sort((a,b)=>(laptops?b.items.length-a.items.length:0)||equipmentModelOrder(a,b));
}
function equipmentWarranty(items,coverage,today){
  const counts={active:0,expired:0,unknown:0};
  for(const record of items){
    const end=coverage(record)?.end;
    counts[!end?'unknown':end<today?'expired':'active']++;
  }
  return counts;
}
const workbookName = 'MDL - Todd Staged.xlsx';
const portalSheet = 'Portal Asset Changes';
const portalTable = 'PortalAssetChanges';
const graphRoot = 'https://graph.microsoft.com/v1.0';
const siteHost = 'tritonstonela.sharepoint.com';
const sitePath = '/sites/IT';
const libraryPath = sitePath + '/Shared Documents';
const folderPath = ['Triton Management Portal', 'Asset Management'];
const legacyFolderPaths = [['Triton Management Portal', 'Device Inventory'], ['Device Management', 'Device Inventory']];
const folderUrl = new URL('https://tritonstonela-my.sharepoint.com/shared');
folderUrl.searchParams.set('id', libraryPath + '/' + folderPath.join('/'));
folderUrl.searchParams.set('listurl', 'https://' + siteHost + libraryPath);
folderUrl.searchParams.set('viewid', '12059d2d-9c9d-40f3-a371-1f3600f378a2');
const parserUrl = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
const rosterSheet = 'MDL';
const activeSheets = new Set(['mdl', 'device inventory', 'at&t list']);
const knownHeader = /^(location|inv\. location|name|work email|remote|tag\s*#|serial\s*#|device name|device type|type|manufacturer|model|status|notes|old user|os|service tag|ram|memory|processor|storage|screen|touchscreen|warranty)$/i;
const personFields = ['remote', 'location', 'name', 'work email', 'job title description', 'hire date'];
const deviceFields = ['tag #', 'device type', 'type', 'device name', 'serial/ service tag', 'serial #', 'model', 'manufacturer', 'os', 'status', 'inv. location'];
const fold = value => String(value ?? '').trim().toLowerCase();
const compact = value => fold(value).replace(/[^\p{L}\p{N}]/gu, '');
const get = (record, ...keys) => keys.map(key => record.values.get(key)).find(Boolean) || '';
function isAssetSource(record) {
  const placeholder = value => /^don['’]?t contact$/i.test(String(value).trim());
  return valid(get(record,'tag #','asset tag #')) ||
    !placeholder(get(record,'device name')) ||
    !placeholder(get(record,'serial/ service tag','serial #','service tag','serial number','serial'));
}
const columnLabel = index => {
  let name = '';
  for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return 'Column ' + name;
};

export function readRoster(workbook, utils) {
  return workbook.SheetNames.map(name => {
    const sheet = workbook.Sheets[name];
    if(['Purchase Costs','Purchase Imports'].includes(name))return {name,records:[],purchases:utils.sheet_to_json(sheet,{header:1,blankrows:false,raw:true})};
    if (name === portalSheet) return {name,records:[],changes:utils.sheet_to_json(sheet,{header:1,blankrows:false})};
    const range = utils.decode_range(sheet['!ref'] || 'A1');
    const readRow = row => Array.from({
      length: range.e.c + 1
    }, (_, col) => {
      const cell = sheet[utils.encode_cell({
        r: row,
        c: col
      })];
      return cell ? String(cell.w ?? utils.format_cell(cell)).trim() : '';
    });
    let headerRow = range.s.r;
    for (let row = range.s.r; row <= Math.min(range.e.r, range.s.r + 30); row++) {
      if (readRow(row).filter(value => knownHeader.test(value) || /^(employee name|asset tag #|serial number|device make|imei|eid|eid number|cell number|service tag)$/i.test(value)).length >= 2) {
        headerRow = row;
        break;
      }
    }
    const first = readRow(headerRow);
    const hasHeader = first.filter(value => knownHeader.test(value) || /^(employee name|asset tag #|serial number|device make|imei|eid|eid number|cell number|service tag)$/i.test(value)).length >= 2;
    const columns = first.map((value, i) => hasHeader && value ? value : columnLabel(i));
    const records = [];
    for (let row = headerRow + Number(hasHeader); row <= range.e.r; row++) {
      const cells = readRow(row);
      const fields = columns.map((label, i) => ({
        label,
        value: cells[i],
        key: fold(label)
      }));
      if (!fields.some(field => field.value !== '')) continue;
      const record = {
        sheet: name,
        row: row + 1,
        fields,
        values: new Map()
      };
      for (const {
          key,
          value
        }
        of fields)
        if (value || !record.values.has(key)) record.values.set(key, value);
      record.tag = get(record, 'tag #');
      record.serial = get(record, 'serial/ service tag', 'serial #');
      record.device = get(record, 'device name');
      record.person = get(record, 'name');
      record.location = get(record, 'location', 'inv. location') || (name.startsWith('Houston') ? 'Houston' : '');
      record.type = get(record, 'device type', 'type');
      record.title = record.device || get(record, 'model') || record.type || record.tag || record.serial || cells.find(Boolean);
      record.search = fold(cells.join(' '));
      record.identifiers = [record.tag, record.device, record.serial].map(compact).filter(Boolean);
      // A lone counter in the Device Type column is not equipment.
      if (fold(name) === 'device inventory' && String(record.type).trim() === '1' &&
          fields.filter(field => String(field.value ?? '').trim()).length === 1) continue;
      records.push(record);
    }
    return {
      name,
      records
    };
  });
}

export function findRecords(records, query, location, type) {
  const matches=assetMatcher(records,query),id=compact(query);
  const result=records.filter(record=>(!location||record.location===location)&&
    (!type||record.type===type)&&matches(record));
  if (id) result.sort((a, b) => Number(b.identifiers.includes(id)) - Number(a.identifiers.includes(id)));
  return result;
}

async function parse(bytes, required = true) {
  const {
    read,
    utils
  } = await import(parserUrl);
  const tabs = readRoster(read(bytes, {
    type: 'array',
    cellHTML: false
  }), utils);
  const roster = tabs.find(tab => tab.name === rosterSheet);
  if (required && (!roster || !roster.records.length || !roster.records[0].values.has('tag #') ||
      !roster.records[0].values.has('device name'))) {
    throw Error('Choose a workbook with a populated MDL sheet and Tag # and Device Name columns.');
  }
  return tabs;
}



// Share only the pending primary read within the authenticated session.
let pendingInventory=null,lastInventory=null;
const parsedWorkbooks=new Map();
const uniqueKey=r=>['serial','imei','tag','device'].filter(k=>valid(r[k])&&!/contact|guest|warehouse|reception/i.test(r[k])).map(k=>k+'='+compact(r[k])).join('|');
// Keep historical assets in the source, audit trail and explicit searches.
function inActiveInventory(record){
  return !currentLifecycleStatus(record).split('/').some(part=>/^(retired|disposed|removed from circulation|recycled)$/i.test(part.trim()));
}
const summaryKey='triton.asset-dashboard.summary.v4';
const summaryTTL=15*60*1000;
function clearDashboardSummary(){try{sessionStorage.removeItem(summaryKey)}catch{}}
function readDashboardSummary(owner,admin){
  try{
    const s=JSON.parse(sessionStorage.getItem(summaryKey)||'null');
    const validCount=n=>Number.isInteger(n)&&n>=0;
    if(!s||s.owner!==owner||!owner||s.admin!==admin||!Number.isFinite(s.time)||Date.now()-s.time>summaryTTL||s.time>Date.now()||!validCount(s.total)||!validCount(s.stock)||s.stock>s.total||!validCount(s.locations)||s.activeLocations!=null&&!validCount(s.activeLocations))return null;
    for(const list of [s.types,s.brands])if(!Array.isArray(list)||!list.every(x=>Array.isArray(x)&&typeof x[0]==='string'&&validCount(x[1]))||list.reduce((n,x)=>n+x[1],0)!==s.total)return null;
    if(s.finance&&(!admin||!validCount(s.finance.paid)||!validCount(s.finance.dated)||s.finance.paid>s.total||s.finance.dated>s.finance.paid||![s.finance.investment,s.finance.age].every(n=>n===null||Number.isFinite(n)&&n>=0)))return null;
    return s;
  }catch{return null}
}
function writeDashboardSummary(s){try{sessionStorage.setItem(summaryKey,JSON.stringify(s))}catch{}}

if(typeof window!=='undefined')window.addEventListener('triton-session-ended',()=>{
  pendingInventory?.controller.abort();
  pendingInventory=null;lastInventory=null;parsedWorkbooks.clear();clearDashboardSummary();
});
function workbookClient(signal,owner=""){
  let driveRoot;
  function graph(url, token) {
    if (new URL(url).origin !== 'https://graph.microsoft.com') throw Error('Unexpected Microsoft Graph address.');
    return fetch(url, {
      signal,
      cache: 'no-store',
      headers: {
        Authorization: 'Bearer ' + token
      }
    });
  }
  async function downloadWorkbook(metadata, token) {
    const key=owner&&metadata.id&&metadata.parentReference?.driveId&&metadata.eTag?JSON.stringify([owner,metadata.parentReference.driveId,metadata.id,metadata.eTag]):null;
    if(key&&parsedWorkbooks.has(key)){signal.throwIfAborted();return structuredClone(parsedWorkbooks.get(key));}
    let url = metadata['@microsoft.graph.downloadUrl'];
    if (!url) {
      const response = await graph(graphRoot + '/drives/' + encodeURIComponent(metadata.parentReference.driveId) + '/items/' + encodeURIComponent(metadata.id), token);
      if (!response.ok) throw Error('Workbook metadata unavailable (' + response.status + ').');
      url = (await response.json())['@microsoft.graph.downloadUrl'];
    }
    if (!url || new URL(url).protocol !== 'https:') throw Error('No secure workbook download available.');
    const response = await fetch(url, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store'
    });
    if (!response.ok) throw Error('Workbook download failed (' + response.status + ').');
    const bytes=await response.arrayBuffer();
    let parsed;
    try{
      const {parseOffThread}=await import('../workbook-worker.mjs?v=1');
      parsed=await parseOffThread('inventory',bytes,signal);
    }catch{
      signal.throwIfAborted();
      parsed=await parse(bytes,false);
    }
    signal.throwIfAborted();
    if(key){parsedWorkbooks.set(key,structuredClone(parsed));while(parsedWorkbooks.size>4)parsedWorkbooks.delete(parsedWorkbooks.keys().next().value);}
    return parsed;
  }
  async function resolveWorkbook(token) {
    if(driveRoot)return driveRoot;
    const response = await graph(graphRoot + '/sites/' + siteHost + ':' + sitePath + '?$select=id', token);
    if (!response.ok) throw Error('IT SharePoint site returned ' + response.status + '.');
    const site = await response.json();
    let url = graphRoot + '/sites/' + encodeURIComponent(site.id) + '/drives?$select=id,webUrl';
    while (url) {
      const response = await graph(url, token);
      if (!response.ok) throw Error('SharePoint libraries returned ' + response.status + '.');
      const data = await response.json();
      const library = data.value.find(item => item.webUrl && fold(decodeURIComponent(new URL(item.webUrl).pathname).replace(/\/$/, '')) === fold(libraryPath));
      if (library) {
        driveRoot = graphRoot + '/drives/' + encodeURIComponent(library.id);
        return driveRoot;
      }
      url = data['@odata.nextLink'];
    }
    throw Error('IT Shared Documents is unavailable.');
  }

  async function readPrimary(token,onMetadata){
    const root=await resolveWorkbook(token);
    let activeFolderPath=folderPath;
    const endpoint=path=>root+'/root:/'+[...path,workbookName].map(encodeURIComponent).join('/');
    let response=await graph(endpoint(activeFolderPath), token);
    for(const fallback of legacyFolderPaths){
      if(response.status!==404)break;
      activeFolderPath=fallback;
      response=await graph(endpoint(activeFolderPath), token);
    }
    if(!response.ok)throw Error('MDL workbook returned '+response.status+'.');
    const metadata=await response.json();
    onMetadata?.({driveRoot,activeFolderPath,activeFolderId:metadata.parentReference?.id});
    const next=await downloadWorkbook(metadata,token);
    if(!next.some(tab=>fold(tab.name)==='mdl'&&tab.records.length))throw Error('The MDL sheet has no inventory rows.');
    return {next,driveRoot,activeFolderPath,activeFolderId:metadata.parentReference?.id,itemId:metadata.id,name:metadata.name,url:metadata.webUrl,readAt:Date.now()};
  }
  return {readPrimary,downloadWorkbook,graph};
}
export function warmInventory({account,userId,getToken}){
  if(!account||!userId)return;
  const controller=new AbortController();
  const owner=userId+':'+fold(account);
  const entry={owner,controller,until:Date.now()+60000};
  pendingInventory=entry;
  const clear=()=>{if(pendingInventory===entry)pendingInventory=null};
  setTimeout(()=>{if(pendingInventory===entry)pendingInventory=null},60000);

  entry.read=Promise.resolve().then(()=>getToken(false)).then(token=>{
    controller.signal.throwIfAborted();
    return workbookClient(controller.signal,owner).readPrimary(token);
  });
  entry.read.catch(clear);
}
function takeWarm(owner){
  const item=pendingInventory;
  if(!item||item.owner!==owner||Date.now()>item.until)return null;
  return item.read;
}

export async function mountRoster(view, signal, {
  node,
  getToken,
  getIntuneToken, createEmployeeOutlookDraft, getPersonalToken, getWorkbookWriteToken, account, userId, loadBranches, manageLocations, locationDocuments, assetOperator=false, impersonatorReadOnly=false, assetGrants, initialQuery='',initialDetail='',exactTag=false,portalRoot,initialNavigation=null,onAssetNavigate,registerNavigation,loadRecentShipments,openRecentShipment
}) {
  const ui = node('section', '', 'mdl-roster night');
  const header = node('header', '', 'mdl-header');
  const heading = node('div');
  heading.append(node('h1', 'Asset Management'), node('p', 'Hardware, mobile devices, and cellular assets in one workspace.'));
  const actions = node('div', '', 'mdl-actions');
  const source = node('a', 'Open MDL workbook');
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  source.hidden = true;
  const refresh = node('button', 'Refresh inventory');
  actions.append(refresh);
  // Synthetic data exists only in this view. It never enters the inventory or editing paths.
  let demo=false,priorView=null;
  const demoButton=node('button','Demo','lifecycle-demo');
  demoButton.type='button';
  demoButton.setAttribute('aria-label','Demo');
  demoButton.setAttribute('aria-pressed','false');
  demoButton.title='Preview lifecycle reports with fictional records';
  const demoFlag=node('div','DEMO  ·  Sample data only  ·  Read-only','demo-flag');
  demoFlag.hidden=true;
  function sampleFleet(){
    const families=[['Laptop','Dell',1340],['Tablet','Samsung',595],['Laptop / 2-in-1','Microsoft',1660],['Micro desktop','Dell',890],['All-in-one','HP',1210],['Desktop / tower','Lenovo',1020]];
    const years=[2027,2028,2029,2030,2031,2032,2033,0];
    const sizes=[47,82,39,64,51,24,13,20];
    const sites=['North Point','Lakeside','West Park','East Landing','Harbor Center','Pine Valley','Grand Junction'];
    let n=0;
    return sizes.flatMap((size,i)=>Array.from({length:size},(_,j)=>{
      const id=++n;
      const [type,manufacturer,price]=families[(id*5+Math.floor(id/8))%families.length];
      const due=years[i],wYear=due?due-(id%4===0?2:id%3===0?1:0):0;
      const warranty=wYear&&id%13!==0?wYear+'-'+String(1+(id*7+i)%12).padStart(2,'0')+'-15':'';
      return {tag:'DEMO-'+String(id).padStart(3,'0'),type,manufacturer,location:sites[(id*3+i)%sites.length],dueYear:due?String(due):'',warranty,price:due&&id%29?String(price+50*(j%4)):'',sources:[]};
    }));
  }
  function setDemo(active){
    if(active===demo)return;
    if(active){
      priorView={lifeStart,lifeMode,lifeGroup,lifeExpanded,query:search.value};
      lifeStart=base;lifeMode='Planned replacements';lifeGroup='category';lifeExpanded=false;search.value='';
    }else if(priorView){
      ({lifeStart,lifeMode,lifeGroup,lifeExpanded}=priorView);
      search.value=priorView.query;priorView=null;
    }
    demo=active;demoButton.textContent=active?'Demo on · Exit':'Demo';
    demoButton.setAttribute('aria-pressed',String(active));
    demoFlag.hidden=!demo;freshness.hidden=demo;
    search.placeholder=demo?'Search demo assets…':'Search names, usernames, asset tags…';
    search.setAttribute('aria-label',demo?'Search demo assets':'Search inventory');
    search.title=demo?'Search sample tags, years, manufacturers, locations and equipment types':'Search by employee, tag, serial, IMEI, EID, model or location';
    actions.hidden=demo;
  }
  demoButton.onclick=()=>{setDemo(!demo);draw()};
  function previewList(label,items){
    const modal=node('dialog','','operation-dialog mdl-detail demo-list');
    const top=node('div','','mdl-detail-heading'),close=node('button','Close');
    top.append(node('h2','Demo · '+label),close);
    const content=node('div','','mdl-detail-body');
    content.append(node('p',items.length+' sample devices · Read-only'));
    const table=node('table'),tr=node('tr');
    for(const text of ['Sample tag','Equipment','Location','Warranty end','Replacement','Cost'])tr.append(node('th',text));
    table.append(tr);
    for(const {r,w,due,cost} of items){
      const line=node('tr');
      for(const v of [r.tag,r.manufacturer+' · '+r.type,r.location,w?.end||'Unknown',due||'Unscheduled',cost?money(cost):'Unpriced'])line.append(node('td',String(v)));
      table.append(line);
    }
    content.append(table);modal.append(top,content);
    modal.setAttribute('aria-label','Demo · '+label);close.onclick=()=>modal.close();modal.onclose=()=>modal.remove();
    ui.append(modal);modal.showModal();
  }
  header.append(heading,demoButton,actions,demoFlag);
  const nav = node('nav', '', 'it-tabs asset-workspace-navigation');
  nav.setAttribute('aria-label', 'Asset Management views');
  const subnav=node('nav','','it-tabs it-subtabs');subnav.setAttribute('aria-label','Related asset management views');subnav.hidden=true;
  const controls = node('div', '', 'mdl-controls');
  const search = node('input');
  search.type = 'search';
  search.placeholder = 'Search tag, serial, IMEI, EID, device, or employee';
  search.setAttribute('aria-label', search.placeholder);
  const universal=node('label','','mdl-field inventory-search');
  universal.append(search);
  const availableButton=node('button','','inventory-available');
  availableButton.type='button';
  const availableLabel=node('span','Available inventory'),availableCount=node('strong','—');
  availableButton.append(availableLabel,availableCount);
  availableButton.onclick=()=>openAvailability('Available inventory',records.filter(available));
  const quickAccess=node('div','','inventory-quick-access');
  quickAccess.append(universal,availableButton);
  const stickyControls=node('div','','asset-sticky-controls');
  stickyControls.append(nav,subnav,quickAccess);
  search.placeholder='Search IT assets…';
  search.setAttribute('aria-label','Search inventory');search.title='Search by employee, tag, serial, IMEI, EID, model or location';
  const selectors = {
    source: node('select'),
    location: node('select'),
    category: node('select'),modelGroup:node('select'),
    type: node('select'),
    manufacturer: node('select'),
    touch: node('select'),
    warranty: node('select'),
    sort: node('select'),
    quality: node('select'), assignmentStatus:node('select'), carrier:node('select'), mdm:node('select'), intune:node('select'), abm:node('select')
  };
  for (const [control, label] of [
      [selectors.location, 'Location'],
      [selectors.category,'Category'],
      [selectors.manufacturer, 'Manufacturer'],[selectors.modelGroup,'Model'],[selectors.type,'Form factor'],
      [selectors.touch, 'Touchscreen'],[selectors.warranty,'Warranty status'],
      [selectors.source,'Source'],[selectors.sort, 'Sort by'],
      [selectors.quality, 'Data quality']
    ]) {
    const field = node('label', '', 'mdl-field');
    field.append(node('span', label), control);
    controls.append(field);
  }
  const clear = node('button', 'Clear filters');
  controls.append(clear);
  const status = node('p', 'Loading IT assets…', 'mdl-status');
  status.setAttribute('role', 'status');
  const overview = node('div', '', 'it-overview'),
    explorer = node('div', '', 'mdl-workspace'),
    sources = node('div', '', 'it-sources');
  explorer.hidden = sources.hidden = true;
  const list = node('div', '', 'mdl-results'),
    previous=node('button','Previous'), more = node('button', 'Next'),
    rosterStatus = node('p', '', 'mdl-status');
  const quickColumns=node('div','','equipment-quick-columns');quickColumns.setAttribute('aria-hidden','true');
  const quickLegend=node('div','','equipment-quick-legend'),quickPager=node('div','','equipment-quick-pagination'),quickShown=node('span','','equipment-quick-shown');
  for(const [tone,label] of [['positive','Recorded active / enrolled / assigned'],['attention','No match, unverified, stale or needs review'],['negative','Confirmed inactive / not enrolled'],['neutral','No recorded line / not assessed']])quickLegend.append(node('span',label,'quick-legend-'+tone));
  quickLegend.append(node('small','Cellular bars show recorded service availability, not measured signal. Brand colors identify integrations; gray status means not recorded, not applicable, restricted or not assessed.'));
  quickPager.append(quickShown,previous,more);
  explorer.append(rosterStatus,quickColumns,list,quickPager,quickLegend);
  const manager=node('details','','locations-admin'),manageStatus=node('p'),locationFiles=node('div');
  const manageTools=node('div','','mdl-actions');
  async function runLocationAction(action,id){
    manageStatus.textContent='Loading locations…';
    try{await manageLocations(ui,signal,action,id,syncBranches);manageStatus.textContent=''}
    catch(e){if(!signal.aborted){manager.open=true;manageStatus.textContent='Unable to complete this request. Please try again.'}}
  }
  for(const [action,label] of [['add','Add branch'],['import','Import directory'],['download','Download directory']]){
    const btn=node('button',label);btn.onclick=()=>runLocationAction(action);manageTools.append(btn);
  }
  manager.append(node('summary','Manage locations'),manageTools,manageStatus,locationFiles);
  let docsLoaded=false;
  manager.ontoggle=()=>{if(manager.open&&!docsLoaded&&locationDocuments){docsLoaded=true;void locationDocuments(locationFiles)}};
  const equipmentViews=node('div','','equipment-view-switch');equipmentViews.setAttribute('role','group');equipmentViews.setAttribute('aria-label','Equipment view');
  const browseModels=node('button','Browse models'),activeDevices=node('button','Active Devices');
  const retiredDevices=node('button','Retired & disposed');
  retiredDevices.onclick=()=>go(4,true,{title:'Retired & disposed',historical:true,items:new Set(),showAll:true});
  for(const b of [browseModels,activeDevices,retiredDevices])b.type='button';
  browseModels.onclick=()=>go(1);activeDevices.onclick=()=>go(4);
  equipmentViews.append(browseModels,activeDevices,retiredDevices);
  const quickToolbar=node('section','','equipment-quick-toolbar');
  const quickToolbarHead=node('div','','equipment-quick-toolbar-head'),quickTitle=node('strong','Equipment inventory'),quickCategories=node('div','','equipment-category-tabs'),quickLayoutSwitch=node('div','','equipment-layout-toggle');
  quickCategories.setAttribute('role','group');quickCategories.setAttribute('aria-label','Equipment categories');
  const regularCategories=['Phones','Tablets','Laptops','Desktops'];
  const categoryBtns=new Map();
  for(const [value,label] of [['','All equipment'],...regularCategories.map(c=>[c,c]),['__other__','Other']]){
    const b=node('button',label);b.type='button';b.onclick=()=>{cancelSearchRedraw();selectors.category.value=value;limit=8;draw();saveNavigation(false);};quickCategories.append(b);categoryBtns.set(value,b);
  }
  let quickLayout='list';
  const layoutBtns=new Map();
  for(const [value,label] of [['list','List'],['cards','Cards']]){
    const b=node('button',label);b.type='button';b.onclick=()=>{quickLayout=value;draw();saveNavigation(false)};quickLayoutSwitch.append(b);layoutBtns.set(value,b);
  }
  quickToolbarHead.append(quickTitle,quickCategories,quickLayoutSwitch);
  const quickFilters=node('div','','equipment-service-filters');
  const staticSelect=(select,items)=>select.replaceChildren(...items.map(([value,label])=>new Option(label,value)));
  staticSelect(selectors.assignmentStatus,[['','Status: All'],['assigned','Assigned'],['stock','In stock'],['unassigned','Unassigned'],['historical','Retired / disposed']]);
  staticSelect(selectors.carrier,[['','Carrier: All'],['positive','AT&T verified active'],['attention','Unverified / review'],['negative','AT&T verified inactive'],['neutral','No line / Wi-Fi only']]);
  const evidenceOptions=label=>[['',label+': All'],['positive',label==='MDM'?'Enrolled':'Assigned'],['negative',label==='MDM'?'Not enrolled / inactive':'Unassigned / released'],['unmatched','No exact match'],['review','Needs review / stale'],['other','Other recorded status'],['na','Not applicable / assessed']];
  staticSelect(selectors.mdm,evidenceOptions('MDM'));staticSelect(selectors.intune,[['','Intune: All'],['positive','Enrolled'],['negative','Not managed / revoked'],['unmatched','No exact match'],['review','Needs review']]);staticSelect(selectors.abm,evidenceOptions('ABM'));
  const evidenceFields=[];
  for(const [select,label] of [[selectors.assignmentStatus,'Asset status'],[selectors.carrier,'AT&T carrier status'],[selectors.mdm,'Workspace ONE status'],[selectors.intune,'Microsoft Intune status'],[selectors.abm,'Apple Business Manager status']]){
    const field=node('label','','quick-filter-field');field.append(node('span',label,'quick-sr-label'),select);select.setAttribute('aria-label',label);quickFilters.append(field);if(select!==selectors.assignmentStatus)evidenceFields.push(field);
  }
  const quickClear=node('button','Clear filters');quickClear.type='button';quickClear.onclick=()=>clear.click();quickFilters.append(quickClear);
  const intuneConnect=node('button','Connect Intune as admin');intuneConnect.type='button';intuneConnect.hidden=true;quickFilters.append(intuneConnect);
  const intuneHealth=node('p','','intune-sync-health');intuneHealth.hidden=true;intuneHealth.setAttribute('role','status');
  quickToolbar.append(quickToolbarHead,quickFilters,intuneHealth);quickToolbar.hidden=true;
  const advanced=node('details','','advanced-filter');
  advanced.append(node('summary','Filters and sorting'),controls);
  ui.append(header,stickyControls,equipmentViews,quickToolbar,advanced,status,manager,overview,explorer,sources);
  view.append(ui);
  let tabs = [],
    records = [],
    limit = 8,
    mode = 'overview',
    sourceNotes = [],
    driveRoot, activeFolderPath, activeFolderId, attSource = null,
    attToken = null,
    factory = {},
    dellReference = null,
    referenceSample = null,
    factoryEtag = null,
    factoryReady = false,
    attEtag = null,
    attReady = false,
    attSnapshot = null,
    attCandidates = [];
  const options = (input, label, values) => input.replaceChildren(new Option(label, ''), ...values.map(value => new Option(value, value)));
  const counts = (items, key) => [...items.reduce((map, row) => map.set(row[key] || 'Unclassified', (map.get(row[key] || 'Unclassified') || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);

  // Keep portal navigation and action labels free of decorative arrows.
  let loading=true,updateBatches=()=>{};
  // Slot 4 is a legacy URL/history alias for Equipment's device list, not a navigation tab.
  const sections=['Dashboard','Equipment','Locations','Lifecycle','Equipment','Sources & specifications'];
  let section='Dashboard',scope=null,equipmentPath=null,selectedLocation='',pendingFilters=null,navGeneration=0,restoringNavigation=false;
  // Input events only schedule work. Cancel stale result batches immediately.
  let searchRedrawTimer=null,drawGeneration=0;
  function cancelSearchRedraw(){
    if(searchRedrawTimer!==null)clearTimeout(searchRedrawTimer);
    searchRedrawTimer=null;drawGeneration++;
  }
  signal.addEventListener('abort',cancelSearchRedraw,{once:true});
  let startCategory=new URL(location.href).searchParams.get('category');
  const admin=fold(account)==='thumphrey@tritonstone.com';
  const permissions=Array.isArray(assetGrants)?assetGrants:[];
  const canReviewDelta=admin||(assetOperator&&permissions.includes('asset:delta'));
  const canViewFinancials=admin||(assetOperator&&permissions.includes('asset:financials'));
  const canViewAutomation=admin||(assetOperator&&permissions.includes('asset:automation'));
  const equipmentAccess=equipmentCapabilities(permissions),canReadEquipment=admin||(assetOperator&&equipmentAccess.browse),canEditAsset=admin||(assetOperator&&equipmentAccess.edit);
  let purchaseRows=null;
  const purchasesFrom=next=>{
    const primary=next.find(t=>t.name==='Purchase Costs')?.purchases;
    const extra=next.find(t=>t.name==='Purchase Imports')?.purchases;
    if(!primary||primary.length<2||[primary,extra].some(sheet=>sheet?.length&&
      !['Asset ID','Service Tag','Cost USD','Invoice','Invoice Date','Vendor','Invoice Description'].every((label,i)=>sheet[0][i]===label)))return null;
    return primary.slice(1).concat(extra?.slice(1)||[]);
  };
  const vendorArchive='/NexusTek/Device%20Invoices/';
  const invoicePath=id=>sharedPath('NexusTek-'+id+'.pdf');
  async function openPDF(id){
    if(!canViewFinancials||!/^\d+$/.test(id))throw Error('Invalid invoice number.');
    const headers={Authorization:'Bearer '+await getToken(false)};
    for(const path of [driveRoot+'/root:'+vendorArchive+id+'.pdf',invoicePath(id)]){
      const response=await fetch(path+'?$select=webUrl,name,file',{signal,cache:'no-store',headers});
      if(response.status===404)continue;
      if(!response.ok)throw Error('Unable to verify invoice access.');
      const file=await response.json();
      const url=new URL(file.webUrl);
      if(url.protocol!=='https:'||url.hostname!==siteHost||!file.file||
        ![id+'.pdf','NexusTek-'+id+'.pdf'].includes(file.name))throw Error('Unexpected invoice file.');
      return url.href;
    }
    throw Error('No archived invoice found.');
  }
  async function uploadPurchase(pdf,id,items){
    if(!admin||preview||demo||loading||!purchaseRows||!/^\d+$/.test(id))throw Error('Refresh shared records first.');
    const token=await getWorkbookWriteToken();
    const headers={Authorization:'Bearer '+token};
    const fresh=await client.readPrimary(token);
    if(fresh.itemId!==workbookId||JSON.stringify(purchasesFrom(fresh.next))!==JSON.stringify(purchaseRows))throw Error('Purchase data changed.');
    const original=driveRoot+'/root:'+vendorArchive+id+'.pdf';
    const found=await fetch(original+'?$select=id',{headers,signal,cache:'no-store'});
    if(!found.ok&&found.status!==404)throw Error('Cannot check the vendor archive.');
    const path=found.ok?original:invoicePath(id);
    const saved=found.ok?{status:409}:await fetch(path+':/content?@microsoft.graph.conflictBehavior=fail',{method:'PUT',headers:{...headers,'If-None-Match':'*','Content-Type':'application/pdf'},body:pdf,signal});
    if([409,412].includes(saved.status)){
      const current=await fetch(path+':/content',{headers,signal,cache:'no-store'});
      const bytes=new Uint8Array(await pdf.arrayBuffer());
      if(!current.ok)throw Error('Cannot verify existing archive.');
      const other=new Uint8Array(await current.arrayBuffer());
      if(bytes.length!==other.length||bytes.some((v,i)=>other[i]!==v))throw Error('A different PDF already exists for this invoice.');
    }else if(!saved.ok)throw Error('PDF archive failed ('+saved.status+').');
    if(!items.length)return;
    const api=driveRoot+'/items/'+encodeURIComponent(workbookId)+'/workbook';
    async function request(url,method='GET',data,optional=false){
      const r=await fetch(api+url,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(data),signal,cache:'no-store'});
      if(optional&&r.status===404)return null;
      if(!r.ok)throw Error('PDF archived. Excel returned '+r.status+'.');
      return r.status===204?{}:r.json();
    }
    const sheet='/worksheets/Purchase%20Imports',table='/tables/TritonPurchaseImports';
    if(!await request(table,'GET',undefined,true)){
      if(!await request(sheet,'GET',undefined,true))await request('/worksheets/add','POST',{name:'Purchase Imports'});
      const range=sheet+"/range(address='A1:G1')";
      const cols=['Asset ID','Service Tag','Cost USD','Invoice','Invoice Date','Vendor','Invoice Description'];
      const old=(await request(range)).values[0];
      if(old.some(Boolean)&&!cols.every((v,i)=>old[i]===v))throw Error('Check the Purchase Imports headers.');
      await request(range,'PATCH',{values:[cols]});
      const created=await request(sheet+'/tables/add','POST',{address:'A1:G1',hasHeaders:true});
      await request('/tables/'+encodeURIComponent(created.id),'PATCH',{name:'TritonPurchaseImports'});
    }
    const live=(await request(table+'/range')).values.slice(1);
    if(live.some(row=>items.some(item=>String(row[3])===id||fold(item[1])===fold(row[1])||fold(item[0])===fold(row[0]))))throw Error('Purchase already present.');
    await request(table+'/rows/add','POST',{values:items});
    const verified=(await request(table+'/range')).values;
    if(!items.every(item=>verified.some(row=>fold(row[1])===fold(item[1])&&String(row[3])===id&&Number(row[2])===item[2])))throw Error('Check the imported rows.');
    purchaseRows=null;
    await load(true);
  }
  function finance(host,opts){
    financials({node,records,rows:purchaseRows||[],estimate,money,host,ready:!!purchaseRows&&coreComplete&&!preview&&!loading&&!demo,openPDF,group:detailsGroup,...opts});
  }
  const routes=['dashboard','equipment','locations','lifecycle','assets','sources'];
  if(canViewFinancials){sections.push('Financials');routes.push('financials');}
  if(canViewAutomation){sections.push('Automation Center');routes.push('automation');}
  if(admin){sections.push('Audit log');routes.push('audit');}
  if(canReviewDelta){sections.push('Delta');routes.push('delta');}
  if(admin&&!impersonatorReadOnly){sections.push('Utilization Review','Employee Equipment Reports');routes.push('utilization','employee-reports');}
  const allowedSection=i=>i===1||i===4?canReadEquipment:admin||(assetOperator&&permissions.includes('asset:'+routes[i]));
  const firstAllowed=()=>routes.findIndex((_,i)=>allowedSection(i));
  const navButtons=sections.map((name,i)=>{
    const btn=node('button',name==='Delta'?'Data Reconciliation Center':name);
    btn.type='button';btn.onclick=()=>go(i);return btn;
  });
  const primaryGroups=[
    {label:'Equipment Management',key:'equipment',routes:[1],target:4,description:'Find equipment, see who it is assigned to, check available inventory and manage device records.',action:'Find equipment',icon:'▣',accent:'#79d4ff'},
    {label:'Location Management',key:'locations',routes:[2],description:'View equipment by branch and see where company assets are located.',action:'Browse locations',icon:'⌖',accent:'#6ee7b7'},
    {label:'Data Reconciliation',key:'delta',routes:[routes.indexOf('delta')],reconciliation:true,description:'Identify, investigate and resolve differences between our equipment records and connected systems.',action:'Open review queue',icon:'◎',accent:'#fbbf24'},
    {label:'Reports & Planning',key:'reports',routes:['lifecycle','employee-reports','financials','utilization'].map(r=>routes.indexOf(r)),group:true,description:'Create employee equipment reports, review equipment costs, monitor usage and plan replacements.',action:'Open reports',icon:'▥',accent:'#c4b5fd'},
    {label:'Administration',key:'admin',routes:['automation','audit','sources'].map(r=>routes.indexOf(r)),group:true,description:'Manage system integrations, automated processes, data sources and audit history.',action:'Open administration',icon:'⚙',accent:'#cbd5e1'}
  ].map(g=>({...g,routes:g.routes.filter(i=>i>=0&&allowedSection(i)&&(i!==5||admin))})).filter(g=>g.routes.length);
  let reconciliationCount=null;
  let employeeReportQuery='';
  // Route-specific guidance is presentation-only. Existing access checks, actions,
  // stored records and source requests remain the authority for each workflow.
  const workspaceGuide={
    equipment:['Equipment Management','Search by employee, device name or asset number. Browse equipment models, select a device to see its details, or check available stock.'],
    assets:['Equipment Management','Search by employee, device name or asset number. Use Available inventory for stock, Filters and sorting for warranty status, or open a device to view or manage its record.'],
    locations:['Location Management','Use the location search or select a map pin to find a branch. Open the equipment list to see assigned devices or check unmatched locations.'],
    lifecycle:['Reports & Planning · Lifecycle','Choose a year range to see expiring warranties and equipment due for replacement. Select a total to see which devices are included.'],
    'employee-reports':['Reports & Planning · Employee Equipment Reports','Search for an employee, open their assigned equipment, then generate the equipment summary. Review the report, download it or create an unsent Outlook draft when available.'],
    financials:['Reports & Planning · Financials','Review purchase costs and replacement estimates. Open invoices or select an equipment group to see its costs.'],
    utilization:['Reports & Planning · Utilization Review','See equipment due for a 90-day review. Check the recorded activity and confirm the review or placement date when appropriate. Missing evidence does not mean the device was unused.'],
    delta:['Data Reconciliation','Start in All findings. Choose a discrepancy, compare the available records and save your review decision. Saving a review does not change the original equipment or carrier records.'],
    automation:['Administration · Automation Center','Check integration status and scheduled updates. Review errors and use the available update controls only when needed.'],
    audit:['Administration · Audit log','Filter activity by equipment or search for a change. Open a device to see its full history, or choose Recent activity to see equipment and shipments.'],
    sources:['Administration · Sources & specifications','Check which files supply the equipment records, including inventory files and Dell specifications. Review their status before importing an authorized file.']
  };
  const guide=node('aside','','asset-workspace-guide');guide.hidden=true;guide.setAttribute('aria-label','Workspace guidance');
  const guideTitle=node('strong'),guidePrompt=node('span','What can I do here?','asset-guide-prompt'),guideText=node('p');guide.append(guideTitle,guidePrompt,guideText);
  stickyControls.after(guide);
  function displayReconciliationCount(n){reconciliationCount=n;for(const el of ui.querySelectorAll('[data-rc-count]')){el.textContent=n===null?'':String(n);el.hidden=n===null;} }
  const backToDashboard=node('button','Asset dashboard');backToDashboard.type='button';backToDashboard.onclick=()=>go(0);
  const workspaceChoice=node('select');workspaceChoice.setAttribute('aria-label','Asset management workspace');
  workspaceChoice.append(new Option('Choose workspace',''),...primaryGroups.map(g=>new Option(g.label,g.key)));
  workspaceChoice.onchange=()=>{const group=primaryGroups.find(g=>g.key===workspaceChoice.value);if(group)go(group.target??group.routes[0]);};
  nav.append(backToDashboard,workspaceChoice);
  const recentActivityButton=node('button','Recent activity');recentActivityButton.type='button';recentActivityButton.onclick=()=>showRecentTimeline('all');
  function updateNavigation(i){
    const selected=i===4?1:i;
    const group=primaryGroups.find(g=>g.routes.includes(selected));
    nav.hidden=i===0;
    backToDashboard.hidden=!allowedSection(0);
    workspaceChoice.hidden=primaryGroups.length<2;
    workspaceChoice.options[0].textContent='Switch workspace';
    workspaceChoice.value=group?.key||'';
    for(const option of workspaceChoice.options)option.disabled=option.value===(group?.key||'');
    for(const [n,b] of navButtons.entries()){b.setAttribute('aria-pressed',String(n===selected));b.disabled=n===selected;}
    const related=group?.group?group.routes.map(n=>navButtons[n]):[];
    if(group?.key==='admin'&&admin)related.push(recentActivityButton);
    subnav.replaceChildren(...related);
    subnav.hidden=!related.length;
    ui.classList.toggle('asset-dashboard-view',i===0);
    const details=workspaceGuide[routes[i]];
    guide.hidden=!details;
    if(details){guideTitle.textContent=details[0];guideText.textContent=details[1];guide.dataset.workspace=group?.key||'';}
    for(const n of group?.routes||[]){const help=workspaceGuide[routes[n]];if(help)navButtons[n].title=help[1];}
  }
  function snapshotNavigation(){
    const i=Math.max(0,sections.indexOf(section));
    return {owner,route:routes[i],equipmentView:section==='Equipment'?(mode==='assets'?'list':'models'):null,equipmentPath:equipmentPath?{...equipmentPath}:null,scope:scope?{...scope,items:[...scope.items]}:null,query:search.value,filters:pendingFilters||Object.fromEntries(Object.entries(selectors).map(([key,input])=>[key,input.value])),locationQuery,selectedLocation,limit,lifeStart,lifeMode,lifeGroup,lifeExpanded,quickLayout};
  }
  function saveNavigation(push=true){if(!restoringNavigation&&onAssetNavigate&&!signal.aborted&&!demo)onAssetNavigate(snapshotNavigation(),push);}
  function restoreNavigation(state){
    if(state?.owner!==owner)state=null;
    for(const dialog of ui.querySelectorAll('dialog[open]'))dialog.close();
    const route=state?.route||new URL(location.href).searchParams.get('inventory');
    const i=route==='assets'||(route==='equipment'&&state?.equipmentView==='list')?4:Math.max(0,routes.indexOf(route));
    restoringNavigation=true;
    try{
      go(i,false,state?.scope?{...state.scope,items:new Set(state.scope.items||[])}:null,state?.equipmentPath||null,true);
      search.value=state?.query||'';locationQuery=state?.locationQuery||'';selectedLocation=state?.selectedLocation||'';
      limit=Number.isInteger(state?.limit)?state.limit:8;quickLayout=state?.quickLayout==='cards'?'cards':'list';
      if(state?.lifeStart)lifeStart=state.lifeStart;if(state?.lifeMode)lifeMode=state.lifeMode;if(state?.lifeGroup)lifeGroup=state.lifeGroup;lifeExpanded=!!state?.lifeExpanded;
      if(state?.filters){pendingFilters={...state.filters};for(const [key,value] of Object.entries(pendingFilters)){if(selectors[key]&&[...selectors[key].options].some(o=>o.value===value))selectors[key].value=value;}if(records.length)pendingFilters=null;}
      draw();header.scrollIntoView({block:'start'});
    }finally{restoringNavigation=false;}
  }
  function go(i,save=true,subset=null,selectedEquipment=null,skipDraw=false){if(!allowedSection(i)||(i===5&&!admin)){i=firstAllowed();subset=null;selectedEquipment=null;}if(i<0)return;
    cancelSearchRedraw();if(save)saveNavigation(false);navGeneration++;pendingFilters=null;selectedLocation='';
    if(demo)setDemo(false);
    demoButton.hidden=sections[i]!=='Lifecycle';
    if(i!==2)locationQuery='';
    if(sections[i]!=='Employee Equipment Reports')employeeReportQuery='';
    section=sections[i];ui.classList.toggle('reconciliation-view',section==='Delta');scope=subset;equipmentPath=i===1?selectedEquipment:null;limit=8;
    search.hidden=false;
    if(save)startCategory=null;
    mode=i===4?'assets':i===5?'sources':'overview';
    advanced.open=false;
    heading.firstChild.textContent=i?'Asset Management · '+(section==='Delta'?'Data Reconciliation Center':section):'Asset Management';
    heading.lastChild.textContent=['Equipment, locations and replacement planning','Browse models or find individual devices','All location labels in the source inventory','Warranty coverage and end-of-life planning','Find equipment by tag, employee or serial number','Inventory workbooks and Dell imports','Acquisition costs and replacement planning','Automation Center · Private GitHub Actions'][i]||'Asset changes, transfers and notes';
    if(section==='Audit log')heading.lastChild.textContent='Administrator view · all equipment activity';
    if(section==='Delta')heading.lastChild.textContent='Source and carrier reconciliation · review only';
    if(section==='Utilization Review')heading.lastChild.textContent='90-day review calendar · drafts only';
    if(section==='Employee Equipment Reports')heading.lastChild.textContent='Find an employee and prepare their equipment report';
    overview.hidden=mode!=='overview';explorer.hidden=mode!=='assets';sources.hidden=mode!=='sources';
    updateNavigation(i);
    search.value='';for(const [key,input] of Object.entries(selectors))input.value=key==='sort'?'title':'';
    if(!skipDraw)draw();if(save){saveNavigation();header.scrollIntoView({block:'start'});}
  }
  const hardware=['tag','serial','imei','eid','manufacturer','type','model','touch','os','device','warranty','dueYear','price','status'];
  const assignment=['person','location'];
  const allowed=admin?[...assignment,...hardware]:canEditAsset?[...assignment,'status']:[];
  let edits=Object.create(null),ready=false,workbookId,auditRows=[],assetEvents=[],historyNotice='',refreshOpenHistory=null,refreshOpenConfiguration=null;
  const auditViewState={query:'',kind:''};
  let recentShipments=[],recentShipmentState='idle',recentTimelineRefresh=null;
  function refreshRecent(){recentTimelineRefresh?.();}
  function requestRecent(){
    if(!admin||demo||!ready||loading||signal.aborted)return;
    if(recentShipmentState==='idle'&&loadRecentShipments){
      recentShipmentState='loading';const generation=loadGeneration;
      Promise.resolve().then(loadRecentShipments).then(list=>{
        if(signal.aborted||generation!==loadGeneration)return;
        recentShipments=Array.isArray(list)?list:[];recentShipmentState='ready';refreshRecent();
      }).catch(()=>{if(signal.aborted||generation!==loadGeneration)return;recentShipmentState='unavailable';refreshRecent();});
    }
  }
  function recentItems(){return buildRecentActivity(records,assetEvents,recentShipments);}
  function recentNotice(){
    return [loading?'Loading inventory activity…':!ready?'Inventory activity unavailable.':'',
      recentShipmentState==='loading'?'Loading shipment activity…':recentShipmentState==='unavailable'?'Shipment feed unavailable. Refresh inventory to retry.':'',
      historyNotice].filter(Boolean).join(' · ');
  }
  function recentRow(item,onOpen){
    const row=node('div','','recent-row'),content=node('div','','recent-copy');
    const category=item.action==='Returned to inventory'?'returned':item.kind;
    const badge=node('span',item.action,'recent-kind '+category);
    const time=node('time',recentTime(item.at)+' ET');time.dateTime=item.at;
    const actions=node('div','','recent-actions');
    const openDevice=()=>{onOpen?.();void showDetails(item.record,'Equipment');};
    const openShipment=()=>{onOpen?.();openRecentShipment(item.tracking);};
    const title=item.record&&item.kind==='shipment'?recentAssetTitle(item.record,item.title):item.title;
    const canOpenDevice=!!item.record&&!loading,canOpenShipment=!!(item.kind==='shipment'&&item.tracking&&openRecentShipment)&&!loading;
    if(canOpenDevice||canOpenShipment){
      const primary=node('button',title,'recent-device-link');primary.type='button';
      primary.setAttribute('aria-label',(canOpenDevice?'Open device: ':'Open shipment: ')+title);
      primary.onclick=canOpenDevice?openDevice:openShipment;
      content.append(primary);
    }else content.append(node('strong',title,'recent-device-title'));
    if(item.summary)content.append(node('small',item.summary,'recent-summary'));
    if(item.kind==='shipment'&&item.record&&item.title!==title)content.append(node('small',item.title,'recent-reference'));
    actions.append(time);
    if(canOpenDevice||canOpenShipment){
      const open=node('button',canOpenDevice?'Open device ›':'Open shipment ›','recent-jump');open.type='button';open.onclick=canOpenDevice?openDevice:openShipment;actions.append(open);
    }
    if(canOpenDevice&&canOpenShipment){
      const shipment=node('button','Shipment ›','recent-jump secondary');shipment.type='button';shipment.onclick=openShipment;actions.append(shipment);
    }else if(item.kind==='shipment'&&!item.record)actions.append(node('small','No linked device','recent-unlinked'));
    else if(item.kind==='asset'&&!item.record)actions.append(node('small','Device not found','recent-unlinked'));
    row.append(badge,content,actions);
    return row;
  }
  function renderRecentRows(host,items,onOpen){
    host.replaceChildren();let day='';
    for(const item of items){
      const next=recentDay(item.at);if(next!==day){day=next;host.append(node('h3',recentDate(item.at),'recent-day'));}
      host.append(recentRow(item,onOpen));
    }
  }
  function showRecentTimeline(initialKind='all'){
    if(!admin||demo)return;
    const dialog=node('dialog','','operation-dialog recent-timeline'),header=node('header','','recent-header'),heading=node('div');
    heading.append(node('h2','Recent activity'),node('p','Newest first · Eastern time'));
    const close=node('button','Close','recent-open');close.onclick=()=>dialog.close();header.append(heading,close);
    const body=node('div','','recent-timeline-body'),controls=node('div','','recent-controls'),range=node('select'),kind=node('select'),query=node('input'),start=node('input'),end=node('input');
    const labeled=(name,control)=>{const label=node('label',name);label.append(control);return label;};
    for(const [value,label] of [['1','Today'],['yesterday','Yesterday'],['7','Last 7 days'],['14','Last 14 days'],['30','Last 30 days'],['all','All history'],['custom','Custom dates']])range.add(new Option(label,value));
    range.value='7';for(const [value,label] of [['all','All activity'],['returned','Returned to inventory'],['outgoing','Outgoing shipments'],['asset','Asset activity'],['shipment','All shipments']])kind.add(new Option(label,value));
    kind.value=['all','returned','outgoing','asset','shipment'].includes(initialKind)?initialKind:'all';
    query.type='search';query.placeholder='Employee, asset, tracking, location…';start.type=end.type='date';
    const startLabel=labeled('From',start),endLabel=labeled('Through',end);
    controls.append(labeled('Date range',range),labeled('Activity type',kind),labeled('Search activity',query),startLabel,endLabel);
    const message=node('p','','recent-notice'),list=node('div','','recent-list'),more=node('button','Show more','recent-open');let limit=40;
    function paint(){
      if(!dialog.isConnected)return;
      startLabel.hidden=endLabel.hidden=range.value!=='custom';
      const all=filterRecentActivity(recentItems(),{range:range.value,kind:kind.value,query:query.value,start:start.value,end:end.value});
      message.textContent=all.length+' recorded '+(all.length===1?'event':'events')+(recentNotice()?' · '+recentNotice():'');
      renderRecentRows(list,all.slice(0,limit),()=>dialog.close());
      if(!all.length)list.append(node('p','No recorded activity matches these filters.','recent-empty'));
      more.hidden=all.length<=limit;
    }
    for(const control of [range,kind,query,start,end])control.addEventListener(control===query?'input':'change',()=>{limit=40;paint();});
    more.onclick=()=>{limit+=40;paint();};body.append(controls,message,list,more);dialog.append(header,body);ui.append(dialog);
    dialog.addEventListener('close',()=>{recentTimelineRefresh=null;dialog.remove();},{once:true});
    dialog.setAttribute('aria-label','Recent activity');dialog.showModal();recentTimelineRefresh=paint;requestRecent();ensureAudit();paint();
  }
  const sharedPath = name => {
    if (!driveRoot) throw Error('Connect to IT SharePoint before accessing shared inventory records.');
    return activeFolderId ? driveRoot+'/items/'+encodeURIComponent(activeFolderId)+':/'+encodeURIComponent(name) : driveRoot + '/root:/' + [...activeFolderPath, name].map(encodeURIComponent).join('/');
  };
  function loadWorkbookEdits(tabs) {
    const next = Object.create(null);
    const rows = tabs.find(tab => tab.name === portalSheet)?.changes || [];
    auditRows=rows.length?rows:[['Asset key','Changed fields','Saved at UTC']];
    preferredNames=readPreferredNames(auditRows);
    assetEvents=readAssetEvents(auditRows.filter(([key],i)=>i===0||!String(key).startsWith(preferredPrefix))).filter(e=>admin||e.action==='Historical edit');
    historyNotice=admin?'Open audit history to load private portal activity.':'Private administrator audit details are not included in this view.';

    for (const [asset, fields] of rows.slice(1)) {
      if(String(asset).startsWith(preferredPrefix))continue;
      const change = JSON.parse(fields);
      if (!asset || !change || typeof change !== 'object' || Array.isArray(change)) {
        throw Error('Check the Portal Asset Changes worksheet.');
      }
      const { [auditKey]:audit, ...fieldsOnly }=change;
      next[asset] = {...next[asset], ...fieldsOnly};
    }
    edits = next;
    ready = true;
  }

  let auditRead=null;
  function ensureAudit(){
    if(!admin||!ready||loading||auditRead||signal.aborted)return auditRead;
    const generation=loadGeneration;
    historyNotice='Loading private portal activity…';
    refreshOpenHistory?.();refreshRecent();
    auditRead=readJournal().then(({events,skipped})=>{if(signal.aborted||generation!==loadGeneration)return;const privateEvents=events.filter(e=>e.phase==='succeeded'&&e.assetDetail).map(e=>({...e.assetDetail,actor:e.actor,sourceTimestamp:e.assetDetail.at,at:e.at,key:e.assetDetail.key}));assetEvents=[...privateEvents,...assetEvents.filter(e=>!privateEvents.some(p=>p.id===e.id||(p.key===e.key&&p.sourceTimestamp===e.at)))];historyNotice=skipped?'Some private audit files could not be read. Activity may be incomplete; refresh to retry.':'';refreshOpenHistory?.();refreshRecent();if(section==='Audit log')draw();}).catch(()=>{if(signal.aborted||generation!==loadGeneration)return;historyNotice='Private portal activity could not be retrieved. Refresh inventory to retry.';refreshOpenHistory?.();refreshRecent();if(section==='Audit log')draw();});
    return auditRead;
  }
  async function appendWorkbookRows(rows,detail) {
    const token = await getWorkbookWriteToken();
    const endpoint = driveRoot + '/items/' + encodeURIComponent(workbookId) + '/workbook';
    async function request(path, method = 'GET', data) {
      return (detail?makeAuditedFetch('Asset Management',path===table+'/rows/add'?{assetDetail:detail,reason:detail.note}:{reason:'Prepare asset change worksheet: '+detail.note}):fetch)(endpoint + path, {
        method, signal, cache:'no-store',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:data === undefined ? undefined : JSON.stringify(data)
      });
    }
    const sheet = '/worksheets/' + encodeURIComponent(portalSheet);
    const table = '/tables/' + portalTable;
    async function ensure(response) {
      if (response.ok) return;
      const details = await response.json().catch(()=>null);
      const code = details?.error?.code;
      throw Error('Excel request failed (' + response.status + (code ? ' · ' + code : '') + ').');
    }
    if (rows.some(([,fields])=>fields.length>32767)) throw Error('A change exceeds the Excel cell limit.');
    const existing = await request(table);
    if (existing.status === 404) {
      if(assetOperator&&!admin)throw Error('The asset audit worksheet is missing. Contact the portal owner before making changes.');
      const worksheet = await request(sheet);
      if (worksheet.status === 404) await ensure(await request('/worksheets/add','POST',{name:portalSheet}));
      else await ensure(worksheet);
      const headers = await request(sheet + "/range(address='A1:C1')");
      await ensure(headers);
      const values = (await headers.json()).values?.[0];
      const columns = ['Asset key','Changed fields','Saved at UTC'];
      if (values?.every(value => value === '' || value == null)) {
        await ensure(await request(sheet + "/range(address='A1:C1')",'PATCH',{values:[columns]}));
      } else if (!columns.every((value,index) => value === values?.[index])) {
        throw Error('Check the existing Portal Asset Changes worksheet headers.');
      }
      const created = await request(sheet + '/tables/add','POST',{address:'A1:C1',hasHeaders:true});
      await ensure(created);
      await ensure(await request('/tables/' + encodeURIComponent((await created.json()).id),'PATCH',{name:portalTable}));
    } else await ensure(existing);
    await ensure(await request(table + '/rows/add','POST',{values:rows}));
  }
  async function saveShared(name, data, etag) {
    const token = await getPersonalToken(true);
    const path = sharedPath(name);
    const response = await fetch(path + ':/content' + (etag ? '' : '?@microsoft.graph.conflictBehavior=fail'), {
      method:'PUT', signal,
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',
        [etag?'If-Match':'If-None-Match']:etag||'*'},
      body:JSON.stringify(data)
    });
    if(response.status===409||response.status===412)throw Error('Someone updated the shared record. Refresh inventory before retrying.');
    if(!response.ok)throw Error('SharePoint save failed ('+response.status+'). Check access to the shared Device Inventory folder.');
    const metadata=await response.json();
    if(!metadata.eTag)throw Error('SharePoint returned no version. Refresh inventory before editing again.');
    return metadata.eTag;
  }
  function appendWorkbookEdit(key, changes) {
    return appendWorkbookRows([[key,JSON.stringify(changes),new Date().toISOString()]]);
  }
  function applyEdits(){
    const keys=records.map(r=>uniqueKey(r)||(admin?'review:'+r.sources.map(s=>[s.sheet,s.row,get(s,'device name'),get(s,'name'),get(s,'location')].join(':')).join('|'):''));
    records.forEach((r,i)=>{
      r.key=keys[i]&&keys.indexOf(keys[i])===keys.lastIndexOf(keys[i])?keys[i]:'';
      r.status=sourceLifecycleStatus(r);
      if(!r.key||!edits[r.key])return;
      for(const k of [...assignment,...hardware])if(typeof edits[r.key][k]==='string')r[k]=edits[r.key][k];
      r.title=r.device||r.model||r.type;
      r.identifiers=[r.tag,r.serial,r.imei,r.eid,r.device].filter(valid).map(compact);
      r.search=fold([...hardware,...assignment].map(k=>r[k]).join(' '));
    });
  }
  async function persist(r,changes,reason,{verifyReturn=false}={}){
    if(impersonatorReadOnly)throw Error('Impersonator is read-only. Exit impersonation to save changes as yourself.');
    if(Object.hasOwn(changes,'status')&&changes.status!==''&&!lifecycleStatuses.includes(changes.status))throw Error('Choose a recorded device status.');
    if(Object.hasOwn(changes,'location')&&!assignmentLocations().has(changes.location)){
      throw Error('Select a current location from the Branch Directory.');
    }
    if((!canEditAsset)||!ready||preview||loading||!r.key||Object.keys(changes).some(k=>!allowed.includes(k)))throw Error('Refresh the inventory and check the asset identifier.');
    const event=makeAssetEvent(r,changes,reason,account,new Date().toISOString(),crypto.randomUUID());
    const latest=await client.readPrimary(await getToken(false));
    const rows=latest.next.find(t=>t.name===portalSheet)?.changes||[];
    if(latest.itemId!==workbookId||assetRowsSignature(rows,r.key)!==assetRowsSignature(auditRows,r.key))throw Error('This asset changed on another device. Refresh inventory before saving.');
    const verifyWrite=verifyReturn||assetOperator;
    const row=verifyWrite?assetRow(r.key,changes,event):[r.key,JSON.stringify(changes),event.at];
    try{
      await appendWorkbookRows([row],{...event,key:r.key});
      if(verifyWrite){
        const after=await client.readPrimary(await getToken(false));
        const confirmed=after.next.find(t=>t.name===portalSheet)?.changes||[];
        if(after.itemId!==workbookId||!verifyStockReturnRows(confirmed,r.key,event,changes))throw Error('The saved asset change could not be confirmed from the shared workbook.');
      }
    }catch(error){
      if(!verifyWrite)throw error;
      ready=false;preview=true;const uncertain=Error((error.message||'Save not confirmed')+' Refresh inventory before retrying; do not create another return.');uncertain.requiresRefresh=true;throw uncertain;
    }
    auditRows.push(row);assetEvents.unshift({...event,key:r.key});refreshRecent();
    edits[r.key]={...edits[r.key],...changes};
  }
  const dellTag=r=>r.manufacturer==='Dell'&&/^[a-z0-9]{7}$/i.test(r.serial);
  let dellData=null;
  const fromDell=r=>dellTag(r)?dellData?.records.get(r.serial.toUpperCase()):undefined;
  const hasSpec=r=>Boolean(fromDell(r)||factory[compact(r.serial)]);
  // Review only the ambiguous OptiPlex desktop models against service-tag-matched factory records.
  function reviewDesktopIdentities(){
    if(!admin||demo||!ready||preview||loading||!dellData)return;
    const candidates=records.filter(r=>r.manufacturer==='Dell'&&/^OptiPlex\s+(?:7020|7010|3080|3020|9020)$/i.test(r.model));
    const dialog=node('dialog','','operation-dialog mdl-detail');
    const heading=node('h2','Dell desktop model reconciliation');
    const close=node('button','Close');close.onclick=()=>dialog.close();
    const head=node('div','','mdl-detail-heading');head.append(heading,close);dialog.append(head);
    const summary=node('p','Models are compared using Dell TechDirect records matched by service tag. No update occurs unless you apply selected exact matches.');
    dialog.append(summary);
    const rows=node('div');rows.style.cssText='display:grid;gap:8px;max-height:55vh;overflow:auto';
    const selected=[];
    for(const r of candidates){
      const factoryRecord=fromDell(r);
      const factoryName=String(factoryRecord?.productLineDescription||'').trim();
      let changes;
      if(factoryRecord&&r.key&&factoryRecord.serviceTag.toUpperCase()===r.serial.toUpperCase()){
        if(/^DELL PRO MICRO QCM1250$/i.test(factoryName))changes={model:'Dell Pro Micro QCM1250',type:'Desktop / Micro PC'};
        else{
          const m=/^OptiPlex\s+(Micro|MFF|SFF|Small Form Factor|Tower)\s+(\d{4})$/i.exec(factoryName)||/^OptiPlex\s+(\d{4})\s+(Micro|MFF|SFF|Small Form Factor|Tower)$/i.exec(factoryName);
          if(m){
            const number=/^\d{4}$/.test(m[1])?m[1]:m[2],raw=/^\d{4}$/.test(m[1])?m[2]:m[1];
            const chassis=/micro|mff/i.test(raw)?'Micro':/sff|small/i.test(raw)?'Small Form Factor':'Tower';
            changes={model:'OptiPlex '+number+' '+chassis,type:chassis==='Micro'?'Desktop / Micro PC':'Desktop / '+chassis};
          }
        }
      }
      const line=node('div');line.style.cssText='padding:8px;border:1px solid #8495a9;border-radius:6px';
      const label=node('label');
      const check=node('input');check.type='checkbox';check.checked=!!changes;check.disabled=!changes;
      label.append(check, ' '+(r.tag?'Asset '+r.tag:r.device)+' · '+r.model+' → '+(factoryName||'No factory match'));
      line.append(label,node('p',changes?changes.model+' · '+changes.type:'No explicit factory chassis; manual review required'));
      rows.append(line);if(changes)selected.push({r,changes,factoryName,check});
    }
    dialog.append(rows);
    const result=node('p',selected.length+' exact matches of '+candidates.length+' ambiguous desktop records.');
    const apply=node('button','Apply selected factory matches');apply.disabled=!selected.length;
    const actions=node('div','','mdl-actions');actions.append(apply);dialog.append(result,actions);
    let busy=false;dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});dialog.addEventListener('close',()=>dialog.remove());
    apply.onclick=async()=>{
      if(busy)return;
      const chosen=selected.filter(x=>x.check.checked);
      if(!chosen.length){result.textContent='Choose at least one exact match.';return;}
      if(!ready||preview||loading){result.textContent='Refresh the verified inventory before saving.';return;}
      busy=true;apply.disabled=true;close.disabled=true;result.textContent='Checking shared inventory before saving…';
      try{
        const latest=await client.readPrimary(await getToken(false));
        const existing=latest.next.find(t=>t.name===portalSheet)?.changes||[];
        if(latest.itemId!==workbookId||chosen.some(x=>assetRowsSignature(existing,x.r.key)!==assetRowsSignature(auditRows,x.r.key)))throw Error('Records changed. Refresh inventory to review again.');
        const entries=chosen.map(x=>{
          const reason='Dell TechDirect factory identity '+x.factoryName+' verified against matching service tag '+x.r.serial+'. Reconciled ambiguous '+x.r.model+' model.';
          const event=makeAssetEvent(x.r,x.changes,reason,account,new Date().toISOString(),crypto.randomUUID());
          return {...x,event,row:assetRow(x.r.key,x.changes,event)};
        });
        await appendWorkbookRows(entries.map(x=>x.row));
        const after=await client.readPrimary(await getToken(false));
        const confirmed=after.next.find(t=>t.name===portalSheet)?.changes||[];
        const events=readAssetEvents(confirmed);
        if(after.itemId!==workbookId||entries.some(x=>!events.some(e=>e.id===x.event.id&&e.key===x.r.key)))throw Error('Save not fully verified; refresh inventory before any retry.');
        for(const x of entries){auditRows.push(x.row);assetEvents.unshift({...x.event,key:x.r.key});edits[x.r.key]={...edits[x.r.key],...x.changes};}
        rebuild();result.textContent=entries.length+' model and chassis corrections saved and verified in the shared inventory.';
        for(const x of entries){x.check.checked=false;x.check.disabled=true;}
      }catch(error){result.textContent=(error.message||'Unable to verify changes')+' Do not retry until inventory has been refreshed.';return;}
      finally{busy=false;close.disabled=false;}
    };
    document.body.append(dialog);dialog.showModal();close.focus();
  }

  async function loadDellReference(token){
    dellReference=null;
    if(referenceSample){referenceSample.disabled=true;referenceSample.textContent='Dell reference · loading from SharePoint'}
    try {
      const res=await graph(sharedPath('Dell Sync')+'/dell-reference.json',token);
      if(!res.ok)throw Error('Dell reference unavailable');
      const url=new URL((await res.json())['@microsoft.graph.downloadUrl']);
      if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com'))throw Error('Unexpected download location');
      const reply=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
      if(!reply.ok)throw Error('Dell reference unavailable');
      const record=await reply.json();
      if(!/^[a-z0-9]{7}$/i.test(record.serviceTag||'')||typeof record.model!=='string'||typeof record.factoryText!=='string'||!record.summary||typeof record.summary!=='object'||Array.isArray(record.summary))throw Error('Invalid Dell reference');
      signal.throwIfAborted();
      dellReference=record;
      const key=compact(record.serviceTag);
      if(!factory[key])factory[key]={values:record.summary,importedAt:record.checked,source:'Protected Dell reference'};
      if(referenceSample){referenceSample.disabled=false;referenceSample.textContent=record.model+' · '+record.serviceTag}
    } catch {
      if(referenceSample)referenceSample.textContent='Dell reference unavailable · check SharePoint';
      if(!signal.aborted)sourceNotes.push('Protected Dell reference unavailable');
    }
  }
  async function loadDell(token){
    try{
      const res=await graph(sharedPath('Dell Sync')+'/dell-snapshot.json',token);
      if(res.status===404){dellData=null;return}
      if(!res.ok)throw Error();
      const url=new URL((await res.json())['@microsoft.graph.downloadUrl']);
      if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com'))throw Error();
      const reply=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
      if(!reply.ok)throw Error();
      dellData=snapshot(await reply.json());
      sourceNotes.push(dellData.records.size+' Dell record'+(dellData.records.size===1?'':'s')+(dellData.stale?' · refresh needed':''));
    }catch{dellData=null;if(!signal.aborted)sourceNotes.push('Dell snapshot unavailable')}
  }
  function coverage(r){
    const values=dellTag(r)?factory[compact(r.serial)]?.values||{}:{};
    const keys=['warranty end date','warranty expiration date','warranty expiry','warranty end','warranty expiration','coverage end date','service end date'];
    const raw=r.warranty||(!dellData?.stale&&serviceEnd(fromDell(r)))||Object.entries(values).find(([k])=>keys.includes(fold(k)))?.[1]||r.sources.map(s=>get(s,...keys)).find(Boolean)||'';
    const iso=String(raw).match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/),us=String(raw).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(!iso&&!us)return null;
    const [y,m,d]=(iso?iso.slice(1):[us[3],us[1],us[2]]).map(Number);
    const date=new Date(Date.UTC(y,m-1,d));
    if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return null;
    const review=new Date(date);review.setUTCDate(d-180);
    return {end:date.toISOString().slice(0,10),review:review.toISOString().slice(0,10)};
  }
  const filters = () => ({
    query: search.value,
    ...Object.fromEntries(Object.entries(selectors).map(([key, input]) => [key, input.value]))
  });

  const owner=userId&&account?userId+':'+fold(account):'';
  const freshness=node('div','','inventory-freshness');
  freshness.setAttribute('role','status');
  actions.prepend(freshness);
  let primaryAt=0,preview=false,version=0,coreComplete=false,loadGeneration=0;
  let cachedSummary=readDashboardSummary(owner,admin);
  function restore(){
    if(!owner||!lastInventory||lastInventory.owner!==owner||Date.now()-lastInventory.time>15*60000)return;
    records=structuredClone(lastInventory.items);purchaseRows=structuredClone(lastInventory.purchases);preferredNames=new Map(lastInventory.preferredNames||[]);primaryAt=lastInventory.time;preview=true;coreComplete=true;
    sourceNotes=['Previous view from this sign-in'];
    prepareControls();
    freshness.textContent='Last verified inventory · '+new Date(primaryAt).toLocaleTimeString()+' · checking for updates…';
  }
  function remember(){
    if(!owner||preview||!coreComplete||!ready||loading||!records.length||!primaryAt||signal.aborted)return;
    lastInventory={owner,time:primaryAt,items:structuredClone(records),purchases:structuredClone(purchaseRows),preferredNames:[...preferredNames]};
    const active=records.filter(inActiveInventory);
    const m=canViewFinancials&&purchaseRows!==null?portfolioMetrics(active,purchaseRows,estimate):null;
    cachedSummary={owner,admin,time:primaryAt,total:active.length,stock:active.filter(available).length,
      types:counts(active,'category'),brands:counts(active,'manufacturer'),
      locations:new Set(active.map(r=>r.location).filter(Boolean)).size,
      activeLocations:directoryState==='ready'?branches.filter(b=>fold(b.values?.Status)!=='closed').length:null,
      finance:m?{paid:m.paid.length,dated:m.dated.length,investment:m.investment,age:m.age}:null};
    writeDashboardSummary(cachedSummary);
  }
  let employeeDirectory=[],employeeDirectoryState='loading',preferredNames=new Map();
  function devicesForPerson(record){
    return records.filter(asset=>record.employeeKey?asset.employeeKey===record.employeeKey:employeeNameKey(asset.person)===employeeNameKey(record.person));
  }
  const hasAssignee=record=>isPersonAssignment(record.person);
  function openAssignedDevices(record,devices) {
    if(!canReadEquipment||signal.aborted)return;
    const name=record.employeeName||record.person;
    const dialog=node('dialog','','operation-dialog mdl-detail employee-quick-detail');
    const head=node('div','','mdl-detail-heading');
    const title=node('h2',name),close=node('button','Close');close.type='button';close.onclick=()=>dialog.close();
    head.append(title,close);dialog.setAttribute('aria-label',name+' · Assigned devices');
    const body=node('div','','mdl-detail-body employee-quick-body');
    const all=[...new Map([...devices,...devicesForPerson(record)].map(r=>[rowId(r),r])).values()];
    const active=all.filter(inActiveInventory),historical=all.filter(r=>!inActiveInventory(r));
    // Employee-facing export is available only from a complete, private, admin inventory.
    if(admin&&!impersonatorReadOnly&&!demo&&ready&&!loading&&!preview&&coreComplete&&active.length){
      const generate=node('button','Generate Employee Equipment Summary','mdl-open');
      generate.type='button';
      const summary=node('section');summary.hidden=true;
      generate.onclick=async()=>{
        if(signal.aborted||!dialog.open||!ready||loading||preview||demo||impersonatorReadOnly)return;
        generate.disabled=true;summary.hidden=false;summary.replaceChildren(node('p','Preparing equipment summary from saved evidence…'));
        const generation=loadGeneration;
        const stillCurrent=()=>!signal.aborted&&dialog.open&&generation===loadGeneration&&ready&&!loading&&!preview&&!demo&&!impersonatorReadOnly;
        try{
          const {renderEmployeeSummary,usageFor,safeRecipient,findVerifiedRecipient}=await import('./employee-equipment-summary.mjs?v=asset-inactivity-270102i');
          const phones=active.some(r=>displayPhone(r.phone)||/^\d{15}$/.test(String(r.imei||'')));
          const [billing,report90,recipientEvidence]=await Promise.all([
            phones?readEmployeeSummaryBilling().catch(()=>null):null,
            phones?read90DayUsage().catch(()=>null):null,
            employeeRecipientStore.read().then(x=>x?.data||null).catch(()=>null)
          ]);
          if(!stillCurrent())return;
          const entries=await Promise.all(active.map(async r=>{
            const product=detailProduct(r);
            let photo=null;
            if(product&&!equipmentModelConflict(r)){
              const img=node('img');img.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';summary.append(img);
              photo=await new Promise(resolve=>{
                let done=false;const finish=v=>{if(done)return;done=true;clearInterval(timer);clearTimeout(timeout);resolve(v);};
                const timer=setInterval(()=>{if(img.complete&&img.naturalWidth&&img.src)finish(img);},100);
                const timeout=setTimeout(()=>finish(null),3500);
                showProductPhoto(img,product,()=>finish(null));
              });
            }
            const usage=usageFor(r,billing,records,Date.now(),report90);
            return {name:(!equipmentModelConflict(r)&&product?.name)||r.model||r.device||r.type||'Equipment',tag:valid(r.tag)?String(r.tag):'',type:r.type||'Equipment',usage,photo};
          }));
          if(!stillCurrent())return;
          const emails=[...new Set(active.map(r=>safeRecipient(r.employeeDirectoryEmail)).filter(Boolean))];
          const verified=findVerifiedRecipient(name,active,recipientEvidence);const email=verified?.email||(emails.length===1&&!active.some(r=>r.employeeReview)?emails[0]:'');
          await renderEmployeeSummary(summary,{name,email,items:entries,createOutlookDraft:createEmployeeOutlookDraft});
          if(!stillCurrent())summary.replaceChildren();
        }catch{if(stillCurrent())summary.replaceChildren(node('p','Unable to prepare the summary. Please refresh and try again. No records were changed.'));}
        finally{generate.disabled=false;}
      };
      body.append(generate,summary);
    }
    const appendGroup=(label,items)=>{
      body.append(node('h3',label+' ('+items.length+')'));
      if(!items.length){body.append(node('p','No devices in this group.'));return;}
      const cards=node('div','','equipment-quick-list equipment-dialog-list');
      for(const r of items)cards.append(renderUniversalEquipmentCard(r,{personLink:false,beforeOpen:()=>dialog.close()}));
      body.append(cards);
    };
    appendGroup('Active devices',active);
    if(historical.length)appendGroup('Retired & disposed',historical);
    dialog.append(head,body);ui.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  }
  const rowId=r=>r.sources[0].sheet+'|'+r.sources[0].row+'|'+(r.serial||r.tag||r.device);
  function rebuild(){
    const next=mergeAssets(tabs.filter(tab=>activeSheets.has(fold(tab.name))).flatMap(tab=>tab.records).filter(isAssetSource));
    records=next;
    for(const r of records)if(/^macbook\b/i.test(r.model))r.type='Laptop';
    version++;
    applyEdits();updateBatches();
    prepareControls();
  }
  function prepareControls(){
    groupEmployeeAssets(records,employeeDirectory,preferredNames);
    records.forEach(record=>{
      describeAsset(record);
      const number = displayPhone(record.phone);
      if (number) record.search += ' '+number+' '+number.replace(/\D/g,'');
    });
    const current = pendingFilters||Object.fromEntries(Object.entries(selectors).map(([key, input]) => [key, input.value]));
    if(records.length)pendingFilters=null;
    for (const key of ['location', 'type', 'manufacturer','category','modelGroup']) options(selectors[key], 'All ' + ({
      type:'form factors',category:'categories',modelGroup:'models',
      manufacturer: 'manufacturers',
      location: 'locations'
    } [key]), [...new Set(records.map(r => r[key]))].filter(Boolean).sort());
    if(startCategory&&mode==='assets'&&records.some(r=>r.category===startCategory)){
      current.category=startCategory;startCategory=null;
    }
    selectors.category.add(new Option('Other equipment','__other__'));
    options(selectors.source, 'All sources', [...new Set(records.flatMap(r => r.sources.map(s => s.sheet)))]);
    options(selectors.touch, 'All touch options', ['Yes', 'No', 'Unspecified']);
    selectors.warranty.replaceChildren(new Option('All warranty statuses',''),new Option('In warranty','active'),new Option('Out of warranty','expired'),new Option('Warranty unknown','unknown'));
    selectors.sort.replaceChildren(...[
      ['Asset name', 'title'],
      ['Asset tag', 'tag'],
      ['Employee', 'person'],
      ['Location', 'location'],
      ['Manufacturer', 'manufacturer'],
      ['Category','category'],['Model','modelGroup'],['Form factor', 'type']
    ].map(([label, value]) => new Option(label, value)));
    selectors.quality.replaceChildren(new Option('All records', ''), new Option('Conflicting sources', 'conflicts'), new Option('Missing serial and IMEI', 'missing'));
    for (const [key, value] of Object.entries(current))
      if ([...selectors[key].options].some(option => option.value === value)) selectors[key].value = value;
    draw();
  }

  const style=node('style');
  style.textContent=`


/* Goal Zero: dedicated high-contrast target and consolidated, responsive work queue. */
.mdl-roster .rc-target{display:inline-grid;place-items:center;flex:none;width:42px;height:42px;border-radius:50%;background:#102441;color:#fff!important;border:3px solid #ffb547;box-shadow:inset 0 0 0 4px #102441,inset 0 0 0 7px #50d7e9; font-weight:900;font-size:16px!important;line-height:1;vertical-align:middle}
.mdl-roster button.rc-nav{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:2px solid #ffb547!important;background:#132944!important;color:#fff!important;font-weight:800;white-space:normal}
.mdl-roster button.rc-nav .rc-target{width:30px;height:30px;font-size:11px!important;box-shadow:inset 0 0 0 2px #102441,inset 0 0 0 4px #50d7e9;border-width:2px}
.mdl-roster .rc-dashboard{border:2px solid #ffb547!important;background:#132944!important;color:#fff!important}
.mdl-roster .rc-dashboard .rc-target{width:42px;height:42px}
.rc-hero,.rc-count,.rc-card-head,.rc-controls{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.rc-hero{border:1px solid #c6d7e9;border-radius:12px;padding:14px;background:#eff5fc}
.rc-hero h2,.rc-hero p{margin:0}
.rc-summary,.rc-card{border:1px solid #c6d7e9;border-radius:12px;padding:12px;background:#f7faff;min-width:0}
.rc-count strong{font-size:40px;font-weight:900;color:#10395f;line-height:1}
.rc-count span{font-weight:700}
.rc-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.rc-stats>div{background:#fff;border:1px solid #d4dfec;padding:8px;border-radius:8px;display:grid;gap:4px;overflow-wrap:anywhere}
.rc-stats strong{font-size:18px;color:#10395f}
.rc-warning{color:#8b3b07!important;font-weight:700}
.rc-queue>div{margin-bottom:8px}
.rc-controls input{flex:1;min-width:0}
.rc-card{margin:8px 0;overflow-wrap:anywhere}
.rc-card-head{justify-content:space-between}
.rc-card-head span{font-size:12px;color:#365777}
.rc-finding{border-top:1px solid #d4dfec;padding:10px 0;display:grid;gap:5px}
.rc-finding p{margin:0}
.rc-finding small{color:#365777!important}
.rc-finding textarea{width:100%;box-sizing:border-box;resize:vertical}
.rc-finding button,.rc-card button,.rc-controls button{max-width:100%;white-space:normal}
.rc-queue[hidden],.reconciliation-center>[hidden]{display:none!important}
@media(max-width:640px){.rc-stats{grid-template-columns:1fr}.rc-controls{align-items:stretch}.rc-controls input{flex-basis:100%}.rc-count strong{font-size:32px}.rc-hero{padding:10px}.rc-card{padding:8px}}


/* Reconciliation is intentionally a light workspace in both portal themes. */
#view .mdl-roster .reconciliation-center{gap:10px;padding:14px}
#view .mdl-roster .reconciliation-center .rc-card{background:#fff!important;color:#172e49!important;border:1px solid #aabed4!important;padding:14px;box-shadow:0 2px 8px #17335012!important}
#view .mdl-roster .reconciliation-center :is(.rc-card,.rc-summary,.rc-hero) :is(h2,h3,h4,h5,b,strong,p,small,span){color:#172e49!important}
#view .mdl-roster .reconciliation-center .rc-card h3{font-size:19px;line-height:1.3}
#view .mdl-roster .reconciliation-center .rc-card h4{font-size:15px;margin:0}
#view .mdl-roster .reconciliation-center .rc-card h5{font-size:13px;margin:3px 0 0}
#view .mdl-roster .reconciliation-center .rc-card p{line-height:1.45;font-size:14px}
#view .mdl-roster .reconciliation-center .rc-count strong{color:#10395f!important;font-size:38px}
#view .mdl-roster .rc-target:empty::after{content:'';width:8px;height:8px;background:#69e5ef;border-radius:50%}
#view .mdl-roster .rc-nav-count{background:#ffcc73;color:#132944!important;padding:3px 7px;border-radius:12px;font-size:13px;font-weight:900}
#view .mdl-roster .rc-nav-count[hidden],#view .mdl-roster .rc-dashboard [hidden],#view .mdl-roster .rc-tools [hidden],#view .mdl-roster .rc-message[hidden]{display:none!important}
#view .mdl-roster .reconciliation-center .rc-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
#view .mdl-roster .reconciliation-center :is(button,select,input,textarea){box-sizing:border-box;min-width:0;max-width:100%;background:#f2f6fc!important;color:#183a5d!important;border:1px solid #afc4da!important;border-radius:8px;padding:8px 10px;font-size:13px;line-height:1.4}
#view .mdl-roster .reconciliation-center :is(button[aria-pressed=true],.rc-decision button){background:#244c78!important;color:white!important}
#view .mdl-roster .reconciliation-center input::placeholder,#view .mdl-roster .reconciliation-center textarea::placeholder{color:#52677c!important}
#view .mdl-roster .reconciliation-center .rc-evidence-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:6px;margin:4px 0;min-width:0}
#view .mdl-roster .reconciliation-center .rc-two{grid-template-columns:repeat(2,minmax(0,1fr))}
#view .mdl-roster .reconciliation-center .rc-evidence{background:#f1f5fa;border:1px solid #c7d7e8;padding:8px;border-radius:7px;display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
#view .mdl-roster .reconciliation-center .rc-evidence small{font-size:12px}
#view .mdl-roster .reconciliation-center .rc-evidence b{font-size:14px}
#view .mdl-roster .reconciliation-center .rc-api-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
#view .mdl-roster .reconciliation-center .rc-evidence a{color:#174a82!important;font-size:12px;text-decoration:underline;overflow-wrap:anywhere}
#view .mdl-roster .reconciliation-center .rc-copy{font-size:11px;padding:3px 7px;justify-self:start}
#view .mdl-roster .reconciliation-center .rc-finding{gap:7px;border-top:1px solid #b8cce1;margin-top:9px}
#view .mdl-roster .reconciliation-center :is(.rc-finding-head,.rc-actions){display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
#view .mdl-roster .reconciliation-center .rc-actions{justify-content:flex-start;margin:7px 0}
#view .mdl-roster .reconciliation-center span.rc-pill{background:#fff1d4;color:#744300!important;border:1px solid #d8ab59;padding:4px 8px;border-radius:20px;font-size:12px;font-weight:700}
#view .mdl-roster .reconciliation-center span.rc-done{background:#e2f5e7;color:#176232!important;border-color:#8ab89a}
#view .mdl-roster .reconciliation-center .rc-guidance{border-left:3px solid #427bb5;padding-left:8px}
#view .mdl-roster .reconciliation-center .rc-decision{border:1px solid #b9cde1;background:#f5f9ff;border-radius:8px;padding:8px}
#view .mdl-roster .reconciliation-center .rc-decision summary{cursor:pointer;font-weight:700;color:#163d68}
#view .mdl-roster .reconciliation-center .rc-decision :is(select,textarea,button){display:block;margin-top:7px;width:100%}
#view .mdl-roster .reconciliation-center .rc-tools{border-top:1px solid #c9d7e6;padding-top:8px}
@media(max-width:640px){#view .mdl-roster .reconciliation-center{padding:8px}#view .mdl-roster .reconciliation-center .rc-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}#view .mdl-roster .reconciliation-center .rc-api-grid,#view .mdl-roster .reconciliation-center .rc-two{grid-template-columns:minmax(0,1fr)}#view .mdl-roster .reconciliation-center .rc-card{padding:10px}}

.fleet .delta-panel{background:#fff!important;color:#172e49!important;border:1px solid #cbd9e7;border-radius:14px;padding:22px;display:grid;gap:14px;max-width:100%;min-width:0}
.delta-panel h2,.delta-panel h3,.delta-panel strong{color:#172e49!important;margin:0}
.delta-panel p,.delta-panel small,.delta-panel span{color:#425b72!important;margin:0}
.delta-panel h2{font-size:24px}.delta-panel h3{font-size:18px}
.delta-summary,.delta-case-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.delta-summary{background:#eaf2fc;border:1px solid #bed3ea;padding:16px;border-radius:10px}
.delta-panel button{background:#eaf2fc!important;color:#184578!important;border:1px solid #a9c5e6!important;border-radius:8px;padding:9px 14px;font-weight:700}
.delta-panel button:disabled{opacity:.5}
.delta-case{display:grid;gap:10px;padding:16px;border:1px solid #cbd9e7;border-radius:12px;background:#f8fbff!important;min-width:0}
.delta-panel .delta-flag{background:#fff2d5!important;color:#754805!important;border-radius:6px;padding:7px 10px}
.delta-grid{display:grid;grid-template-columns:minmax(100px,.7fr) minmax(115px,1fr) minmax(180px,1.4fr) minmax(180px,1.3fr);gap:1px;background:#d9e3ee;border:1px solid #d9e3ee;border-radius:8px;overflow:hidden;min-width:0}
.delta-colhead{background:#21496f!important;color:white!important;font-weight:700;padding:12px}
.delta-cell{background:#fff!important;color:#172e49!important;padding:12px;overflow-wrap:anywhere;min-width:0}
.delta-field{font-weight:700}.delta-source-row{display:grid;gap:3px;margin-bottom:8px}.delta-source-row:last-child{margin-bottom:0}.delta-source-row small{font-size:12px}
.delta-decision select,.delta-decision textarea{width:100%;min-width:0;box-sizing:border-box;color:#172e49!important;background:#fff!important;border:1px solid #b5c9dd!important;border-radius:6px;padding:8px;font:inherit}
.delta-decision textarea{margin-top:8px}.delta-decision textarea[hidden]{display:none!important}
@media(max-width:740px){.delta-grid{grid-template-columns:1fr;gap:0}.delta-colhead{display:none}.delta-cell{padding:10px 12px}.delta-field{background:#21496f!important;color:white!important}.delta-portal:before,.delta-source:before,.delta-decision:before{display:block;font-size:12px;font-weight:700;color:#47647c;margin-bottom:5px}.delta-portal:before{content:'Portal today'}.delta-source:before{content:'Spreadsheet values'}.delta-decision:before{content:'What should it be?'}.fleet .delta-panel{padding:12px}.delta-case{padding:10px}}
.fleet .recent-shortcuts{display:flex;gap:8px;align-items:center;flex-wrap:wrap;grid-column:1/-1;padding:4px 0 5px}
.fleet .recent-shortcut-label{color:#45637d;font:650 13px/1.3 system-ui;margin-right:4px}
.fleet .recent-shortcut{display:inline-flex;align-items:center;justify-content:center;background:#f7fbff!important;color:#1e476e!important;border:1px solid #adbed1!important;border-radius:6px;padding:9px 15px;font:650 14px/1.3 system-ui;box-shadow:none;min-height:36px;cursor:pointer}
.fleet .recent-shortcut:hover,.fleet .recent-shortcut:focus-visible{background:#dceafb!important;border-color:#6a93bf!important;transform:none}
.recent-timeline{--recent-ink:#eaf4ff;--recent-muted:#b5c9de;--recent-line:#294764;color:var(--recent-ink)!important;background:#0d2036!important;width:min(920px,calc(100vw - 24px));max-height:88dvh;padding:0!important;border:1px solid #3e668b!important;border-radius:14px;overflow:auto;box-sizing:border-box}
.recent-timeline::backdrop{background:#071426bc;backdrop-filter:blur(2px)}
.recent-timeline>.recent-header{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#132b44!important;padding:16px 20px;border-bottom:1px solid var(--recent-line)}
.recent-header h2{font:700 22px/1.2 system-ui!important;color:var(--recent-ink)!important;margin:0}
.recent-header p{margin:4px 0 0;color:var(--recent-muted)!important;font-size:13px}
.recent-timeline .recent-open{background:#1d4167!important;color:#fff!important;border:1px solid #547c9d!important;border-radius:7px;padding:9px 14px;font:650 14px/1.2 system-ui;cursor:pointer;white-space:nowrap;box-shadow:none;transition:none}
.recent-timeline .recent-open:hover,.recent-timeline .recent-open:focus-visible{background:#2a5785!important;transform:none}
.recent-notice,.recent-empty{color:var(--recent-muted)!important;font-size:12px;margin:0}
.recent-list{display:grid;gap:6px;min-width:0}
.recent-day{color:#a9cce9!important;font:700 13px/1.3 system-ui;margin:10px 0 2px}
.recent-row{display:grid;grid-template-columns:minmax(100px,155px) minmax(0,1fr) auto;align-items:center;gap:14px;background:#142b42!important;color:var(--recent-ink)!important;border:1px solid var(--recent-line);border-radius:8px;padding:9px 12px;min-width:0}
.recent-kind{color:#b5dbff!important;background:#1d3d60!important;border:1px solid #41668b;border-radius:5px;padding:5px 7px;text-align:left;font:700 11px/1.35 system-ui;overflow-wrap:anywhere}
.recent-kind.shipment{color:#87def5!important;background:#123c51!important;border-color:#35657a}
.recent-kind.returned{color:#9fefb9!important;background:#173c38!important;border-color:#437a60}
.recent-copy{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
.recent-copy .recent-device-link,.recent-copy .recent-device-title{appearance:none;background:none!important;border:0!important;padding:0!important;box-shadow:none!important;color:#eef7ff!important;font:700 15px/1.35 system-ui;text-align:left;min-width:0;white-space:normal;overflow-wrap:anywhere;justify-self:start}
.recent-copy .recent-device-link{cursor:pointer}
.recent-copy .recent-device-link:hover,.recent-copy .recent-device-link:focus-visible{color:#85d9ff!important;text-decoration:underline;transform:none}
.recent-copy small,.recent-unlinked{font:400 12px/1.4 system-ui;color:var(--recent-muted)!important;overflow-wrap:anywhere}
.recent-actions{display:grid;gap:3px;justify-items:end;min-width:0}
.recent-actions time{font:400 11px/1.3 system-ui;color:var(--recent-muted);white-space:nowrap}
.recent-timeline .recent-jump{appearance:none;background:none!important;color:#8ddcff!important;border:0!important;border-radius:4px;padding:3px 0!important;box-shadow:none!important;font:700 12px/1.4 system-ui;cursor:pointer;white-space:nowrap;min-height:27px}
.recent-timeline .recent-jump:hover,.recent-timeline .recent-jump:focus-visible{text-decoration:underline;color:#fff!important;transform:none}
.recent-timeline .recent-jump.secondary{color:#b5c9de!important;font-weight:500}
.recent-timeline-body{padding:14px 20px 20px;display:grid;gap:12px;min-width:0}
.recent-controls{display:grid;grid-template-columns:minmax(0,142px) minmax(0,190px) minmax(0,1fr);gap:10px;align-items:end;min-width:0}
.recent-controls label{display:grid;gap:5px;font:600 12px system-ui;color:var(--recent-ink)!important;min-width:0}
.recent-controls label[hidden],.recent-notice[hidden],.recent-timeline button[hidden]{display:none!important}
.recent-controls input,.recent-controls select{box-sizing:border-box;width:100%;min-width:0;background:#0b1c30!important;color:var(--recent-ink)!important;border:1px solid #526e89!important;border-radius:6px;padding:9px;font:14px system-ui;max-width:100%;color-scheme:dark}
.recent-controls input::placeholder{color:#9ab1c8}
@media(max-width:640px){
.recent-timeline>.recent-header,.recent-timeline-body{padding:12px}
.recent-controls{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.recent-controls label:has(input[type=search]){grid-column:1/-1}
.recent-row{grid-template-columns:minmax(0,1fr) auto;gap:6px 10px;padding:10px}
.recent-kind{grid-column:1/-1;justify-self:start}
.recent-copy{grid-column:1;align-self:center}
.recent-actions{grid-column:2;align-self:center}
.recent-timeline .recent-open{padding:8px 10px}
.recent-timeline .recent-jump{min-height:36px}
}

.mdl-roster [hidden]{display:none!important}
.fleet{--ink:#202733;--accent:#fb762d;color:var(--ink);display:grid;gap:16px;min-width:0;font:14px/1.45 system-ui}
.fleet .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px}
.fleet button,.fleet article{border:1px solid #dce1e7;border-radius:16px;background:white;color:var(--ink);padding:18px;text-align:left;min-width:0;box-shadow:0 4px 14px #15233409;white-space:normal;overflow-wrap:anywhere}
.fleet button{cursor:pointer;font:inherit;transition:transform .18s}
.fleet button:hover,.fleet button:focus-visible{border-color:var(--accent);transform:translateY(-2px)}
.fleet button.active{background:linear-gradient(120deg,#171c25,#354152);color:white;box-shadow:inset 0 4px var(--accent)}
.fleet strong{display:block;font-size:clamp(21px,2vw,32px);letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.fleet h2{font-size:19px;color:inherit;margin:0 0 12px}
.fleet button.active small{color:#f4f7fa;opacity:1}.fleet small{font-size:13px;display:block;opacity:.84}
.fleet .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:16px}
.fleet .bar{display:block;background:#e9edf1;border-radius:8px;height:8px;margin-top:10px}
.fleet i{display:block;border-radius:inherit;height:100%}
.fleet .rank{width:100%;padding:9px 4px;border:0;box-shadow:none;border-radius:4px}
.fleet .rank:hover{background:#f4f6f9}
.fleet .ring{display:grid;place-items:center;width:132px;height:132px;border-radius:100%;margin:8px auto}
.fleet .ring strong{background:white;width:102px;line-height:102px;border-radius:100%;text-align:center}
.fleet .years{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(135px,100%),1fr));gap:8px}
.fleet .years button{padding:12px;background:#f6f8fa}
.fleet .years strong{font-size:20px}
.fleet .tower{height:94px;display:flex;align-items:end;border-bottom:1px solid #cbd2da;margin:10px 0}
.fleet .tower i{width:65%;margin:auto auto 0;border-radius:6px 6px 0 0;background:linear-gradient(#ff984e,#ec5919)}
.fleet .edit{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #ddd}
.fleet .edit b{flex:1;min-width:150px}
.fleet input{display:block;width:110px;background:white;color:#202733;border:1px solid #bbc4ce;padding:8px;border-radius:8px}
.fleet summary{cursor:pointer;font-weight:700;padding:8px}
.fleet .pager{display:flex;align-items:center;gap:10px;margin-top:10px}
.fleet .pager button{padding:6px 12px}
.mdl-roster details.it-panel>summary{cursor:pointer;font-weight:700;padding:10px}
`;
  style.textContent+=`
.fleet .sites,.asset-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(185px,100%),1fr));gap:9px}
.fleet .sites button{padding:11px;border-radius:9px;font-size:13px;font-weight:650;line-height:24px}
.fleet .sites b,.fleet .rank b{float:right;color:#254459;font-variant-numeric:tabular-nums}
.fleet .sites b{padding:0 7px;background:#edf1f4;border-radius:6px}
.fleet .tiles button{border-top:3px solid #ed7129}
.fleet .years{margin:14px 0}.fleet .years button:disabled{opacity:1;color:#596779;cursor:default}
.asset-fields label{font-size:13px;font-weight:600;color:#405166}
.asset-fields select{min-height:44px;font-size:16px}
 .asset-fields .asset-eid-field{grid-column:1/-1}
 .asset-fields .asset-eid-field input{font-family:ui-monospace,monospace;font-size:clamp(12px,2.7vw,15px)}
.asset-fields :is(input,select){width:100%;box-sizing:border-box;color:#202a33;border:1px solid #d1dae1;border-radius:7px;background:white;padding:10px;margin-top:5px}
.asset-fields :is(input,select):disabled{background:#edf0f3;color:#505a66;opacity:1}
.asset-edit button,.mdl-roster .service-plaque{margin-top:14px;background:#232930;color:white;border:0;padding:12px 20px;border-radius:8px;cursor:pointer}
.asset-edit button:disabled{opacity:.55}
.mdl-roster .service-plaque{display:grid;gap:5px;width:100%;text-align:left;border-left:6px solid #f67529}
.mdl-roster .service-plaque strong{font:700 26px monospace;letter-spacing:4px;color:white}
.mdl-roster .service-plaque small{color:#ffc193;letter-spacing:2px}
@media(min-width:850px){.mdl-roster .mdl-result{grid-template-columns:1fr 1.2fr 1fr 8.5rem}}.mdl-roster .mdl-device-actions{display:grid;gap:6px;min-width:0}.mdl-roster .mdl-device-actions button{width:100%;min-height:40px;padding:8px 9px;white-space:normal;text-align:center}.mdl-roster .mdl-device-actions .mdl-audit-open{font-weight:750}.mdl-roster .mdl-device-status{font-weight:650}.mdl-roster .asset-device-history{display:grid;gap:12px;min-width:0}.mdl-roster .asset-current-snapshot{background:#edf4fb;color:#192f50;border:1px solid #c8d8eb;border-radius:10px;padding:14px;min-width:0}.mdl-roster .asset-current-snapshot h4{margin:0 0 10px;color:#192f50!important}.mdl-roster .asset-current-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:9px!important;margin:0!important;background:none!important;border:0!important}.mdl-roster .asset-current-cell{min-width:0;background:white!important;border:1px solid #d7e4f3;padding:9px 11px;border-radius:8px;overflow-wrap:anywhere}.mdl-roster .asset-current-cell dt{color:#304b6d!important;font-size:12px;font-weight:650}.mdl-roster .asset-current-cell dd{color:#192f50!important;font-weight:750;margin:4px 0 0!important}.mdl-roster .asset-history-access{font-size:13px;line-height:1.5;overflow-wrap:anywhere}.mdl-roster .asset-device-history>.asset-history-list>.asset-history-expanded{padding:0}.mdl-roster .mdl-detail .asset-history-empty{color:#192f50!important;background:#f2f7fd}.mdl-roster .asset-pane:has(.asset-device-history)>h3{color:#192f50!important}.mdl-roster .asset-pane>.asset-history-open-record{margin-top:12px}.mdl-roster .asset-tabs button{white-space:nowrap;min-height:40px}@media(max-width:560px){.mdl-roster .mdl-device-actions{grid-template-columns:repeat(2,minmax(0,1fr));grid-column:1/-1}.mdl-roster .asset-current-grid{grid-template-columns:1fr!important}.mdl-roster .asset-current-snapshot{padding:10px}.mdl-roster .asset-tabs{overflow-x:auto;max-width:100%}}
.fleet .availability-card{position:relative}
.fleet .availability-card .availability-breakdown{display:block;width:100%;padding:0;border:0;background:none;box-shadow:none;transform:none;color:inherit}
.fleet .availability-breakdown::after{content:'';position:absolute;inset:0;border-radius:inherit}
.fleet .availability-breakdown:focus-visible::after{outline:2px solid currentColor;outline-offset:2px}
.fleet .availability-card .availability-stock{position:relative;z-index:1}
.mdl-roster .mdl-person-link{display:block;text-align:left;padding:0;min-height:unset;background:none;color:inherit;text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
.mdl-roster .asset-detail-summary{display:flex;align-items:flex-start;gap:14px;min-width:0}
.mdl-roster .asset-detail-summary>div{min-width:0}
.mdl-roster .asset-photo-source{display:block;flex:0 0 auto;background:#acc8ec;border-radius:8px;overflow:hidden;isolation:isolate}
.mdl-roster .asset-reference-photo{display:block;width:clamp(78px,17vw,136px);aspect-ratio:4/3;object-fit:contain;mix-blend-mode:multiply;filter:brightness(1.28)}
.mdl-roster .asset-reference-photo.photo-cutout{mix-blend-mode:normal;filter:none}
.mdl-roster .mdl-identity{display:flex;align-items:flex-start;gap:8px}
.mdl-roster .mdl-identity .asset-reference-photo{width:clamp(40px,6vw,62px)}
.mdl-roster .asset-model-lookup{display:inline-block;margin-block-start:6px}
.mdl-roster .mdl-result>span{min-width:0;overflow-wrap:anywhere}
/* Equipment quick-look: branded integrations, separately encoded evidence states. */
.mdl-roster .mdl-result:has(>.asset-quick-evidence){box-sizing:border-box;min-width:0}
.mdl-roster .mdl-result:not(.employee-device-row){grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr) minmax(95px,7rem);align-items:start}
.mdl-roster .mdl-identity{align-items:center;gap:11px}
.mdl-roster .asset-quick-photo{display:grid;place-items:center;position:relative;isolation:isolate;flex:0 0 69px;width:69px;height:63px;border:1px solid #41668b;border-radius:9px;overflow:hidden;background:radial-gradient(ellipse at center,#2d4e70,#142a43);box-shadow:inset 0 0 14px #0b172b88}
.mdl-roster .asset-quick-photo img{position:absolute;inset:5px;width:calc(100% - 10px);height:calc(100% - 10px);object-fit:contain}
.mdl-roster .asset-quick-photo img:not([src]){display:none}
.mdl-roster .asset-quick-photo:has(img[src]) .asset-quick-photo-placeholder{visibility:hidden}
.mdl-roster .asset-quick-photo-placeholder{display:block;width:32px;height:24px;border:2px solid #8baecb;border-radius:4px;box-sizing:border-box;opacity:.8;position:relative}
.mdl-roster .asset-quick-photo-placeholder.phone{width:17px;height:32px;border-radius:5px}
.mdl-roster .asset-quick-photo-placeholder.tablet{width:24px;height:34px;border-radius:4px}
.mdl-roster .asset-quick-photo-placeholder.phone::after,.mdl-roster .asset-quick-photo-placeholder.tablet::after{content:'';position:absolute;bottom:3px;left:35%;width:30%;height:2px;background:#8baecb;border-radius:2px}
.mdl-roster .asset-quick-photo-placeholder.laptop::after{content:'';position:absolute;bottom:-5px;left:-5px;right:-5px;border-bottom:3px solid #8baecb;border-radius:2px}
.mdl-roster .stock-quick-identity{display:flex;align-items:center;gap:10px;min-width:0}
.mdl-roster .stock-quick-identity>div,.mdl-roster .stock-device-row>div:has(>.asset-quick-evidence){min-width:0;flex:1}
.mdl-roster .asset-quick-evidence{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-top:6px;min-width:0;width:100%}
.mdl-roster .asset-quick-verification{grid-column:1/-1;min-width:0;color:#d5e6f3;font-size:12px}
.mdl-roster .asset-quick-verification[hidden],.mdl-roster .asset-quick-verification-item[hidden]{display:none!important}
.mdl-roster .asset-quick-verification>summary{cursor:pointer;padding:4px 6px;line-height:1.4;color:#a9d5f5;font-weight:650}
.mdl-roster .asset-quick-verification>summary:focus-visible{outline:2px solid #a9d5f5;outline-offset:2px}
.mdl-roster .asset-quick-verification-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:6px}
.mdl-roster .asset-quick-verification-item{min-width:0;overflow-wrap:anywhere;border-top:1px solid #315777;padding-top:5px}
.mdl-roster .asset-quick-verification-item strong{display:block;color:#d5e6f3;font-size:11px}
.mdl-roster .asset-quick-verification-item .asset-quick-note{display:block;color:#cfdaea!important;font-size:11px;line-height:1.35}
@container (min-width:760px){.mdl-roster .asset-quick-evidence{grid-template-columns:repeat(4,minmax(0,1fr))}}
.mdl-roster .mdl-result>.asset-quick-evidence{grid-column:1/-1;width:100%;margin-top:0}
.mdl-roster .asset-quick-chip{--brand:#87d9ef;--surface:#112b3e;--border:#245d75;--state:#d1dce9;box-sizing:border-box;min-width:0;display:flex;align-items:center;gap:6px;padding:6px 7px;border-radius:9px;color:#f4f8ff;background:linear-gradient(115deg,var(--surface),#101d32);border:1px solid var(--border);border-left:3px solid var(--brand);box-shadow:inset 0 0 15px #0b122322;overflow-wrap:anywhere}
.mdl-roster .asset-quick-chip[data-integration="cell"]{--brand:#55d6ff;--surface:#102d42;--border:#27708c}
.mdl-roster .asset-quick-chip[data-integration="mdm"]{--brand:#c2a2ff;--surface:#2a2049;--border:#6c4d9f}
.mdl-roster .asset-quick-chip[data-integration="apple"]{--brand:#d7e1ee;--surface:#29374b;--border:#60758d}
.mdl-roster .asset-quick-chip.asset-quick-tone-positive{--state:#48f58c}
.mdl-roster .asset-quick-chip.asset-quick-tone-attention{--state:#ffd88a}
.mdl-roster .asset-quick-chip.asset-quick-tone-negative{--state:#ff667a}
.mdl-roster .asset-quick-chip:is(.asset-quick-tone-positive,.asset-quick-tone-negative) b{font-weight:850;letter-spacing:.015em}
.mdl-roster .asset-quick-chip svg{width:26px;height:26px;flex:0 0 26px;margin-top:2px;color:var(--brand)}
.mdl-roster .asset-quick-chip[data-integration="cell"] svg{width:30px;height:26px;flex-basis:30px;color:var(--state)}
.mdl-roster .asset-cell-bar{fill:none;stroke:currentColor;stroke-width:1.1;opacity:.6}
.mdl-roster .asset-quick-chip[data-bars="active"] .asset-cell-bar{fill:currentColor;stroke:none;opacity:1}
.mdl-roster .asset-cell-slash{stroke:currentColor;stroke-width:2.5;paint-order:stroke;filter:drop-shadow(0 0 1px #081526)}
.mdl-roster .asset-cell-question{font-weight:800;font-size:13px;fill:currentColor;stroke:#101d32;stroke-width:2;paint-order:stroke}
.mdl-roster .asset-quick-chip div{min-width:0;line-height:1.35}
.mdl-roster .asset-quick-chip .asset-quick-label,.mdl-roster .asset-quick-chip b,.mdl-roster .asset-quick-chip .asset-quick-note{display:block;line-height:1.35}
.mdl-roster .asset-quick-chip .asset-quick-label{font-size:11px;letter-spacing:.035em;font-weight:750;color:var(--brand)}
.mdl-roster .asset-quick-chip b{font-size:13px;font-weight:750;color:var(--state);margin-top:3px}
.mdl-roster .asset-quick-chip b::before{content:'';display:inline-block;width:6px;height:6px;background:var(--state);border-radius:50%;margin:0 5px 2px 0}
.mdl-roster .asset-quick-chip .asset-quick-note{font-size:11px;color:#cfdaea!important;margin-top:3px;font-weight:450}
@media(max-width:850px){.mdl-roster .mdl-result:not(.employee-device-row){grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mdl-roster .mdl-result:not(.employee-device-row)>.mdl-identity,.mdl-roster .mdl-result:not(.employee-device-row)>.mdl-device-actions{grid-column:1/-1}.mdl-roster .mdl-result:not(.employee-device-row)>.mdl-device-actions{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* The portal's single-column inventory grid must not grow to the intrinsic
   width of a long model name, filter option or device identifier. Nested
   navigation keeps its own intentional horizontal scrolling. */
@media(max-width:850px){
  #view .mdl-roster{grid-template-columns:minmax(0,1fr)}
  #view .mdl-roster .mdl-workspace{grid-template-columns:minmax(0,1fr);min-width:0}
  #view .mdl-roster .mdl-results,#view .mdl-roster .equipment-view-switch,#view .mdl-roster .advanced-filter{min-width:0;max-width:100%}
}
@media(max-width:480px){
  #view .mdl-roster .asset-quick-chip{flex:1 1 100%;max-width:100%;min-width:0}
}
@media(max-width:560px){.mdl-roster .asset-quick-photo{width:58px;height:58px;flex-basis:58px}.mdl-roster .asset-quick-chip{flex-basis:145px;max-width:none;padding:5px;gap:5px}.mdl-roster .asset-quick-chip svg{width:23px;height:23px;flex-basis:23px}.mdl-roster .asset-quick-chip[data-integration="cell"] svg{width:26px;height:24px;flex-basis:26px}.mdl-roster .stock-device-row{align-items:flex-start;flex-wrap:wrap}.mdl-roster .stock-device-row>div{min-width:0;flex:1 1 100%}}


.mdl-roster .mdl-result small,.mdl-roster .mdl-result strong{display:block}
.mdl-roster .mdl-detail summary{cursor:pointer;margin-top:16px}
`;
  style.textContent+=deviceViewerStyles;
  style.textContent+=`
/* Shared asset header: actions wrap independently of the record title and Close. */
.mdl-roster dialog.mdl-detail .asset-header-identity{min-width:0;flex:1;}
.mdl-roster dialog.mdl-detail .asset-header-actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px;}
.mdl-roster dialog.mdl-detail .asset-header-actions:empty{display:none;}
.mdl-roster dialog.mdl-detail .asset-header-actions button{margin:0;min-height:44px;white-space:normal;text-align:center;line-height:1.3;}
.mdl-roster dialog.mdl-detail .mdl-detail-heading>button{flex:0 0 auto;align-self:flex-start;}
.mdl-roster dialog.mdl-detail .asset-header-actions button:focus-visible{outline:3px solid white;outline-offset:2px;}
/* Product documentation belongs with the reference photo, not in the action row. */
.mdl-roster.night dialog.mdl-detail .asset-pane .device-viewer{background:#fff;color:#172b43;border:1px solid #b8cbe0;border-radius:12px;padding:14px;justify-items:center;gap:10px;}
.mdl-roster.night dialog.mdl-detail .asset-pane .device-viewer .device-stage{width:100%;max-width:540px;}
.mdl-roster.night dialog.mdl-detail .asset-pane .device-viewer>a{color:#174b91;background:#e7effb;border:1px solid #b8cbe0;border-radius:8px;padding:10px 16px;min-height:44px;box-sizing:border-box;text-align:center;font-weight:700;}
.mdl-roster.night dialog.mdl-detail .asset-pane .device-viewer>small{color:#405166;text-align:center;}
.mdl-roster.night dialog.mdl-detail .asset-pane>.asset-model-lookup{color:#174b91;background:white;border:1px solid #b8cbe0;border-radius:8px;padding:10px 16px;margin:0 0 8px;}
@media(max-width:560px){.mdl-roster dialog.mdl-detail .asset-header-actions{gap:8px;margin-top:10px}.mdl-roster dialog.mdl-detail .asset-header-actions button{padding:8px 12px;}}
`;
  style.textContent+=`
.mdl-roster .asset-history-summary-simple{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:16px 0}
.mdl-roster .asset-history-metric{display:grid;align-content:start;gap:3px;padding:13px 15px;border:1px solid #9bacc94d;border-radius:12px;background:#738fa714;min-width:0}
.mdl-roster .asset-history-metric strong{font-size:25px;line-height:1.2;font-variant-numeric:tabular-nums}
.mdl-roster .asset-history-metric small{font-size:13px;font-weight:600}
.mdl-roster .asset-history-muted{color:inherit;opacity:.77;font-size:12px;line-height:1.45;overflow-wrap:anywhere}
.mdl-roster .asset-history-metric .asset-history-muted{font-weight:400;font-size:11px}
.mdl-roster .asset-history-toolbar{display:grid;grid-template-columns:minmax(0,2fr) minmax(145px,1fr) minmax(155px,1fr);gap:12px;margin:16px 0 12px;align-items:end}
.mdl-roster .asset-history-toolbar label{display:grid;gap:6px;min-width:0}
.mdl-roster .asset-history-control-label{font-size:11px;text-transform:uppercase;letter-spacing:.065em;font-weight:750;opacity:.78;line-height:1.35}
.mdl-roster .asset-history-toolbar input,.mdl-roster .asset-history-toolbar select{min-width:0;width:100%;font:inherit;padding:10px 12px;min-height:44px;border:1px solid #8ba1ba80;border-radius:8px;background:#f3f7fc;color:#273241;box-sizing:border-box}
.mdl-roster.night .asset-history-toolbar input,.mdl-roster.night .asset-history-toolbar select{color:#ecf4ff;background:#23354a;border-color:#54718b}
.mdl-roster .asset-history-list{display:grid;gap:9px;min-width:0}
.mdl-roster .asset-history-result-line{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 0}
.mdl-roster .asset-history-count{font-size:13px;font-weight:650;margin:0}
.mdl-roster .asset-history-accordion{border:1px solid #8ca5bf55;border-radius:11px;overflow:hidden;min-width:0;background:#7b9fc30b}
.mdl-roster .asset-history-accordion[open]{border-color:#7ba6d0;box-shadow:0 0 0 1px #7ba6d025}
.mdl-roster .asset-history-row{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) minmax(125px,.65fr);gap:16px;align-items:center;padding:15px;cursor:pointer;list-style:none;min-width:0}
.mdl-roster .asset-history-row::-webkit-details-marker{display:none}
.mdl-roster .asset-history-row:hover{background:#7999b71a}
.mdl-roster .asset-history-row:focus-visible{outline:2px solid #74b8f0;outline-offset:-3px}
.mdl-roster .asset-history-row>div{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
.mdl-roster .asset-history-row-count{text-align:right;justify-items:end}
.mdl-roster .asset-history-asset-name{font-size:15px;line-height:1.35}
.mdl-roster .asset-history-assignee{font-size:14px}
.mdl-roster .asset-history-activity-count{font-size:13px}
.mdl-roster .asset-history-toggle{font-size:12px;font-weight:700;color:#2165a6;text-decoration:underline;text-underline-offset:3px}
.mdl-roster.night .asset-history-toggle{color:#a5d6ff}
.mdl-roster .asset-history-accordion[open]>.asset-history-row{background:#729bc11c;border-bottom:1px solid #8ca5bf55}
.mdl-roster .asset-history-expanded{display:grid;gap:17px;padding:16px;min-width:0}
.mdl-roster .asset-pane>.asset-history-list>.asset-history-expanded{padding:0}
.mdl-roster .asset-history-section{display:grid;gap:7px;min-width:0}
.mdl-roster .asset-history-section h4{margin:0;font-size:16px;line-height:1.4}
.mdl-roster .asset-history-section>p{margin:0}
/* Equipment details use a light dialog even when the inventory shell is in night mode. */
.mdl-roster .mdl-detail .asset-pane:has(>.asset-history-list)>h3{color:#192f50!important}
.mdl-roster .mdl-detail .asset-history-section{background:#fff!important;color:#192f50!important;border-color:#c8d8eb!important;box-shadow:none}
.mdl-roster .mdl-detail .asset-history-section h4,.mdl-roster .mdl-detail .asset-history-when strong,.mdl-roster .mdl-detail .asset-history-previous-user strong,.mdl-roster .mdl-detail .asset-history-event-title{color:#192f50!important}
.mdl-roster .mdl-detail .asset-history-section .asset-history-original,.mdl-roster .mdl-detail .asset-history-section .asset-history-evidence summary,.mdl-roster .mdl-detail .asset-history-section .asset-history-source{color:#304b6d!important}
.mdl-roster .mdl-detail .asset-history-what{background:#eaf1fa!important;color:#192f50!important}
.mdl-roster .mdl-detail .asset-history-previous-user{background:#fff5e3!important;color:#192f50!important;border-color:#d8be89!important}
.mdl-roster .mdl-detail .asset-history-value{background:#eaf1fa!important;color:#192f50!important}

.mdl-roster .asset-history-previous-users{display:flex;flex-wrap:wrap;gap:8px}
.mdl-roster .asset-history-previous-user{flex:0 1 auto;min-width:0;max-width:100%;display:grid;gap:5px;padding:9px 12px;border:1px solid #bfa0616b;background:#b3894112;border-radius:9px;overflow-wrap:anywhere}
.mdl-roster .asset-history-previous-user strong{font-size:14px;white-space:pre-wrap}
.mdl-roster .asset-history-timeline{display:grid;gap:6px;min-width:0}
.mdl-roster .asset-history-note-group{padding:2px 0 7px;border-bottom:1px solid #8ca5bf3d;min-width:0}
.mdl-roster .asset-history-note-group:last-child{border-bottom:0}
.mdl-roster .asset-history-timeline-row{display:grid;grid-template-columns:minmax(115px,140px) minmax(0,1fr);gap:12px;min-width:0;padding:8px 0;align-items:stretch}
.mdl-roster .asset-history-when{display:grid;align-content:start;gap:4px;padding:9px 1px 8px 0;font-size:13px;overflow-wrap:anywhere}
.mdl-roster .asset-history-when strong{font-size:14px!important;font-variant-numeric:tabular-nums;line-height:1.35}
.mdl-roster .asset-history-what{min-width:0;display:grid;gap:7px;border-left:3px solid #c49b56;border-radius:0 9px 9px 0;background:#8ba6c216;padding:10px 13px;overflow-wrap:anywhere}
.mdl-roster .history-portal .asset-history-what{border-left-color:#5ca789}
.mdl-roster .history-legacy .asset-history-what{border-left-color:#8396aa}
.mdl-roster .asset-history-event-label{font-size:10px;font-weight:750;letter-spacing:.06em;text-transform:uppercase;opacity:.76}
.mdl-roster .asset-history-event-body{min-width:0;display:grid;gap:5px}
.mdl-roster .asset-history-event-title{font-size:14px}
.mdl-roster .asset-history-original{white-space:pre-wrap;line-height:1.6;margin:0;overflow-wrap:anywhere;font-size:14px}
.mdl-roster .asset-history-evidence{max-width:100%;min-width:0;margin:2px 0 0;border:0;background:none;color:inherit}
.mdl-roster .asset-history-note-group>.asset-history-evidence{margin-left:152px}
.mdl-roster .asset-history-evidence summary{cursor:pointer;font-size:12px;font-weight:650;color:inherit;opacity:.82;padding:3px 0;overflow-wrap:anywhere}
.mdl-roster .asset-history-evidence p{margin:6px 0;font-size:12px;line-height:1.5}
.mdl-roster .asset-history-source{opacity:.75;overflow-wrap:anywhere;white-space:pre-wrap}
.mdl-roster .asset-history-changes{display:grid;gap:6px}
.mdl-roster .asset-history-change{display:grid;gap:5px;padding:7px 0;border-top:1px solid #8ca5bf55}
.mdl-roster .asset-history-change-name{font-size:12px}
.mdl-roster .asset-history-pair{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.mdl-roster .asset-history-value{display:grid;gap:3px;padding:7px 9px;min-width:0;max-width:100%;flex:1 1 120px;background:#849aac1c;border-radius:6px;font-size:13px;overflow-wrap:anywhere}
.mdl-roster .asset-history-value small{font-size:11px;font-weight:650;opacity:.75}
.mdl-roster .asset-history-arrow{font-size:15px;opacity:.8}
.mdl-roster .asset-history-open-record,.mdl-roster .asset-history-more{justify-self:start;min-height:42px;padding:9px 15px;border-radius:8px}
.mdl-roster .asset-history-empty{padding:24px;border:1px dashed #8ca5bf77;border-radius:10px;text-align:center}
.mdl-roster .asset-history-empty p{margin:7px 0 0}
.mdl-roster .inventory-search:has(>input[hidden])::before,.mdl-roster .inventory-search:has(>input[hidden])::after{display:none!important;content:none!important}
@media(max-width:900px){.mdl-roster .directory>.asset-history-list{padding-bottom:calc(90px + env(safe-area-inset-bottom,0px))}}
@media(max-width:850px){.mdl-roster .asset-history-summary-simple{grid-template-columns:repeat(2,minmax(0,1fr))}.mdl-roster .asset-history-toolbar{grid-template-columns:repeat(2,minmax(0,1fr))}.mdl-roster .asset-history-search{grid-column:1/-1}.mdl-roster .asset-history-row{gap:10px;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.mdl-roster .asset-history-row-count{grid-column:1/-1;text-align:left;justify-items:start;display:flex!important;align-items:center;flex-wrap:wrap;gap:7px!important}.mdl-roster .asset-history-toggle{margin-left:auto}}
@media(max-width:560px){.mdl-roster .asset-history-metric{padding:10px}.mdl-roster .asset-history-metric strong{font-size:22px}.mdl-roster .asset-history-toolbar{gap:8px}.mdl-roster .asset-history-row{padding:12px;column-gap:8px}.mdl-roster .asset-history-asset-name{font-size:14px}.mdl-roster .asset-history-assignee{font-size:13px}.mdl-roster .asset-history-expanded{padding:12px}.mdl-roster .asset-history-timeline-row{grid-template-columns:1fr;gap:3px;padding:5px 0}.mdl-roster .asset-history-when{padding:3px 0;display:flex;gap:7px;flex-wrap:wrap;align-items:center}.mdl-roster .asset-history-what{padding:9px 11px}.mdl-roster .asset-history-note-group>.asset-history-evidence{margin-left:0}.mdl-roster .asset-history-open-record,.mdl-roster .asset-history-more{width:100%}.mdl-roster .asset-history-arrow{display:none}}

`;
  style.textContent+='.mdl-roster .inventory-search{background:#fff;padding:14px 18px;border-radius:12px;color:#222;border:1px solid #d9dfe4}.mdl-roster .inventory-search input:focus{outline:2px solid #e76c25;outline-offset:1px}';
  style.textContent+=`@media screen{
.mdl-roster.night{color-scheme:dark;--mdl-ink:#f4f8ff;--mdl-muted:#afc2df;--mdl-line:#41608b;--mdl-accent:#59dbff;--sky:#61dbff;--muted:#c4d6f0;--line:#41608b;--panel:linear-gradient(130deg,#234370,#19345a);padding:clamp(12px,2vw,25px);background:radial-gradient(ellipse at 12% -20%,#264992,transparent 56%),#132747;border-radius:22px;gap:15px;box-shadow:0 18px 60px #0004;container-type:inline-size;font-family:Inter,"Segoe UI",sans-serif}
.night .it-overview,.night .directory,.night .it-sources{background:transparent!important;min-width:0;padding:0;border:none;box-shadow:none}
.night .mdl-header{align-items:center;padding:5px 2px;background:none;border:0;box-shadow:none;gap:12px;overflow:visible;scroll-margin-top:0}
.night .mdl-header h1{font-size:clamp(26px,3vw,35px);letter-spacing:-.04em;margin:0}
.night .mdl-header p{display:none}
.night .mdl-actions :is(button,a),.night .mdl-actions a:first-child,.night .mdl-controls button,.night .it-sources button,.night .mdl-workspace>button{background:#254674;color:#ecf5ff;border:1px solid #385783;border-radius:10px;min-height:37px;padding:8px 13px}
.night .it-tabs{padding:5px;border-radius:15px;background:#11294bb5;gap:4px;border:1px solid #273e64}
.night .it-tabs button{flex:auto;background:none;border:0;border-radius:10px;min-height:38px;color:#c2d0ea;font-size:14px;padding:9px 11px}
.night .it-tabs button:hover{background:#1c3356;color:white}
.night .it-tabs button[aria-pressed=true]{color:white;background:linear-gradient(115deg,#325ab1,#326ae0);box-shadow:inset 0 1px #78adff80,0 3px 14px #2260ff40}
.night .inventory-search{background:none;padding:0;border:none;position:relative}
.night .inventory-search:before{content:'';position:absolute;left:18px;top:15px;border:2px solid #8fbcff;border-radius:50%;width:12px;height:12px;pointer-events:none}
.night .inventory-search:after{content:'';position:absolute;left:31px;top:30px;width:8px;height:2px;background:#8fbcff;transform:rotate(45deg);pointer-events:none}
.night .mdl-field :is(select,input),.night .fleet input,.night .it-sources input{background:#173257;border:1px solid #354f77;color:white;border-radius:11px;max-width:100%}
.night .inventory-search input{padding:10px 16px 10px 49px;min-height:49px}
.night input::placeholder{color:#98afd0;opacity:1}
.night .mdl-status:empty{display:none}
.night .mdl-status,.night .it-panel p,.night .mdl-result small,.night .mdl-detail dt,.night .asset-fields label{color:var(--muted)}
.night .fleet,.night .it-panel,.night .it-panel h2,.night .mdl-result strong,.night .mdl-detail h3{color:#f4f8ff}
.night .fleet{gap:16px;letter-spacing:0}
.night .fleet :is(button,article),.night :is(.mdl-controls,.it-panel,.mdl-workspace,.mdl-detail,.mdl-detail dl div,.mdl-empty){background:var(--panel);border:1px solid var(--line);color:#f4f8ff;box-shadow:none}
.night .fleet small{color:var(--muted);opacity:1}
.night .fleet h2{font-size:18px;letter-spacing:-.025em;margin:0 0 12px}
.night .fleet button:is(:hover,:focus-visible),.night .mdl-result:hover{border-color:#60cbff;background-color:#182f56;box-shadow:0 0 18px #3c99ff21}
.night :is(button,a,input,select):focus-visible,.night .inventory-search input:focus{outline:2px solid var(--sky);outline-offset:2px}
.night .command{display:grid;grid-template-columns:1fr 1.65fr 1.13fr;gap:14px;min-width:0}
.night .command>*{min-width:0}
.night .fleet .core{position:relative;isolation:isolate;overflow:hidden;padding:22px;background:radial-gradient(ellipse at 90% 60%,#197be4aa,transparent 52%),linear-gradient(135deg,#325ab1,#1e3863);border-color:#4668bf;display:flex;flex-direction:column;align-items:start;justify-content:center}
.core:before{content:'';position:absolute;inset:0;background:radial-gradient(#accbff40 1px,transparent 1.2px) 0 0/15px 15px;mask-image:linear-gradient(110deg,transparent,#000);z-index:-2}
.night .eyebrow{font-size:12px;letter-spacing:.13em;text-transform:uppercase;font-weight:700;color:#cdeaff}
.night .core strong{font-size:clamp(46px,5.7cqw,76px);line-height:1.16;margin:9px 0 4px}
.night .caption{font-size:13px;color:#e1eeff;text-shadow:0 1px 4px #05132f}
.night .pill,.night .fleet .chip{border:1px solid #45639b;background:#1d4070;color:#d5f5ff;border-radius:24px;padding:7px 14px;font-size:13px}
.night .pill{margin-top:24px}
.server{position:absolute;bottom:22%;right:4%;width:36%;aspect-ratio:1;z-index:-1;filter:drop-shadow(0 0 15px #47ceff80)}
.server i{position:absolute;left:12%;width:76%;aspect-ratio:1;transform:scaleY(.53) rotate(45deg);border:2px solid #82faff;border-radius:12%;background:linear-gradient(135deg,#55ebff,#3973ff 55%,#23378a);box-shadow:4px 4px #205ccc,8px 8px #112964,10px 10px #54e8ff}
.server i:last-child:after{content:'';position:absolute;inset:22%;border:3px double #c8ffff;border-radius:16%;background:#2258d7}
.night .columns{display:flex;gap:3px;background:repeating-linear-gradient(0deg,#81aafa20 0 1px,transparent 1px 36px) 0 0/100% 180px no-repeat}
.night .fleet .column,.night .fleet .maker,.night .fleet .rank{border:0;background:none;box-shadow:none}
.night .fleet .column{display:flex;flex-direction:column;flex:1;align-items:stretch;text-align:center;padding:0;font-size:12px;color:#bed0ee;line-height:1.2;border-radius:6px}
.night .plot{display:flex;flex-direction:column;align-items:center;justify-content:end;height:180px;margin-bottom:11px;gap:6px;color:white;font-size:14px}
.plot i{width:62%;max-width:38px;background:linear-gradient(var(--tone),color-mix(in srgb,var(--tone),#2039bb 64%));border-radius:7px 7px 2px 2px;box-shadow:inset 0 2px 0 #ffffff65,0 0 16px color-mix(in srgb,var(--tone) 23%,transparent);transform-origin:bottom}
.night .spectrum{display:flex;gap:3px;height:10px;border-radius:5px;overflow:hidden;margin:16px 0 12px}
.night .spectrum i{min-width:3px}
.night .fleet .maker{min-height:0;display:grid;width:100%;grid-template-columns:8px 1fr auto 48px;gap:9px;align-items:center;padding:5px 0;font-size:13px;border-radius:4px}
.night .maker small{text-align:right;font-size:12px}
.maker i{width:8px;height:8px;border-radius:2px}
.night .fleet :is(.column,.maker,.rank):hover{background:#274679}
.night .attention,.night .sites{display:grid;gap:12px}
.night .attention{grid-template-columns:repeat(3,1fr)}
.night .attention button{display:flex;align-items:center;gap:14px;padding:12px 18px;font-weight:550;font-size:14px}
.night .attention strong{font-size:25px;color:#ffc686}
.night .fleet .tech-command{gap:14px}
.night .fleet .tech-command>article,.night .fleet .tech-command>.core,.night .fleet .tech-kpis>.tech-kpi{position:relative;isolation:isolate;overflow:hidden;border:1px solid #37577b;border-radius:16px;box-shadow:inset 0 1px 0 #a3dfff14,0 9px 22px #06132644;background:radial-gradient(ellipse at 100% 0%,#21517a52,transparent 55%),linear-gradient(142deg,#172e4c,#10243b)}
.night .fleet .tech-command>article::before,.night .fleet .tech-command>.core::after,.night .fleet .tech-kpis>.tech-kpi::before{content:'';position:absolute;top:0;left:18px;right:18px;height:2px;border-radius:0 0 5px 5px;background:linear-gradient(90deg,transparent,var(--kpi-accent,#61dfff),transparent);opacity:.88;pointer-events:none}
.night .fleet .tech-command>.core{background:radial-gradient(ellipse at 90% 58%,#076ef1a3,transparent 56%),linear-gradient(138deg,#224e91,#112c50 78%);border-color:#437cb9}
.night .fleet .tech-command>.core strong{color:#f3fbff;text-shadow:0 0 28px #62c8ff44;font-variant-numeric:tabular-nums}
.night .fleet .tech-command>.core .server{filter:drop-shadow(0 0 20px #38c8ffb0);right:5%}
.night .fleet .tech-command .mix,.night .fleet .tech-command .makers{padding:20px}
.night .fleet .tech-command h2{font-size:17px;font-weight:700;color:#f1f7ff}
.night .fleet .tech-command .columns{background:repeating-linear-gradient(0deg,#97bbeb19 0 1px,transparent 1px 36px) 0 0/100% 180px no-repeat}
.night .fleet .tech-command .plot i{border-radius:6px 6px 2px 2px;box-shadow:inset 0 2px 0 #ffffff65,0 0 14px color-mix(in srgb,var(--tone) 35%,transparent)}
.night .fleet .tech-command .plot b,.night .fleet .tech-command .maker b{font-variant-numeric:tabular-nums}
.night .fleet .tech-command .maker{border-bottom:1px solid #87b4e212;border-radius:0;padding:6px 0;gap:9px}
.night .fleet .tech-command .maker:last-child{border-bottom:0}
.night .fleet .tech-command .spectrum{height:9px;box-shadow:0 0 14px #56bbff30}
.night .attention.portfolio-kpis.tech-kpis{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.night .fleet .tech-kpis>.tech-kpi{display:grid;gap:7px;align-content:start;justify-items:stretch;text-align:left;padding:19px 20px 16px;min-width:0;background:radial-gradient(ellipse at 100% 0%,color-mix(in srgb,var(--kpi-accent) 12%,transparent),transparent 65%),linear-gradient(145deg,#192f4a,#10243b)}
.night .fleet .tech-kpis>.tech-kpi:hover,.night .fleet .tech-command>.core:hover{border-color:var(--kpi-accent,#61dfff);box-shadow:0 0 20px color-mix(in srgb,var(--kpi-accent,#61dfff) 14%,transparent)}
.night .fleet .tech-kpi>.tech-kpi-label{font-size:13px;font-weight:680;line-height:1.35;color:#e3effd;min-height:18px}
.night .fleet .tech-kpi>.tech-kpi-value{font-size:clamp(20px,2.7cqw,35px);font-variant-numeric:tabular-nums;font-weight:800;letter-spacing:-.035em;line-height:1.15;color:var(--kpi-accent);overflow-wrap:anywhere;text-shadow:0 0 17px color-mix(in srgb,var(--kpi-accent) 20%,transparent)}
.night .fleet .tech-kpi>.tech-kpi-detail{font-size:12px;color:#b8cbe2;font-weight:400;margin-bottom:9px;min-height:16px}
.night .fleet .tech-kpi>.tech-coverage-label{display:flex;justify-content:space-between;align-items:center;gap:7px;font-size:11px;color:#a9c2db;font-weight:500}
.night .fleet .tech-kpi .tech-coverage-label b{color:var(--kpi-accent);font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.night .fleet .tech-kpi>.tech-coverage-track{display:block;height:5px;border-radius:5px;background:#304863;overflow:hidden}
.night .fleet .tech-coverage-track i{display:block;height:100%;border-radius:5px;background:var(--kpi-accent);box-shadow:0 0 9px var(--kpi-accent)}
@container(max-width:850px){.night .attention.portfolio-kpis.tech-kpis{grid-template-columns:1fr}.night .fleet .tech-kpi>.tech-kpi-value{font-size:29px}}
@container(max-width:680px){.night .fleet .tech-command .mix,.night .fleet .tech-command .makers{padding:14px}.night .fleet .tech-kpis>.tech-kpi{padding:15px}}

.night .attention button:nth-child(2) strong{color:#bca5ff}
.night .attention button:last-child strong{color:var(--sky)}
.night .site-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.night .site-top h2{margin:0}
.night .site-top input{width:240px;padding:11px}
.night .sites{grid-template-columns:repeat(4,minmax(0,1fr));margin-top:14px}
.night .fleet .site-card{padding:16px;border-radius:15px;background:radial-gradient(ellipse at 100% 0,#325ab175,transparent 70%),var(--panel);line-height:1.4}
.night .site-name,.night .site-count{display:flex;align-items:center;gap:10px}
.night .site-name{min-height:40px}
.night .site-name b{float:none;color:#f2f8ff;padding:0;background:none;font-size:15px}
.night .site-count{align-items:baseline;gap:7px;margin-top:6px}
.night .site-card .spectrum{height:7px;margin:9px 0}
.night .site-card small{font-size:12px}.night .site-card .spectrum{position:relative}.night .site-card:focus-visible .spectrum i,.night .site-card:hover .spectrum i{filter:brightness(1.16)}
.night .building{flex:none;width:32px;height:34px;border-radius:9px;background:#274e88;position:relative}
.building:before,.building:after{content:'';position:absolute;bottom:7px;width:11px;height:20px;left:7px;border:1.5px solid #7de7ff;background:repeating-linear-gradient(#9be7ff 0 2px,transparent 2px 5px) center/5px 70% no-repeat;border-radius:2px}
.building:after{height:13px;left:17px;background:#285193;width:8px}
.night .fleet .rank b,.night .mdl-open,.night .mdl-detail-body a,.night .it-sources a{color:var(--sky)}
.night .fleet .bar,.night .fleet .years button,.night .mdl-detail dl,.night .mdl-result,.night .asset-fields :is(input,select):disabled{background:#173358;color:#c1d3f3;border-color:var(--line)}
.night .fleet .tower i,.night .asset-edit button{background:linear-gradient(#3ccafc,#3355d5)}
.night .mdl-result:hover,.night .mdl-result:focus-visible{background:#1c3460}
.night .asset-fields :is(input,select){background:#183864;color:white}
.night .service-plaque{border-color:var(--sky);background:#264992}
.night .service-plaque small{color:var(--sky)}
@media(prefers-reduced-motion:no-preference){.night .plot i{animation:riseFleet .46s ease-out both}@keyframes riseFleet{from{transform:scaleY(.05)}}}
@container(max-width:960px){.night .command{grid-template-columns:1fr 1.5fr}.night .makers{grid-column:1/-1}.night .sites{grid-template-columns:repeat(3,minmax(0,1fr))}}
@container(max-width:680px){.night .command,.night .attention{grid-template-columns:1fr}.night .sites{grid-template-columns:repeat(2,minmax(0,1fr))}.night .fleet .core{min-height:190px}.night .mdl-header{scroll-margin-top:0}.night .server{max-width:115px;bottom:10%}.night .fleet .mix{padding:12px 7px}.night .fleet .column{font-size:10px}.night .fleet .site-card{padding:11px}.night .site-name b{font-size:13px}.night .it-tabs button{flex:1 1 30%;font-size:12px;padding:8px 5px}.night .attention button{padding:7px 14px}.night .fleet .chip{font-size:12px}}
@container(max-width:365px){.night .sites{grid-template-columns:1fr}.night .it-tabs button{flex-basis:43%}.night .columns{gap:1px}}
}`;
  style.textContent+=`
.night .inventory-freshness{margin:0 2px;font:500 12px/1.45 system-ui;color:#cee4ff}
.night .inventory-freshness:empty{display:none}
.night .mdl-header .inventory-freshness{align-self:center;max-width:320px;margin:0;text-align:right;font-size:11px;line-height:1.25}
@media(max-width:680px){.night .mdl-header .inventory-freshness{max-width:100%;text-align:left;flex:1 1 100%}}
@media screen{
  .night .asset-sticky-controls{position:sticky;top:var(--portal-bar-height,82px);z-index:14;display:grid;gap:12px;padding:9px 0 11px;background:#162d48;box-shadow:0 8px 10px -8px #07192f85;min-width:0}
  .night .asset-sticky-controls .it-tabs{flex-wrap:nowrap;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:thin;min-width:0}
  .night .asset-sticky-controls .it-tabs button{flex:1 0 auto;white-space:nowrap}
  .night .asset-sticky-controls .it-subtabs{margin-top:-5px;width:fit-content;max-width:100%}
  .night .asset-sticky-controls .it-subtabs[hidden]{display:none!important}
  .mdl-roster.night.reconciliation-view .asset-sticky-controls{position:static!important;top:auto;z-index:auto;box-shadow:none;gap:6px;padding:4px 0}
  .mdl-roster.reconciliation-view .inventory-quick-access{display:none!important}
  .mdl-roster.reconciliation-view .fleet .delta-panel{padding:12px;gap:10px}
  .mdl-roster.reconciliation-view .delta-panel>.asset-dashboard-actions{margin:0;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr))}
  .mdl-roster.reconciliation-view .delta-panel>.asset-dashboard-actions button{font-size:14px;line-height:1.35;min-height:44px;padding:10px;box-shadow:none;transform:none}
  .mdl-roster.reconciliation-view .delta-panel>.asset-dashboard-actions button[aria-pressed=true]{background:#174e82!important;color:#fff!important;border-color:#174e82!important}
  .mdl-roster.reconciliation-view .delta-panel>[hidden]{display:none!important}
  @media(max-width:640px){.mdl-roster.reconciliation-view .fleet .delta-panel{padding:8px;gap:8px}.mdl-roster.reconciliation-view .delta-panel>.asset-dashboard-actions button{font-size:13px;padding:8px}}
  .mdl-roster .asset-dashboard-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px;margin-bottom:16px}
  .mdl-roster .asset-dashboard-action{display:grid;justify-items:start;gap:7px;padding:15px;text-align:left;background:#1c365a;color:#edf5ff;border:1px solid #4e6f97;border-radius:11px;min-width:0}
  .mdl-roster .asset-dashboard-action strong{font-size:30px;color:#9fe5ff;line-height:1.15}
  .mdl-roster .asset-dashboard-action small{font-size:12px;color:#d2e0ef}
  .mdl-roster dialog.employee-quick-detail{width:min(650px,94vw);max-width:650px}
  .mdl-roster .employee-quick-body{display:grid;gap:10px;padding:16px;color:#172e49;background:#f6f9fd}
  .mdl-roster .employee-quick-body h3{margin:8px 0 2px;color:#172e49}
  .mdl-roster .employee-quick-device{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;padding:12px;border:1px solid #b9cbe0;border-radius:9px;background:#fff;color:#173d69;min-width:0}
  .mdl-roster .employee-quick-device>span:first-child{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
  .mdl-roster .employee-quick-device small{color:#48627a;font-size:12px}
  .mdl-roster .employee-quick-device>span:last-child{flex-shrink:0;font-size:12px;font-weight:700}
  .night .inventory-quick-access{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch;min-width:0}
  .night .inventory-quick-access .inventory-search{min-width:0;min-height:49px;margin:0}
  .night .inventory-quick-access .inventory-search input{width:100%;min-height:49px}
  .night .inventory-available{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:49px;min-width:0;padding:9px 16px;border:1px solid #496c91;border-radius:11px;background:#183959;color:#e6f2ff;text-align:left}
  .night .inventory-available span{font-size:14px;font-weight:700}
  .night .inventory-available strong{font-size:20px;font-variant-numeric:tabular-nums;color:#c6ddf8}
  .night .inventory-available[data-in-stock=true] strong{color:#83f3be}
  .night .inventory-available:hover:not(:disabled){background:#254b72;border-color:#75bcf4}
  .night .inventory-availability-dialog .mdl-detail-body{display:grid;gap:10px}
  .night .inventory-availability-dialog .branch-info-button{min-height:44px;padding:10px 14px;text-align:left}
  .mdl-roster dialog.stock-finder{width:min(1050px,95vw);max-width:1050px}
  .mdl-roster .stock-finder-body{display:grid;gap:17px;background:#f6f9fd;color:#18334e}

  /* The inventory dialog has exactly one vertical scroll container. Its sections must
     retain their intrinsic height instead of shrinking and clipping table rows. */
  #view .mdl-roster dialog.stock-finder[open]{display:flex;flex-direction:column;box-sizing:border-box;width:min(1050px,calc(100vw - 24px));max-width:calc(100vw - 24px);height:min(860px,calc(100dvh - 24px));max-height:calc(100dvh - 24px);max-block-size:calc(100dvh - 24px);padding:0;overflow:hidden}
  #view .mdl-roster dialog.stock-finder>.mdl-detail-heading{flex:0 0 auto;position:relative}
  #view .mdl-roster dialog.stock-finder>.stock-finder-body{display:flex;flex:1 1 0;flex-direction:column;min-height:0;height:auto;max-height:none;min-width:0;overflow-x:hidden;overflow-y:scroll;scrollbar-gutter:stable;overscroll-behavior-y:contain;scroll-padding-bottom:24px;-webkit-overflow-scrolling:touch;gap:14px;padding:18px 24px 26px;box-sizing:border-box}
  #view .mdl-roster dialog.stock-finder>.stock-finder-body>*{flex:0 0 auto;min-width:0}
  #view .mdl-roster dialog.stock-finder .stock-local:empty,#view .mdl-roster dialog.stock-finder .stock-devices:empty{display:none}
  #view .mdl-roster dialog.stock-finder .stock-transfer,#view .mdl-roster dialog.stock-finder .stock-devices{height:auto;max-height:none;overflow:visible}
  #view .mdl-roster dialog.stock-finder .stock-table-scroll{height:auto;max-height:none;overflow-x:auto;overflow-y:visible}
  #view .mdl-roster dialog.stock-finder .stock-table{min-width:570px;height:auto}
  #view .mdl-roster dialog.stock-finder .stock-finder-body:focus-visible{outline:2px solid #699be0;outline-offset:-3px}
  @media(max-width:600px){#view .mdl-roster dialog.stock-finder[open]{width:calc(100vw - 16px);max-width:calc(100vw - 16px);height:calc(100dvh - 16px);max-height:calc(100dvh - 16px);max-block-size:calc(100dvh - 16px)}#view .mdl-roster dialog.stock-finder>.stock-finder-body{padding:12px 12px 20px;gap:12px}}

  #view .mdl-roster dialog.stock-finder>.stock-finder-controls{flex:0 0 auto;padding:15px 24px;background:#fff;border-bottom:1px solid #c9d8e6;box-sizing:border-box;color:#18334e}
  #view .mdl-roster .stock-finder-filters{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) auto;align-items:end}
  #view .mdl-roster .stock-finder-filters select{min-width:0;max-width:100%}
  #view .mdl-roster .stock-finder-filters button{min-height:43px;align-self:end}
  #view .mdl-roster .stock-branch-row{border-bottom:1px solid #e0e8f0}
  #view .mdl-roster .stock-branch-row:last-child{border-bottom:0}
  #view .mdl-roster .stock-branch-main{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 16px}
  #view .mdl-roster .stock-branch-info{display:grid;gap:6px;min-width:0;overflow-wrap:anywhere}
  #view .mdl-roster .stock-branch-info>strong{font-size:15px;color:#193e60}
  #view .mdl-roster .stock-branch-info>small{font-size:12px;color:#526c82}
  #view .mdl-roster .stock-type-list{display:flex;gap:5px 10px;flex-wrap:wrap;font-size:13px;color:#3b5772}
  #view .mdl-roster .stock-type-list span{display:inline-flex}
  #view .mdl-roster .stock-branch-actions{display:flex;align-items:center;gap:14px;flex-shrink:0}
  #view .mdl-roster .stock-location-count{color:#156343;font-weight:750;font-variant-numeric:tabular-nums}
  #view .mdl-roster .stock-branch-actions>.stock-location-count{font-size:23px;min-width:24px;text-align:center}
  #view .mdl-roster .stock-inline-devices{background:#f3f7fb;border-top:1px solid #dbe5ee}
  #view .mdl-roster .stock-inline-devices[hidden]{display:none!important}
  #view .mdl-roster .stock-local .stock-local-result{border-radius:0;border-top:0;border-right:0;margin:0}
  @media(max-width:600px){#view .mdl-roster dialog.stock-finder>.stock-finder-controls{padding:10px 12px}#view .mdl-roster .stock-finder-filters{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}#view .mdl-roster .stock-finder-filters button{grid-column:1/-1;justify-self:end;min-height:32px}#view .mdl-roster .stock-finder-summary{grid-template-columns:repeat(3,minmax(0,1fr))}#view .mdl-roster .stock-kpi{padding:9px;border-right:1px solid #d5e1ec;border-bottom:0}#view .mdl-roster .stock-kpi:last-child{border-right:0}#view .mdl-roster .stock-kpi strong{font-size:22px}#view .mdl-roster .stock-branch-main{padding:12px;gap:8px}#view .mdl-roster .stock-branch-actions{gap:8px;flex-direction:column;align-items:flex-end}}
  .mdl-roster .stock-finder-filters{display:grid;grid-template-columns:1.5fr 1fr;gap:14px}
  .mdl-roster .stock-finder-filters label{display:grid;gap:6px;font-size:13px;font-weight:700;color:#2b4965}
  .mdl-roster .stock-finder-filters select{min-height:43px;width:100%;background:#fff;border:1px solid #bdcde0;border-radius:6px;color:#173653;padding:8px 10px}
  .mdl-roster .stock-finder-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:1px solid #c8d8e8;border-radius:7px;background:#fff;overflow:hidden}
  .mdl-roster .stock-kpi{display:grid;gap:5px;min-width:0;padding:13px 16px;border-right:1px solid #d5e1ec}
  .mdl-roster .stock-kpi:last-child{border-right:0}.mdl-roster .stock-kpi strong{font-size:30px;line-height:1;font-variant-numeric:tabular-nums;color:#174570}
  .mdl-roster .stock-kpi span{font-size:12px;font-weight:700;color:#395675}.mdl-roster .stock-kpi small{font-size:12px;color:#526a82;line-height:1.4}
  .mdl-roster .stock-local:empty,.mdl-roster .stock-devices:empty{display:none}
  .mdl-roster .stock-local-result{padding:12px 14px;border:1px solid #d3dce7;border-left:4px solid #8294a5;background:#fff;border-radius:5px;display:grid;gap:4px}
  .mdl-roster .stock-local-result.stock-positive{border-left-color:#258360;background:#effaf5}
  .mdl-roster .stock-local-result.stock-transfer-result{border-left-color:#bd8c35;background:#fffbf0}
  .mdl-roster .stock-local-result p,.mdl-roster .stock-local-result small{margin:0;font-size:13px;color:#435a71}
  .mdl-roster .stock-local-result strong{color:#183c57;font-size:14px}
  .mdl-roster .stock-transfer,.mdl-roster .stock-devices{min-width:0;padding:0;background:#fff;border:1px solid #d0deec;border-radius:7px;overflow:hidden}
  .mdl-roster .stock-section-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:12px 15px;border-bottom:1px solid #dae4ed}
  .mdl-roster .stock-section-head h3{font-size:15px;color:#1e4566;margin:0}
  .mdl-roster .stock-subtle{font-size:12px;color:#58728a;margin:0}
  .mdl-roster .stock-transfer>p,.mdl-roster .stock-devices>p{padding:14px}
  .mdl-roster .stock-table-scroll{overflow-x:auto}
  .mdl-roster .stock-table{width:100%;border-collapse:collapse;min-width:570px;color:#223c55}
  .mdl-roster .stock-table th{text-align:left;background:#eaf1f8;color:#3e5a75;font-size:12px;padding:9px 12px;white-space:nowrap}
  .mdl-roster .stock-table td{padding:10px 12px;border-top:1px solid #e2eaf2;font-size:13px;vertical-align:middle}
  .mdl-roster .stock-table td strong,.mdl-roster .stock-table td small{display:block}.mdl-roster .stock-table td small{color:#986918;font-size:11px;margin-top:2px}
  .mdl-roster .stock-count{font-weight:750;color:#1b5e47;font-variant-numeric:tabular-nums}
  .mdl-roster .stock-zero{color:#73889b}
  .mdl-roster .stock-finder button:not(.mdl-detail-heading button){min-height:34px;padding:6px 11px;font-size:12px;color:#174e80;border:1px solid #bed0e1;background:#fff;border-radius:5px;font-weight:650;white-space:nowrap}
  .mdl-roster .stock-finder button:not(.mdl-detail-heading button):hover{background:#e9f2fc}
  .mdl-roster .stock-device-row{display:flex;align-items:center;justify-content:space-between;padding:10px 15px;gap:12px;border-bottom:1px solid #e2eaf2}
  .mdl-roster .stock-device-row:last-child{border-bottom:0}.mdl-roster .stock-device-row strong,.mdl-roster .stock-device-row small{display:block}
  .mdl-roster .stock-device-row strong{font-size:13px;color:#244c6d}.mdl-roster .stock-device-row small{font-size:12px;color:#526c82;margin-top:2px}.mdl-roster .stock-device-row .asset-quick-chip small{font-size:11px;color:inherit}.mdl-roster.night .mdl-result .asset-quick-chip small{color:inherit}@media(max-width:560px){.mdl-roster .stock-device-row{align-items:flex-start}}
  @media(max-width:600px){.mdl-roster .stock-finder-filters{grid-template-columns:1fr}.mdl-roster .stock-finder-summary{grid-template-columns:1fr}.mdl-roster .stock-kpi{border-right:0;border-bottom:1px solid #d5e1ec;padding:11px}.mdl-roster .stock-kpi:last-child{border-bottom:0}.mdl-roster .stock-kpi strong{font-size:25px}.mdl-roster .stock-table td,.mdl-roster .stock-table th{padding:9px}}

  @media(max-width:690px){
    .night .asset-sticky-controls{gap:7px;padding:6px 0}
    .night .inventory-quick-access{gap:6px}
    .night .inventory-quick-access .inventory-search input{padding-left:36px;font-size:13px}
    .night .inventory-quick-access .inventory-search:before{left:12px}
    .night .inventory-quick-access .inventory-search:after{left:24px}
    .night .inventory-available{padding:7px 9px;gap:5px}
    .night .inventory-available span{font-size:12px}
    .night .inventory-available strong{font-size:17px}
  }
}
.night .first-inventory{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:14px}
.night .first-inventory div{padding:22px;background:#22416b;border-radius:15px;color:white}
.night .first-inventory i{display:block;height:12px;margin-top:16px;background:linear-gradient(100deg,#416499,#547db2,#416499);border-radius:9px}
.night .first-inventory i:nth-child(3){width:76%}.night .first-inventory i:last-child{width:55%}
`;
  style.textContent+=`
.night .directory .site-top input{width:min(100%,350px)}
.night .directory .site-top{margin-bottom:8px}
.night .directory .sites{align-items:stretch}
.night .directory-card{min-width:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid #456791;border-radius:16px;background:linear-gradient(145deg,#244575,#162f53);box-shadow:0 7px 16px #091d3a30}
.night .directory-card:hover{border-color:#68ceff}
.night .location-heading{padding:13px 15px;display:flex;gap:7px;align-items:center;justify-content:space-between;overflow-wrap:anywhere}
.night .directory-card .location-heading b{padding:0;color:white;float:none;background:none;font-size:15px}
.night .location-heading span{color:#b3e6ff;font-size:12px;text-align:right}
.night .directory-card .branch-map{position:relative;inset:auto;width:100%;height:126px;overflow:hidden;border:0;border-radius:0;display:block;background:#142e50;box-shadow:none;z-index:auto}
.night .directory-card .branch-map img,.night .directory-card .branch-directions-icon{width:100%;height:100%;object-fit:cover}
.night .directory-card .branch-directions-label{position:absolute;bottom:9px;right:10px;width:auto;background:#102b50ed;border:1px solid #c4dcff75;border-radius:16px;font-size:12px;padding:0 11px;height:26px;line-height:24px}
.night .directory-card .branch-photo-credit{font-size:10px;line-height:15px}
.night .directory-card .location-info{display:grid;gap:5px;padding:14px 16px;overflow-wrap:anywhere}
.night .directory-card .location-info strong{font-size:17px;line-height:1.3;letter-spacing:0}
.night .directory-card .branch-contact{display:flex;flex-direction:column;gap:4px;padding:14px 16px 16px;min-height:160px;box-sizing:border-box;flex:1 0 auto;line-height:1.35}
.night .directory-card .branch-contact strong{margin-bottom:3px;font-size:17px;font-weight:750}
.night .directory-card .branch-contact .branch-address-line{color:#e0edfa;font-size:13px}
.night .directory-card .branch-contact .branch-manager-line{font-size:14px;font-weight:600;color:#f4f8ff;margin-top:4px}
.night .directory-card .branch-contact .branch-phone-line{color:#c0d8ef;font-size:13px;font-variant-numeric:tabular-nums}
.night .fleet .directory-card .branch-photo-open{position:absolute;inset:0;width:100%;height:100%;display:block;padding:0!important;margin:0!important;border:0!important;border-radius:0!important;overflow:hidden;background:#142e50;cursor:pointer}
.night .fleet .directory-card .branch-photo-open:hover img{filter:brightness(1.08)}
.night .directory-card .branch-photo-interactive .direction-only{z-index:3;display:inline-flex;align-items:center;justify-content:center;pointer-events:auto;text-decoration:none;color:#f5fbff}
.night .directory-card .branch-photo-interactive .direction-only:hover{background:#28558c;border-color:#fff}
.night .directory-card .branch-photo-interactive .branch-photo-credit{z-index:2;pointer-events:none}
.night .fleet .directory-card button{margin:0;border:0;border-top:1px solid #456791;border-radius:0;transform:none;background:#0c224136}
.night .fleet .directory-card button.site-card,.night .fleet .directory-card .location-info+.branch-info-button{margin-top:auto}
.night .fleet .directory-card button:hover{background:#284d84}
.night .directory-card :focus-visible{outline-offset:-3px}
.night .directory-card .site-count{margin:0;flex-wrap:wrap}
.night .directory-card .site-count strong{font-size:26px}
.night .directory-card .site-count span{font-size:12px;margin-left:auto;color:#8fe7ff}
.night .fleet .directory-card .branch-info-button{color:#d3ebff;text-align:center;padding:11px;font-weight:650;min-height:44px}
.night .directory-card .site-card{min-height:108px;box-sizing:border-box}
.night .location-footer{display:flex;align-items:center;justify-content:space-between;min-height:40px;box-sizing:border-box;border-top:1px solid #456791;padding:0 14px;gap:8px}
.night .fleet .location-footer button.branch-info-button{min-height:40px;border:0;background:transparent;padding:8px 0;font-size:12px;text-align:left;color:#c2dbf3}
.night .fleet .location-footer button.branch-info-button:hover{color:#fff;text-decoration:underline;background:transparent}
.night .fleet .location-footer button.available-link{margin-left:auto;color:#83f3be}
.night .location-review-list{display:grid;gap:10px}
.night .location-review-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;border:1px solid #6480a3;border-left:4px solid #efc373;border-radius:12px;background:#1b3454;padding:16px 20px}
.night .location-review-info{display:grid;gap:5px}
.night .location-review-info small{color:#efc373;font-weight:700;text-transform:uppercase;letter-spacing:.06em;font-size:11px}
.night .location-review-info strong{font-size:17px;color:#fff}
.night .location-review-info span{font-size:13px;color:#c2dbf3}
.night .fleet .review-device-button{padding:10px 16px;border-radius:8px}
.night .directory .extra-heading{margin-top:27px}
.night .location-actions{display:flex;gap:9px;flex-wrap:wrap;margin-bottom:18px}
.night .location-actions :is(button,a),.night .location-detail .copy-field{background:#225bb6;color:white;border:0;border-radius:8px;padding:10px 14px;font-size:14px;display:inline-flex;align-items:center;min-height:40px;text-decoration:none}
.night .location-detail .copy-field{display:flex;margin-top:8px;padding:5px 10px;min-height:30px;font-size:12px;background:#deebff;color:#154c9e}
@container(max-width:760px){.night .directory .sites{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container(max-width:470px){.night .directory .sites{grid-template-columns:minmax(0,1fr)}}
`;
  style.textContent+=`
.night .life-report{display:grid;gap:14px;min-width:0;font-variant-numeric:tabular-nums}
.night .life-heading,.night .life-foot,.night .life-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between}
.night .life-heading h2{margin:0;letter-spacing:-.03em}
.night .life-heading>div>small{font-size:11px;font-weight:750;letter-spacing:.16em;color:#9ddfff}
.night .life-tools{justify-content:flex-start;gap:5px}
.night .fleet .life-tools button,.night .fleet .life-foot button{padding:7px 12px;min-height:34px;background:#17345b;border:1px solid #5475a8;border-radius:9px;color:#dfedff;font-size:13px;font-weight:600}
.night .fleet .life-tools button[aria-pressed=true]{background:#3263c1;border-color:#6eabff;color:#fff}
.night .life-report button:disabled{opacity:1;cursor:default;transform:none;box-shadow:none}
.night .life-kpis{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr))}
.night .fleet .life-kpis button{padding:14px 18px;border-top:3px solid var(--life-color);background:linear-gradient(120deg,#284f83,#1b385e);font-weight:600}
.night .life-kpis strong{color:var(--life-color);font-size:clamp(23px,3.3cqw,38px);line-height:1.25;letter-spacing:-.04em}
.night .life-kpis small{font-weight:400}
.night .life-report article{background:linear-gradient(120deg,#20426e,#182f56);padding:18px 22px}
.night .life-annual{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:14px 0 10px}
.night .fleet .life-year{display:flex;align-items:center;flex-direction:column;gap:4px;text-align:center;padding:12px 4px;background:#112d50;border:1px solid #416698;border-radius:12px}
.night .fleet .life-year:enabled:hover{border-color:#52ddff;background:#214a7c}
.night .life-year-label{color:#c6e4ff;font-weight:750;font-size:clamp(15px,2cqw,22px)}
.night .life-scale{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;width:88%;height:142px;border-bottom:1px solid #6595c7;background:repeating-linear-gradient(0deg,#b9e2ff19 0 1px,transparent 1px 35px)}
.night .life-scale i{display:block;width:52%;border-radius:7px 7px 0 0;min-height:3px}
.night .life-scale strong{font-size:27px;line-height:34px}
.night .life-year:disabled .life-scale{height:100%;min-height:55px;justify-content:center;background:none;border:0}
.night .life-year:disabled strong{color:#95abc9}
.night .life-year:disabled small{display:none}
.night .life-year small{color:white;font-weight:650}
.night .life-year .life-unpriced{color:#ffd394;font-size:12px}
.night .life-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:5px}
.night .fleet .life-legend button{display:grid;grid-template-columns:10px 1fr auto;gap:8px;align-items:center;background:transparent;border:0;padding:6px 9px;font-size:13px;border-radius:8px;min-height:34px}
.night .life-legend i{width:9px;height:9px;border-radius:3px}
.night .life-legend b{font-size:16px}
.night .fleet .life-legend button:hover{background:#2e5688}
.night .life-details{padding:9px 15px;background:#19345b;border:1px solid #416698;border-radius:12px;min-width:0}
.night .life-details summary{font-size:16px}
.night .life-details .life-tools{margin:10px 0}
.night .life-scroll{overflow:auto;max-height:440px;margin-bottom:12px}
.night .life-scroll table{border-collapse:collapse;width:100%;color:#f3f8ff}
.night .life-scroll :is(td,th){background:#19345b;color:#eef6ff;white-space:nowrap;border-bottom:1px solid #42638d;text-align:center;padding:5px;font-size:13px}
.night .life-scroll tr th:first-child{text-align:left}
.night .life-scroll thead th{position:sticky;top:0;z-index:1;background:#112847;padding:10px 5px}
.night .fleet .life-scroll button{padding:5px 10px;min-height:32px;background:#295384;border:none;border-radius:7px;color:white;font-weight:600}
.night .fleet .life-scroll button:disabled{background:none;color:#b8cce5}
.night .life-asof{text-align:right}
@container(max-width:650px){
.night .life-kpis{grid-template-columns:1fr 1fr;gap:7px}
.night .fleet .life-kpis button,.night .life-report article{padding:12px}
.night .life-annual{gap:4px}
.night .fleet .life-year{padding:9px 1px}
.night .life-year small{font-size:11px;overflow-wrap:anywhere}
.night .life-legend{grid-template-columns:1fr 1fr}
.night .fleet .life-legend button{font-size:12px;padding:4px}
.night .life-tools button{flex:auto}
}
@media print{

body:has(.life-report):not(:has(.it-overview[hidden])) :is(.app-header,#nav,footer,.module-construction,.records-hub-back,.mdl-header,.it-tabs,.inventory-search,.mdl-status,.life-tools,.life-details,.workspace-photo-label){display:none!important}
body:has(.life-report):not(:has(.it-overview[hidden])) :is(main,#view,.mdl-roster,.it-overview,.fleet,.life-report){display:block!important;width:100%!important;max-width:none!important;padding:0!important;margin:0!important;background:white!important;box-shadow:none!important;border:0!important;overflow:visible!important}
body:has(.life-report) .life-report :is(article,button,strong,small,span,b,h2){background:white!important;color:#142d53!important;box-shadow:none!important;border-color:#a8bdd8!important;opacity:1}
body:has(.life-report) .life-report :is(.life-heading,.life-kpis,.life-annual,.life-legend){display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;justify-content:space-between}
body:has(.life-report) .life-report :is(.life-kpis,.life-annual)>button{flex:1;display:grid;align-content:center;text-align:center;padding:10px}
body:has(.life-report) .life-report .life-legend button{padding:5px;font-size:11px;min-height:24px}
body:has(.life-report) .life-report .life-legend b{margin-left:6px}
body:has(.life-report) .life-report article{padding:10px;break-inside:avoid}
body:has(.life-report) .life-report strong{display:block;font-size:23px}
body:has(.life-report) .life-report .life-scale i{display:none}
}
`;
  style.textContent+='.night .locations-admin{background:#193456;border-radius:12px;padding:12px 16px;border:1px solid #486b98}.night .locations-admin summary{cursor:pointer;font-weight:650}.night .locations-admin .mdl-actions{margin-top:12px}.night .locations-admin p:empty{display:none}';
  style.textContent+=`
.night .mdl-header .lifecycle-demo{align-self:center;padding:10px 24px;min-height:42px;border-radius:24px;border:1px solid #95deff;color:white;background:#2458ac;font-weight:750;cursor:pointer}
.night .mdl-header .lifecycle-demo:hover{background:#316ac7}
.night .mdl-header .lifecycle-demo[aria-pressed=true]{background:#ffda22;color:#121b30;border-color:#ffda22}
.night .demo-flag{background:#ffda22;color:#101828;font-size:14px;font-weight:750;padding:9px 14px;border-radius:9px;letter-spacing:.04em}
.night .demo-list table{width:100%;border-collapse:collapse}
.night .demo-list :is(td,th){padding:10px;color:#142f55;background:white;border-bottom:1px solid #bed0ea;text-align:left;white-space:nowrap;font-size:13px}
.night .demo-list th{position:sticky;top:0;background:#d9eaff}
@media(max-width:720px){.night .mdl-header .lifecycle-demo{padding:8px 16px}.night .demo-flag{width:100%}}
`;
  style.textContent+=`
.night .advanced-filter summary{padding:6px 4px;cursor:pointer;color:#dbeaff;font-weight:600}
.night .asset-breakdown{padding:15px 18px;background:#19365a;border:1px solid #466589;border-radius:15px}
.night .asset-breakdown h3{font:650 15px system-ui;color:#eaf3ff;margin:0 0 12px}
.night .asset-path{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px}
.night .asset-path strong{margin-left:auto;color:#8eeaff}
.night .asset-path button,.night .asset-choices button{background:#284e7c;color:white;border:1px solid #527bae;border-radius:10px;min-height:38px;padding:8px 12px}
.night .asset-choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(175px,100%),1fr));gap:8px;max-height:240px;overflow:auto}
.night .asset-choices button{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;overflow-wrap:anywhere}
.night .asset-choices strong{color:#8ceaff;font-size:19px}
.night .asset-path button:hover,.night .asset-choices button:hover{background:#315ea1;border-color:#8beaff}
.night .asset-path button:last-of-type{background:#3260be}
`;
  style.textContent+=`
.mdl-roster .employee-result-card{display:grid;grid-template-columns:minmax(155px,1fr) minmax(0,3fr);align-items:start;min-width:0;margin:0 0 12px;border:1px solid #c2d1e1;border-radius:12px;background:#f4f8fc;overflow:hidden;color:#18334e}
.mdl-roster .employee-card-identity{display:grid;align-content:start;justify-items:start;gap:6px;padding:17px 16px;min-width:0;overflow-wrap:anywhere}
.mdl-roster .employee-card-identity .mdl-person-link{font-size:17px;font-weight:750;line-height:1.3;text-decoration:none;border:0;box-shadow:none;background:none;color:inherit}
.mdl-roster .employee-card-identity .mdl-person-link:hover{text-decoration:underline}
.mdl-roster .employee-card-identity small{font-size:12px;line-height:1.4;color:#526780}
.mdl-roster .employee-device-count{display:inline-block;font-size:12px;font-weight:750;border-radius:999px;background:#e0edf8;color:#185a86;padding:4px 9px;margin-top:4px}
.mdl-roster .employee-card-devices{min-width:0;border-left:1px solid #c2d1e1}
.mdl-roster .employee-card-devices .employee-device-row{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) minmax(105px,8rem);align-items:center;gap:12px;margin:0;padding:11px 15px;min-width:0;border:0;border-radius:0;background:transparent;box-shadow:none}
.mdl-roster .employee-card-devices .employee-device-row+.employee-device-row{border-top:1px solid #c2d1e1}
.mdl-roster .employee-device-row .mdl-device-actions{grid-template-columns:1fr;gap:4px}
.mdl-roster .employee-device-row .mdl-device-actions button{min-height:32px;padding:5px 7px;font-size:12px}
.night .mdl-roster .employee-result-card,.night .employee-result-card{background:#1d3958;border-color:#456487;color:#f5faff}
.night .employee-card-identity small{color:#c4d8f2}
.night .employee-device-count{background:#254e75;color:#9be7ff}
.night .employee-card-devices,.night .mdl-roster .employee-card-devices .employee-device-row+.employee-device-row{border-color:#456487}
.night .mdl-roster .employee-card-devices .employee-device-row:hover{background:#234563;box-shadow:none}
@media(max-width:850px){.mdl-roster .employee-result-card{grid-template-columns:1fr}.mdl-roster .employee-card-identity{padding:13px 15px}.mdl-roster .employee-card-devices{border-left:0;border-top:1px solid #c2d1e1}.night .employee-card-devices{border-color:#456487}}
@media(max-width:560px){.mdl-roster .employee-card-devices .employee-device-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;padding:11px}.mdl-roster .employee-device-row .mdl-device-actions{grid-column:1/-1;grid-template-columns:1fr 1fr}}
.night .employee-review-note{color:#ffd58a!important}
`;
  style.textContent+="\n/* Asset detail is a light workspace even inside the dark inventory dashboard.\n   Scope these overrides to record panes; dashboard and other modules retain their theme. */\n@media screen{\n.mdl-roster.night dialog.mdl-detail .asset-pane{\n  color:#172b43;font-size:16px;line-height:1.55;\n}\n.mdl-roster.night dialog.mdl-detail .asset-pane h3{\n  color:#193b62;font-size:20px;font-weight:750;line-height:1.35;margin:24px 0 11px;\n}\n.mdl-roster.night dialog.mdl-detail .asset-pane p{\n  color:#344a60;font-size:16px;line-height:1.55;\n}\n.mdl-roster.night dialog.mdl-detail .asset-pane > dl,\n.mdl-roster.night dialog.mdl-detail .device-config-pane dl{\n  grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;\n  background:none;border:0;color:#172b43;overflow:visible;\n}\n.mdl-roster.night dialog.mdl-detail .asset-pane > dl > div,\n.mdl-roster.night dialog.mdl-detail .device-config-pane dl > div{\n  color:#172b43;background:#fff;border:1px solid #b8cbe0;\n  border-radius:10px;padding:14px 16px;min-width:0;overflow-wrap:anywhere;box-shadow:none;\n}\n.mdl-roster.night dialog.mdl-detail .asset-pane dl dt{\n  color:#344a60;font-size:14px;font-weight:750;line-height:1.4;\n}\n.mdl-roster.night dialog.mdl-detail .asset-pane dl dd{\n  color:#172b43;font-size:17px;line-height:1.5;margin:5px 0 0;\n}\n.mdl-roster.night dialog.mdl-detail .asset-pane a{\n  color:#174b91;text-decoration:underline;text-underline-offset:3px;font-weight:650;\n}\n.mdl-roster.night dialog.mdl-detail .mdl-detail-heading a{\n  color:#f4f8ff;text-decoration:underline;text-underline-offset:3px;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane > div:first-child h3{\n  font-size:24px;margin:0;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane > div:first-child p{\n  margin:0 0 4px;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane > div > div:has(>small):has(>strong){\n  background:#fff;color:#172b43;border-color:#9cb8d5!important;\n  align-content:start;padding:16px!important;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane > div > div > small{\n  color:#344a60;font-size:14px;font-weight:750;line-height:1.4;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane > div > div > strong{\n  color:#174b91;font-size:19px;line-height:1.4;font-weight:750;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane > details{\n  background:#fff;border:1px solid #b8cbe0;border-radius:12px;padding:0 16px 14px;margin-top:22px;color:#172b43;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane > details:not([open]){padding-bottom:0}\n.mdl-roster.night dialog.mdl-detail .device-config-pane details > summary{\n  color:#193b62;font-size:16px;font-weight:750;line-height:1.5;padding:14px 0;margin:0;\n}\n.mdl-roster.night dialog.mdl-detail .device-config-pane details :is(table,th,td){\n  color:#172b43;background:#fff;border-color:#b8cbe0;overflow-wrap:anywhere;\n}\n@media(max-width:680px){\n  .mdl-roster.night dialog.mdl-detail .asset-pane > dl,\n  .mdl-roster.night dialog.mdl-detail .device-config-pane dl{grid-template-columns:minmax(0,1fr);gap:9px}\n  .mdl-roster.night dialog.mdl-detail .device-config-pane > div:first-child h3{font-size:21px}\n  .mdl-roster.night dialog.mdl-detail .asset-pane > dl > div,\n  .mdl-roster.night dialog.mdl-detail .device-config-pane dl > div{padding:12px 14px}\n}\n}\n";
  ui.append(style);
  const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
  style.textContent+=`
.mdl-roster .purchase-panel{grid-column:1/-1;min-width:0;background:#f3f8ff;color:#123254;padding:clamp(12px,2vw,22px);border:1px solid #c5dcf4;border-radius:16px;margin:10px 0;overflow-wrap:anywhere}
.mdl-roster .purchase-panel :is(h2,h3,h4,p,span,small){color:#214567}
.mdl-roster .purchase-panel :is(button,select,input){max-width:100%;min-height:44px;margin:4px 5px 4px 0;border-radius:10px;border:1px solid #bfd7ec;background:white;color:#194779;padding:11px;font:600 14px system-ui;text-align:left;white-space:normal;cursor:pointer}
.mdl-roster .purchase-panel button:hover{background:#e2f1ff;border-color:#2872bc}
.mdl-roster .purchase-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr));gap:8px}
.mdl-roster .purchase-cards button{display:grid;gap:6px;border-top:3px solid #1781cf}
.mdl-roster .purchase-cards strong{font-size:clamp(18px,1.6vw,24px);color:#075ca3}
.mdl-roster .purchase-bars{max-height:360px;overflow:auto}
.mdl-roster .purchase-bars button,.mdl-roster .purchase-bars progress{display:block;width:100%;accent-color:#1673bc}
.mdl-roster .purchase-panel a{color:#0559a3}
`;
  style.textContent+=`
/* Dashboard: a single equal-height grid, shared title rhythm, live manufacturer pie. */
.night .fleet .fleet-dashboard-grid{grid-template-columns:minmax(0,1fr) minmax(0,1.65fr) minmax(0,1.2fr);grid-auto-rows:minmax(296px,1fr);align-items:stretch;gap:14px}
.night .fleet .fleet-dashboard-grid>.core,.night .fleet .fleet-dashboard-grid>article,.night .fleet .fleet-dashboard-grid>.tech-kpi{min-height:296px;padding:20px;position:relative;isolation:isolate;overflow:hidden;border-radius:16px;border:1px solid #466b91;box-shadow:inset 0 1px 0 #a3dfff18,0 8px 22px #06132635}
.night .fleet .fleet-dashboard-grid .dash-title{display:block;margin:0 0 12px;color:#f4f8ff;font-size:17px;font-weight:850;letter-spacing:-.025em;line-height:1.3;text-align:left}
.night .fleet .fleet-dashboard-grid>.core{align-items:start;justify-content:flex-start}
.night .fleet .fleet-dashboard-grid>.core strong{margin:34px 0 5px;font-size:clamp(48px,5.7cqw,76px);font-weight:850;line-height:1}
.night .fleet .fleet-dashboard-grid>.core .server{bottom:25%;right:5%;width:38%}
.night .fleet .fleet-dashboard-grid>.core .pill{margin-top:auto}
.night .fleet .fleet-dashboard-grid .columns{margin-top:12px;gap:6px}
.night .fleet .fleet-dashboard-grid .column{font-weight:700;font-size:12px}
.night .fleet .fleet-dashboard-grid .plot b{font-weight:850;font-size:15px}
.night .fleet .fleet-dashboard-grid .manufacturer-body{display:grid;grid-template-columns:minmax(72px,.8fr) minmax(0,1.45fr);gap:12px;align-items:center;min-height:214px}
.night .fleet .fleet-dashboard-grid .manufacturer-pie{position:relative;display:grid;place-items:center;align-self:center;aspect-ratio:1;width:100%;max-width:148px;border-radius:50%;background:#385371;box-shadow:0 4px 18px #06182c8c,inset 0 0 0 1px #d7f1ff55}
.night .fleet .fleet-dashboard-grid .manufacturer-pie-caption{display:grid;place-content:center;width:52%;aspect-ratio:1;border-radius:50%;background:#1a3554;box-shadow:0 0 0 1px #e4f5ff22,0 3px 12px #071c32aa;text-align:center;line-height:1.12}
.night .fleet .fleet-dashboard-grid .manufacturer-pie-caption b{font-size:clamp(16px,2.2cqw,27px);font-weight:850;color:#f4f8ff}
.night .fleet .fleet-dashboard-grid .manufacturer-pie-caption small{font-size:10px}
.night .fleet .fleet-dashboard-grid .manufacturer-legend{min-width:0;max-height:224px;overflow:auto;scrollbar-width:thin}
.night .fleet .fleet-dashboard-grid .maker{grid-template-columns:8px minmax(0,1fr) auto auto;gap:5px;font-size:11px;line-height:1.25;padding:5px 0;min-height:0;align-items:center}
.night .fleet .fleet-dashboard-grid .maker span{overflow-wrap:anywhere}
.night .fleet .fleet-dashboard-grid .maker small{font-size:10px;white-space:nowrap}
.night .fleet .fleet-dashboard-grid>.tech-kpi{display:flex;flex-direction:column;align-items:stretch;text-align:left;background:radial-gradient(ellipse at 88% 25%,color-mix(in srgb,var(--kpi-accent) 17%,transparent),transparent 60%),linear-gradient(145deg,#233f61,#172f4c);gap:0}
.night .fleet .fleet-dashboard-grid>.tech-kpi::before{content:'';position:absolute;inset:0 18px auto;height:2px;background:linear-gradient(90deg,transparent,var(--kpi-accent),transparent);opacity:.75;pointer-events:none}
.night .fleet .fleet-dashboard-grid .dashboard-chart-loading{display:grid;place-items:center;min-height:190px;border:1px dashed #577595;border-radius:12px;color:#c6dcf1;font-size:14px;text-align:center}
.night .fleet .fleet-dashboard-grid button[aria-busy="true"]:disabled,.night .fleet .fleet-dashboard-grid button.tech-kpi:disabled,.night .fleet .fleet-dashboard-grid button.core:disabled{opacity:1;cursor:default;transform:none}
.night .fleet .fleet-dashboard-grid .tech-kpi[aria-busy="true"] .tech-kpi-value{font-size:clamp(24px,2.5cqw,34px);color:#c6dcf1}
.night .fleet .fleet-dashboard-grid>.tech-kpi:hover{border-color:var(--kpi-accent);box-shadow:0 0 20px color-mix(in srgb,var(--kpi-accent) 20%,transparent)}
.night .fleet .fleet-dashboard-grid .tech-kpi-label{min-height:0;font-size:17px}
.night .fleet .fleet-dashboard-grid .tech-kpi-value{font-size:clamp(28px,3.15cqw,43px);font-weight:850;line-height:1.1;margin:72px 0 8px;position:relative;z-index:1;overflow-wrap:normal;word-break:normal}
.night .fleet .fleet-dashboard-grid .tech-kpi-detail{font-size:12px;margin:0 0 18px;line-height:1.4}
.night .fleet .fleet-dashboard-grid .tech-coverage-label{font-size:12px;margin-top:auto;gap:8px}
.night .fleet .fleet-dashboard-grid .tech-coverage-track{height:7px;margin-top:8px}
/* Layered, high-contrast decorative art. No dashboard values or layout behavior are changed. */
.night .fleet .fleet-dashboard-grid .metric-art{position:absolute;top:44px;right:16px;width:150px;height:82px;display:grid;place-items:center;color:var(--kpi-accent);pointer-events:none;isolation:isolate;filter:drop-shadow(0 0 10px color-mix(in srgb,var(--kpi-accent) 24%,transparent))}
.night .fleet .fleet-dashboard-grid .metric-art::before{content:'';position:absolute;inset:6px 0 3px;border-radius:50%;background:radial-gradient(ellipse,color-mix(in srgb,var(--kpi-accent) 25%,transparent),transparent 70%);z-index:-2}
.night .fleet .fleet-dashboard-grid .metric-orbit{position:absolute;inset:12px 4px 7px;border:1px solid color-mix(in srgb,var(--kpi-accent) 70%,transparent);border-radius:50%;transform:rotate(-16deg);box-shadow:0 0 8px color-mix(in srgb,var(--kpi-accent) 30%,transparent),inset 0 0 12px color-mix(in srgb,var(--kpi-accent) 8%,transparent);z-index:-1}
.night .fleet .fleet-dashboard-grid .metric-orbit::before,.night .fleet .fleet-dashboard-grid .metric-orbit::after{content:'';position:absolute;width:5px;height:5px;border-radius:50%;background:#e9ffff;box-shadow:0 0 9px 2px var(--kpi-accent)}
.night .fleet .fleet-dashboard-grid .metric-orbit::before{top:7px;right:22px}
.night .fleet .fleet-dashboard-grid .metric-orbit::after{bottom:2px;left:30px}
.night .fleet .fleet-dashboard-grid .metric-platform{position:absolute;bottom:1px;right:12px;width:118px;height:23px;border-radius:50%;background:radial-gradient(ellipse,color-mix(in srgb,var(--kpi-accent) 36%,#162c4a),#102c4a 62%);border:1.5px solid var(--kpi-accent);box-shadow:0 4px 0 #112b48,0 6px 0 color-mix(in srgb,var(--kpi-accent) 55%,#102843),0 0 13px color-mix(in srgb,var(--kpi-accent) 28%,transparent);z-index:-1}
.night .fleet .fleet-dashboard-grid .metric-emblem{position:relative;display:grid;place-items:center;box-sizing:border-box;width:70px;height:70px;border:2px solid currentColor;border-radius:50%;background:linear-gradient(145deg,color-mix(in srgb,var(--kpi-accent) 63%,#1e3e69) 0%,#254b86 40%,#132b52 85%);box-shadow:inset 0 0 0 4px #e1f7ff20,inset 0 -9px 18px #071e3e7a,3px 5px 0 #12334f,4px 6px 0 currentColor,0 0 18px color-mix(in srgb,var(--kpi-accent) 44%,transparent);z-index:1}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-emblem{justify-self:end;margin-right:28px;transform:rotate(-13deg) scaleX(.92);border-color:#7ceaff}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-emblem::before{content:'';position:absolute;inset:5px;border:1px dashed #c1f8ff;border-radius:50%;opacity:.75}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-emblem span{font-size:41px;font-weight:950;line-height:1;color:#b5f7ff;text-shadow:1px 2px #0b4881,0 0 12px #45e8ff}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-stack{position:absolute;bottom:15px;left:13px;width:53px;height:36px;transform:rotate(-6deg);z-index:0}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-stack i{position:absolute;left:0;width:53px;height:21px;border-radius:50%;border:1.5px solid #6ee7ff;background:linear-gradient(145deg,#57deff,#2364c9 67%,#1d4387);box-shadow:0 4px 0 #1b4e87,0 5px 0 #6ee7ff}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-stack i:nth-child(1){bottom:0}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-stack i:nth-child(2){bottom:8px}
.night .fleet .fleet-dashboard-grid .metric-art-investment .metric-stack i:nth-child(3){bottom:16px}
.night .fleet .fleet-dashboard-grid .metric-art-age .metric-emblem{width:74px;height:74px;transform:rotate(-10deg) scaleX(.96);background:radial-gradient(circle at 42% 30%,#a29aff55,#1b305e 48%,#12264b 68%);border-color:#dccaff}
.night .fleet .fleet-dashboard-grid .metric-art-age .metric-emblem::before{content:'';position:absolute;inset:5px;border-radius:50%;background:repeating-conic-gradient(from 0deg,#d8cbff 0deg 2deg,transparent 2deg 30deg);mask-image:radial-gradient(circle,transparent 60%,#000 62%)}
.night .fleet .fleet-dashboard-grid .metric-art-age .metric-emblem::after{content:'';position:absolute;width:7px;height:7px;border-radius:50%;background:#e6ddff;box-shadow:0 0 8px #c5afff}
.night .fleet .fleet-dashboard-grid .metric-art-age .metric-emblem i{position:absolute;left:calc(50% - 2px);bottom:50%;width:4px;background:#e4d6ff;border-radius:3px;transform-origin:50% 100%;box-shadow:0 0 7px #b59bff}
.night .fleet .fleet-dashboard-grid .metric-art-age .clock-minute{transform:rotate(63deg);height:25px}
.night .fleet .fleet-dashboard-grid .metric-art-age .clock-hour{transform:rotate(-48deg);height:17px}
.night .fleet .fleet-dashboard-grid .metric-art-age .metric-orbit{transform:rotate(18deg);inset:7px 2px 8px}
.night .fleet .fleet-dashboard-grid .metric-art-documents .metric-emblem{border-radius:9px;width:57px;height:69px;transform:rotate(11deg);display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:6px;padding:8px;background:linear-gradient(155deg,#ce985755,#614c46 45%,#253c58 90%);border-color:#ffe2aa;box-shadow:-6px 3px 0 #a67445,-7px 4px 0 #ffe0a0,-12px 6px 0 #735a4c,-13px 7px 0 #e6b96c,inset 0 0 12px #ffbd6352,0 0 17px #ffc87955}
.night .fleet .fleet-dashboard-grid .metric-art-documents .metric-emblem::before{content:'';position:absolute;right:-1px;top:-1px;width:15px;height:15px;background:linear-gradient(225deg,#172f4c 49%,#ffdc98 50%,#a97945 65%);border-radius:0 8px 0 3px}
.night .fleet .fleet-dashboard-grid .metric-art-documents .metric-emblem i{width:28px;height:3px;background:#ffe0a0;border-radius:2px;box-shadow:0 0 5px #ffc879}
.night .fleet .fleet-dashboard-grid .metric-alert{position:absolute;right:21px;bottom:10px;width:29px;height:29px;display:grid;place-items:center;font-size:19px;font-weight:950;line-height:1;border-radius:8px;transform:rotate(-9deg);color:#172a46;background:linear-gradient(150deg,#fff0bc,#ffb95e);border:1px solid #fff2d0;box-shadow:2px 3px 0 #b57540,0 0 13px #ffc879;z-index:2}
@media(prefers-reduced-motion:no-preference){.night .fleet .fleet-dashboard-grid .metric-art:hover{filter:drop-shadow(0 0 15px var(--kpi-accent))}}
@container(max-width:960px){.night .fleet .fleet-dashboard-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.night .fleet .fleet-dashboard-grid>.makers{grid-column:auto}.night .fleet .fleet-dashboard-grid .tech-kpi-value{font-size:clamp(28px,4.4cqw,43px)}}
@container(max-width:680px){.night .fleet .fleet-dashboard-grid{grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(296px,auto)}.night .fleet .fleet-dashboard-grid>.core,.night .fleet .fleet-dashboard-grid>article,.night .fleet .fleet-dashboard-grid>.tech-kpi{padding:18px}.night .fleet .fleet-dashboard-grid .column{font-size:11px}.night .fleet .fleet-dashboard-grid .manufacturer-body{grid-template-columns:minmax(76px,.8fr) minmax(0,1.5fr)}.night .fleet .fleet-dashboard-grid .tech-kpi-value{font-size:36px}}
@container(max-width:350px){.night .fleet .fleet-dashboard-grid .manufacturer-body{gap:8px;grid-template-columns:minmax(60px,.6fr) minmax(0,1.6fr)}.night .fleet .fleet-dashboard-grid .tech-kpi-value{font-size:30px}.night .fleet .fleet-dashboard-grid .metric-art{right:8px;top:44px;width:132px;transform:scale(.86);transform-origin:right top}}

/* Full-size interactive distribution pies; the tooltip replaces the permanent legend. */
.fleet .fleet-distribution-card,.fleet .fleet-dashboard-grid>.makers{display:flex;flex-direction:column;min-width:0}
.fleet .fleet-distribution{position:relative;display:grid;place-items:center;flex:1;min-height:0;min-width:0}
.fleet .fleet-pie-svg{display:block;width:min(100%,320px);height:auto;aspect-ratio:1;overflow:visible;filter:drop-shadow(0 7px 13px #06172c55)}
.fleet .fleet-dashboard-grid .fleet-pie-svg{width:min(100%,300px);max-height:none}
.night .fleet .fleet-dashboard-grid>.makers{min-height:365px}
.fleet .fleet-pie-svg{width:min(100%,410px)}
.fleet .fleet-distribution-card,.fleet .fleet-dashboard-grid>.makers{container-type:inline-size}
.fleet .fleet-distribution.has-magnifier{min-height:min-content;grid-template-columns:minmax(0,1fr) minmax(90px,116px);gap:10px;align-items:center}
.fleet .fleet-pie-detail{display:grid;align-content:center;gap:4px;width:100%;min-width:0}
.fleet .fleet-pie-detail-label{font-size:10px;font-weight:750;color:inherit;opacity:.75;text-align:center;line-height:1.2}
.fleet .fleet-pie-detail button.fleet-pie-detail-item{display:grid;grid-template-columns:19px minmax(0,1fr) auto;align-items:center;gap:4px;width:100%;min-width:0;min-height:35px;padding:5px 5px;border:1px solid color-mix(in srgb,var(--slice-color) 48%,transparent);border-radius:7px;background:color-mix(in srgb,var(--slice-color) 12%,#142b45);color:#f4f8ff;box-shadow:none;text-align:left;font-size:10px;line-height:1.15;overflow-wrap:anywhere}
.fleet .fleet-pie-detail button.fleet-pie-detail-item:is(:hover,:focus-visible){border-color:var(--slice-color);background:color-mix(in srgb,var(--slice-color) 25%,#142b45);transform:none}
.fleet .fleet-pie-detail-item .fleet-pie-mini-icon{width:19px;height:19px;color:var(--slice-color)}
.fleet .fleet-pie-detail-item b{font-size:15px;line-height:1;color:var(--slice-color);font-variant-numeric:tabular-nums}
.fleet .fleet-pie-icon{color:#0a2037;pointer-events:none}
@container(max-width:365px){.fleet .fleet-distribution.has-magnifier{grid-template-columns:minmax(0,1fr);gap:6px}.fleet .fleet-pie-detail{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}.fleet .fleet-pie-detail-label{grid-column:1/-1}.fleet .fleet-pie-detail button.fleet-pie-detail-item{min-height:42px;font-size:11px}.fleet .fleet-dashboard-grid .fleet-pie-svg{width:min(100%,300px)}}

.fleet .fleet-pie-slice{cursor:pointer;stroke:#183451;stroke-width:.65;stroke-linejoin:round;outline:none}
.fleet .fleet-pie-slice:is(:hover,:focus-visible,.is-pie-active){filter:brightness(1.12);stroke:#eefaff;stroke-width:1.4}
.fleet .fleet-pie-percent{fill:#091c33;font:850 19px system-ui;text-anchor:middle;dominant-baseline:central;pointer-events:none;user-select:none}
.fleet .fleet-pie-percent.is-small{font-size:12px}
.fleet .fleet-pie-tooltip{position:absolute;z-index:2;bottom:0;left:50%;transform:translateX(-50%);max-width:100%;box-sizing:border-box;padding:7px 12px;border:1px solid #6ec5f1;border-radius:9px;background:#0b2037;color:#f3f9ff;box-shadow:0 6px 15px #07162690;font:700 13px/1.3 system-ui;text-align:center;white-space:normal;pointer-events:none}
.fleet .fleet-pie-tooltip[hidden]{display:none!important}
.fleet .fleet-pie-tooltip small{color:#b8d8ed;font-size:11px;white-space:nowrap;opacity:1}
.fleet .fleet-distribution.has-magnifier{grid-template-columns:minmax(0,1fr) minmax(126px,155px)}
.fleet .fleet-pie-detail button.fleet-pie-detail-item{font-size:11px;min-height:35px}
@container(max-width:450px){.fleet .fleet-distribution.has-magnifier{grid-template-columns:minmax(0,1fr)}.fleet .fleet-pie-detail{grid-template-columns:repeat(2,minmax(0,1fr))}}

/* Compact dashboard: a fixed visual rhythm on wide desktop, no pie legend-driven row inflation. */
.night .fleet .fleet-dashboard-grid{grid-template-columns:minmax(0,.95fr) minmax(0,1.20fr) minmax(0,1.35fr);grid-auto-rows:218px;gap:12px}
.night .fleet .fleet-dashboard-grid>.core,.night .fleet .fleet-dashboard-grid>article,.night .fleet .fleet-dashboard-grid>.tech-kpi{box-sizing:border-box;min-height:0;height:218px;padding:14px 16px}
.night .fleet .fleet-dashboard-grid .dash-title{font-size:15px;margin:0 0 8px;line-height:1.25}
.night .fleet .fleet-dashboard-grid>.core strong{margin:14px 0 5px;font-size:clamp(42px,4.5cqw,66px)}
.night .fleet .fleet-dashboard-grid>.core .server{bottom:17%;right:4%;width:30%;max-width:104px}
.night .fleet .fleet-dashboard-grid>.core .pill{margin-top:auto;padding:5px 11px;font-size:11px}
.night .fleet .fleet-dashboard-grid .columns{margin-top:6px;gap:5px;background-size:100% 130px}
.night .fleet .fleet-dashboard-grid .plot{height:126px;gap:4px;margin-bottom:8px}
.night .fleet .fleet-dashboard-grid .column{font-size:11px}
.night .fleet .fleet-dashboard-grid .plot b{font-size:13px}
.night .fleet .fleet-dashboard-grid>.makers{min-height:0}
.night .fleet .fleet-dashboard-grid .fleet-distribution.has-magnifier{grid-template-columns:minmax(0,.92fr) minmax(0,1.5fr);gap:9px;min-height:0;align-items:center}
.night .fleet .fleet-dashboard-grid .fleet-pie-svg{width:min(100%,164px);height:auto;max-height:164px}
.night .fleet .fleet-dashboard-grid .fleet-pie-detail{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;align-content:center}
.night .fleet .fleet-dashboard-grid .fleet-pie-detail-label{display:none}
.night .fleet .fleet-dashboard-grid .fleet-pie-detail button.fleet-pie-detail-item{grid-template-columns:14px minmax(0,1fr) auto;min-height:28px;height:28px;padding:2px 4px;gap:4px;font-size:11px;line-height:1.1}
.night .fleet .fleet-dashboard-grid .fleet-pie-detail-item .fleet-pie-mini-icon{width:13px;height:13px}
.night .fleet .fleet-dashboard-grid .fleet-pie-detail-item b{font-size:12px;line-height:1}
.night .fleet .fleet-dashboard-grid .dashboard-chart-loading{min-height:0;flex:1;height:132px}
.night .fleet .fleet-dashboard-grid .tech-kpi-value{font-size:clamp(25px,2.7cqw,36px);margin:30px 0 6px}
.night .fleet .fleet-dashboard-grid .tech-kpi-detail{font-size:11px;margin:0 0 8px;max-width:100%}
.night .fleet .fleet-dashboard-grid .tech-coverage-label{font-size:11px;gap:5px}
.night .fleet .fleet-dashboard-grid .tech-coverage-track{height:5px;margin-top:5px}
.night .fleet .fleet-dashboard-grid .metric-art{top:30px;right:6px;transform:scale(.58);transform-origin:top right;opacity:.94}
@container(max-width:960px){
  .night .fleet .fleet-dashboard-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:230px}
  .night .fleet .fleet-dashboard-grid>.core,.night .fleet .fleet-dashboard-grid>article,.night .fleet .fleet-dashboard-grid>.tech-kpi{height:230px}
}
@container(max-width:680px){
  .night .fleet .fleet-dashboard-grid{grid-template-columns:minmax(0,1fr);grid-auto-rows:222px}
  .night .fleet .fleet-dashboard-grid>.core,.night .fleet .fleet-dashboard-grid>article,.night .fleet .fleet-dashboard-grid>.tech-kpi{height:222px}
}
@container(max-width:350px){
  .night .fleet .fleet-dashboard-grid .fleet-distribution.has-magnifier{grid-template-columns:minmax(0,1fr) minmax(112px,.9fr)}
  .night .fleet .fleet-dashboard-grid .fleet-pie-detail{grid-template-columns:minmax(0,1fr);gap:2px}
  .night .fleet .fleet-dashboard-grid .fleet-pie-detail button.fleet-pie-detail-item{min-height:18px;height:18px;padding:0 3px;font-size:10px}
}
#view .mdl-roster .equipment-view-switch{display:flex;flex-wrap:wrap;box-sizing:border-box;align-items:center;gap:6px;width:max-content;max-width:100%;padding:4px;border:1px solid #476084;border-radius:7px;background:#142a46}
#view .mdl-roster .equipment-view-switch[hidden]{display:none!important}
#view .mdl-roster .equipment-view-switch button{flex:1 1 auto;min-height:35px;min-width:0;padding:7px 15px;background:transparent;color:#d6e3f5;border:1px solid transparent;border-radius:4px;font-weight:650;font-size:13px;white-space:nowrap;box-shadow:none}
#view .mdl-roster .equipment-view-switch button[aria-pressed=true]{color:#fff;background:#31588d;border-color:#6d91bd}
#view .mdl-roster .equipment-view-switch button:hover{background:#28496f}
#view .mdl-roster .advanced-filter:not([hidden]){margin:0}
#view .mdl-roster .advanced-filter .mdl-controls{grid-template-columns:repeat(auto-fit,minmax(min(155px,100%),1fr));gap:10px;align-items:end}
#view .mdl-roster .advanced-filter .mdl-controls select{min-width:0;width:100%}
#view .mdl-roster .advanced-filter .mdl-controls button{align-self:end}
.mdl-roster .inventory-quick-access.equipment-scoped-search{grid-template-columns:minmax(0,1fr)}
.fleet .equipment-drill{display:grid;gap:18px}
.fleet .equipment-drill h2,.fleet .equipment-drill h3,.fleet .equipment-drill h4{margin:0;color:inherit}
.fleet .equipment-drill h2{font-size:clamp(24px,3vw,34px)}
.fleet .equipment-path,.fleet .equipment-brand-choices{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.fleet .equipment-path button,.fleet .equipment-brand-choices button{padding:8px 12px;min-height:38px;border-radius:9px;font-weight:650;box-shadow:none}
.fleet .equipment-path span{font-weight:700}
.fleet .equipment-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.fleet .equipment-metric{display:grid;gap:4px;padding:14px;border:1px solid #466589;border-radius:12px;background:#142e49;color:#e8f4ff}
.fleet .equipment-metric strong{font-size:30px}
.fleet .equipment-metric.active strong,.fleet .equipment-warranty-stat.active b{color:#53dfa7}
.fleet .equipment-metric.expired strong,.fleet .equipment-warranty-stat.expired b{color:#ffae9a}
.fleet .equipment-metric.unknown strong,.fleet .equipment-warranty-stat.unknown b{color:#c2cfe0}
.fleet .equipment-model-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(235px,100%),1fr));gap:14px}
.fleet button.equipment-model-card{display:flex;flex-direction:column;gap:0;padding:0;overflow:hidden;border-radius:14px;border:1px solid #486b8d;background:#1c3957;color:#f2f7ff;min-width:0;box-shadow:0 6px 18px #08172733}
.fleet .equipment-model-image{height:auto;aspect-ratio:1.55;min-height:134px;max-height:205px;width:100%;box-sizing:border-box;display:grid;place-items:center;background:#315b83;padding:5px;overflow:hidden;isolation:isolate}
.fleet .equipment-model-image img{display:block;width:100%;height:100%;min-width:0;min-height:0;object-fit:contain;object-position:center;mix-blend-mode:multiply;filter:brightness(1.35)}
.fleet .equipment-model-image img.photo-cutout{mix-blend-mode:normal;filter:none}
.fleet .equipment-model-image [hidden]{display:none!important}
.fleet .equipment-photo-note{font-size:11px;color:#d5e5f2}
.fleet .equipment-photo-fallback{color:#d6e8f9;font-size:13px;text-align:center;font-weight:650;padding:12px}
.fleet .equipment-model-info{display:flex;flex:1;flex-direction:column;gap:8px;padding:14px;width:100%;box-sizing:border-box;min-width:0}
.fleet .equipment-model-info h4{font-size:16px;line-height:1.25;overflow-wrap:anywhere}
.fleet .equipment-model-total{display:flex;align-items:baseline;gap:6px}
.fleet .equipment-model-total strong{color:#90e8ff;font-size:27px}
.fleet .equipment-model-warranty{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;border-top:1px solid #496584;padding-top:9px;margin-top:auto}
.fleet .equipment-warranty-stat{display:grid;gap:4px}
.fleet .equipment-warranty-stat b{font-size:19px}
.fleet .equipment-warranty-stat small{font-size:10px;line-height:1.15;opacity:1}
.fleet .equipment-view-link{font-size:12px;font-weight:700;color:#9beaff;margin-top:6px}
@media(max-width:600px){.fleet .equipment-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.fleet .equipment-model-grid{grid-template-columns:repeat(auto-fill,minmax(min(175px,100%),1fr))}.fleet .equipment-drill{padding:12px}.fleet .equipment-model-image{height:115px;min-height:0;aspect-ratio:auto}}



.night .fleet .directory-card button.site-card{padding:10px 13px;min-height:0}
.night .directory-card .site-count{gap:5px}
.night .directory-card .site-count strong{font-size:24px}
.fleet .location-assignment-summary{display:flex;flex-wrap:wrap;gap:3px 10px;align-items:baseline;margin:5px 0 8px;font-size:12px;font-weight:720;color:inherit}
.night .fleet .location-assignment-summary{color:#b9e7ff}
.fleet .location-device-breakdown{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(105px,100%),1fr));gap:3px 9px}
.fleet .location-device-type{display:flex;align-items:baseline;gap:5px;min-width:0;font-size:12px;line-height:1.3;overflow-wrap:anywhere}
.fleet .sites .location-device-type b{float:none;padding:0;background:none;font-weight:850;font-variant-numeric:tabular-nums;min-width:1.2em;text-align:right}
.night .fleet .sites .location-device-type b{color:#f5faff}
.fleet .location-other-devices{margin-top:6px;font-size:11px!important;line-height:1.3}
.night .fleet .location-other-devices{color:#ffcf92;opacity:1}
/* Share row tracks so headers, photos, contact fields and equipment dividers align. */
.night .fleet .location-sites{column-gap:12px;row-gap:0}
.night .fleet .location-sites .directory-card{scroll-margin-top:calc(var(--portal-bar-height,70px) + 18px);margin-bottom:12px;outline:none}
.night .fleet .location-sites .directory-card.is-location-selected{border-color:#7ee5ff;box-shadow:0 0 0 2px #7ee5ff,0 8px 24px #08162c88}
.night .fleet .location-sites .location-heading{padding:8px 12px;min-height:33px;box-sizing:border-box}
.night .fleet .location-sites .branch-map{height:110px}
.night .fleet .location-sites .branch-contact{min-height:0;gap:2px;padding:9px 12px 10px;line-height:1.25;flex:0 0 auto}
.night .fleet .location-sites .branch-contact strong{font-size:15px;margin:0;line-height:1.25}
.night .fleet .location-sites .branch-contact .branch-manager-line{margin:0;font-size:13px}
.night .fleet .location-sites .branch-contact :is(.branch-address-line,.branch-phone-line){font-size:12px}
.night .fleet .location-sites .directory-card button.site-card{margin:0;align-self:stretch;align-content:start;padding:8px 12px}
.night .fleet .location-sites .location-footer{min-height:34px;padding:0 12px}
.night .fleet .location-sites .location-footer button.branch-info-button{min-height:34px;padding:5px 0}
@supports(grid-template-rows:subgrid){
 .night .fleet .location-sites .directory-card{display:grid;grid-row:span 9;grid-template-rows:subgrid;row-gap:0}
 .night .fleet .location-sites .branch-contact{display:grid;grid-row:span 5;grid-template-rows:subgrid;row-gap:2px;align-items:start}
}
.branch-map-tooltip{position:absolute;z-index:5;pointer-events:none;transform:translate(-50%,-100%);padding:7px 11px;border-radius:7px;background:#10294b;color:#fff;border:1px solid #d0eeff;box-shadow:0 3px 9px #00172e80;white-space:nowrap;font-size:13px;font-weight:700;max-width:calc(100% - 12px)}
.branch-map-tooltip.below{transform:translate(-50%,0)}
.branch-map-tooltip[hidden]{display:none!important}
.branch-map-pin[aria-pressed=true]{background:#097da4!important;box-shadow:0 0 0 3px #7ce5ff!important}


`;
  const base=2027;
  let lifeStart=base,lifeMode='Warranty expirations',lifeGroup='category',lifeExpanded=false;
  const today=new Date().toLocaleDateString('sv-SE');
  function estimate(r){
    const fields=(...keys)=>r.sources.map(s=>get(s,...keys)).find(Boolean)||'';
    const year=v=>Number(String(v).match(/\b(?:19|20)\d{2}\b/)?.[0])||0;
    const due=year(r.dueYear)||year(fields('replacement year','replacement date','planned replacement year','end of life year','end of life date','eol date','eol year'));
    const raw=(r.price||fields('replacement cost','replacement price')).replace(/[$,\s]/g,'');
    const cost=Number.isFinite(Number(raw))&&Number(raw)>0?Number(raw):0;
    return {due,cost};
  }
  // Read the same private directory as Records & Resources. Never delay inventory for it.
  let branches=[],directoryState=loadBranches?'loading':'off',locationQuery='',requestNumber=0;
  // Regional headings describe geography, not facility type. Keep directory fields intact.
  function geographicRegion(branch){
    const code=branch.code, data=branch.values||{};
    const byCode={'ATL FSC':'East','CLT FSC':'East','CORP':'Gulf','HOU RDC':'Southwest','JSH RDC':'Gulf','NOLA RDC':'Gulf','NN RDC':'East','VA RDC':'East','TOE':'Gulf'};
    if(byCode[code])return byCode[code];
    const region=String(data.Region||'').trim();
    if(region==='Texas')return 'Southwest';
    if(['East','Gulf','Central','Midwest','Southwest','West'].includes(region))return region;
    const state=String(data.State||'').trim().toUpperCase();
    const byState={TX:'Southwest',TEXAS:'Southwest',LA:'Gulf',LOUISIANA:'Gulf',MS:'Gulf',MISSISSIPPI:'Gulf',FL:'Gulf',FLORIDA:'Gulf',VA:'East',VIRGINIA:'East',PA:'East',PENNSYLVANIA:'East',NC:'East','NORTH CAROLINA':'East',SC:'East','SOUTH CAROLINA':'East',GA:'East',GEORGIA:'East',AL:'Central',ALABAMA:'Central',TN:'Central',TENNESSEE:'Central',AR:'Central',ARKANSAS:'Central',OH:'Midwest',OHIO:'Midwest',IN:'Midwest',INDIANA:'Midwest',KS:'Midwest',KANSAS:'Midwest',NE:'Midwest',NEBRASKA:'Midwest',MO:'Midwest',MISSOURI:'Midwest'};
    return byState[state]||'Region not set';
  }
  async function syncBranches(){
    if(!loadBranches)return;
    const id=++requestNumber;
    directoryState='loading';
    try{
      const result=await loadBranches(signal);
      if(signal.aborted||id!==requestNumber)return;
      branches=result.map(branch=>{const code=canonicalLocationCode(branch.code);const normalized={...branch,code,values:{...branch.values,Code:code}};return {...normalized,region:geographicRegion(normalized)}});directoryState='ready';
    }catch{
      if(signal.aborted||id!==requestNumber)return;
      directoryState='failed';
    }
    if(directoryState==='ready'&&cachedSummary&&coreComplete&&!loading&&!preview){
      cachedSummary={...cachedSummary,activeLocations:branches.filter(b=>fold(b.values?.Status)!=='closed').length};writeDashboardSummary(cachedSummary);
    }
    if(mode==='overview'&&['Dashboard','Locations'].includes(section)&&!search.value.trim()){
      const active=ui.querySelector('.site-top input:focus');
      const pos=active?.selectionStart;
      draw();
      if(active){const input=ui.querySelector('.site-top input');input?.focus({preventScroll:true});input?.setSelectionRange(pos,pos)}
    }
  }
  function assignmentLocations(){
    if(assetOperator&&!admin)return new Map([...new Set(records.map(r=>r.location).filter(valid))].sort((a,b)=>a.localeCompare(b)).map(code=>[code,code]));
    if(directoryState!=='ready')return new Map();
    const options=new Map();
    for(const {code,branchName,values} of branches){
      if(!valid(code)||fold(values.Status)==='closed')continue;
      options.set(code,branchName&&branchName!==code?code+' · '+branchName:code);
    }
    return options;
  }
  // Canonical reporting codes; source spreadsheet values and asset history remain intact.
  const canonicalCodes=new Map(Object.entries({'DA (DFW)':'DFW','VA (DFW)':'DFW','HSV':'HV','INDY':'IN'}).map(([label,code])=>[compact(label),code]));
  function canonicalLocationCode(label){return canonicalCodes.get(compact(label))||label;}
  const aliases=new Map(Object.entries({
    'ATL':'ATL FSC','BHAM':'BH',
    'PH / LANSDALE':'PH','NOLA':'NO','NPNS RDC':'NN RDC',
    'NOLA RDC / THE YARD':'NOLA RDC','VARDC INV':'VA RDC',
    'CORP - ACCTG':'CORP','CORP- MARKETING':'CORP',
    'TOE - JSH':'TOE','TOE - CORP':'TOE'
  }).map(([label,code])=>[compact(label),code]));
  let locationMatchBranches=null;const locationMatchCache=new Map();
  function directoryMatch(label){
    if(!label||label==='Unclassified')return {};
    if(locationMatchBranches!==branches){locationMatchBranches=branches;locationMatchCache.clear();}
    if(locationMatchCache.has(label))return locationMatchCache.get(label);
    const match=code=>branches.filter(b=>compact(canonicalLocationCode(b.code))===compact(canonicalLocationCode(code)));
    const normalized=compact(label);
    let results=match(label);
    if(!results.length&&aliases.has(normalized))results=match(aliases.get(normalized));
    if(!results.length)results=branches.filter(b=>[b.branchName,b.values?.Branch,...(b.matchCodes||[])].some(v=>valid(v)&&compact(v)===normalized));
    const result=results.length===1?{branch:results[0],possible:fold(results[0].values?.Status)==='closed'}:{};
    locationMatchCache.set(label,result);return result;
  }
  function locationGroups(assets){
    const groups=new Map();
    for(const asset of assets){
      const raw=asset.location||'Unclassified';
      const {branch,possible}=directoryMatch(raw);
      const confirmed=!!branch&&!possible;
      const key=confirmed?branch.code:raw;
      const id=(confirmed?'branch:':'raw:')+key;
      if(!groups.has(id))groups.set(id,{key,items:[],branch,possible,confirmed,labels:new Set()});
      const group=groups.get(id);
      group.items.push(asset);group.labels.add(raw);
    }
    return [...groups.values()].sort((a,b)=>b.items.length-a.items.length||a.key.localeCompare(b.key));
  }
  // Format mailing addresses for presentation without modifying their source records.
  function branchMailingAddress(data){
    const stateNames={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
    let street=String(data.Address||'').trim();
    const trailingZip=street.match(/(?:,\s*|\s+)(\d{5}(?:-\d{4})?)\s*$/);
    const zip=String(data['ZIP Code']||data.Zip||data['Postal Code']||trailingZip?.[1]||'').trim();
    if(trailingZip)street=street.slice(0,trailingZip.index).replace(/[,\s]+$/,'');
    const suffixes={dr:'Drive',rd:'Road',ave:'Avenue',blvd:'Boulevard',ct:'Court',pkwy:'Parkway',hwy:'Highway',st:'Street',ln:'Lane'};
    street=street.replace(/\b(Dr|Rd|Ave|Blvd|Ct|Pkwy|Hwy|St|Ln)\.?(?=\s*(?:[NSEW]\s*)?(?:,|$))/gi,(match,key)=>suffixes[key.toLowerCase()]);
    street=street.replace(/\bHwy\.?(?=\s+\d)/gi,'Highway').replace(/\bSte\.?\s+(?=\w)/gi,'Suite ');
    const city=String(data.City||'').trim(),stateCode=String(data.State||'').trim(),state=stateNames[stateCode.toUpperCase()]||stateCode;
    const locality=[city,[state,zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return {street,locality};
  }
  function branchDetails(branch,group,items,possible,inspect){
    const modal=node('dialog','','operation-dialog mdl-detail location-detail');
    const head=node('div','','mdl-detail-heading'),title=node('h2',branch.branchName||branch.code);
    const close=node('button','Close');close.onclick=()=>modal.close();
    modal.setAttribute('aria-label',title.textContent);
    head.append(title,close);
    const content=node('div','','mdl-detail-body');
    const tools=node('div','','location-actions');
    if(possible)content.append(node('p','Possible directory match for '+group+'. Confirm the location before using these contact details.'));
    if(items.length){
      const inspectButton=node('button','View '+items.length+(items.length===1?' device · ':' devices · ')+group);
      inspectButton.onclick=()=>{modal.close();inspect()};tools.append(inspectButton);
    }
    const map=branch.directions();
    if(map){
      const link=node('a','Map & directions');link.href=map.href;link.target='_blank';link.rel='noopener noreferrer';tools.append(link);
    }
    if(manageLocations&&branch.id){
      const edit=node('button','Edit branch');
      edit.onclick=()=>{modal.close();runLocationAction('edit',branch.id)};
      tools.append(edit);
    }
    content.append(tools);
    const dl=node('dl');
    for(const [label,value] of [['Display name',branch.branchName],['Geographic region',branch.region]])if(value){const field=node('div');field.append(node('dt',label),node('dd',value));dl.append(field);}
    for(const [key,value] of Object.entries(branch.values)){
      if(!value||key==='Photo URL')continue;
      const field=node('div'),dd=node('dd',value);
      if(['Phone','Email','Address','Distribution group','Regional contacts'].includes(key)){
        const copy=node('button','Copy','copy-field');copy.setAttribute('aria-label','Copy '+key);
        copy.onclick=async()=>{try{await navigator.clipboard.writeText(value);copy.textContent='Copied'}catch{copy.textContent='Select text to copy'}};
        dd.append(copy);
      }
      field.append(node('dt',key==='Inventory time'?'Inventory scheduling time':key==='Branch'?'Branch (directory field)':key==='Region'?'Region (directory field)':key),dd);dl.append(field);
    }
    content.append(dl);modal.append(head,content);ui.append(modal);
    modal.onclose=()=>modal.remove();modal.showModal();
  }
  function renderIntegrationHealth(root){
    const box=node('article','','it-panel intune-health-panel');root.prepend(box);
    box.append(node('h2','Device integration health'));
    const content=node('div','Checking private Intune evidence…');content.setAttribute('role','status');box.append(content);
    if(!ready||loading||preview||demo){content.textContent='Refresh inventory to check integration evidence.';return;}
    const generation=loadGeneration;
    const render=(result,workspace,apple)=>{
      if(!box.isConnected||signal.aborted||generation!==loadGeneration||!admin||preview)return;
      content.replaceChildren();
      const health=intuneEvidenceHealth(result),line=node('p',health.label+' · '+health.note,'intune-sync-health');line.dataset.tone=health.tone;content.append(line);
      const otherStatus=(name,r)=>node('p',name+' · '+(!r?'Snapshot unavailable':(r.stale?'Refresh overdue':'Snapshot current')+' · '+Object.keys(r.data.devices).length+' unique serials · '+new Date(r.time).toLocaleString('en-US',{timeZone:'America/New_York',dateStyle:'medium',timeStyle:'short'})+' ET'));
      content.append(otherStatus('Workspace ONE',workspace),otherStatus('Apple Business Manager',apple));
      const actions=node('div','','mdl-actions');
      const sync=node('a','Intune sync runs ↗');sync.href='https://github.com/triton-stone-group/triton-automation/actions/workflows/intune-sync.yml';sync.target='_blank';sync.rel='noopener noreferrer';actions.append(sync);
      const live=node('button','Check live Intune as admin');live.type='button';live.onclick=()=>{live.disabled=true;void readIntuneEvidence(true).then(value=>{if(generation!==loadGeneration||signal.aborted)return;syncQuickSnapshotGeneration();quickSnapshotResults.intune=value;render(value,workspace,apple);});};actions.append(live);content.append(actions);
      const active=records.filter(inActiveInventory),local=intunePortalIndex();
      const current=!!result&&!result.errorCode&&Number.isFinite(result.time)&&!result.stale&&Date.now()-result.time<=36*3600000&&[workspace,apple].every(r=>r&&Number.isFinite(r.time)&&!r.stale&&Date.now()-r.time<=36*3600000);
      content.append(node('h3','Combined asset reconciliation'));
      if(!current){content.append(node('p','Awaiting current evidence from all three integrations. Combined coverage cannot be verified yet.'));}
      else {
        const audit=reconcileFleet(records,{isActive:inActiveInventory,lookups:r=>{
          const unique=(local.serials.get(workspaceSerial(r.serial))||[]).length===1;
          return [intuneQuickLook(r,result,local),snapshotQuickLook('mdm',r,workspace,unique,true),snapshotQuickLook('apple',r,apple,unique,appleAsset(r))];
        }});
        content.append(node('p',audit.active+' active assets reconciled once each · '+audit.retired+' retired / disposed excluded. Matches establish identity, not necessarily enrollment. Carrier evidence is not included.'));
        const combined=node('div','','intune-review-grid');
        for(const [key,label,note] of [['matched','External identity confirmed','At least one unambiguous registry or management match'],['review','Unconfirmed · needs review','No verified match; identifier or enrollment evidence requires review'],['unmatched','No external match','No exact match in the three accessible inventories; confirm applicability']]){
          const items=audit.groups[key],b=node('button','','intune-review-tile');b.type='button';b.disabled=!items.length;b.append(node('strong',String(items.length)),node('span',label),node('small',note));b.onclick=()=>go(4,true,{title:label,items:new Set(items.map(rowId))});combined.append(b);
        }
        const review=audit.sourceReview,b=node('button','','intune-review-tile');b.type='button';b.disabled=!review.length;b.append(node('strong',String(review.length)),node('span','All source review flags'),node('small','Includes assets already matched in another source; not an additional asset count'));b.onclick=()=>go(4,true,{title:'All source review flags',items:new Set(review.map(rowId))});combined.append(b);
        content.append(combined);
      }
      const groups=intuneReviewGroups(active,result,local,r=>snapshotQuickLook('mdm',r,workspace,(local.serials.get(workspaceSerial(r.serial))||[]).length===1,true).filter==='positive');
      if(!groups){content.append(node('p','A current successful Intune read is required before comparing enrollment.'));return;}
      content.append(node('h3','Active equipment enrollment review'),node('p',active.length+' active assets · '+result.count+' devices in accessible Intune inventory. No exact match does not prove a device should be enrolled.'));
      const grid=node('div','','intune-review-grid');
      for(const [key,label,note] of [
        ['enrolled','Enrolled','Exact device match'],
        ['explicitNegative','Not managed / revoked','Explicit Intune evidence'],
        ['identifierReview','Needs identifier / enrollment review','Missing, ambiguous, mismatched or pending'],
        ['otherMdm','Workspace ONE enrolled','No Intune match; alternative management recorded'],
        ['computerReview','Computer enrollment review','No Intune match; confirm intended management'],
        ['otherNoMatch','Other no-match equipment','Confirm applicability or intended management']
      ]){
        const items=groups[key],b=node('button','','intune-review-tile');b.type='button';b.disabled=!items.length;b.append(node('strong',String(items.length)),node('span',label),node('small',note));b.onclick=()=>go(4,true,{title:label,items:new Set(items.map(rowId))});grid.append(b);
      }
      content.append(grid,node('p','Review only. No enrollment, assignment or asset records are changed.'));
    };
    void Promise.all([quickRead('intune'),quickRead('mdm'),quickRead('abm')]).then(args=>render(...args));
  }
  async function automation(root){
    const box=node('article','','it-panel');
    root.append(box);
    if(admin)renderIntegrationHealth(root);
    const title=node('h2','Dell inventory'),notice=node('p','Reading private settings…');
    notice.setAttribute('role','status');
    box.append(title,notice);
    if(loading||preview||!driveRoot||!primaryAt){notice.textContent='Refresh inventory to load the current Dell list.';return}
    const path=sharedPath('Dell Sync')+'/';
    const tags=[...new Set(records.filter(r=>inActiveInventory(r)&&dellTag(r)).map(r=>r.serial.toUpperCase()))].sort();
    const when=t=>t?new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',dateStyle:'medium',timeStyle:'short'})+' ET':'Awaiting first run';
    const runs='https://github.com/triton-stone-group/triton-automation/actions/';
    try{
      const token=await getToken(false);
      async function read(file){
        const r=await graph(path+file,token);
        if(r.status===404)return {};
        if(!r.ok)throw Error();
        const meta=await r.json(),url=new URL(meta['@microsoft.graph.downloadUrl']);
        if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com'))throw Error();
        const reply=await fetch(url,{signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
        if(!reply.ok)throw Error();
        return {data:await reply.json(),etag:meta.eTag};
      }
      const file='automation-dell.json';
      const [config,result]=await Promise.all([read(file),read('automation-status.json')]);
      const cfg=config.data||{},s=result.data||{};
      const expiry=s.expiry||'2027-04-15';
      notice.textContent=cfg.enabled?'Enabled · Every 14 days':'Recurring updates paused';
      const counts=node('div');
      counts.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px;margin:16px 0';
      for(const [label,value] of [['Unique Dell tags',tags.length],['Saved for sync',cfg.tags?.length||0],['Matched in portal',tags.filter(k=>dellData?.records.has(k)).length],['Missing or invalid',records.filter(r=>inActiveInventory(r)&&r.manufacturer==='Dell'&&!dellTag(r)).length]]){
        const tile=node('div'),num=node('strong',String(value));tile.style.cssText='background:#edf6ff;color:#12375b;padding:16px;border-radius:12px';num.style.cssText='display:block;font-size:26px';tile.append(num,node('span',label));counts.append(tile)
      }
      box.append(counts,node('p','Last successful fleet update · '+when(s.success)),node('p','Dell key expires '+expiry+' · '+Math.ceil((Date.parse(expiry)-Date.now())/86400000)+' days remaining'));
      if(s.success){
        box.append(node('p','Last verified publication · '+s.count+' of '+s.total+' tags matched'));
        if(s.count!==s.total)box.append(node('strong','Review unmatched devices under Equipment → Dell configuration coverage → Awaiting import.'));
        if(cfg.enabled){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hourCycle:'h23'}).formatToParts(new Date()).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));const wallNow=Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second),anchor=Date.UTC(2026,11,16,5),period=14*86400000,next=anchor+(Math.floor((wallNow-anchor)/period)+1)*period;box.append(node('p','Next scheduled sync · '+new Date(next).toLocaleString('en-US',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' ET'));}
        if(Date.parse(s.success)>Number(dellData?.time||0))box.append(node('strong','Select Refresh inventory to load the latest Dell records.'));
      }
      if(!admin){
        box.append(node('p','Read-only automation status. Only the portal owner can modify schedules or run private GitHub workflows.'));
        const reload=node('button','Refresh status');reload.onclick=()=>dashboard();box.append(reload,node('h3','Run history'));
        for(const row of s.history||[])box.append(node('p',when(row.at)+' · '+row.message));
        if(!s.history?.length)box.append(node('p','No fleet runs recorded.'));
        return;
      }
      if(cfg.tags&&JSON.stringify(tags)!==JSON.stringify(cfg.tags))box.append(node('strong','Inventory changed. Save settings to refresh the service tag list.'));
      const check=node('input');check.type='checkbox';check.checked=!!cfg.enabled;
      const label=node('label');label.append(check,' Enable recurring updates');
      const actions=node('div','','mdl-actions'),save=node('button','Save settings'),reload=node('button','Refresh status');
      actions.style.cssText='display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:18px 0';
      const link=node('a','Sync Now');link.href=runs+'workflows/dell.yml';link.target='_blank';link.rel='noopener';link.style.cssText='display:inline-flex;align-items:center;padding:10px 16px;border-radius:8px;background:#174c86;color:white;font-weight:600;text-decoration:none';
      actions.append(label,save,link,reload);
      box.append(actions,node('p','Automatic sync runs every 14 days. Sync Now opens the private GitHub workflow; select Run workflow (sync is preselected) to start it. If inventory tags have changed, save settings first. Pausing stops scheduled updates only.'));
      box.append(node('h3','Run history'));
      for(const row of s.history||[]){
        const entry=node('a',when(row.at)+' · '+row.message);entry.href=runs+'runs/'+encodeURIComponent(row.run);entry.target='_blank';entry.rel='noopener';entry.style.display='block';box.append(entry);
      }
      if(!s.history?.length)box.append(node('p','No fleet runs recorded.'));
      reload.onclick=()=>dashboard();
      
      if(!s.success&&!cfg.enabled){
        check.disabled=true;
        box.append(node('p','Complete a successful fleet update to unlock recurring updates.'));
      }
      if(!tags.length||tags.length>1000){
        save.disabled=true;
        box.append(node('p','Sync requires 1 to 1,000 distinct Dell tags.'));
      }
      async function persist(){
        if(!tags.length||tags.length>1000||demo||loading||preview||!admin||signal.aborted)return;
        save.disabled=true;
        try{
          const bearer=await getWorkbookWriteToken();
          const data={enabled:check.checked,days:14,tags,request:cfg.request||null};
          const response=await fetch(path+file+':/content'+(config.etag?'':'?@microsoft.graph.conflictBehavior=fail'),{signal,method:'PUT',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json',...(config.etag?{'If-Match':config.etag}:{})},body:JSON.stringify(data)});
          if(!response.ok)throw Error('Save failed ('+response.status+'). Refresh status before retrying.');
          if(section==='Automation Center')dashboard();
        }catch(e){notice.textContent='Could not save settings. Refresh status and check SharePoint access.'}
      }
      save.onclick=()=>persist();
    }catch{notice.textContent='Could not read Dell Sync. Refresh inventory and check SharePoint access.'}
  }
  const unassigned=asset=>isUnassignedStock(asset.person);
  const available=asset=>inActiveInventory(asset)&&availableInventory(asset,currentLifecycleStatus(asset));
  function openAvailability(title,items,initialLocation=''){
    if(demo)return;
    const dialog=node('dialog','','operation-dialog mdl-detail inventory-availability-dialog stock-finder');
    const heading=node('div','','mdl-detail-heading');
    const close=node('button','Close');close.onclick=()=>dialog.close();
    heading.append(node('h2','Available inventory'),close);
    const body=node('div','','mdl-detail-body stock-finder-body');body.tabIndex=0;body.setAttribute('role','region');body.setAttribute('aria-label','Scrollable available inventory results');
    const add=(p,t,v='',c='')=>{const el=node(t,v,c);p.append(el);return el;};
    const byId=new Map();
    const groupRecord=(asset)=>{
      const raw=asset.location||'Unclassified',match=directoryMatch(raw),confirmed=!!match.branch&&!match.possible;
      const code=confirmed?match.branch.code:raw;
      return {id:(confirmed?'branch:':'raw:')+code,code,name:confirmed?(match.branch.branchName||code):raw==='Unclassified'?'Location not recorded':raw,confirmed,possible:!!match.possible};
    };
    const ensure=info=>{if(!byId.has(info.id))byId.set(info.id,{...info,items:[]});return byId.get(info.id)};
    for(const branch of branches.filter(b=>valid(b.code)&&fold(b.values?.Status)!=='closed'))ensure({id:'branch:'+branch.code,code:branch.code,name:branch.branchName||branch.code,confirmed:true,possible:false});
    for(const asset of records)ensure(groupRecord(asset));
    for(const asset of items)ensure(groupRecord(asset)).items.push(asset);
    const groups=[...byId.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code));
    const categoryOf=r=>r.category||'Requires Review';
    const label=g=>g.name===g.code?g.name:g.name+' ('+g.code+')';
    const categories=[...new Set(['Laptops','Desktops','Phones','Tablets','MiFi',...items.map(categoryOf)])];
    const controls=node('div','','stock-finder-controls');
    const form=add(controls,'div','','stock-finder-filters');
    const destField=add(form,'label','Location / destination'),destination=add(destField,'select');destination.setAttribute('aria-label','Destination branch');
    destination.add(new Option('All locations — choose a destination',''));
    for(const g of groups.filter(g=>g.code!=='Unclassified'&&!g.possible))destination.add(new Option(label(g)+(g.confirmed?'':' · recorded'),g.id));
    const catField=add(form,'label','Equipment needed'),category=add(catField,'select');category.setAttribute('aria-label','Equipment needed');
    category.add(new Option('All equipment types',''));
    for(const c of categories)category.add(new Option(c,c));
    const clear=add(form,'button','Clear filters');clear.type='button';
    const initial=groups.find(g=>g.code===initialLocation||g.name===initialLocation||g.id===initialLocation);
    if(initial&&[...destination.options].some(o=>o.value===initial.id))destination.value=initial.id;
    const summary=add(body,'div','','stock-finder-summary');summary.setAttribute('role','status');
    const local=add(body,'section','','stock-devices stock-local');
    const transfer=add(body,'section','','stock-transfer');
    const permittedDetails=canReadEquipment;
    const matchItems=g=>g?.items.filter(r=>!category.value||categoryOf(r)===category.value)||[];
    const modelOf=r=>r.model||r.device||r.type||categoryOf(r);
    const tally=(stock,key)=>{const counts=new Map();for(const r of stock){const name=key(r);counts.set(name,(counts.get(name)||0)+1);}return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));};
    const countText=(n,singular,plural=singular+'s')=>n+' '+(n===1?singular:plural);
    function assetRows(parent,stock){
      if(!permittedDetails)return;
      const cards=add(parent,'div','','equipment-quick-list equipment-dialog-list');
      for(const asset of stock)cards.append(renderUniversalEquipmentCard(asset,{beforeOpen:()=>dialog.close()}));
    }
    function render(){
      const selected=byId.get(destination.value),selectedStock=matchItems(selected);
      const all=groups.flatMap(g=>matchItems(g));
      const others=groups.filter(g=>g!==selected&&matchItems(g).length>0).sort((a,b)=>Number(b.confirmed)-Number(a.confirmed)||matchItems(b).length-matchItems(a).length||a.name.localeCompare(b.name));
      const elsewhere=others.reduce((n,g)=>n+matchItems(g).length,0);
      const confirmedElsewhere=others.filter(g=>g.confirmed).reduce((n,g)=>n+matchItems(g).length,0);
      summary.replaceChildren();
      const metric=(title,value,sub)=>{const box=add(summary,'div','','stock-kpi');add(box,'span',title);add(box,'strong',String(value));if(sub)add(box,'small',sub);};
      if(selected){
        metric('At selected location',selectedStock.length,label(selected));
        metric('At other locations',elsewhere,countText(others.length,'location'));
      }else{
        metric('Available equipment',all.length,category.value||'All types');
        metric('Locations with stock',others.length,'Select a destination to find local stock');
      }
      if(selected)metric('Company-wide',all.length,category.value||'All equipment');else metric('Equipment types',new Set(all.map(categoryOf)).size,'Matching available stock');
      local.replaceChildren();
      if(selected){
        const head=add(local,'div','','stock-section-head');add(head,'h3','At '+label(selected));add(head,'span',countText(selectedStock.length,'device')+' available','stock-location-count');
        const state=add(local,'div','','stock-local-result '+(selectedStock.length?'stock-positive':all.length?'stock-transfer-result':'stock-none'));
        add(state,'strong',selectedStock.length?'Available at this location':all.length?'No matching equipment at this location':'No matching equipment recorded company-wide');
        if(!selectedStock.length)add(state,'p',all.length?(confirmedElsewhere?'Review the other locations below before purchasing.':'Stock is recorded elsewhere; verify its physical location before transferring.'):'Confirm inventory is current before purchasing.');
        if(!selected.confirmed)add(state,'small','Recorded location code — confirm the physical location.');
        if(selectedStock.length){
          if(permittedDetails)assetRows(local,selectedStock);
          else add(local,'p','Individual device details require Equipment access.','stock-subtle');
        }
      }
      transfer.replaceChildren();
      const tableHead=add(transfer,'div','','stock-section-head');add(tableHead,'h3',selected?'Other locations with stock':'Stock by location');add(tableHead,'span',countText(others.length,'location'),'stock-subtle');
      if(!others.length)add(transfer,'p',selected?'No matching stock at other locations.':'No available stock matches the filters.','stock-subtle');
      for(const group of others){
        const stock=matchItems(group),article=add(transfer,'article','','stock-branch-row');
        const top=add(article,'div','','stock-branch-main'),info=add(top,'div','','stock-branch-info');
        add(info,'strong',label(group));if(!group.confirmed)add(info,'small',group.possible?'Location requires confirmation':'Recorded location · verify');
        const list=add(info,'div','','stock-type-list');
        for(const [name,count] of tally(stock,categoryOf)){const pill=add(list,'span',count+' '+name,'stock-type-pill');pill.dataset.type=name.toLowerCase();}
        if(category.value&&permittedDetails){const models=tally(stock,modelOf).map(([name,count])=>count+' × '+name);add(info,'small',models.join(' · '),'stock-model-summary');}
        const side=add(top,'div','','stock-branch-actions');add(side,'strong',String(stock.length),'stock-location-count');
        if(permittedDetails){const details=add(side,'button','View devices');details.type='button';details.setAttribute('aria-expanded','false');details.setAttribute('aria-label','View '+stock.length+' devices at '+label(group));const expanded=add(article,'div','','stock-inline-devices');expanded.hidden=true;
          details.onclick=()=>{const open=expanded.hidden;expanded.hidden=!open;details.setAttribute('aria-expanded',String(open));details.textContent=open?'Hide devices':'View devices';if(open&&!expanded.childElementCount)assetRows(expanded,stock);};
        }
      }
      clear.disabled=!destination.value&&!category.value;
    }
    const update=()=>{render();body.scrollTop=0;};
    destination.onchange=update;category.onchange=update;clear.onclick=()=>{destination.value='';category.value='';update();};
    if(loading)add(body,'small','Inventory is refreshing; reopen this view after the refresh for the latest counts.','stock-subtle');
    render();
    dialog.append(heading,controls,body);dialog.setAttribute('aria-label','Available inventory');
    ui.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  }
  const inventoryQualityState=makeInventoryReviewState();
  let qualityStep='all';
  const wirelessReviewState=makeWirelessState();
  // Shared checkpoint is a review draft only; use the existing Device Inventory folder
  // and delegated permissions, never modify asset data or grant additional access.
  const qualityReviewStore=wirelessReviewFile=>({
    read:async()=>{
      if(!canReviewDelta||impersonatorReadOnly)throw Error('Shared review access is unavailable in this view.');
      const token=await getToken(false),path=sharedPath(wirelessReviewFile);
      const response=await graph(path,token);
      if(response.status===404)return null;
      if(!response.ok)throw Error('Shared review unavailable ('+response.status+').');
      const metadata=await response.json(),url=metadata['@microsoft.graph.downloadUrl'];
      if(!metadata.eTag||!url||new URL(url).protocol!=='https:'||metadata.size>10*1024*1024)throw Error('Shared review metadata is invalid.');
      const downloaded=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
      if(!downloaded.ok)throw Error('Shared review download failed.');
      const data=await downloaded.json(),verify=await graph(path,token);
      if(!verify.ok||(await verify.json()).eTag!==metadata.eTag)throw Error('The shared review changed while opening. Try again.');
      return {data,etag:metadata.eTag};
    },
    ...(!impersonatorReadOnly&&(admin||(assetOperator&&permissions.includes('asset:assets')))?{write:async(data,etag)=>{
      const token=await getWorkbookWriteToken(),path=sharedPath(wirelessReviewFile);
      const body=JSON.stringify(data);
      if(new Blob([body]).size>10*1024*1024)throw Error('Review is too large. Download your checkpoint instead.');
      const response=await fetch(path+':/content'+(etag?'':'?@microsoft.graph.conflictBehavior=fail'),{method:'PUT',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',[etag?'If-Match':'If-None-Match']:etag||'*'},body});
      if([409,412].includes(response.status))throw Error('A shared review already exists or changed. Download your checkpoint, then reopen the shared review before deciding which version to retain.');
      if(!response.ok)throw Error('SharePoint save failed ('+response.status+'). Download your checkpoint instead.');
      const result=await response.json();if(!result.eTag)throw Error('SharePoint returned no version. Reopen the shared review to confirm the save.');
      const verified=await graph(path,token);
      if(!verified.ok||(await verified.json()).eTag!==result.eTag)throw Error('The central save could not be verified. Reopen the shared review before continuing.');
      return result.eTag;
    }}:{})
  });
  const wirelessReviewStore=qualityReviewStore('wireless-delta-review-current.json');
  const inventoryReviewStore=qualityReviewStore('inventory-quality-review-current.json');
  const reportIndexStore=qualityReviewStore('wireless-report-current.json');
  const reportStore={
    read:async(kinds=['stewardship','billing'])=>{
      const pointer=await reportIndexStore.read();if(!pointer)return null;
      const manifest=validateReportManifest(pointer.data),token=await getToken(false),files={};
      for(const kind of kinds){
        const ref=manifest[kind];if(!ref)continue;
        const path=sharedPath(ref.name),response=await graph(path,token);
        if(!response.ok)throw Error('Archived '+kind+' report unavailable ('+response.status+').');
        const metadata=await response.json(),url=metadata['@microsoft.graph.downloadUrl'];
        if(!metadata.eTag||!metadata.file||!url||new URL(url).protocol!=='https:'||metadata.size>25*1024*1024)throw Error('Invalid archived report metadata.');
        const downloaded=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
        if(!downloaded.ok)throw Error('Archived report could not be downloaded.');
        const blob=await downloaded.blob();if(blob.size>25*1024*1024)throw Error('Archived report exceeds size limit.');
        const verify=await graph(path,token);if(!verify.ok||(await verify.json()).eTag!==metadata.eTag)throw Error('Archived report changed during download; reload.');
        files[kind]=new File([blob],ref.originalName||ref.name,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      }
      const check=await reportIndexStore.read();if(!check||check.etag!==pointer.etag)throw Error('The current report pair changed. Reload saved reports.');
      return {manifest,files};
    },
    ...(reportIndexStore.write?{write:async(kind,file)=>{
      if(!['stewardship','billing'].includes(kind)||!file||!(/\.xlsx$/i.test(file.name))||file.size>25*1024*1024)throw Error('Invalid report upload.');
      const existing=await reportIndexStore.read();
      const manifest=existing?validateReportManifest(existing.data):{schema:'triton-wireless-report-pair-v1'};
      const date=new Date().toISOString().slice(0,10),safe=file.name.replace(/[^a-zA-Z0-9 _().&-]/g,'_').replace(/\.xlsx$/i,'').replace(/\.{2,}/g,'_').slice(0,90);
      const name='Wireless-'+kind+'-'+date+'-'+crypto.randomUUID()+'-'+safe+'.xlsx';
      const token=await getWorkbookWriteToken(),path=sharedPath(name);
      const response=await fetch(path+':/content?@microsoft.graph.conflictBehavior=fail',{method:'PUT',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','If-None-Match':'*'},body:file});
      if(!response.ok)throw Error('Report archive failed ('+response.status+'). The current report pair was not changed.');
      const item=await response.json();if(!item.id)throw Error('Report archive could not be verified.');
      const next={...manifest,[kind]:{name,originalName:file.name,savedAt:new Date().toISOString()}};
      try{await reportIndexStore.write(validateReportManifest(next),existing?.etag||null);}catch(e){throw Error('Workbook archived, but the current report index could not be updated. Reload and try again. '+e.message);}
    }}:{})
  };
  let usage90Read=null,usage90Generation=-1;
  const usage90Store=qualityReviewStore('att-90-day-usage-current.json');
  const employeeRecipientStore=qualityReviewStore('employee-recipient-verifications.json');
  const utilizationStore=qualityReviewStore('asset-utilization-reviews-assets-v2.json');
  function read90DayUsage(){
    if(!usage90Read||usage90Generation!==loadGeneration){
      usage90Generation=loadGeneration;usage90Read=usage90Store.read().then(saved=>saved?.data||null).catch(e=>{usage90Read=null;throw e;});
    }
    return usage90Read;
  }
  let employeeSummaryBillingRead=null,employeeSummaryBillingGeneration=-1;
  function readEmployeeSummaryBilling(){
    if(!employeeSummaryBillingRead||employeeSummaryBillingGeneration!==loadGeneration){
      employeeSummaryBillingGeneration=loadGeneration;
      employeeSummaryBillingRead=(async()=>{
        const saved=await reportStore.read(['billing']);
        return saved?.files.billing?readBilling(await readWirelessSheets(saved.files.billing,signal)):null;
      })().catch(error=>{employeeSummaryBillingRead=null;throw error;});
    }
    return employeeSummaryBillingRead;
  }
  async function readWirelessSheets(file,abortSignal){
    try{const {parseOffThread}=await import('../workbook-worker.mjs?v=1');return await parseOffThread('training',file,abortSignal);}
    catch{abortSignal.throwIfAborted();const lib=await import(parserUrl);const book=lib.read(await file.arrayBuffer(),{type:'array',raw:true,cellHTML:false});abortSignal.throwIfAborted();return book.SheetNames.map(name=>[name,lib.utils.sheet_to_json(book.Sheets[name],{header:1,raw:true,blankrows:true})]);}
  }
  function renderDelta(root){
    const add=(p,t,v='',c='')=>{const el=node(t,v,c);p.append(el);return el};
    const text=v=>String(v??'').trim(),canon=v=>text(v).toLowerCase().replace(/[^a-z0-9]/g,'');
    const container=add(root,'section','','delta-panel reconciliation-center');container.setAttribute('aria-label','Data Reconciliation Center');
    const hero=add(container,'div','','rc-hero'),icon=add(hero,'span','','rc-target');icon.setAttribute('aria-hidden','true');
    const copy=add(hero,'div');add(copy,'h2','Data Reconciliation Center');add(copy,'p','Research discrepancies and save review decisions. Asset and carrier records stay unchanged.');
    if(!coreComplete||loading||preview){add(container,'p','Waiting for the complete current inventory…','delta-loading');return;}
    const cases=buildInventoryCases(records,{isActive:inActiveInventory,rowId,normalize,valid});
    const active=records.filter(inActiveInventory),assets=active.map(r=>({id:rowId(r),tag:r.tag,phone:r.phone,serial:r.serial,imei:r.imei,title:(valid(r.tag)?'Asset '+r.tag:'Equipment')+' · '+(r.model||r.title||'Unidentified'),subtitle:[r.person,r.location].filter(Boolean).join(' · ')}));
    const total=add(container,'div','','rc-summary');total.setAttribute('role','status');
    const steps=add(container,'div','','rc-tabs'),all=add(steps,'button','All findings'),first=add(steps,'button','Inventory source review'),second=add(steps,'button','AT&T stewardship'),third=add(steps,'button','API reconciliation');
    for(const b of [all,first,second,third])b.type='button';
    const overview=add(container,'div','','rc-queue'),inv=add(container,'div'),wire=add(container,'div');
    const apiStore=qualityReviewStore('api-reconciliation-review-current.json');
    let apiCases=[],apiDecisions=new Map(),apiETag=null,apiState='loading',apiError='',apiBusy=false,sourceFilter='all',history=false,query='',page=0,legacy=null,reviewMessage='',reviewBusy=false,apiLookup=null,carrierEvidence=null,usage90Evidence=null,usage90Assess=null;
    const byAsset=new Map(active.map(r=>[rowId(r),r])),drafts=new Map();
    const addCopy=(box,value,label)=>{if(!value||!navigator.clipboard?.writeText)return;const b=add(box,'button','Copy','rc-copy');b.type='button';b.setAttribute('aria-label','Copy '+label);b.onclick=()=>navigator.clipboard.writeText(String(value)).then(()=>{b.textContent='Copied';}).catch(()=>{b.textContent='Copy unavailable';});};
    let currentStep=['all','inventory','wireless','api'].includes(qualityStep)?qualityStep:'all';
    const sourceName={inventory:'Inventory',wireless:'AT&T stewardship',api:'API'};
    const controls=add(overview,'div','','rc-controls'),searchBox=add(controls,'input');searchBox.type='search';searchBox.placeholder='Search asset, employee, location or finding';searchBox.setAttribute('aria-label','Search reconciliation findings');
    const toggle=add(controls,'button','Show completed work items');toggle.type='button';
    const message=add(overview,'p','','rc-message');message.setAttribute('role','status');message.hidden=true;
    const list=add(overview,'div','','rc-list'),navRow=add(overview,'div','','rc-controls');
    const tools=add(container,'div','','rc-controls rc-tools');const back=add(tools,'button','Back to work queue'),inventoryTools=add(tools,'button','Inventory review files & tools'),wirelessTools=add(tools,'button','Stewardship reports & tools');for(const b of [back,inventoryTools,wirelessTools])b.type='button';
    if(admin&&!impersonatorReadOnly){
      const usageTools=add(tools,'details','','rc-decision');add(usageTools,'summary','90-day carrier usage evidence');
      const info=add(usageTools,'p','Import a verified line-level 90-day report (Excel, CSV or JSON) containing start and end dates, phone, IMEI and data GB totals. No estimates are accepted.');
      const input=add(usageTools,'input');input.type='file';input.accept='.json,.xlsx,.csv,application/json';input.setAttribute('aria-label','Verified 90-day carrier report');
      const save=add(usageTools,'button','Validate and save usage evidence');save.type='button';save.disabled=true;input.onchange=()=>save.disabled=!input.files?.[0];
      save.onclick=async()=>{
        const file=input.files?.[0];if(!file)return;save.disabled=true;info.textContent='Validating report…';
        try{
          if(file.size>5*1024*1024)throw Error('Report exceeds the maximum size.');
          const {validate90DayReport,parse90DaySheets}=await import('./employee-equipment-summary.mjs?v=asset-inactivity-270102i');
          const data=/\.json$/i.test(file.name)?JSON.parse(await file.text()):parse90DaySheets(await readWirelessSheets(file,signal),file.name);const validReport=validate90DayReport(data);
          const prior=await usage90Store.read();await usage90Store.write(data,prior?.etag||null);
          usage90Read=Promise.resolve(data);usage90Generation=loadGeneration;
          info.textContent='Saved '+validReport.lines.length+' verified line totals · '+validReport.start+' to '+validReport.end+'.';input.value='';
        }catch(e){info.textContent=e.message||'Usage report was not saved.';}finally{save.disabled=!input.files?.[0];}
      };
      void read90DayUsage().then(async data=>{if(!data||!info.isConnected)return;const {validate90DayReport}=await import('./employee-equipment-summary.mjs?v=asset-inactivity-270102i');const v=validate90DayReport(data);info.textContent='Saved 90-day source: '+v.source+' · '+v.start+' to '+v.end+' · '+v.lines.length+' verified line totals.';}).catch(()=>{});
    }
    const prev=add(navRow,'button','Previous'),pos=add(navRow,'span'),next=add(navRow,'button','Next');prev.type=next.type='button';
    const select=step=>{qualityStep=currentStep=step;sourceFilter=step;legacy=null;overview.hidden=false;inv.hidden=wire.hidden=true;back.hidden=true;for(const [k,b] of [['all',all],['inventory',first],['wireless',second],['api',third]])b.setAttribute('aria-pressed',String(k===step));page=0;refresh();};
    function openLegacy(step){legacy=step;overview.hidden=true;inv.hidden=step!=='inventory';wire.hidden=step!=='wireless';back.hidden=false;refresh();}
    back.onclick=()=>{legacy=null;overview.hidden=false;inv.hidden=wire.hidden=true;back.hidden=true;refresh();};inventoryTools.onclick=()=>openLegacy('inventory');wirelessTools.onclick=()=>openLegacy('wireless');
    function focusFinding(f){
      if(f.source==='inventory'){const i=cases.findIndex(c=>c.id===f.id);if(i<0)return;inventoryQualityState.index=i;openLegacy('inventory');inventoryQualityState.refresh?.();}
      else if(f.source==='wireless'){const c=wirelessReviewState.result?.cases.find(x=>x.id===f.id);if(!c)return;const category=findingCategory(c);wirelessReviewState.filter=category;wirelessReviewState.subcategory=c.type;wirelessReviewState.query='';wirelessReviewState.showAll=false;wirelessReviewState.caseIndex=wirelessReviewState.result.cases.filter(x=>findingCategory(x)===category&&x.type===c.type).findIndex(x=>x.id===c.id);openLegacy('wireless');wirelessReviewState.refresh?.();}
    }
    async function saveAPI(c,status,note){
      if(apiBusy||!apiStore.write||!note.trim())return;
      const decisions=new Map(apiDecisions);decisions.set(c.id,{status,note:note.trim(),reviewedBy:account,updatedAt:new Date().toISOString()});
      apiBusy=true;apiError='';refresh();
      try{apiETag=await apiStore.write({schema:'triton-api-review-v1',decisions:[...decisions]},apiETag);apiDecisions=decisions;drafts.delete('api|'+c.id);reviewMessage='Decision saved to shared review.';}catch(e){apiError=e.message||'API review save failed; reopen the center before retrying.';}finally{apiBusy=false;refresh();}
    }
    async function saveSource(f,status,note){
      if(reviewBusy||!note.trim())return;
      const state=f.source==='inventory'?inventoryQualityState:wirelessReviewState,store=f.source==='inventory'?inventoryReviewStore:wirelessReviewStore;
      if(!store.write||state.busy||state.error||state.dirty)return;
      const decisions=new Map(state.decisions);decisions.set(f.id,{status,note:note.trim(),reviewedBy:account,updatedAt:new Date().toISOString()});
      const draft={...state,decisions};reviewBusy=true;reviewMessage='Saving review decision…';refresh();
      try{const data=f.source==='inventory'?inventoryCheckpoint(draft,cases,account):makeReviewCheckpoint(draft,account);const version=await store.write(data,f.source==='inventory'?state.etag:state.sharedVersion);if(f.source==='inventory')state.etag=version;else state.sharedVersion=version;state.decisions=decisions;state.savedAt=data.savedAt;state.savedBy=data.savedBy;state.dirty=false;drafts.delete(f.source+'|'+f.id);reviewMessage='Decision saved to shared review.';state.refresh?.();}catch(e){reviewMessage=e.message||'Unable to save review. Your decision was not applied.';}finally{reviewBusy=false;refresh();}
    }
    function refresh(){
      if(!container.isConnected||signal.aborted)return;
      const readyInventory=inventoryQualityState.loaded&&!inventoryQualityState.busy&&!inventoryQualityState.error;
      const readyWireless=!!wirelessReviewState.result&&!!wirelessReviewState.billing&&wirelessReviewState.archiveSaved&&!wirelessReviewState.busy&&!wirelessReviewState.error;
      const readyApi=apiState==='ready';const complete=readyInventory&&readyWireless&&readyApi;
      const queue=consolidateReconciliation({assets,inventory:cases,wireless:wirelessReviewState.result?.cases||[],api:apiCases,inventoryDecisions:inventoryQualityState.decisions,wirelessDecisions:wirelessReviewState.decisions,apiDecisions});
      const dirty=inventoryQualityState.dirty||wirelessReviewState.dirty;
      displayReconciliationCount(complete?queue.combined:null);total.replaceChildren();const headline=add(total,'div','','rc-count');add(headline,'strong',complete?String(queue.combined):'—');add(headline,'span',complete?'Outstanding work items'+(dirty?' · draft / unsaved decisions':''):'Complete outstanding count not verified');
      add(total,'p',complete?queue.raw+' source findings across '+queue.combined+' identity-grouped work items; '+queue.grouped+' related findings grouped.':'Waiting for all three sources. Available findings are shown; the total is not verified.');
      if(dirty)add(total,'p','Unsaved review changes are reflected provisionally; save them in their original review workflow.','rc-warning');
      const stats=add(total,'div','','rc-stats');for(const [key,b,label,ok,n] of [['inventory',first,'Inventory source review',readyInventory,queue.totals.inventory],['wireless',second,'AT&T stewardship',readyWireless,queue.totals.wireless],['api',third,'API reconciliation',readyApi,queue.totals.api]]){const tile=add(stats,'div');add(tile,'span',label+' findings');add(tile,'strong',ok?String(n):'—');b.textContent=label+' ('+(ok?n:'…')+')';}all.textContent='All findings'+(complete?' ('+queue.combined+')':'');
      if(apiState==='unavailable'||apiError)add(total,'p',apiError||'API evidence unavailable for this account; combined count cannot be verified.','rc-warning');
      if(!overview.hidden){
        message.textContent=reviewMessage;message.hidden=!reviewMessage;
        const groups=(history?queue.all.filter(g=>!g.open):queue.outstanding).filter(g=>sourceFilter==='all'||g.findings.some(f=>f.source===sourceFilter&&(history||f.open))).filter(g=>!query||[g.title,g.subtitle,...g.assetIds.flatMap(id=>{const r=byAsset.get(id);return [r?.serial,r?.imei,r?.phone,r?.person,r?.tag,r?.location];}),...g.findings.map(f=>{const c=f.source==='inventory'?cases.find(x=>x.id===f.id):f.source==='wireless'?wirelessReviewState.result?.cases.find(x=>x.id===f.id):null;return [f.title,f.detail,c?.number,c?.ours,c?.theirs,c?.researchIdentifiers].join(' ');})].join(' ').toLowerCase().includes(query));
        page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(groups.length/12)-1)));list.replaceChildren();pos.textContent=groups.length?('Showing '+(page*12+1)+'–'+Math.min(groups.length,page*12+12)+' of '+groups.length):'No matching work items';prev.disabled=page===0;next.disabled=(page+1)*12>=groups.length;
        for(const g of groups.slice(page*12,page*12+12)){
          const card=add(list,'article','','rc-card'),head=add(card,'div','','rc-card-head'),identity=add(head,'div'),record=byAsset.get(g.assetId);
          add(identity,'h3',g.title);if(g.subtitle)add(identity,'p',g.subtitle);add(head,'span',g.open+' open · '+g.findings.length+' findings','rc-pill');
          const actions=add(card,'div','','rc-actions');
          if(g.assetIds.length>1){const peers=add(card,'details','','rc-decision');peers.open=true;add(peers,'summary',g.assetIds.length+' corroborated inventory records — review together');for(const id of g.assetIds){const peer=byAsset.get(id);if(!peer)continue;const row=add(peers,'div','','rc-evidence');add(row,'b',[peer.tag&&'Asset '+peer.tag,peer.model,peer.person,peer.location].filter(Boolean).join(' · '));add(row,'p',[peer.serial&&'Serial '+peer.serial,peer.imei&&'IMEI '+peer.imei,peer.phone&&'Line '+peer.phone].filter(Boolean).join(' · '));add(row,'small',peer.sources.map(s=>s.sheet+' · row '+s.row).join(' / '));const b=add(row,'button','Open this record');b.type='button';b.onclick=()=>void showDetails(peer);}}
          if(record&&canReadEquipment){const b=add(actions,'button','Open equipment evidence');b.type='button';b.onclick=()=>void showDetails(record);const historyButton=add(actions,'button','Device history');historyButton.type='button';historyButton.onclick=()=>void showDetails(record,'Audit history');if(hasAssignee(record)){const employee=add(actions,'button','Assigned equipment');employee.type='button';employee.onclick=()=>openAssignedDevices(record,devicesForPerson(record));}}
          if(record){const ids=add(card,'div','','rc-evidence-grid');for(const [label,value] of [['Asset tag',record.tag],['Serial',record.serial],['IMEI',record.imei],['Wireless number',record.phone],['Assignment',record.person],['Location',record.location],['Lifecycle',currentLifecycleStatus(record)]])if(value){const box=add(ids,'div','','rc-evidence');add(box,'small',label);add(box,'b',String(value));if(['Serial','IMEI','Wireless number','Asset tag'].includes(label)&&navigator.clipboard?.writeText){const b=add(box,'button','Copy','rc-copy');b.type='button';b.setAttribute('aria-label','Copy '+label);b.onclick=()=>navigator.clipboard.writeText(String(value)).then(()=>{b.textContent='Copied';}).catch(()=>{b.textContent='Copy unavailable';});}}}
          if(record&&apiLookup){const evidence=add(card,'div','','rc-evidence-grid rc-api-grid');const names=['Microsoft Intune','Workspace ONE','Apple Business Manager','AT&T Premier'];const num=displayPhone(record.phone);const allEvidence=[...apiLookup(record),attQuickLook(record,num,carrierEvidence,attPortalIndex())];allEvidence.forEach((e,i)=>{const box=add(evidence,'div','','rc-evidence');add(box,'small',names[i]);add(box,'b',e.value);if(e.note)add(box,'small',e.note);if(e.filter!=='na'&&admin){const link=consoleShortcut(['intune','mdm','apple','cell'][i],record,num,true);const href=i===0&&e.match?intuneDeviceHref(e.match.id)||link.href:link.href;if(href){const a=add(box,'a','Open '+names[i]+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';}addCopy(box,link.lookup,link.lookupLabel||'lookup');}});}
          if(record&&usage90Assess&&displayPhone(record.phone)){const usage=usage90Assess(record,null,active,Date.now(),usage90Evidence),box=add(card,'div','','rc-evidence');add(box,'b',usage.label);add(box,'p',usage.detail);if(usage.cycle)add(box,'small','Activity period '+usage.cycle);}
          for(const f of g.findings){
            if(sourceFilter!=='all'&&f.source!==sourceFilter)continue;
            const row=add(card,'div','','rc-finding'),heading=add(row,'div','','rc-finding-head');add(heading,'h4',sourceName[f.source]+' · '+f.title);add(heading,'span',f.open?(f.decision?.status||'Not reviewed'):(f.decision?.status||'Completed'),f.open?'rc-pill':'rc-pill rc-done');
            const c=f.source==='inventory'?cases.find(x=>x.id===f.id):f.source==='wireless'?wirelessReviewState.result?.cases.find(x=>x.id===f.id):apiCases.find(x=>x.id===f.id);
            if(f.source==='inventory'&&c){for(const field of c.fields){add(row,'h5',field.label);const side=add(row,'div','','rc-evidence-grid');for(const [label,value] of [['Current portal',field.current],...field.sources.map(x=>[x.source,x.value])]){const box=add(side,'div','','rc-evidence');add(box,'small',label);add(box,'b',String(value));}}const guide=inventoryResearch(c);add(row,'p',guide.intro);for(const item of guide.items)add(row,'p',item.research,'rc-guidance');}
            else if(f.source==='wireless'&&c){const side=add(row,'div','','rc-evidence-grid rc-two');for(const [label,value] of [['Triton record',c.ours],['AT&T report',c.theirs]]){const box=add(side,'div','','rc-evidence');add(box,'small',label);add(box,'b',String(value));}if(c.number)add(row,'p','Wireless line: '+c.number);if(c.bill!=null)add(row,'p','Last bill: $'+Number(c.bill).toFixed(2)+(c.service!=null?' · Service: $'+Number(c.service).toFixed(2):'')+(c.balance!=null?' · Installment balance: $'+Number(c.balance).toFixed(2):''));add(row,'p',c.why);add(row,'p',c.action,'rc-guidance');}
            else if(f.detail){add(row,'p',f.detail);if(f.source==='api'){const peer=byAsset.get(f.assetId)||record;add(row,'p','Compare the recorded serial and IMEI with the relevant management console. Missing from a snapshot does not establish unenrollment.','rc-guidance');if(peer&&peer!==record){const b=add(row,'button','Open finding-specific equipment');b.type='button';b.onclick=()=>void showDetails(peer);}}}
            if(f.decision?.note)add(row,'p','Saved note: '+f.decision.note,'rc-saved-note');
            if(f.source!=='api'){const b=add(row,'button','Open original review');b.type='button';b.onclick=()=>focusFinding(f);}
            const state=f.source==='inventory'?inventoryQualityState:wirelessReviewState,store=f.source==='inventory'?inventoryReviewStore:wirelessReviewStore;
            const writable=f.source==='api'?apiStore.write&&readyApi:store.write&&(f.source==='inventory'?readyInventory:readyWireless)&&!state.dirty;
            if(c&&writable){const detail=add(row,'details','','rc-decision');add(detail,'summary',f.open?'Record decision':'Reopen or revise decision');const key=f.source+'|'+f.id;const draft=drafts.get(key)||{note:f.decision?.note||'',status:f.decision?.status||''};drafts.set(key,draft);detail.open=!!draft.expanded;detail.ontoggle=()=>draft.expanded=detail.open;
              const labels=f.source==='api'?['No action needed','Update our records','Investigate management enrollment','Verify source identity','Ask AT&T','Review later']:reviewStates;const decision=add(detail,'select');decision.setAttribute('aria-label','Review decision');decision.append(new Option('Select decision',''),...labels.map(v=>new Option(v,v)));decision.value=labels.includes(draft.status)?draft.status:'';
              const note=add(detail,'textarea');note.rows=2;note.value=draft.note;note.placeholder='Record the evidence or next step';note.setAttribute('aria-label',f.source==='api'?'API decision evidence':'Review decision evidence');const save=add(detail,'button','Save review decision');save.type='button';const update=()=>{draft.status=decision.value;draft.note=note.value;save.disabled=reviewBusy||apiBusy||!draft.status||!draft.note.trim();};decision.onchange=note.oninput=update;update();save.onclick=()=>{if(f.source==='api')void saveAPI(c,decision.value,note.value);else void saveSource(f,decision.value,note.value);};
            }else if(c&&f.source!=='api'&&store.write&&state.dirty)add(row,'small','Save existing draft decisions in original review before recording another.');
          }
        }
      }
    }
    all.onclick=()=>select('all');first.onclick=()=>select('inventory');second.onclick=()=>select('wireless');third.onclick=()=>select('api');searchBox.oninput=()=>{query=searchBox.value.trim().toLowerCase();page=0;refresh()};toggle.onclick=()=>{history=!history;toggle.textContent=history?'Show open work items':'Show completed work items';page=0;refresh()};prev.onclick=()=>{page--;refresh()};next.onclick=()=>{page++;refresh()};
    mountInventoryQuality(inv,{state:inventoryQualityState,cases,store:inventoryReviewStore,actor:account,onContinue:()=>openLegacy('wireless'),onChange:refresh,onCompare:canReadEquipment?c=>{const f=c.fields.find(x=>x.label==='Asset tag');if(!f)return;const tags=[f.current,...f.sources.map(x=>x.value)].filter(valid).map(canon);const matches=records.filter(x=>valid(x.tag)&&tags.includes(canon(x.tag)));go(4,true,{title:'Compare asset tags: '+[...new Set([f.current,...f.sources.map(x=>x.value)])].join(' / '),items:new Set(matches.map(rowId))});}:null});
    mountWirelessReview(wire,{state:wirelessReviewState,assets:active.map(r=>({...r,status:currentLifecycleStatus(r)})),signal,readSheets:readWirelessSheets,reviewStore:wirelessReviewStore,reportStore,actor:account,onChange:refresh,inventoryNote:sourceNotes.some(x=>/snapshot used|unavailable|failed/i.test(x))?'Inventory source notes require attention; verify freshness before reaching conclusions.':''});
    select(currentStep);
    if(!admin||!ready||demo||impersonatorReadOnly){apiState='unavailable';refresh();return;}
    const generation=loadGeneration;
    void Promise.all([read90DayUsage(),import('./employee-equipment-summary.mjs?v=asset-inactivity-270102i')]).then(([data,module])=>{if(container.isConnected&&!signal.aborted&&generation===loadGeneration){usage90Evidence=data;usage90Assess=module.usageFor;refresh();}}).catch(()=>{});
    void Promise.all([quickRead('intune'),quickRead('mdm'),quickRead('abm'),apiStore.read(),quickRead('carrier').catch(()=>null)]).then(([result,workspace,apple,saved,carrier])=>{
      if(!container.isConnected||signal.aborted||generation!==loadGeneration)return;
      if(!result||result.errorCode||[result,workspace,apple].some(r=>!r||r.stale||!Number.isFinite(r.time)||Date.now()-r.time>36*3600000))throw Error('A current successful snapshot from all three APIs is required.');
      const local=intunePortalIndex(),lookups=r=>{const unique=(local.serials.get(workspaceSerial(r.serial))||[]).length===1;return [intuneQuickLook(r,result,local),snapshotQuickLook('mdm',r,workspace,unique,true),snapshotQuickLook('apple',r,apple,unique,appleAsset(r))];};
      const evidence=r=>{const serial=workspaceSerial(r.serial),i=String(r.imei||'').trim(),numeric=/^\d+$/.test(serial)?serial.replace(/^0+/,''):'',devices=[...(result.serials.get(serial)||[]),...(result.imeis.get(i)||[]),...(numeric?result.numericSerials?.get(numeric)||[]:[])];const w=workspace.data.devices[serial],a=apple.data.devices[serial];return [[...new Map(devices.map(d=>[d.id,[d.id,d.serialNumber,d.imei,d.deviceRegistrationState,d.managementAgent]])).values()].sort((x,y)=>x[0].localeCompare(y[0])),w?[w.serialNumber,w.imei,w.enrollmentStatus]:null,a?[a.serialNumber,a.imeis,a.status]:null];};
      carrierEvidence=carrier;apiLookup=lookups;apiCases=apiReviewCases(active,{rowId,lookups,evidence});apiDecisions=readApiDecisions(saved?.data);apiETag=saved?.etag||null;apiState='ready';refresh();
    }).catch(e=>{if(!signal.aborted){apiState='unavailable';apiError=e.message||'API reconciliation could not be opened.';refresh();}});
  }
  function renderEmployeeReports(root){
    const add=(parent,tag,text='',cls='')=>{const e=node(tag,text,cls);parent.append(e);return e;};
    const panel=add(root,'section','','employee-reports-panel');panel.setAttribute('aria-label','Employee Equipment Reports');
    add(panel,'h2','Employee Equipment Reports');
    if(!admin||impersonatorReadOnly||demo||!ready||loading||preview||!coreComplete){add(panel,'p','Refresh inventory to prepare a report from current equipment records.');return;}
    const assignees=records.filter(r=>inActiveInventory(r)&&hasAssignee(r));
    const field=add(panel,'label','Employee name or username'),input=add(field,'input');input.type='search';input.placeholder='Search by employee name or username';input.value=employeeReportQuery;input.setAttribute('aria-label','Find employee for equipment report');
    const result=add(panel,'p','','employee-report-result');result.setAttribute('role','status');
    const list=add(panel,'div','','employee-report-list');
    const render=()=>{
      list.replaceChildren();const query=input.value.trim();
      if(!query){result.textContent='Enter an employee name to find their assigned equipment.';return;}
      const byName=employeeSearchMatcher(assignees,query),byAccount=accountSearchMatcher(assignees,query);
      const groups=new Map();
      for(const r of assignees){if(!byName?.(r)&&!byAccount?.(r))continue;const key=r.employeeKey||'observed:'+employeeNameKey(r.person);if(!groups.has(key))groups.set(key,r);}
      const matches=[...groups.values()].sort((a,b)=>(a.employeeName||a.person).localeCompare(b.employeeName||b.person));
      result.textContent=matches.length?matches.length+' matching employee'+(matches.length===1?'':'s'):'No employees with active assigned equipment match this search.';
      for(const record of matches){
        const devices=devicesForPerson(record),active=devices.filter(inActiveInventory);const name=record.employeeName||record.person;
        const item=add(list,'article','','employee-report-person');const detail=add(item,'div');add(detail,'strong',name);add(detail,'small',active.length+' active device'+(active.length===1?'':'s')+(record.employeeLocation||record.location?' · '+(record.employeeLocation||record.location):''));
        if(record.employeeReview)add(detail,'small','Check employee identity before creating a report.');
        const open=add(item,'button','Open assigned equipment','mdl-open');open.type='button';open.setAttribute('aria-label','Open assigned equipment for '+name);open.onclick=()=>{if(admin&&!impersonatorReadOnly&&ready&&!loading&&!preview&&coreComplete)openAssignedDevices(record,devices);};
      }
    };
    input.oninput=()=>{employeeReportQuery=input.value;render();};render();
  }
  async function renderUtilization(root){
    const el=(p,t,v='',c='')=>{const e=node(t,v,c);p.append(e);return e;};
    const box=el(root,'section','','delta-panel reconciliation-center');
    el(box,'h2','IT Asset Utilization Review');
    const status=el(box,'p','Loading asset activity evidence…');status.setAttribute('role','status');
    if(!admin||impersonatorReadOnly||!ready||loading||preview||!coreComplete||demo){status.textContent='Refresh complete inventory before reviewing assets.';return;}
    const gen=loadGeneration,alive=()=>box.isConnected&&!signal.aborted&&gen===loadGeneration&&section==='Utilization Review';
    let assessment,checkpoint,report,intune,workspace,billing;
    try{[assessment,checkpoint,report,intune,workspace,billing]=await Promise.all([import('./employee-equipment-summary.mjs?v=asset-inactivity-270102i'),utilizationStore.read(),read90DayUsage().catch(()=>null),quickRead('intune').catch(()=>null),quickRead('mdm').catch(()=>null),readEmployeeSummaryBilling().catch(()=>null)]);}catch(e){status.textContent='Review evidence unavailable. '+e.message;return;}
    if(!alive())return;
    let saved;try{saved=assessment.assetReviewState(checkpoint?.data);}catch(e){status.textContent=e.message;return;}
    let etag=checkpoint?.etag||null,busy=false,filter='due',query='';
    const assets=records.filter(a=>inActiveInventory(a)&&hasAssignee(a));
    const assignment=new Map(assets.map(a=>[a,assessment.assignmentBaseline([a],assetEvents,employeeNameKey)]));
    const search=el(box,'input');search.type='search';search.placeholder='Find employee, device or asset…';
    const filters=el(box,'div','','rc-actions');
    const options=[['due','Due / overdue'],['upcoming','Days 83–89'],['low','Low or zero cellular data'],['evidence','Evidence needed'],['all','All assigned assets']];
    const buttons=options.map(([k,label])=>{const b=el(filters,'button',label);b.type='button';b.onclick=()=>{filter=k;draw();};return [k,b];});
    const result=el(box,'div','','rc-summary'),list=el(box,'div','','rc-queue');
    let shownDay='';
    function draw(){
      if(!alive())return;
      const now=Date.now();shownDay=assessment.reviewDay(now);
      for(const [k,b] of buttons)b.setAttribute('aria-pressed',String(k===filter));
      const rows=assets.map(a=>({a,x:assessment.assetInactivity({asset:a,all:records,checkpoint:saved,assignment:assignment.get(a),report,intune,workspace,now}),u:assessment.usageFor(a,billing,records,now,report)}));
      const due=x=>['due','overdue'].includes(x.x.state),low=x=>['low','zero'].includes(x.u.tone);
      result.replaceChildren();el(result,'strong',rows.length+' assigned assets · '+rows.filter(due).length+' due / overdue · '+rows.filter(x=>x.x.state==='upcoming').length+' upcoming · '+rows.filter(x=>x.x.state==='evidence').length+' evidence needed');
      el(result,'p','Asset-specific review as of '+shownDay+' (Eastern). Verified device activity prevents inactivity alerts; missing evidence is not zero use. Day 90 is eligible for draft-only staging, not sending.');
      list.replaceChildren();
      const visible=rows.filter(({a})=>!query||employeeNameKey([a.employeeName,a.person,a.tag,a.type,a.model,a.serial].join(' ')).includes(employeeNameKey(query))).filter(x=>filter==='all'||filter==='due'&&due(x)||filter==='low'&&low(x)||x.x.state===filter).sort((a,b)=>(b.x.days??-1)-(a.x.days??-1));
      if(!visible.length){el(list,'p','No assets match this view.');return;}
      for(const {a,x,u} of visible){
        const name=a.employeeName||a.person,card=el(list,'article','','rc-card'),head=el(card,'div','','rc-finding-head');
        el(head,'h3',name+' · '+[a.type,a.model].filter(Boolean).join(' '));el(head,'span',x.label,'rc-pill');
        const d=el(card,'div','','rc-evidence-grid');
        if(a.tag)el(d,'span','Asset '+a.tag);
        if(x.due)el(d,'span','Day '+x.days+' · due '+x.due);
        if(x.lastDay)el(d,'span','Last verified check-in '+x.lastDay);
        el(d,'span',assessment.employeeActivity(u).label+(assessment.employeeActivity(u).detail?' · '+assessment.employeeActivity(u).detail:''));
        if(x.reason)el(d,'span',x.reason);
        const entry=saved.entries[x.key];if(entry?.received)el(d,'span','Placed in service '+entry.received);
        const actions=el(card,'div','','rc-actions');
        const open=el(actions,'button','Open employee profile');open.type='button';open.onclick=()=>openAssignedDevices(a,assets.filter(b=>b.employeeKey===a.employeeKey&&!!a.employeeKey));
        const date=el(actions,'input');date.type='date';date.max=shownDay;date.setAttribute('aria-label','Confirmed receipt date for '+name);date.value=entry?.received||'';date.disabled=busy||!x.key;
        const receipt=el(actions,'button','Confirm placement');receipt.type='button';receipt.disabled=busy||!x.key||!utilizationStore.write;
        const done=el(actions,'button','Record completed review');done.type='button';done.disabled=busy||!x.key||!entry?.received||!utilizationStore.write;
        async function save(kind,day){
          if(busy||!alive()||!day)return;
          if(kind==='received'&&assignment.get(a)&&day<assignment.get(a)){status.textContent='Receipt cannot precede the latest assignment.';return;}
          if(!window.confirm((kind==='received'?'Confirm actual receipt / placement in service on ':'Record completed review on ')+day+' for this asset only?'))return;
          busy=true;draw();try{const next=assessment.recordAssetReview(saved,x.key,day,account,kind);etag=await utilizationStore.write(next,etag);saved=next;status.textContent='Asset review record saved. No email sent.';}catch(e){status.textContent=e.message;}finally{busy=false;draw();}
        }
        receipt.onclick=()=>save('received',date.value);done.onclick=()=>save('completed',shownDay);
      }
    }
    search.oninput=()=>{query=search.value;draw();};status.textContent='Activity evidence loaded. Review and placement records are private; inventory is unchanged.';draw();
    const timer=setInterval(()=>{if(!alive()){clearInterval(timer);return;}if(assessment.reviewDay()!==shownDay)draw();},60000);
    signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
  }
  function getReviewCount(){return records.filter(r=>inActiveInventory(r)&&r.conflicts?.length).length;}
  function dashboard(){
    const activeView=['Dashboard','Equipment','Locations','Lifecycle'].includes(section);
    renderDashboard(activeView?records.filter(inActiveInventory):records);
  }
  function renderDashboard(records){
    const root=node('div','','fleet');
    overview.replaceChildren(root);
    if(canReviewDelta&&!demo&&section==='Delta'){renderDelta(root);return}
    if(admin&&!impersonatorReadOnly&&!demo&&section==='Utilization Review'){void renderUtilization(root);return}
    if(admin&&!impersonatorReadOnly&&!demo&&section==='Employee Equipment Reports'){renderEmployeeReports(root);return}
    if(canViewAutomation&&!demo&&section==='Automation Center'){automation(root);return}
    const add=(parent,tag,txt='',cls='')=>{const el=node(tag,txt,cls);parent.append(el);return el};
    const button=(parent,label,fn,cls='')=>{const b=add(parent,'button',label,cls);b.onclick=fn;return b};
    const drill=(title,items)=>{
      go(4,true,{title,items:new Set(items.map(rowId))});
    };
    const inventory=demo?sampleFleet().filter(r=>fold(search.value).split(/\s+/).every(w=>fold([r.tag,r.type,r.manufacturer,r.location,r.dueYear,r.warranty].join(' ')).includes(w))):records;
    if(demo)inventory.forEach(describeAsset);
    const types=counts(inventory,'category'),locations=counts(records,'location'),brands=counts(records,'manufacturer');
    const named=values=>values.filter(([k])=>k!=='Unclassified'&&k!=='Requires Review').length;
    const directoryReady=directoryState==='ready';
    const activeBranches=branches.filter(b=>fold(b.values?.Status)!=='closed');
    const groupedLocations=locationGroups(records);
    const confirmedLocations=groupedLocations.filter(g=>g.confirmed);
    const reviewLocations=groupedLocations.filter(g=>!g.confirmed);
    const reviewAssetCount=reviewLocations.reduce((sum,g)=>sum+g.items.length,0);
    const locationSummary=directoryReady?activeBranches.length+' active locations':named(locations)+' inventory location labels';
    const missing=records.filter(r=>[r.type,r.manufacturer].includes('Unclassified'));
    const data=section==='Lifecycle'?inventory.map(r=>({r,...estimate(r),w:coverage(r)})):[],scheduled=data.filter(x=>x.due);
    const dell=records.filter(r=>r.manufacturer==='Dell');
    const cards=add(root,'div','','tiles');
    const colors=['#50dcff','#718bff','#b099ff','#43e2b1','#ffbc74','#f889bc','#98adc8'];
    const tint=key=>key==='Unclassified'?'#ffb571':colors[Math.max(0,types.findIndex(([k])=>k===key))%colors.length];

    function renderDistributionPie(parent,key,values){
      const chart=add(parent,'div','','fleet-distribution');
      const entries=values.filter(([,n])=>Number.isFinite(n)&&n>0);
      const total=entries.reduce((sum,[,n])=>sum+n,0);
      if(!total){add(chart,'small','No equipment data');return;}
      const ns='http://www.w3.org/2000/svg';
      const svgNode=(tag,attrs={})=>{
        const item=document.createElementNS(ns,tag);
        for(const [name,value] of Object.entries(attrs))item.setAttribute(name,String(value));
        return item;
      };
      const svg=svgNode('svg',{class:'fleet-pie-svg',viewBox:'0 0 240 240',role:'group','aria-label':key==='manufacturer'?'Manufacturer breakdown':'Asset classification breakdown'});
      chart.append(svg);
      const tooltip=add(chart,'div','','fleet-pie-tooltip');
      tooltip.hidden=true;
      tooltip.setAttribute('aria-hidden','true');
      const tipName=add(tooltip,'span');
      const tipPercent=add(tooltip,'small');
      const brandColors=[...colors,'#29a9b9','#e1d26e','#ef777c','#8bc5fb','#ad8ad8'];
      // Compact device pictograms, not model-specific photos or an implied device count.
      const deviceIconKind=label=>{
        const name=String(label).toLowerCase();
        if(/iphone/.test(name))return 'phone';
        if(/ipad/.test(name))return 'tablet';
        if(/apple/.test(name))return 'mobile';
        if(/phone|samsung/.test(name))return 'phone';
        if(/tablet|microsoft/.test(name))return 'tablet';
        if(/desktop|kiosk|monitor/.test(name))return 'desktop';
        if(/mifi|cisco|cradlepoint|router|network/.test(name))return 'network';
        if(/laptop|dell|hp|notebook/.test(name))return 'laptop';
        return 'device';
      };
      const deviceIcon=(label,x,y,size,cls='fleet-pie-icon')=>{
        const g=svgNode('svg',{x:x-size/2,y:y-size/2,width:size,height:size,viewBox:'0 0 32 32',class:cls,'aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'});
        const rect=(x,y,width,height,rx=2)=>g.append(svgNode('rect',{x,y,width,height,rx}));
        const path=d=>g.append(svgNode('path',{d}));
        const kind=deviceIconKind(label);
        if(kind==='mobile'){rect(3,4,17,24);rect(17,10,12,19);path('M 8 25 H 14 M 21 26 H 25');}
        else if(kind==='phone'){rect(9,3,14,26,3);path('M 13 6 H 19 M 14 26 H 18');}
        else if(kind==='tablet'){rect(5,3,22,26,3);path('M 13 26 H 19');}
        else if(kind==='desktop'){rect(3,4,26,18);path('M 16 22 V 27 M 10 28 H 22');}
        else if(kind==='laptop'){rect(5,5,22,17);path('M 5 22 L 2 27 H 30 L 27 22 M 13 25 H 19');}
        else if(kind==='network'){rect(4,16,24,11);path('M 7 16 V 7 M 25 16 V 7 M 9 22 H 11 M 15 22 H 17 M 21 22 H 23');}
        else{rect(5,5,22,22,3);path('M 10 12 H 22 M 10 17 H 22 M 10 22 H 16');}
        return g;
      };
      const minor=entries.map(([label,n],i)=>({label,n,percent:100*n/total,fill:key==='category'?colors[i%colors.length]:brandColors[i%brandColors.length]}));
      const detailMap=new Map();
      if(minor.length){
        chart.classList.add('has-magnifier');
        const detailPanel=add(chart,'div','','fleet-pie-detail');
        add(detailPanel,'span',key==='manufacturer'?'Manufacturers':'Equipment types','fleet-pie-detail-label');
        for(const item of minor){
          const b=add(detailPanel,'button','','fleet-pie-detail-item');
          b.type='button';b.style.setProperty('--slice-color',item.fill);
          b.setAttribute('aria-label',item.label+' · '+item.n.toLocaleString()+' devices · '+item.percent.toFixed(1)+'%; view equipment');
          b.title=item.label+' · '+item.n.toLocaleString()+' devices · '+item.percent.toFixed(1)+'%';
          b.append(deviceIcon(item.label,11,11,22,'fleet-pie-mini-icon'));
          add(b,'span',item.label);add(b,'b',item.n.toLocaleString());
          b.onclick=()=>exploreBy(key,item.label);
          detailMap.set(item.label,b);
        }
      }
      const center=120,radius=116;
      const point=(angle,r=radius)=>[center+r*Math.cos(angle),center+r*Math.sin(angle)];
      let angle=-Math.PI/2,active=null,touchSelection=null;
      const hide=()=>{
        active?.classList.remove('is-pie-active');
        active=null;tooltip.hidden=true;
      };
      const show=(slice,label,n,percent)=>{
        active?.classList.remove('is-pie-active');
        active=slice;slice.classList.add('is-pie-active');
        tipName.textContent=label+'  ·  '+n.toLocaleString();
        tipPercent.textContent=percent.toFixed(1)+'% of equipment';
        tooltip.hidden=false;
      };
      const labels=[];
      for(const [i,[label,n]] of entries.entries()){
        const fraction=n/total,percent=100*fraction,end=angle+fraction*2*Math.PI;
        const [x1,y1]=point(angle),[x2,y2]=point(end);
        const fill=key==='category'?colors[i%colors.length]:brandColors[i%brandColors.length];
        const detail=label+' · '+n.toLocaleString()+' devices · '+percent.toFixed(1)+'%';
        const slice=fraction>=1
          ?svgNode('circle',{cx:center,cy:center,r:radius})
          :svgNode('path',{d:'M '+center+' '+center+' L '+x1+' '+y1+' A '+radius+' '+radius+' 0 '+(fraction>.5?1:0)+' 1 '+x2+' '+y2+' Z'});
        for(const [name,value] of Object.entries({class:'fleet-pie-slice',fill,'aria-label':detail}))slice.setAttribute(name,String(value));
        const display=()=>show(slice,label,n,percent);
        let touch=false;
        slice.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')display();});
        slice.addEventListener('pointerleave',event=>{if(event.pointerType!=='touch'&&active===slice)hide();});
        slice.addEventListener('pointerdown',event=>{touch=event.pointerType==='touch';});
        slice.addEventListener('focus',display);
        slice.addEventListener('blur',()=>{if(touchSelection===slice)touchSelection=null;if(active===slice)hide();});
        // Chart slices explain the data; the corresponding legend button is the single navigation action.
        slice.addEventListener('click',display);
        svg.append(slice);
        // Keep true wedge angles. Device pictograms and labels are placed within sufficiently large sectors.
        if(percent>=5.5){
          const mid=angle+(end-angle)/2;
          const [x,y]=fraction>=1?[center,center]:point(mid,radius*(percent<12?.76:percent>=20?.47:.52));
          const labelNode=svgNode('text',{x,y,class:'fleet-pie-percent'+(percent<12?' is-small':''),'aria-hidden':'true'});
          labelNode.textContent=Math.round(percent)+'%';
          if(percent>=12){
            const [ix,iy]=fraction>=1?[center,center-27]:point(mid,radius*.85);
            labels.push(deviceIcon(label,ix,iy,percent>=20?26:21));
          }
          labels.push(labelNode);
        }
        const detailButton=detailMap.get(label);
        if(detailButton){
          detailButton.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')display();});
          detailButton.addEventListener('pointerleave',()=>{if(active===slice)hide();});
          detailButton.addEventListener('focus',display);
          detailButton.addEventListener('blur',()=>{if(active===slice)hide();});
        }
        angle=end;
      }
      svg.append(...labels);
    }
    function stack(parent,entries){
      const strip=add(parent,'span','','spectrum');
      for(const [k,n,c] of entries){
        const v=add(strip,'i');v.style.cssText='flex:'+n+';background:'+c;v.title=k+' · '+n;
      }
    }
    function locationDeviceLabel(record){
      if(record.category==='Phones'){
        if(record.manufacturer==='Apple'||/iphone/i.test(record.type||'')||/iphone/i.test(record.model||''))return 'iPhones';
        if(record.manufacturer==='Samsung')return 'Samsung phones';
      }
      if(record.category==='Tablets'&&(record.manufacturer==='Apple'||/ipad/i.test(record.type||'')||/ipad/i.test(record.model||'')))return 'iPads';
      return record.category||'Requires Review';
    }
    function locationAssignmentStats(items){
      const people=new Set();
      let assigned=0;
      for(const asset of items){
        if(!isPersonAssignment(asset.person)||asset.employeeReview)continue;
        const name=employeeNameKey(asset.person);
        // A verified directory identity takes precedence over conservative fallback names.
        const directoryMatch=asset.employeeKey?.startsWith('directory:');
        const nonPerson=/\b(inventory|shared|stock|kiosk|conference|training|warehouse|front desk|reception|display|loaner|test|spare|general|pool|showroom|office|branch|device|printer)\b/i.test(name);
        if(!directoryMatch&&(nonPerson||employeeWords(asset.person).length<2||!/\p{L}/u.test(name)))continue;
        people.add(asset.employeeKey||'observed:'+name);
        assigned++;
      }
      return {people:people.size,assigned,other:items.length-assigned,ratio:people.size?assigned/people.size:null};
    }
    function sites(parent,full){
      const panel=add(parent,'div','','directory');
      const top=add(panel,'div','','site-top');
      add(top,'h2',full?(directoryState==='off'?'Inventory locations':'Locations & branch directory'):'Largest locations');
      const blocks=[],cardRefs=new Map();
      let input,highlighted=null;
      function jumpToCard({branch}){
        const target=cardRefs.get(branch.code);if(!target)return;
        if(target.hidden&&input){input.value='';input.oninput();}
        highlighted?.classList.remove('is-location-selected');highlighted=target;target.classList.add('is-location-selected');selectedLocation=branch.code;saveNavigation();
        target.focus({preventScroll:true});target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      }
      if(full){
        input=add(top,'input');input.type='search';input.placeholder=directoryState==='off'?'Find recorded location code':assetOperator?'Find branch, city or code':'Find branch, city, contact or code';input.value=locationQuery;
        input.setAttribute('aria-label','Filter locations');
        const state=directoryState==='loading'?'Loading branch details…':directoryState==='failed'?'Directory unavailable. Refresh inventory to retry.':directoryState==='off'?named(locations)+' recorded inventory location labels · Branch directory details are not assigned to this account.':confirmedLocations.length+' locations with equipment · '+reviewAssetCount+' devices needing location review';
        add(panel,'small',state);
      }else button(top,'All '+locationSummary,()=>go(2),'chip');
      if(full&&directoryState==='ready'){
        // Map only locations with actual matched equipment, not empty directory entries.
        const entries=confirmedLocations.filter(group=>group.items.length>0).map(({branch,items})=>({branch,items,count:items.length}));
        mountBranchMap(panel,entries,{node,onSelect:jumpToCard});
      }
      const grid=add(panel,'div','',full&&directoryReady?'sites location-sites':'sites');
      const displayGroups=directoryReady?confirmedLocations:groupedLocations;
      const selected=full?[...displayGroups].sort((a,b)=>a.key.localeCompare(b.key)):displayGroups.slice(0,4);
      function card(host,key,items,branch,possible,only=false,labels=new Set()){
        const name=only?branch.code||branch.branchName:key==='Unclassified'?'Missing location':key;
        const mix=counts(items.map(record=>({category:locationDeviceLabel(record)})),'category'),n=items.length;
        const usage=locationAssignmentStats(items);
        const freeItems=items.filter(available);
        const inspect=()=>{if(full&&branch){selectedLocation=branch.code;saveNavigation(false);}drill(name,items);};
        const info=()=>branchDetails(branch,name,items,possible,inspect);
        const wrapper=add(host,'div','','directory-card');
        if(full&&branch){wrapper.tabIndex=-1;wrapper.setAttribute('aria-label',name+' location card · '+n+' '+(n===1?'asset':'assets'));cardRefs.set(branch.code,wrapper);}
        const data=branch?.values||{};
        const heading=add(wrapper,'div','','location-heading');
        add(heading,'b',name);
        add(heading,'span',possible?'Possible match':data.Status==='Closed'?'Closed':branch?.region||(directoryState==='loading'?'Loading…':''));
        if(branch){
          const photo=branch.directions();
          if(photo){
            const media=add(wrapper,'div','','branch-map branch-photo-interactive');
            const imageButton=button(media,'',inspect,'branch-photo-open');
            imageButton.type='button';
            imageButton.setAttribute('aria-label','View equipment for '+name+' from building photo');
            imageButton.title='View '+name+' equipment';
            for(const child of [...photo.children]){
              if(child.classList.contains('branch-directions-label'))continue;
              if(child.classList.contains('branch-photo-credit'))media.append(child);
              else imageButton.append(child);
            }
            photo.replaceChildren(node('span','Directions'));
            photo.className='branch-directions-label direction-only';
            photo.title='Get directions to '+branch.branchName;
            media.append(photo);
          }else if(full){const media=add(wrapper,'div','','branch-map branch-photo-interactive');const noPhoto=button(media,'View equipment',inspect,'branch-photo-open');noPhoto.type='button';}
          const description=add(wrapper,'div','',full?'location-info branch-contact':'location-info');
          add(description,'strong',branch.branchName);
          if(full){
            const address=branch.mailingAddress||branchMailingAddress(data);
            add(description,'span',address.street||'Street address not listed','branch-address-line');
            add(description,'span',address.locality||'City, state and ZIP not listed','branch-address-line');
            if(!assetOperator||data.Manager||data.Contact)add(description,'span',data.Manager||(data.Contact?data.Contact+' (contact)':'Manager not listed'),'branch-manager-line');
            if(!assetOperator||data.Phone)add(description,'span',data.Phone||'Phone not listed','branch-phone-line');
          }
        }else if(full&&directoryState==='ready')add(wrapper,'small',key==='Unclassified'?'No location on the equipment record':'No confirmed directory match','location-info');
        if(only)add(wrapper,'small','No matched inventory group','location-info');
        else{
          const b=button(wrapper,'',inspect,'site-card');
          const count=add(b,'span','','site-count');add(count,'strong',String(n));add(count,'small',n===1?'device':'devices');
          add(count,'span','View equipment');
          const metrics=add(b,'span','','location-assignment-summary');
          add(metrics,'span',usage.people+' '+(usage.people===1?'person':'people')+' assigned');
          add(metrics,'span',usage.ratio===null?'— devices/person':usage.ratio.toFixed(1)+' devices/person');
          const breakdown=add(b,'span','','location-device-breakdown');
          for(const [label,qty] of mix){
            const line=add(breakdown,'span','','location-device-type');
            add(line,'b',String(qty));add(line,'span',label);
          }
          if(usage.other)add(b,'small',usage.other+' shared, unassigned or needs review','location-other-devices');
          b.title=name+'\n'+mix.map(([k,v])=>k+' · '+v).join('\n')+'\n'+usage.people+' distinct named assignees · '+usage.assigned+' person-assigned devices'+(usage.ratio===null?'':' · '+usage.ratio.toFixed(1)+' assigned devices/person')+(usage.other?'\n'+usage.other+' excluded from the person average (shared, unassigned or uncertain)':'');
          b.setAttribute('aria-label','View equipment for '+name+' · '+n+' devices · '+usage.people+' people assigned'+(usage.ratio===null?'':' · '+usage.ratio.toFixed(1)+' devices per person'));
        }
        if(branch||freeItems.length){
          const footer=add(wrapper,'div','','location-footer');
          if(branch)button(footer,possible?'Review match':'Details',info,'branch-info-button').setAttribute('aria-label','Branch details for '+name);
          if(freeItems.length){
            const free=button(footer,`${freeItems.length} available`,()=>openAvailability('Available inventory',records.filter(available),name),'branch-info-button available-link');
            free.setAttribute('aria-label',`View ${freeItems.length} available devices at ${name}`);
          }
        }
        blocks.push([wrapper,compact([name,branch?.branchName,...labels,...Object.values(data)].join(' '))]);
      }
      for(const {key,items,branch,possible,labels} of selected)card(grid,key,items,branch,possible,false,labels);
      if(!full&&directoryReady&&reviewAssetCount)button(panel,reviewAssetCount+' devices need location review',()=>go(2),'chip');
      if(full){
        let reviewHeading,reviewGrid;
        if(directoryReady&&reviewLocations.length){
          reviewHeading=add(panel,'h2','Location review · '+reviewAssetCount+' devices','extra-heading');
          reviewGrid=add(panel,'div','','location-review-list');
          for(const {key,items,branch,possible,labels} of reviewLocations){
            const suggested=compact(key)==='corpvardcinv'&&items.every(r=>compact(r.person)==='vardcinventory');
            const row=add(reviewGrid,'article','','location-review-row');
            const info=add(row,'div','','location-review-info');
            add(info,'small',suggested?'Suggested location':'Location needs review');
            add(info,'strong',suggested?'VA RDC — Inventory':key==='Unclassified'?'Missing location':key);
            add(info,'span',suggested?'Assigned to VARDC INVENTORY · Portsmouth, Virginia':items.length+' '+(items.length===1?'device':'devices')+' to review');
            button(row,'Review '+items.length+(items.length===1?' device':' devices'),()=>drill(suggested?'VA RDC inventory · Review':key,items),'review-device-button');
            blocks.push([row,compact([key,...labels,suggested?'VA RDC Inventory Portsmouth Virginia':''].join(' '))]);
          }
        }
        const empty=add(panel,'p','No matching locations.');
        input.oninput=(event)=>{
          locationQuery=input.value;if(event)saveNavigation(false);const query=compact(locationQuery);
          for(const [block,terms] of blocks)block.hidden=!terms.includes(query);
          if(reviewHeading)reviewHeading.hidden=reviewGrid.hidden=!blocks.some(([b])=>b.parentElement===reviewGrid&&!b.hidden);
          empty.hidden=blocks.some(([b])=>!b.hidden);
        };
        input.oninput();
        if(selectedLocation&&cardRefs.has(selectedLocation)){const target=cardRefs.get(selectedLocation);highlighted=target;target.classList.add('is-location-selected');if(restoringNavigation)requestAnimationFrame(()=>{if(target.isConnected)target.scrollIntoView({block:'start'});});}
      }
    }
    if(section==='Audit log'){cards.remove();const panel=add(root,'div','','directory');add(panel,'h2','Global asset audit log');add(panel,'p','Administrator view across equipment. For the complete history of one device, open its equipment record or use Audit history in the asset list.');if(!ready)add(panel,'p','Refresh inventory to load shared history.');else {if(historyNotice)add(panel,'p',historyNotice,'asset-history-access');renderAssetAudit(panel,assetEvents,{node,records,filter:true,state:auditViewState,openAsset:record=>showDetails(record,'Audit history')});}return}
    if(section==='Locations'){cards.remove();sites(root,true);return}
    if(canViewFinancials&&!demo&&section==='Financials'){cards.remove();finance(root,{drill,unassigned,upload:admin?uploadPurchase:undefined});return}
    if(section==='Dashboard'){
      cards.remove();
      const row=add(root,'div','','command tech-command fleet-dashboard-grid');
      const aggregate=(!records.length||!coreComplete)&&cachedSummary&&Date.now()-cachedSummary.time<=summaryTTL?cachedSummary:null;
      const total=aggregate?.total??records.length;
      const dashboardTypes=aggregate?.types??types,dashboardBrands=aggregate?.brands??brands;
      const inventoryVisible=total>0;
      const waiting=loading;
      const inventoryMessage=waiting?'Loading inventory…':'Inventory unavailable';
      const hero=add(row,'article','','core');
      hero.title='Active inventory excludes retired and disposed equipment. Search by serial to find historical records.';
      hero.setAttribute('aria-busy',String(waiting));
      add(hero,'span','Active equipment','dash-title');
      add(hero,'strong',inventoryVisible?total.toLocaleString():'—');
      add(hero,'span',inventoryVisible?(aggregate?(aggregate.activeLocations==null?aggregate.locations+' inventory location labels':aggregate.activeLocations+' active locations')+' · last verified':coreComplete?locationSummary:'Partial inventory · carrier records unavailable'):inventoryMessage,'caption');
      const tower=add(hero,'span','','server');
      tower.setAttribute('aria-hidden','true');
      for(let i=0;i<4;i++)add(tower,'i').style.bottom=(i*17)+'px';
      add(hero,'span','Excludes retired & disposed','caption active-fleet-note');
      const mix=add(row,'article','','mix');
      add(mix,'h2','Asset Classification','dash-title');
      mix.setAttribute('aria-busy',String(waiting));
      if(!inventoryVisible)add(mix,'div',inventoryMessage,'dashboard-chart-loading');
      const columns=add(mix,'div','','columns');
      columns.hidden=!inventoryVisible;
      const peak=dashboardTypes[0]?.[1]||1;
      for(const [k,n] of dashboardTypes){
        const b=button(columns,'',()=>exploreBy('category',k),'column');
        b.disabled=!canReadEquipment;
        b.title=k+' · '+n+' devices · '+(100*n/(total||1)).toFixed(1)+'%';
        b.setAttribute('aria-label',b.title);
        const plot=add(b,'span','','plot');
        add(plot,'b',String(n));
        add(plot,'i').style.cssText='--tone:'+colors[Math.max(0,dashboardTypes.findIndex(([label])=>label===k))%colors.length]+';height:'+Math.max(3,n/peak*79)+'%';
        add(b,'span',({'Laptop / 2-in-1':'2-in-1','Micro desktop':'Micro','All-in-one':'AIO','Desktop / tower':'Tower','Unclassified':'Other'})[k]||k);
      }
      const brandsBox=add(row,'article','','makers');
      add(brandsBox,'h2','Manufacturers','dash-title');
      brandsBox.setAttribute('aria-busy',String(waiting));
      if(inventoryVisible)renderDistributionPie(brandsBox,'manufacturer',dashboardBrands);
      else add(brandsBox,'div',inventoryMessage,'dashboard-chart-loading');
      if(primaryGroups.length){
        const grid=add(root,'section','','asset-management-widgets');grid.setAttribute('aria-label','Management center');
        const complete=coreComplete&&ready&&!loading&&!preview;
        const stock=aggregate?.stock??records.filter(available).length;
        const warrantyLoaded=complete&&!!hardwareRead&&!hardwarePending&&!!dellData&&!dellData.stale;
        const expired=warrantyLoaded?records.filter(r=>{const w=coverage(r);return w&&w.end<today;}).length:null;

        for(const group of primaryGroups){
          const card=add(grid,'article','','asset-management-widget');card.dataset.workspace=group.key;card.style.setProperty('--widget-accent',group.accent);
          const target=group.target??group.routes[0];
          const main=button(card,'',()=>go(target),'asset-widget-main');main.type='button';main.dataset.assetDestination=routes[target];
          const picture=add(main,'img','','asset-widget-picture');picture.src=new URL('./workspace-photos/'+group.key+'.webp',import.meta.url).href;picture.alt='';picture.loading='lazy';picture.decoding='async';
          const copy=add(main,'span','','asset-widget-copy');add(copy,'strong',group.label);add(copy,'small',group.key==='reports'&&!group.routes.includes(routes.indexOf('employee-reports'))?'Review equipment costs, monitor usage and plan replacements as permitted.':group.description);
          add(copy,'span',group.group?'Open '+sections[target]:group.action,'asset-widget-open');
          const links=add(card,'div','','asset-widget-links');
          const shortcut=(i)=>{const b=button(links,sections[i],()=>go(i),'asset-widget-shortcut');b.type='button';b.dataset.assetDestination=routes[i];return b;};
          const metric=(label,tone='')=>add(links,'span',label,'asset-widget-metric '+tone);
          if(group.key==='equipment'){
            metric(inventoryVisible?stock.toLocaleString()+' available':'Available inventory','stock');
            metric(expired===null?'Warranty review in Equipment':expired.toLocaleString()+' expired warranties',expired?'attention':'');
          }else if(group.key==='locations'){
            metric(directoryReady?reviewAssetCount.toLocaleString()+(reviewAssetCount===1?' device needs review':' devices need review'):'Location review in Locations',reviewAssetCount?'attention':'');
          }else if(group.key==='delta'){
            metric(reconciliationCount===null?'Review outstanding findings':reconciliationCount.toLocaleString()+' findings to review','attention');
          }else if(group.group){
            // The main card already opens the first authorized destination. Never repeat it as a shortcut.
            for(const i of group.routes)if(i!==target)shortcut(i);
          }
        }
      }
      return;
    }
    if(section==='Equipment'){
      cards.remove();
      if(equipmentPath){
        const {category,manufacturer,model}=equipmentPath;
        const all=equipmentScope(), filtered=filterAssets(all,{query:search.value,sort:'title'});
        const selected=model&&equipmentGroups(all)[0];
        const title=selected?.name||category||manufacturer;
        const panel=add(root,'article','','equipment-drill');
        const path=add(panel,'nav','','equipment-path');
        path.setAttribute('aria-label','Equipment drill-down');
        // Browse models already returns to the unfiltered model overview; use a noninteractive breadcrumb.
        add(path,'span','Equipment models');
        if(category){if(manufacturer||model)button(path,category,()=>setEquipmentPath({category}));else add(path,'span',category);}
        if(manufacturer){if(model)button(path,manufacturer,()=>setEquipmentPath({...(category?{category}:{}),manufacturer}));else add(path,'span',manufacturer);}
        if(selected)add(path,'span',selected.name);
        add(panel,'h2',title||'Equipment');
        const summary=equipmentWarranty(all,coverage,easternDayFormatter.format(new Date()));
        const counters=add(panel,'div','','equipment-summary');
        for(const [label,value,cls] of [['Total devices',all.length,'total'],['In warranty',summary.active,'active'],['Out of warranty',summary.expired,'expired'],['Warranty unknown',summary.unknown,'unknown']]){
          const metric=add(counters,'div','','equipment-metric '+cls);
          add(metric,'strong',hardwarePending&&cls!=='total'?'…':value.toLocaleString());add(metric,'span',label);
        }
        if(!model){
          const brands=counts(all,'manufacturer');
          if(!manufacturer&&brands.length>1){
            const choices=add(panel,'div','','equipment-brand-choices');
            for(const [brand,n] of brands)button(choices,(category==='iPhones'?'Apple':brand)+' · '+n,()=>setEquipmentPath({...(category?{category}:{}),manufacturer:brand}));
          }
          if(!category){
            const categories=counts(all.map(r=>({category:equipmentCategory(r)})),'category');
            if(categories.length>1){
              const choices=add(panel,'div','','equipment-brand-choices');
              for(const [label,n] of categories)button(choices,label+' · '+n,()=>setEquipmentPath({category:label,...(manufacturer?{manufacturer}:{})}));
            }
          }
          const groups=equipmentGroups(filtered);
          add(panel,'h3','Models · '+groups.length+(search.value.trim()?' matching':''));
          const grid=add(panel,'div','','equipment-model-grid');
          for(const group of groups){
            const b=button(grid,'',()=>setEquipmentPath({...equipmentPath,manufacturer:group.manufacturer,model:group.key}),'equipment-model-card');
            b.type='button';
            b.setAttribute('aria-label',group.name+' · '+group.items.length+' devices; view assigned devices');
            const stage=add(b,'div','','equipment-model-image');
            const fallback=add(stage,'span',group.name==='Model not recorded'?'Model not recorded':group.modelConflict||/surface pro go/i.test(group.name)?'Exact model needed':'Product image unavailable','equipment-photo-fallback');
            if(group.product){
              const img=add(stage,'img');img.alt=group.product.name;img.title=group.product.reference?'Reference product photo · configuration may vary':group.product.name;img.loading='lazy';img.referrerPolicy='no-referrer';
              fallback.hidden=true;
              showProductPhoto(img,group.product,()=>{img.hidden=true;fallback.hidden=false;});
            }
            const text=add(b,'div','','equipment-model-info');
            add(text,'small',group.manufacturer);
            add(text,'h4',group.name);
            if(group.modelConflict)add(text,'small',group.product?.identifierReference?'Photo follows model number; entered name differs':'Name and model identifier disagree','equipment-photo-note');
            else if(group.product?.chassis)add(text,'small','Chassis example · exact form factor not recorded','equipment-photo-note');
            else if(group.product?.family)add(text,'small','Family example · exact model not recorded','equipment-photo-note');
            else if(group.product?.reference)add(text,'small','Model reference · configuration may vary','equipment-photo-note');
            const count=add(text,'div','','equipment-model-total');add(count,'strong',group.items.length.toLocaleString());add(count,'span','devices');
            const w=equipmentWarranty(group.items,coverage,easternDayFormatter.format(new Date()));
            const coverageRow=add(text,'div','','equipment-model-warranty');
            for(const [label,n,cls] of [['In warranty',w.active,'active'],['Out of warranty',w.expired,'expired'],['Unknown',w.unknown,'unknown']]){
              const stat=add(coverageRow,'span','','equipment-warranty-stat '+cls);add(stat,'b',hardwarePending&&group.manufacturer==='Dell'?'…':String(n));add(stat,'small',label);
            }
            add(text,'span','View devices ›','equipment-view-link');
          }
          if(!groups.length)add(panel,'p','No matching models in this equipment group.');
        }else{
          add(panel,'h3','Individual devices · '+filtered.length);
        }
        return;
      }
      const pair=add(root,'div','','pair');
      for(const [key,title,values] of [['category','Asset Classification',counts(inventory.map(r=>({category:equipmentCategory(r)})),'category')],['manufacturer','Manufacturers',brands]]){
        const box=add(pair,'article');
        box.classList.add('fleet-distribution-card');
        add(box,'h2',title);
        renderDistributionPie(box,key,values);
      }
      if(missing.length){
        const box=add(root,'article');add(box,'h2','Classification review · '+missing.length);
        const grid=add(box,'div','','tiles');
        for(const r of missing){
          const b=button(grid,valid(r.tag)?'Asset '+r.tag:/contact/i.test(r.device)?'Placeholder · Review':r.device||'Missing asset tag',()=>showDetails(r));
          add(b,'small',[r.type,r.location].filter(Boolean).join(' · '));
          add(b,'small',['manufacturer','type'].filter(k=>r[k]==='Unclassified').join(' and ')+' missing');
        }
      }
      if(section==='Equipment'){
        const box=add(root,'article');add(box,'h2','Dell configuration coverage');
        if(admin&&!demo&&dellData&&ready&&!preview&&!loading)button(box,'Review Dell model conflicts',reviewDesktopIdentities);
        const group=add(box,'div','','tiles');
        for(const [name,items] of [['Imported specifications',dell.filter(r=>dellTag(r)&&hasSpec(r))],['Awaiting import',dell.filter(r=>dellTag(r)&&!hasSpec(r))],['Missing or invalid tag',dell.filter(r=>!dellTag(r))]]){
          const b=button(group,name,()=>drill(name,items));const pending=hardwarePending&&name!=='Missing or invalid tag';b.disabled=pending;add(b,'strong',pending?'…':items.length);
        }
        return;
      }
    }
    if(section!=='Lifecycle')return;
    cards.remove();
    const report=add(root,'div','','life-report');
    const warranty=lifeMode==='Warranty expirations';
    const rows=data.map(x=>({...x,year:warranty?Number(x.w?.end.slice(0,4))||0:x.due}));
    const unknown=rows.filter(x=>!x.year),dated=rows.filter(x=>x.year);
    const years=Array.from({length:5},(_,i)=>lifeStart+i);
    const groups=years.map(y=>rows.filter(x=>x.year===y));
    const period=groups.flat(),before=dated.filter(x=>x.year<lifeStart),after=dated.filter(x=>x.year>lifeStart+4);
    const total=items=>items.reduce((sum,x)=>sum+x.cost,0);
    const amount=items=>total(items)?money(total(items)):'—';
    const open=(label,items)=>demo?previewList(label,items):drill(label,items.map(x=>x.r));
    const count=(items,missing=unknown)=>items.length?String(items.length):missing.length?'—':'0';
    const title=add(report,'div','','life-heading');
    const caption=add(title,'div');
    add(caption,'small',demo?'DEMO   /   FICTIONAL EQUIPMENT & COSTS':'TRITON STONE GROUP   /   IT');
    add(caption,'h2',lifeMode+' · '+lifeStart+'–'+(lifeStart+4));
    const actions=add(title,'div','','life-tools');
    for(const mode of ['Planned replacements','Warranty expirations']){
      const b=button(actions,mode,()=>{lifeMode=mode;dashboard();saveNavigation()});
      b.setAttribute('aria-pressed',String(mode===lifeMode));
    }
    button(actions,'Print',()=>window.print());
    const kpis=add(report,'div','','life-kpis');
    function kpi(label,value,items,accent,note){
      const b=button(kpis,'',()=>open(label,items));
      b.style.cssText='--life-color:'+accent;b.disabled=!items.length;
      add(b,'span',label);add(b,'strong',value);add(b,'small',note);
    }
    const range=lifeStart+'–'+(lifeStart+4);
    kpi('Total equipment',String(rows.length),rows,'#68dbff','All locations');
    kpi(warranty?'Expiring':'Planned',count(period),period,'#63e3c0',range);
    kpi(warranty?'Warranty unknown':'Unscheduled',String(unknown.length),unknown,'#ffd08d',unknown.length?'Date missing':'All dates recorded');
    if(warranty){
      const ended=dated.filter(x=>x.w.end<today),review=dated.filter(x=>x.w.review<=today&&x.w.end>=today);
      kpi('Expired',String(ended.length),ended,'#ff96b1','Known warranties');
      kpi('Due for review',String(review.length),review,'#bcaaff','Within 180 days');
    }else{
      const priced=period.filter(x=>x.cost);
      kpi('Estimated spend',amount(period),period,'#bcaaff',period.length?priced.length+' of '+period.length+' priced':range+' · USD');
    }
    const chart=add(report,'article','','life-chart');
    const heading=add(chart,'div','','life-heading');
    add(heading,'h2',warranty?'Devices by warranty end year':'Devices by replacement year');
    const nav=add(heading,'div','','life-tools');
    button(nav,'Previous 5',()=>{lifeStart-=5;dashboard();saveNavigation()}).disabled=lifeStart<=1905;
    if(lifeStart!==base)button(nav,'Reset',()=>{lifeStart=base;dashboard();saveNavigation()});
    button(nav,'Next 5',()=>{lifeStart+=5;dashboard();saveNavigation()}).disabled=lifeStart>=2095;
    const annual=add(chart,'div','','life-annual');
    const peak=Math.max(1,...groups.map(g=>g.length));
    groups.forEach((items,i)=>{
      const year=String(years[i]),b=button(annual,'',()=>open(lifeMode+' · '+year,items),'life-year');
      b.disabled=!items.length;
      add(b,'span',year,'life-year-label');
      const bar=add(b,'span','','life-scale');
      add(bar,'strong',count(items));
      if(items.length){
        const col=add(bar,'i');col.style.height=74*items.length/peak+'%';col.style.background='linear-gradient('+colors[i]+',#365ab7)';
      }
      const unpriced=items.filter(x=>!x.cost).length;
      if(!warranty)add(b,'small',amount(items));
      if(unpriced&&!warranty)add(b,'small',unpriced+' unpriced','life-unpriced');
      b.title=year+' · '+(items.length?items.length+' devices':unknown.length?'No dates recorded':'0 devices');
      b.setAttribute('aria-label',b.title);
    });
    const foot=add(chart,'div','','life-foot');
    add(foot,'small',unknown.length?'—  No recorded forecast. Missing dates are excluded.':'All devices have a recorded date.');
    if(before.length)button(foot,'Before '+lifeStart+' · '+before.length,()=>open('Before '+lifeStart,before));
    if(after.length)button(foot,'After '+(lifeStart+4)+' · '+after.length,()=>open('After '+(lifeStart+4),after));
    const mix=add(report,'article','','life-mix');
    const mixHead=add(mix,'div','','life-heading');
    add(mixHead,'h2',unknown.length?'Missing dates by category':'Equipment by category');
    const chartRows=unknown.length?unknown:rows;
    const mixTypes=counts(chartRows.map(x=>x.r),'category');
    add(mixHead,'small',chartRows.length+' devices');
    stack(mix,mixTypes.map(([k,n])=>[k,n,tint(k)]));
    const legend=add(mix,'div','','life-legend');
    for(const [k,n] of mixTypes){
      const b=button(legend,'',()=>open((unknown.length?'Missing dates · ':'')+k,chartRows.filter(x=>x.r.category===k)));
      add(b,'i').style.background=tint(k);add(b,'span',k);add(b,'b',String(n));
    }
    const details=add(report,'details','','life-details');
    add(details,'summary','Lifecycle reports');
    details.open=lifeExpanded;
    details.ontoggle=()=>{if(details.isConnected)lifeExpanded=details.open};
    const controls=add(details,'div','','life-tools');
    for(const [label,key] of [['Equipment type','category'],['Form factor','type'],['Model','modelGroup'],['Location','location'],['Manufacturer','manufacturer']]){
      const b=button(controls,label,()=>{lifeGroup=key;lifeExpanded=true;dashboard();saveNavigation()});
      b.setAttribute('aria-pressed',String(lifeGroup===key));
    }
    const wrap=add(details,'div','','life-scroll');
    const table=add(wrap,'table'),head=add(add(table,'thead'),'tr');
    const groupLabel={category:'Equipment type',type:'Form factor',modelGroup:'Model',location:'Location',manufacturer:'Manufacturer'}[lifeGroup];
    for(const label of [groupLabel,...years,'Other years','Unknown','Total'])add(head,'th',String(label));
    const body=add(table,'tbody');
    for(const [name] of counts(inventory,lifeGroup)){
      const tr=add(body,'tr'),subset=rows.filter(x=>(x.r[lifeGroup]||'Unclassified')===name);
      const missing=subset.filter(x=>!x.year);
      add(tr,'th',name==='Unclassified'&&lifeGroup==='location'?'Missing location':name);
      const buckets=[...years.map(y=>subset.filter(x=>x.year===y)),subset.filter(x=>x.year&&!years.includes(x.year)),missing,subset];
      buckets.forEach((items,i)=>{
        const label=[...years,'Other years','Unknown','All'][i];
        const b=button(add(tr,'td'),i<6?count(items,missing):String(items.length),()=>open(name+' · '+label,items));
        b.disabled=!items.length;
      });
    }
    add(details,'small',warranty?'Warranty expiration triggers a review. It does not schedule a replacement.':'Each device counts once. Totals include only recorded replacement prices.');
    add(report,'small',demo?'DEMO · Sample data only':'As of '+new Date().toLocaleDateString('en-US',{dateStyle:'medium'})+' · '+(preview?'Previous inventory':loading?'Refreshing inventory':'IT Assets'),'life-asof');
  }
  function equipmentScope(){
    if(!equipmentPath)return records.filter(inActiveInventory);
    const {category,manufacturer,model}=equipmentPath;
    return records.filter(r=>inActiveInventory(r)&&(!category||equipmentCategory(r)===category||category==='Phones'&&r.category==='Phones')&&(!manufacturer||r.manufacturer===manufacturer)&&(!model||equipmentModelKey(r)===model));
  }
  function setEquipmentPath(path){
    if(section!=='Equipment'||mode==='assets'){go(1,true,null,path);return;}
    cancelSearchRedraw();saveNavigation(false);navGeneration++;equipmentPath=path;limit=8;search.value='';
    draw();saveNavigation();header.scrollIntoView({block:'start'});
  }
  function exploreBy(key,value){
    if(section==='Equipment'){
      setEquipmentPath({[key]:value});
      return;
    }
    if(section==='Dashboard'&&!canReadEquipment)return;
    if(section==='Dashboard'&&(key==='manufacturer'||key==='category')){
      const label=key==='category'&&value==='Phones'?'Phones':value;
      setEquipmentPath({[key]:label});return;
    }
    go(4);
    selectors[key].value=value;draw();saveNavigation(false);
  }
  style.textContent+=`
/* Asset dashboard: three existing summary charts, five permission-aware workspaces. */
#view .mdl-roster .asset-workspace-navigation[hidden],#view .mdl-roster .inventory-available[hidden],#view .mdl-roster .asset-workspace-navigation>[hidden]{display:none!important}
#view .mdl-roster .asset-workspace-navigation{display:flex;justify-content:flex-start;gap:8px;overflow:visible}
#view .mdl-roster .asset-workspace-navigation button{flex:0 1 auto;min-height:42px;padding:8px 16px}
#view .mdl-roster .asset-workspace-navigation select{max-width:100%;min-height:42px;border:1px solid #53749a;border-radius:8px;background:#1c3756;color:#e5f2ff;padding:8px 12px}
#view .mdl-roster .inventory-quick-access.asset-search-only{grid-template-columns:minmax(0,1fr)}
#view .mdl-roster.asset-dashboard-view .asset-sticky-controls{position:static;box-shadow:none;padding:4px 0;gap:0}
#view .mdl-roster .asset-management-widgets{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:1fr;gap:12px;margin-top:14px;align-items:stretch}
#view .mdl-roster .asset-management-widget{display:flex;flex-direction:column;min-width:0;padding:0;border:1px solid #466b91;border-radius:13px;background:linear-gradient(145deg,#223e60,#172f4c);box-shadow:0 5px 16px #07182d45;overflow:hidden;transition:border-color .15s,box-shadow .15s}
#view .mdl-roster .asset-widget-main{display:flex;flex-direction:column;align-items:stretch;gap:0;flex:1;width:100%;min-width:0;padding:0;background:none;border:0;border-radius:0;box-shadow:none;color:#f4f8ff;text-align:left;white-space:normal;transform:none;overflow:hidden}
#view .mdl-roster .asset-widget-picture{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:center 58%;background:#10243c;border-bottom:1px solid #426488;flex:none}
#view .mdl-roster .asset-management-widget[data-workspace="equipment"] .asset-widget-picture{object-position:center 73%}
#view .mdl-roster .asset-management-widget[data-workspace="locations"] .asset-widget-picture{object-position:center 37%}
#view .mdl-roster .asset-management-widget[data-workspace="delta"] .asset-widget-picture{object-position:center 56%}
#view .mdl-roster .asset-widget-copy{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:12px 13px;flex:1;min-width:0}
#view .mdl-roster .asset-widget-main strong{font-size:17px;line-height:1.2;overflow-wrap:anywhere;display:block;color:#f6faff}
#view .mdl-roster .asset-widget-main small{display:block;color:#cbdcf0;font-size:13px;line-height:1.4;font-weight:400}
#view .mdl-roster .asset-widget-open{color:var(--widget-accent);font-size:12px;font-weight:750;margin-top:auto;padding-top:5px;display:block}
#view .mdl-roster .asset-widget-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-content:start;padding:10px 12px 12px;border-top:1px solid #456181;min-height:92px}
#view .mdl-roster .asset-widget-shortcut{min-width:0;min-height:36px;padding:6px 8px;font-size:12px;font-weight:650;color:#e1edfd;background:#142b45;border:1px solid #456586;border-radius:7px;white-space:normal;text-align:left;box-shadow:none;transform:none;overflow-wrap:anywhere;line-height:1.25}
#view .mdl-roster .asset-widget-shortcut:only-child,#view .mdl-roster .asset-widget-metric:only-child{grid-column:1/-1}
#view .mdl-roster .asset-widget-metric{display:flex;align-items:center;min-width:0;padding:6px 4px;font-size:12px;line-height:1.3;color:#cbdcf0;overflow-wrap:anywhere}
#view .mdl-roster .asset-widget-metric.stock{color:#83f3be}
#view .mdl-roster .asset-widget-metric.attention{color:#ffd089}
#view .mdl-roster .active-fleet-note{margin-top:auto}
#view .mdl-roster .asset-sticky-controls .it-subtabs button[aria-pressed=true]:disabled{opacity:1;cursor:default}
#view .mdl-roster .asset-widget-shortcut.stock{color:#83f3be}
#view .mdl-roster .asset-widget-shortcut.attention{color:#ffd089}
#view .mdl-roster .asset-widget-main:focus-visible{outline:2px solid var(--widget-accent);outline-offset:-3px}
#view .mdl-roster .asset-widget-shortcut:focus-visible{outline:2px solid var(--widget-accent);outline-offset:2px}
#view .mdl-roster .asset-management-widget:focus-within,#view .mdl-roster .asset-management-widget:hover{border-color:var(--widget-accent);box-shadow:0 5px 18px #07182d60}
#view .mdl-roster .asset-widget-main:hover .asset-widget-open{text-decoration:underline;text-underline-offset:3px}
#view .mdl-roster .asset-sticky-controls .it-subtabs:not([hidden]){display:flex;flex-wrap:wrap;overflow:visible;gap:5px;width:100%;box-sizing:border-box}
#view .mdl-roster .asset-sticky-controls .it-subtabs button{flex:1 1 145px;white-space:normal;min-width:0;min-height:40px;line-height:1.3;text-align:center;overflow-wrap:anywhere}
#view .mdl-roster .asset-workspace-guide{display:grid;gap:4px;padding:12px 14px;border:1px solid #41688d;border-left:3px solid #78c9f8;border-radius:9px;background:#142c46;min-width:0}
#view .mdl-roster .asset-workspace-guide[hidden]{display:none!important}
#view .mdl-roster .asset-workspace-guide strong{font-size:14px;color:#e9f5ff}
#view .mdl-roster .asset-guide-prompt{color:#a8d7ff;font-size:12px;font-weight:700}
#view .mdl-roster .employee-reports-panel{display:grid;gap:12px;min-width:0;padding:16px;border:1px solid #41688d;border-radius:12px;background:#142c46;color:#e9f5ff}
#view .mdl-roster .employee-reports-panel h2,#view .mdl-roster .employee-reports-panel p{margin:0}
#view .mdl-roster .employee-reports-panel label{display:grid;gap:6px;font-weight:700}
#view .mdl-roster .employee-reports-panel input{width:100%;min-width:0;min-height:44px;box-sizing:border-box;padding:10px;border:1px solid #6b8eaf;border-radius:8px;background:#102438;color:#e9f5ff}
#view .mdl-roster .employee-report-list{display:grid;gap:8px}
#view .mdl-roster .employee-report-person{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;padding:12px;background:#203e5e;border:1px solid #426488;border-radius:8px;flex-wrap:wrap}
#view .mdl-roster .employee-report-person>div{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
#view .mdl-roster .employee-report-person small{color:#d2e4f4}
#view .mdl-roster .employee-report-person button{min-height:44px;max-width:100%;white-space:normal}
#view .mdl-roster .asset-workspace-guide p{margin:0;color:#cddff0;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
#view .mdl-roster .asset-workspace-guide[data-workspace="locations"]{border-left-color:#6ee7b7}
#view .mdl-roster .asset-workspace-guide[data-workspace="delta"]{border-left-color:#fbbf24}
#view .mdl-roster .asset-workspace-guide[data-workspace="reports"]{border-left-color:#c4b5fd}
#view .mdl-roster .asset-workspace-guide[data-workspace="admin"]{border-left-color:#cbd5e1}
#view .mdl-roster .location-review-list{scroll-margin-top:150px}
@container(max-width:740px){#view .mdl-roster .asset-management-widgets{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container(max-width:680px){#view .mdl-roster .asset-widget-copy{padding:10px}#view .mdl-roster .asset-widget-main strong{font-size:15px}#view .mdl-roster .asset-widget-main small{font-size:12px}#view .mdl-roster .asset-widget-links{grid-template-columns:minmax(0,1fr);padding:8px;min-height:0}#view .mdl-roster .asset-widget-shortcut{min-height:44px;width:100%}#view .mdl-roster .asset-workspace-navigation select{flex:1 1 120px;min-width:0}#view .mdl-roster .asset-workspace-navigation{flex-wrap:wrap}#view .mdl-roster .asset-workspace-guide{padding:9px 11px}}
@media(max-width:340px){#view .mdl-roster .asset-management-widgets{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:reduce){#view .mdl-roster .asset-management-widget{transition:none}}
@media print{#view .mdl-roster .asset-workspace-guide{display:none!important}}
/* Equipment Intelligence: same data and permissions, denser read-only presentation. */
#view .mdl-roster .equipment-quick-toolbar[hidden],#view .mdl-roster .equipment-quick-columns[hidden],#view .mdl-roster .equipment-quick-legend[hidden],#view .mdl-roster .quick-filter-field[hidden]{display:none!important}
#view .mdl-roster .equipment-quick-toolbar{min-width:0;border:1px solid #376b98;border-radius:12px;background:linear-gradient(135deg,#102e4d,#0b1c31);box-shadow:0 0 15px #31c9ff12;overflow:hidden}
#view .mdl-roster .equipment-quick-toolbar-head{display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:10px 12px;border-bottom:1px solid #2f5476;min-width:0}
#view .mdl-roster .equipment-quick-toolbar-head>strong{font-size:17px;color:#f0f9ff;margin-right:auto}
#view .mdl-roster :is(.equipment-category-tabs,.equipment-layout-toggle){display:flex;align-items:center;flex-wrap:wrap;gap:5px;min-width:0}
#view .mdl-roster :is(.equipment-category-tabs,.equipment-layout-toggle) button{min-height:34px;padding:7px 10px;border:1px solid #365c80;border-radius:8px;background:#132d49;color:#d8e9f8;font-size:12px;font-weight:650;box-shadow:none;white-space:normal}
#view .mdl-roster :is(.equipment-category-tabs,.equipment-layout-toggle) button[aria-pressed=true]{background:linear-gradient(135deg,#1272c3,#04b7de);border-color:#6de8ff;color:#fff;box-shadow:0 0 11px #15c5fd50}
#view .mdl-roster .equipment-service-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:8px;padding:9px 12px;min-width:0}
#view .mdl-roster .quick-filter-field{display:block;min-width:0}
#view .mdl-roster .quick-sr-label{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#view .mdl-roster .equipment-service-filters select,#view .mdl-roster .equipment-service-filters button{box-sizing:border-box;min-width:0;width:100%;min-height:38px;padding:7px 10px;border:1px solid #426e99;border-radius:7px;background:#102943;color:#e7f7ff;font-size:12px;font-weight:650;box-shadow:none}
#view .mdl-roster .equipment-service-filters button:hover{background:#1a4d76}
#view .mdl-roster .equipment-quick-columns{display:none}
#view .mdl-roster .equipment-quick-list{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0;padding:9px}
#view .mdl-roster .equipment-quick-list .equipment-intel-row{box-sizing:border-box;min-width:0;margin:0;border:1px solid #347eaa;border-radius:12px;box-shadow:0 0 0 1px #2cb9ef13,inset 0 0 24px #1886bc12,0 4px 13px #060e1c55;background:linear-gradient(120deg,#102b45,#0a1d31);padding:12px;gap:10px;color:#f3f9ff}
#view .mdl-roster .equipment-quick-list .equipment-intel-row:hover{border-color:#5ddcff;box-shadow:0 0 10px #19c8ed38}
#view .mdl-roster .equipment-intel-row :is(.equipment-intel-assignment,.equipment-intel-device,.equipment-intel-identifiers,.equipment-intel-specs,.mdl-device-actions){min-width:0;overflow-wrap:anywhere}
#view .mdl-roster .equipment-intel-row .equipment-intel-specs strong{font-size:15px;line-height:1.35;color:#f1f9ff}
#view .mdl-roster .equipment-intel-row small{font-size:12px;line-height:1.38;color:#c4d9ec}
#view .mdl-roster .equipment-intel-row .equipment-intel-assignment .mdl-person-link{font-size:14px;line-height:1.3;font-weight:750;color:#effbff}
#view .mdl-roster .equipment-assignment-pill{display:inline-flex;align-items:center;margin-top:7px;padding:3px 8px;border:1px solid #4d748c;border-radius:99px;background:#20394d;color:#d5e6f3;font-size:11px;font-weight:750;line-height:1.4}
#view .mdl-roster .assignment-assigned{border-color:#2ba875;background:#103e32;color:#a1f5c8}
#view .mdl-roster .assignment-stock{border-color:#c9913e;background:#49371a;color:#ffde99}
#view .mdl-roster .assignment-historical{border-color:#b77a85;background:#422b3c;color:#ffc0c9}
#view .mdl-roster .equipment-intel-row .asset-quick-photo{width:70px;height:82px;flex-basis:70px;border:1px solid #50779c;background:radial-gradient(ellipse at 50% 45%,#284d71,#0e2339)}
#view .mdl-roster .equipment-intel-row[data-category="Phones"] .asset-quick-photo{height:105px}
#view .mdl-roster .equipment-intel-row .mdl-device-actions button{min-height:38px;border:1px solid #327cad;border-radius:7px;background:linear-gradient(135deg,#153f68,#0d2b47);color:#edfaff;font-weight:700;box-shadow:none;font-size:12px}
#view .mdl-roster .equipment-intel-row .mdl-device-actions button:hover{border-color:#75e5ff;background:#1a527b}
#view .mdl-roster .asset-quick-chip[data-integration="cell"]{--brand:#35c9ff;--surface:#083750;--border:#1b92c8}
#view .mdl-roster .asset-quick-chip[data-integration="cell"][data-api-pending="true"]{--state:#ff48d7;--border:#ff32cc;box-shadow:0 0 11px #ff32cc77,inset 0 0 15px #ff32cc24}
#view .mdl-roster .asset-quick-chip[data-integration="cell"][data-api-pending="true"] b{color:#ff65df!important;text-shadow:0 0 7px #ff32cc88;font-weight:850}
#view .mdl-roster .asset-quick-chip[data-integration="mdm"]{--brand:#c6a4ff;--surface:#311d52;--border:#9061d6}
#view .mdl-roster .asset-quick-chip[data-integration="apple"]{--brand:#ff8796;--surface:#4a192a;--border:#d5576d}
#view .mdl-roster .equipment-quick-list .asset-quick-evidence{width:100%;box-sizing:border-box;gap:6px;margin:0;min-width:0}
#view .mdl-roster .equipment-quick-list .asset-quick-chip{min-width:0;max-width:none;padding:6px;box-shadow:inset 0 0 13px #0b122333;border-color:var(--border);border-top:2px solid var(--brand)}
#view .mdl-roster .equipment-quick-list .asset-quick-label{font-size:11px;font-weight:750;line-height:1.25}
#view .mdl-roster .equipment-quick-list .asset-quick-chip b{font-size:12px;line-height:1.3;overflow-wrap:anywhere}
#view .mdl-roster .equipment-quick-list .asset-quick-note{font-size:10.5px;line-height:1.35}
#view .mdl-roster .equipment-quick-list .equipment-connection-unavailable{font-size:12px;color:#ffde99}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"user device" "services services" "ids actions";align-items:start}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)[data-evidence="false"]{grid-template-areas:"user device" "ids actions"}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.equipment-intel-assignment{grid-area:user}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.equipment-intel-device{grid-area:device}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.asset-quick-evidence{grid-area:services;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
@container (min-width:760px){#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.asset-quick-evidence{grid-template-columns:repeat(4,minmax(0,1fr))}}
@container (min-width:1060px){#view .mdl-roster .equipment-quick-list.equipment-card-layout>.equipment-intel-row:not(.employee-device-row)>.asset-quick-evidence{grid-template-columns:repeat(2,minmax(0,1fr))}}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.equipment-intel-identifiers{grid-area:ids}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.mdl-device-actions{grid-area:actions;grid-template-columns:1fr}
#view .mdl-roster .equipment-quick-pagination{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:9px;padding:9px 12px;min-width:0}
#view .mdl-roster .equipment-quick-shown{font-size:12px;color:#c7daef;margin-right:auto}
#view .mdl-roster .equipment-quick-legend{display:flex;flex-wrap:wrap;align-items:center;gap:7px 16px;padding:9px 12px;border-top:1px solid #315777;background:#0d2239;color:#c8dbed;font-size:11px}
#view .mdl-roster .equipment-quick-legend span{display:inline-flex;align-items:center;gap:5px}
#view .mdl-roster .equipment-quick-legend span::before{content:'';width:9px;height:9px;border-radius:50%;background:currentColor}
#view .mdl-roster .quick-legend-positive{color:#9cf2bf}
#view .mdl-roster .quick-legend-attention{color:#ffd88a}
#view .mdl-roster .quick-legend-negative{color:#ff9ba9}
#view .mdl-roster .quick-legend-neutral{color:#bac8db}
#view .mdl-roster .equipment-quick-legend small{font-size:11px;color:#b9cbdc}
@container (min-width:1060px){
 #view .mdl-roster .equipment-quick-columns:not([hidden]),#view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row){grid-template-columns:minmax(0,1.15fr) minmax(0,1.8fr) minmax(0,1.4fr) minmax(100px,.9fr);gap:8px}
 #view .mdl-roster .equipment-quick-columns:not([hidden]){display:grid;padding:10px 21px;color:#d8f2ff;font-size:12px;font-weight:750;border-top:1px solid #315777;border-bottom:1px solid #315777;background:#0b233b}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row){grid-template-areas:"user device ids actions" "services services services services";align-items:start}
 #view .mdl-roster .equipment-quick-columns.without-evidence:not([hidden]),#view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row)[data-evidence="false"]{grid-template-columns:minmax(0,1.15fr) minmax(0,1.8fr) minmax(0,1.4fr) minmax(100px,.9fr)}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row)[data-evidence="false"]{grid-template-areas:"user device ids actions"}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row)>.asset-quick-evidence{align-items:stretch}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row) .asset-quick-chip{display:grid;align-content:start;justify-items:center;text-align:center;gap:4px;border-left-width:1px;border-top-width:2px;padding:8px 5px}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row) .asset-quick-chip svg{margin:0;width:25px;height:23px}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row) .equipment-intel-device{border-right:1px solid #315777;padding-right:8px}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row:not(.employee-device-row) .equipment-intel-identifiers{border-left:1px solid #315777;padding-left:8px}
 #view .mdl-roster .equipment-card-layout{grid-template-columns:repeat(2,minmax(0,1fr))}
 #view .mdl-roster .equipment-card-layout>.employee-result-card{grid-column:1/-1}
}
@container (max-width:620px){
 #view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row){grid-template-columns:minmax(0,1fr);grid-template-areas:"user" "device" "services" "ids" "actions";gap:11px;padding:11px}
 #view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)[data-evidence="false"]{grid-template-areas:"user" "device" "ids" "actions"}
 #view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.asset-quick-evidence{grid-template-columns:repeat(2,minmax(0,1fr))}
 #view .mdl-roster .equipment-quick-list>.equipment-intel-row:not(.employee-device-row)>.mdl-device-actions{grid-template-columns:repeat(2,minmax(0,1fr))}
 #view .mdl-roster .equipment-quick-toolbar-head{padding:9px;gap:8px}
 #view .mdl-roster .equipment-category-tabs{width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 #view .mdl-roster .equipment-service-filters{padding:9px;grid-template-columns:repeat(2,minmax(0,1fr))}
 #view .mdl-roster .equipment-quick-list{padding:6px}
}
/* Universal equipment cards in employee groups and modal stock lists. */
#view .mdl-roster .equipment-dialog-list{container-type:inline-size;min-width:0;border:0;padding:8px}
#view .mdl-roster .employee-result-card{display:grid;grid-template-columns:minmax(0,1fr);background:#0c2238;border-color:#376b98;color:#edf8ff}
#view .mdl-roster .employee-card-identity{background:#12344e;padding:12px;border-bottom:1px solid #376b98}
#view .mdl-roster .employee-card-identity :is(button,small,b){color:#e5f5ff}
#view .mdl-roster .employee-card-devices{border:0}
#view .mdl-roster .intune-sync-health{margin:7px 0 2px;font-size:12px;line-height:1.5;overflow-wrap:anywhere;color:#d9e7fb}
#view .mdl-roster .intune-sync-health[data-tone="positive"]{color:#81e8ae}
#view .mdl-roster .intune-sync-health[data-tone="attention"]{color:#ffcf71}
#view .mdl-roster .intune-review-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr));gap:10px;margin:12px 0}
#view .mdl-roster .intune-review-tile{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;padding:12px;text-align:left;background:#123151;color:#e6f3ff;border:1px solid #527a9c;border-radius:10px;white-space:normal;overflow-wrap:anywhere}
#view .mdl-roster .intune-review-tile strong{font-size:23px;color:#72c6ff}
#view .mdl-roster .intune-review-tile small{font-size:12px;color:#c3d8ea}
#view .mdl-roster .intune-health-panel .mdl-actions{display:flex;gap:10px;flex-wrap:wrap}
#view .mdl-roster .asset-quick-chip[data-integration="intune"]{--brand:#72a8ff;--surface:#162f59;--border:#487de0}
#view .mdl-roster .asset-quick-chip[data-integration="intune"] svg path{fill:currentColor;stroke:none}
/* Vendor marks are independent of integration evidence status. */
#view .mdl-roster .asset-integration-brand{display:block;width:34px;height:34px;flex:0 0 34px;object-fit:contain;box-sizing:border-box;background:transparent;border:0;border-radius:0;box-shadow:none;padding:0;margin:0;align-self:start}
#view .mdl-roster .asset-quick-chip[data-integration="cell"] .asset-cell-indicator{display:inline-block;width:20px;height:16px;vertical-align:-3px;margin:0 0 0 5px;color:var(--state)}
#view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row .asset-quick-chip .asset-integration-brand{justify-self:center}
@media(max-width:560px){#view .mdl-roster .asset-integration-brand{width:30px;height:30px;flex-basis:30px}}
#view .mdl-roster .asset-quick-chip.asset-quick-tone-muted{--surface:#202b3a;--border:#526273;--state:#c2cbd6}
#view .mdl-roster a.asset-quick-chip{cursor:pointer;text-decoration:none;color:#f4f8ff;transition:border-color .15s,box-shadow .15s}
#view .mdl-roster a.asset-quick-chip:hover,#view .mdl-roster a.asset-quick-chip:focus-visible{border-color:var(--brand);box-shadow:0 0 12px color-mix(in srgb,var(--brand) 28%,transparent);outline:2px solid var(--brand);outline-offset:1px}
#view .mdl-roster .asset-quick-launch{display:block;margin-top:2px;font-size:10.5px;font-weight:750;line-height:1.3;color:var(--brand);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}

#view .mdl-roster dialog.employee-quick-detail[open]{width:min(1120px,95vw);max-width:1120px;border:1px solid #4e9fce;background:#0d223a;color:#eaf7ff}
#view .mdl-roster dialog.employee-quick-detail>.mdl-detail-heading{background:linear-gradient(125deg,#16395a,#0d2440);border-bottom:1px solid #4385a9;color:#f0faff}
#view .mdl-roster dialog.employee-quick-detail>.mdl-detail-heading h2{color:#f0faff}
#view .mdl-roster dialog.employee-quick-detail>.employee-quick-body{background:#0d223a;color:#eaf7ff;min-width:0}
#view .mdl-roster dialog.employee-quick-detail>.employee-quick-body h3{color:#d5efff}
#view .mdl-roster .equipment-quick-list>.equipment-intel-row>.asset-quick-evidence{min-width:0;grid-column:auto;grid-area:services}
#view .mdl-roster .equipment-quick-list .equipment-intel-row .mdl-identity{grid-column:auto;grid-area:device}
#view .mdl-roster .equipment-quick-list .equipment-intel-row .mdl-device-actions{grid-column:auto;grid-area:actions}
@container (min-width:1060px){
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row .asset-quick-chip{display:flex;align-items:center;text-align:left;gap:6px;padding:6px}
 #view .mdl-roster .equipment-quick-list:not(.equipment-card-layout)>.equipment-intel-row .asset-quick-chip svg{width:20px;height:22px;flex-basis:20px}
}
@media(max-width:560px){
 #view .mdl-roster .equipment-dialog-list{padding:4px}
 #view .mdl-roster dialog.employee-quick-detail[open]{width:96vw;max-width:96vw;box-sizing:border-box}
}
/* Available Inventory uses the same dark command-center color system, without
   changing its filters, stock computation, access checks or scroll mechanics. */
#view .mdl-roster dialog.stock-finder[open]{border:1px solid #4e9fce;border-radius:14px;background:#0d223a;color:#eaf7ff;box-shadow:0 0 38px #1ec9fa28,0 18px 55px #030a14b0}
#view .mdl-roster dialog.stock-finder>.mdl-detail-heading{background:linear-gradient(125deg,#16395a,#0d2440);border-bottom:1px solid #4385a9;padding:20px 24px;color:#f0faff}
#view .mdl-roster dialog.stock-finder>.mdl-detail-heading h2{color:#f0faff}
#view .mdl-roster dialog.stock-finder>.mdl-detail-heading button{background:#173e64;border:1px solid #4f93bc;color:#f0faff}
#view .mdl-roster dialog.stock-finder>.stock-finder-controls{background:#112c48;color:#eaf7ff;border-bottom:1px solid #32638b}
#view .mdl-roster dialog.stock-finder .stock-finder-filters label{color:#cfe6f8}
#view .mdl-roster dialog.stock-finder .stock-finder-filters select{background:#0e253b;border-color:#427ba4;color:#f0faff;color-scheme:dark}
#view .mdl-roster dialog.stock-finder>.stock-finder-body{background:radial-gradient(ellipse at 10% 0%,#163b59,#0a1c30 65%);color:#eaf7ff;scrollbar-color:#477a9d #102b47}
#view .mdl-roster dialog.stock-finder .stock-finder-summary{background:#102a43;border-color:#397da5;border-radius:11px;box-shadow:0 0 13px #32b6e51c}
#view .mdl-roster dialog.stock-finder .stock-kpi{border-color:#315976;background:linear-gradient(135deg,#153a55,#102942)}
#view .mdl-roster dialog.stock-finder .stock-kpi span{color:#d3eafd}
#view .mdl-roster dialog.stock-finder .stock-kpi strong{color:#6ee3ff;font-size:32px}
#view .mdl-roster dialog.stock-finder .stock-kpi small,#view .mdl-roster dialog.stock-finder .stock-subtle{color:#b9cede}
#view .mdl-roster dialog.stock-finder :is(.stock-transfer,.stock-devices){background:#102841;border:1px solid #37668b;border-radius:10px}
#view .mdl-roster dialog.stock-finder .stock-section-head{background:#12334f;border-bottom:1px solid #37668b}
#view .mdl-roster dialog.stock-finder .stock-section-head h3{color:#e5f4ff;font-size:15px}
#view .mdl-roster dialog.stock-finder :is(.stock-branch-row,.stock-device-row){border-color:#2d506d}
#view .mdl-roster dialog.stock-finder .stock-branch-main{background:linear-gradient(115deg,#102c47,#10243c)}
#view .mdl-roster dialog.stock-finder .stock-branch-main:hover{background:#143650}
#view .mdl-roster dialog.stock-finder .stock-branch-info>strong,#view .mdl-roster dialog.stock-finder .stock-device-row strong{color:#eaf7ff}
#view .mdl-roster dialog.stock-finder .stock-branch-info>small,#view .mdl-roster dialog.stock-finder .stock-device-row small{color:#c1d6e8}
#view .mdl-roster dialog.stock-finder .stock-type-list{gap:5px;min-width:0}
#view .mdl-roster dialog.stock-finder .stock-type-pill{padding:3px 7px;border:1px solid #3c6888;border-radius:6px;background:#173b55;color:#cde8fc;font-size:11px;font-weight:650;line-height:1.35}
#view .mdl-roster dialog.stock-finder .stock-type-pill[data-type="phones"]{border-color:#2daac9;background:#123e51;color:#92eaff}
#view .mdl-roster dialog.stock-finder .stock-type-pill[data-type="tablets"]{border-color:#775ec4;background:#30284f;color:#d8c9ff}
#view .mdl-roster dialog.stock-finder .stock-type-pill[data-type="laptops"]{border-color:#3a9476;background:#163d38;color:#9eeacb}
#view .mdl-roster dialog.stock-finder .stock-location-count{color:#71e5b2}
#view .mdl-roster dialog.stock-finder .stock-inline-devices{background:#0a2036;border-color:#32638b}
#view .mdl-roster dialog.stock-finder button:not(.mdl-detail-heading button){background:linear-gradient(135deg,#19486d,#112f4e);border-color:#4b8eb6;color:#e7f9ff;box-shadow:none}
#view .mdl-roster dialog.stock-finder button:not(.mdl-detail-heading button):hover{background:#205b80;border-color:#79d9fa}
#view .mdl-roster dialog.stock-finder button:disabled{opacity:.45}
#view .mdl-roster dialog.stock-finder .stock-local-result{background:#122e49;border-color:#38688b;border-left-color:#6b92b4}
#view .mdl-roster dialog.stock-finder .stock-local-result.stock-positive{background:#10382f;border-left-color:#46c28a}
#view .mdl-roster dialog.stock-finder .stock-local-result.stock-transfer-result{background:#3b3020;border-left-color:#eab965}
#view .mdl-roster dialog.stock-finder .stock-local-result :is(strong,p,small){color:#e6f3ff}
@media(max-width:600px){
 #view .mdl-roster dialog.stock-finder>.mdl-detail-heading{padding:14px 12px}
 #view .mdl-roster dialog.stock-finder .stock-kpi strong{font-size:24px}
 #view .mdl-roster dialog.stock-finder .stock-kpi span,#view .mdl-roster dialog.stock-finder .stock-kpi small{font-size:11px;overflow-wrap:anywhere}
 #view .mdl-roster dialog.stock-finder .stock-finder-filters{grid-template-columns:minmax(0,1fr)}
 #view .mdl-roster dialog.stock-finder .stock-finder-filters button{grid-column:auto;justify-self:stretch;min-height:36px}
}
`;
  function recordQuickStatus(r){return !inActiveInventory(r)?'historical':available(r)?'stock':hasAssignee(r)?'assigned':'unassigned';}
  let quickSnapshotGeneration=-1,quickSnapshotResults={},quickSnapshotPending=new Set();
  function syncQuickSnapshotGeneration(){
    if(quickSnapshotGeneration!==loadGeneration){quickSnapshotGeneration=loadGeneration;quickSnapshotResults={};quickSnapshotPending=new Set();intuneHealth.hidden=true;intuneHealth.textContent='';}
  }
  function quickRead(kind){
    syncQuickSnapshotGeneration();
    const generation=loadGeneration;
    if(Object.hasOwn(quickSnapshotResults,kind))return Promise.resolve(quickSnapshotResults[kind]);
    return (kind==='carrier'?readAttEvidence():kind==='mdm'?readWorkspaceEvidence():kind==='intune'?readIntuneEvidence():readAppleEvidence()).then(result=>{
      if(!signal.aborted&&generation===loadGeneration&&admin&&ready&&!preview&&!loading){quickSnapshotResults[kind]=result;}
      return result;
    });
  }
  function quickFilterSnapshots(match){
    syncQuickSnapshotGeneration();
    let pending=false,unavailable=false;
    for(const kind of ['carrier','mdm','intune','abm']){
      if(!match[kind])continue;
      if(loading){pending=true;continue;}if(!ready||preview){unavailable=true;continue;}
      if(Object.hasOwn(quickSnapshotResults,kind)){unavailable ||= !quickSnapshotResults[kind]||!!quickSnapshotResults[kind]?.errorCode;continue;}
      pending=true;
      if(quickSnapshotPending.has(kind))continue;
      quickSnapshotPending.add(kind);const generation=loadGeneration;
      void quickRead(kind).then(()=>{if(signal.aborted||generation!==loadGeneration)return;quickSnapshotPending.delete(kind);draw();});
    }
    return {pending,unavailable};
  }
  // Shared card: all individual equipment views retain the same five regions.
  // Permission checks and source readers belong to the mounted roster.
  function renderUniversalEquipmentCard(record,{people,serialCounts,beforeOpen=()=>{},personLink=true}={}){
    const row=node('div','','mdl-result equipment-intel-row'),
      identity=node('span','','mdl-identity equipment-intel-device'),
      asset=node('span','','equipment-intel-specs'),
      assignment=node('span','','equipment-intel-assignment'),
      ids=node('span','','equipment-intel-identifiers');
    row.dataset.category=record.category||'';
    const meta=quickMetadata(record);
    const today=easternDayFormatter.format(new Date());
    if(hasAssignee(record)){
      const name=record.employeeName||record.person;
      if(personLink){
        const devices=people||devicesForPerson(record),person=node('button',name,'mdl-person-link');
        person.type='button';person.setAttribute('aria-label','View devices for '+name);
        person.onclick=()=>{beforeOpen();openAssignedDevices(record,devices);};
        assignment.append(person);
        if(devices.length>1)assignment.append(node('small',devices.length+' assigned devices'));
      }else assignment.append(node('strong',name));
      if(record.employeeReview)assignment.append(node('small','Identity needs review','employee-review-note'));
    }else assignment.append(node('strong','Unassigned'));
    const location=directoryMatch(record.location);
    assignment.append(node('small',location.branch&&!location.possible?(location.branch.branchName||record.location):record.location||'Location missing'));
    const lifecycle=recordQuickStatus(record),labels={assigned:'Assigned',stock:'In stock',unassigned:'Unassigned',historical:'Retired / disposed'};
    assignment.append(node('span',labels[lifecycle],'equipment-assignment-pill assignment-'+lifecycle));
    if(record.status&&fold(record.status)!==fold(labels[lifecycle]))assignment.append(node('small',record.status,'mdl-device-status'));
    asset.append(node('strong',record.model||record.device||record.type||'Equipment'),node('small',[record.manufacturer,record.type].filter(Boolean).join(' · ')));
    const number=displayPhone(record.phone);
    asset.append(node('small','Phone · '+(number||'Not recorded')),node('small','OS · '+(meta.os||'Not recorded')),node('small','Storage · '+(meta.storage||'Not recorded')),node('small','RAM · '+(meta.ram||'Not recorded')),node('small','Color · '+(meta.color||'Not recorded')));
    identity.append(quickPhoto(record),asset);
    ids.append(node('strong','Asset '+(valid(record.tag)?record.tag:'—')),node('small',(record.manufacturer==='Dell'?'Service tag ':'Serial ')+(valid(record.serial)?record.serial:'—')));
    if(admin){
      ids.append(node('small','IMEI · '+(/^\d{14,16}$/.test(String(record.imei||''))?record.imei:'Not recorded')),node('small','EID · '+(validEid(record.eid)?record.eid:'Not recorded')));
    }
    const end=coverage(record)?.end;
    ids.append(node('small','Warranty · '+(end?(end<today?'Expired ':'Expires ')+end:'Unknown')),node('small','In service · '+(meta.inService||'Not recorded')));
    const details=node('button','Details','mdl-open'),historyButton=node('button','Audit history','mdl-open mdl-audit-open');
    details.type=historyButton.type='button';
    details.setAttribute('aria-label','Details for '+record.title);historyButton.setAttribute('aria-label','Audit history for '+record.title);
    details.onclick=()=>{beforeOpen();void showDetails(record);};
    historyButton.onclick=()=>{beforeOpen();void showDetails(record,'Audit history');};
    const actions=node('span','','mdl-device-actions');actions.append(details,historyButton);
    row.append(assignment,identity);attachQuickEvidence(row,record,serialCounts);row.append(ids,actions);
    return row;
  }
  function draw(){
    // Background requests can finish while typing; let the scheduled draw use
    // the latest data rather than rebuilding the list during the keystroke.
    if(searchRedrawTimer!==null)return;
    const generation=++drawGeneration;
    list.inert=false;list.removeAttribute('aria-busy');
    const stock=demo?0:(!records.length&&cachedSummary?cachedSummary.stock:records.filter(available).length);
    availableCount.textContent=demo||loading&&!records.length&&!cachedSummary?'—':String(stock);
    availableButton.disabled=demo||!records.length;
    availableButton.setAttribute('aria-label',demo?'Available inventory disabled in demo':loading&&!records.length&&!cachedSummary?'Available inventory loading':'Available inventory · '+stock+' available devices');
    availableButton.dataset.inStock=String(stock>0);
    equipmentViews.hidden=section!=='Equipment'||demo;
    // Fleet totals stay independent of the search and advanced filters.
    if(!equipmentViews.hidden){
      const active=records.filter(inActiveInventory);
      const models=new Set(active.map(equipmentModelKey));
      const count=n=>!records.length&&(loading||!ready)?'…':n.toLocaleString();
      browseModels.textContent='Browse models ('+count(models.size)+')';
      activeDevices.textContent='Active Devices ('+count(active.length)+')';
      retiredDevices.textContent='Retired & disposed ('+count(records.length-active.length)+')';
    }
    browseModels.setAttribute('aria-pressed',String(mode!=='assets'));activeDevices.setAttribute('aria-pressed',String(mode==='assets'&&!scope?.historical));
    retiredDevices.setAttribute('aria-pressed',String(!!scope?.historical));
    const unfiltered=!scope&&!equipmentPath&&!search.value.trim()&&!Object.entries(selectors).some(([k,input])=>k!=='sort'&&input.value);
    browseModels.disabled=mode==='overview'&&unfiltered;activeDevices.disabled=mode==='assets'&&unfiltered;retiredDevices.disabled=!!scope?.historical&&!search.value.trim();
    advanced.hidden=mode!=='assets'||demo;
    const activeFilters=Object.entries(selectors).filter(([k,input])=>k!=='sort'&&input.value).length;
    advanced.firstChild.textContent='Filters and sorting'+(activeFilters?' · '+activeFilters+' active':'');
    quickToolbar.hidden=true;quickColumns.hidden=true;quickLegend.hidden=true;
    if(demo){availableButton.hidden=true;quickAccess.classList.add('asset-search-only');overview.hidden=false;explorer.hidden=controls.hidden=manager.hidden=sources.hidden=true;status.textContent='';dashboard();return}
    if((canReviewDelta&&section==='Delta')||(admin&&!impersonatorReadOnly&&['Utilization Review','Employee Equipment Reports'].includes(section))){overview.hidden=false;explorer.hidden=controls.hidden=manager.hidden=sources.hidden=true;search.hidden=true;availableButton.hidden=true;status.textContent='';dashboard();if(section==='Employee Equipment Reports')void ensureEmployees();return;}
    const searching=!!search.value.trim(),scoped=section==='Equipment'&&!!equipmentPath,results=searching||mode==='assets'||(scoped&&!!equipmentPath.model);
    overview.hidden=(!scoped&&searching)||mode!=='overview';
    search.placeholder=scope?.historical?'Search retired and disposed devices…':scoped?'Search within selected equipment…':section==='Equipment'||section==='Dashboard'?'Search IT assets…':'Search IT assets across locations…';
    availableButton.hidden=scoped||section!=='Equipment'||!canReadEquipment;
    quickAccess.classList.toggle('asset-search-only',availableButton.hidden);
    quickAccess.classList.toggle('equipment-scoped-search',scoped);
    sources.hidden=searching||mode!=='sources';
    explorer.hidden=!results;
    const quickView=section==='Equipment'&&results;
    quickToolbar.hidden=!quickView;quickLegend.hidden=!results;
    list.classList.toggle('equipment-quick-list',results);list.classList.toggle('equipment-card-layout',quickView&&quickLayout==='cards');
    for(const field of evidenceFields)field.hidden=!admin;
    if(!admin||preview||loading)intuneHealth.hidden=true;
    if(quickView){const fleet=scope?.historical?records.filter(r=>!inActiveInventory(r)):scoped?equipmentScope():records.filter(inActiveInventory);quickTitle.textContent='Equipment inventory ('+fleet.length.toLocaleString()+')';for(const [value,b] of categoryBtns){const n=!value?fleet.length:fleet.filter(r=>value==='__other__'?!regularCategories.includes(r.category):r.category===value).length;const label=!value?'All equipment':value==='__other__'?'Other':value;b.textContent=label+' ('+n.toLocaleString()+')';b.setAttribute('aria-pressed',String(selectors.category.value===value));}for(const [value,b] of layoutBtns)b.setAttribute('aria-pressed',String(quickLayout===value));}
    manager.hidden=section!=='Locations'||searching||!manageLocations;
    controls.hidden=mode!=='assets';
    if(!overview.hidden&&section==='Dashboard'){status.textContent='';dashboard();return;}
    requestViewData();
    const match=filters();
    const today=easternDayFormatter.format(new Date());
    const warrantyMatches=r=>{if(!match.warranty)return true;const end=coverage(r)?.end;return match.warranty===(end?(end<today?'expired':'active'):'unknown');};
    // Resolve lifecycle at draw time so refreshed and edited records move between views.
    const candidates=scope?.historical?records.filter(r=>!inActiveInventory(r))
      :scoped?equipmentScope()
      :scope&&!searching?records.filter(r=>scope.items.has(rowId(r)))
      :section==='Equipment'&&(!searching||mode==='assets')?records.filter(inActiveInventory):records;
    const currentQuick=quickView?match:{...match,assignmentStatus:'',carrier:'',mdm:'',intune:'',abm:''};
    const filterProblem=admin&&quickView?quickFilterSnapshots(currentQuick):{pending:false,unavailable:false};
    const uniqueSerials=new Map();
    if(admin&&results)for(const r of records){const key=workspaceSerial(r.serial);uniqueSerials.set(key,(uniqueSerials.get(key)||0)+1);}
    const matchesQuick=r=>{
      const status=currentQuick.assignmentStatus,carrier=currentQuick.carrier;
      if(status&&recordQuickStatus(r)!==status)return false;
      if(!admin)return true;
      if(carrier&&attQuickLook(r,displayPhone(r.phone),quickSnapshotResults.carrier,attPortalIndex()).tone!==carrier)return false;
      const id=workspaceSerial(r.serial),unique=/^[A-Z0-9-]{4,64}$/.test(id)&&uniqueSerials.get(id)===1;
      if(currentQuick.mdm&&snapshotQuickLook('mdm',r,quickSnapshotResults.mdm,unique,true).filter!==currentQuick.mdm)return false;
      if(currentQuick.intune&&intuneQuickLook(r,quickSnapshotResults.intune,intunePortalIndex()).filter!==currentQuick.intune)return false;
      if(currentQuick.abm&&snapshotQuickLook('apple',r,quickSnapshotResults.abm,unique,appleAsset(r)).filter!==currentQuick.abm)return false;
      return true;
    };
    const visible=filterProblem.pending?[]:filterAssets(candidates.filter(r=>
      (!match.category||(match.category==='__other__'?!regularCategories.includes(r.category):r.category===match.category))&&(!match.modelGroup||r.modelGroup===match.modelGroup)&&warrantyMatches(r)&&matchesQuick(r)),match);
    quickShown.textContent=filterProblem.pending?'Loading service evidence…':visible.length.toLocaleString()+' matching equipment';
    if(visible.length&&limit>visible.length)limit=Math.ceil(visible.length/8)*8;
    const showAll=searching||!!scope?.showAll;
    const page=assetResultWindow(visible,limit,showAll);
    status.textContent=filterProblem.pending?'Loading service evidence…':results?(scope&&(scope.historical||!searching)?scope.title+' · ':'')+visible.length+' matching assets'+(filterProblem.unavailable?' · Service snapshot unavailable':'')+(match.warranty&&hardwarePending?' · Warranty data is still loading':''):'';
    if(loading&&!records.length){
      status.textContent=searching?'Search ready. Matches will appear as inventory arrives.':'';
      if(section==='Dashboard'&&!overview.hidden){dashboard();return}
      const welcome=node('div','','first-inventory');
      for(const name of ['Equipment','Manufacturers','Locations']){
        const block=node('div');block.append(node('strong',name),node('i'),node('i'),node('i'));welcome.append(block);
      }
      overview.replaceChildren(welcome);
      return;
    }
    if(!overview.hidden)dashboard();
    rosterStatus.textContent = sourceNotes.join(' · ')+(employeeDirectoryState==='unavailable'?' · Employee directory unavailable; only conservative name matches applied.':'');
    list.replaceChildren();
    for(const element of quickPhotoPending.keys())if(!element.isConnected){quickPhotoObserver?.unobserve(element);quickPhotoPending.delete(element);}
    const groupByEmployee=!scoped&&!!(scope?.personKey&&!searching||searching&&employeeSearchMatcher(records,search.value));
    quickColumns.hidden=!results||groupByEmployee||(quickView&&quickLayout==='cards')||!visible.length;
    quickColumns.replaceChildren(...['User / location','Equipment details','Asset & identifiers','Actions'].map(label=>node('span',label)));
    const grouped=new Map();
    const deviceGroups=new Map(),scopedDeviceGroups=new Map();
    const personKey=r=>r.employeeKey||'raw:'+employeeNameKey(r.person);
    const collect=(items,map)=>{for(const r of items){if(!hasAssignee(r))continue;const key=personKey(r),group=map.get(key)||[];group.push(r);map.set(key,group);}};
    if(results){collect(records,deviceGroups);if(scoped)collect(equipmentScope(),scopedDeviceGroups);}
    const devicesInDraw=(r,onlyScoped=false)=>(onlyScoped?scopedDeviceGroups:deviceGroups).get(personKey(r))||[];
    if(groupByEmployee)for(const record of page.rows){const key=record.employeeKey||record.person;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(record)}
    const tasks=[];
    if(results){
      if(groupByEmployee){
        const groups=[...grouped.values()].sort((a,b)=>(a[0].employeeName||a[0].person).localeCompare(b[0].employeeName||b[0].person));
        for(const group of groups){
          let devices;
          const record=group[0],all=devicesInDraw(record);
          tasks.push(fragment=>{
          const card=node('article','','employee-result-card');
          const identity=node('div','','employee-card-identity');
          const person=node('button',record.employeeName||record.person,'mdl-person-link');
          person.type='button';person.setAttribute('aria-label','View devices for '+(record.employeeName||record.person));
          person.onclick=()=>openAssignedDevices(record,all);
          identity.append(person);
          const locations=record.employeeLocation||[...new Set(all.map(r=>directoryMatch(r.location).branch?.code||r.location).filter(Boolean))].join(' · ');
          if(locations)identity.append(node('small',locations));
          identity.append(node('b',all.length+' '+(all.length===1?'device':'devices'),'employee-device-count'));
          if(group.length!==all.length)identity.append(node('small',group.length+' matching current filters'));
          if(record.employeeReview)identity.append(node('small',record.employeeReview,'employee-review-note'));
          devices=node('div','','employee-card-devices equipment-quick-list equipment-dialog-list');
          card.append(identity,devices);
          fragment.append(card);
        });
          // Even one employee may own dozens of devices. Batch each card,
          // rather than constructing an entire employee's cards in one task.
          for(const item of group)tasks.push(()=>devices.append(renderUniversalEquipmentCard(item,{people:all,serialCounts:uniqueSerials})));
        }
      }else for(const record of page.rows)tasks.push(fragment=>fragment.append(renderUniversalEquipmentCard(record,{people:devicesInDraw(record,scoped),serialCounts:uniqueSerials})));
    }
    // Keep all results (including employee groups) but progressively attach
    // them. Limit each batch by both elapsed time and item count so typing,
    // scrolling, and navigation can interleave with the render.
    if(tasks.length){
      let cursor=0;
      list.setAttribute('aria-busy','true');
      const renderBatch=()=>{
        if(signal.aborted||generation!==drawGeneration)return;
        const start=performance.now(),fragment=document.createDocumentFragment();
        let batch=0;
        do{tasks[cursor++](fragment);batch++;}while(cursor<tasks.length&&batch<4&&performance.now()-start<5);
        list.append(fragment);
        if(cursor<tasks.length)setTimeout(renderBatch,16);else list.removeAttribute('aria-busy');
      };
      renderBatch();
    }
    if (results && !visible.length) list.append(node('p', filterProblem.pending?'Loading service evidence…':filterProblem.unavailable?'No matching assets. One or more service snapshots are unavailable; clear the service filter to see all devices.':'No matching assets. Clear a filter or try another identifier.', 'mdl-empty'));
    previous.hidden=!results||!page.previous;
    previous.onclick=()=>{limit-=8;draw()};
    if(visible.length&&results){quickShown.textContent='Showing '+(showAll?'1–'+visible.length:((page.page-1)*8+1)+'–'+Math.min(page.page*8,visible.length))+' of '+visible.length.toLocaleString()+' matching devices';}
    if(visible.length&&results)rosterStatus.textContent+=showAll?' · Showing all '+visible.length+' matching devices':' · Page '+page.page+' of '+page.pages;
    more.hidden = !results || !page.next;
  }

  function detailsGroup(body, title, fields) {
    body.append(node('h3', title));
    const dl = node('dl');
    for (const [label, text] of fields) {
      const item = node('div');
      item.append(node('dt', label), node('dd', text || 'Not recorded'));
      dl.append(item);
    }
    body.append(dl);
  }

  const detailProduct = record => equipmentProduct(record)||equipmentPhotoReference(record);
  const hasDeviceViewer = record => Boolean(detailProduct(record));

  // Reuse the curated model imagery, not an image of the assigned physical unit.
  // Load only when near the viewport; large fleet searches must stay responsive.
  let quickPhotoObserver;
  const quickPhotoPending=new Map();
  function quickPhoto(record){
    const product=detailProduct(record),box=node('span','','asset-quick-photo');
    const type=/phone/i.test(record.type)?'phone':/tablet/i.test(record.type)?'tablet':/laptop/i.test(record.type)?'laptop':'equipment';
    const placeholder=node('span','','asset-quick-photo-placeholder '+type);
    placeholder.setAttribute('aria-hidden','true');box.append(placeholder);
    box.title='Model photo unavailable';
    if(!product||equipmentModelConflict(record))return box;
    const img=node('img','','asset-quick-photo-image');
    img.alt=product.name+' model reference';img.loading='lazy';img.decoding='async';
    box.title=product.name+' · reference image, not the assigned unit';
    box.append(img);
    const load=()=>showProductPhoto(img,product,()=>{img.remove();box.title='Model photo unavailable';});
    if(typeof IntersectionObserver==='undefined'){queueMicrotask(load);return box;}
    if(!quickPhotoObserver){
      quickPhotoObserver=new IntersectionObserver(entries=>{
        for(const entry of entries){
          if(!entry.target.isConnected||entry.isIntersecting){
            const callback=quickPhotoPending.get(entry.target);
            quickPhotoObserver.unobserve(entry.target);quickPhotoPending.delete(entry.target);
            if(entry.target.isConnected&&entry.isIntersecting&&!signal.aborted)callback?.();
          }
        }
      },{rootMargin:'180px'});
      signal.addEventListener('abort',()=>{quickPhotoObserver.disconnect();quickPhotoPending.clear();},{once:true});
    }
    quickPhotoPending.set(box,load);quickPhotoObserver.observe(box);
    return box;
  }

  function photoLink(record) {
    if (hasDeviceViewer(record)) return null;
    const product = exactProductPhoto(record);
    if (!product) return null;
    const link = node('div','','asset-photo-source');
    const photo = node('img','','asset-reference-photo');
    photo.alt = product.name;
    photo.loading = 'lazy';
    showProductPhoto(photo,product,()=>link.remove());
    link.append(photo);
    return link;
  }

  function modelLookup(record) {
    const doc=verifiedModelDocumentation(record,fromDell(record));
    if(!doc)return null;
    const link=node('a','Manufacturer documentation · '+doc.name,'asset-model-lookup');
    link.href=doc.url;link.target='_blank';link.rel='noopener noreferrer';return link;
  }

  let assignmentRoster;
  function loadAssignmentRoster() {
    if(assignmentRoster)return assignmentRoster;
    assignmentRoster=readEmployeeDirectory({getToken,account,userId},signal).then(rows=>{
      employeeDirectory=rows;employeeDirectoryState='ready';
      return new Map(rows.map(row=>[fold(row.name),row.name]));
    }).catch(error=>{assignmentRoster=undefined;employeeDirectoryState='unavailable';throw error});
    return assignmentRoster;
  }

  // Private normalized carrier evidence is read only on demand by the existing
  // administrator, once per inventory generation. No carrier credentials, public
  // data files, background polling or account mutations are used here.
  let attEvidenceRead=null,attEvidenceGeneration=-1,attIndexRecords=null,attIndexVersion=-1,attIndex=null;
  function attPortalIndex(){
    if(attIndexRecords!==records||attIndexVersion!==version){attIndexRecords=records;attIndexVersion=version;attIndex=indexAttPortalIdentifiers(records);}
    return attIndex;
  }
  function readAttEvidence(){
    if(!admin||demo||!ready||loading||preview||signal.aborted)return Promise.resolve(null);
    const generation=loadGeneration;
    if(attEvidenceRead&&attEvidenceGeneration===generation)return attEvidenceRead;
    attEvidenceGeneration=generation;
    attEvidenceRead=(async()=>{
      try{
        const res=await graph(sharedPath('Dell Sync')+'/att-wireless-snapshot.json',await getToken(false));
        if(res.status===404)return {pending:true};
        if(!res.ok)throw Error('Carrier evidence unavailable');
        const url=new URL((await res.json())['@microsoft.graph.downloadUrl']);
        if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com')||url.username||url.password)throw Error('Unexpected download location');
        const reply=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
        if(!reply.ok)throw Error('Carrier evidence unavailable');
        const result=parseAttSnapshot(await reply.json());
        if(signal.aborted||generation!==loadGeneration||!admin||preview||!ready||loading)return null;
        return result;
      }catch{return null}
    })();
    return attEvidenceRead;
  }
  let workspaceEvidenceRead=null, workspaceEvidenceGeneration=-1;
  const workspaceSerial=value=>typeof value==='string'?value.trim().toUpperCase():'';
  const workspaceMobile=r=>/phone|tablet|ipad|iphone|android|mobile/i.test([r.type,r.model,r.title].join(' '));
  function readWorkspaceEvidence(){
    if(!admin||demo||!ready||loading||preview||signal.aborted)return Promise.resolve(null);
    const generation=loadGeneration;
    if(workspaceEvidenceRead&&workspaceEvidenceGeneration===generation)return workspaceEvidenceRead;
    workspaceEvidenceGeneration=generation;
    workspaceEvidenceRead=(async()=>{
      try{
        const res=await graph(sharedPath('Dell Sync')+'/workspace-one-snapshot.json',await getToken(false));
        if(!res.ok)throw Error('Snapshot unavailable');
        const url=new URL((await res.json())['@microsoft.graph.downloadUrl']);
        if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com'))throw Error('Unexpected download location');
        const reply=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
        if(!reply.ok)throw Error('Snapshot unavailable');
        const data=await reply.json(),time=Date.parse(data?.refreshedUtc);
        if(data?.schema!==1||data.source!=='workspace-one'||!Number.isFinite(time)||time>Date.now()+300000||!data.devices||typeof data.devices!=='object'||Array.isArray(data.devices)||Object.keys(data.devices).length>10000)throw Error('Invalid device snapshot');
        if(signal.aborted||generation!==loadGeneration)return null;
        return {data,time,stale:Date.now()-time>48*3600000};
      }catch{return null}
    })();
    return workspaceEvidenceRead;
  }
  function attachWorkspaceEvidence(panel,record){
    if(!admin||demo||!ready||preview||!valid(record.serial))return;
    const mobile=workspaceMobile(record),serial=workspaceSerial(record.serial);
    if(!/^[A-Z0-9-]{4,64}$/.test(serial))return;
    const evidence=node('div');
    evidence.hidden=!mobile;
    if(mobile)evidence.append(node('p','Workspace ONE · checking private inventory snapshot…'));
    panel.append(evidence);
    const generation=loadGeneration;
    void readWorkspaceEvidence().then(result=>{
      if(!evidence.isConnected||signal.aborted||generation!==loadGeneration||!admin||preview)return;
      evidence.replaceChildren();
      if(!result){if(mobile)evidence.append(node('p','Workspace ONE · snapshot unavailable'));return;}
      const devices=result.data.devices,match=Object.hasOwn(devices,serial)?devices[serial]:null;
      if(!match||match.serialNumber!==serial){if(mobile)evidence.append(node('p','Workspace ONE · no exact serial match in the latest snapshot'));return;}
      evidence.hidden=false;
      if(records.filter(r=>workspaceSerial(r.serial)===serial).length!==1){evidence.append(node('p','Workspace ONE · duplicate portal serial; review required'));return;}
      const safe=value=>typeof value==='string'?value.slice(0,100):'';
      const wsImei=safe(match.imei),localImei=String(record.imei||'').trim();
      const mismatch=/^[0-9]{14,16}$/.test(wsImei)&&/^[0-9]{14,16}$/.test(localImei)&&wsImei!==localImei;
      detailsGroup(evidence,'Workspace ONE · read-only evidence',[
        ['Enrollment',safe(match.enrollmentStatus)||'Not reported'],['Ownership',safe(match.ownership)||'Not reported'],['Platform',safe(match.platform)||'Not reported'],['Model',safe(match.model)||'Not reported'],['IMEI',wsImei||'Not reported'],['Last reported',safe(match.lastSeen)||'Not reported'],['Snapshot',new Date(result.time).toLocaleString()+(result.stale?' · refresh overdue':'')]
      ]);
      if(mismatch)evidence.append(node('p','IMEI differs from portal record; review before changing inventory.'));
      evidence.append(node('p','Exact serial match. Management evidence only; no asset assignment, stock status or cellular service changes.'));
    });
  }
  let appleEvidenceRead=null, appleEvidenceGeneration=-1;
  const appleAsset=r=>r.manufacturer==='Apple'||/\b(?:Apple|iPhone|iPad|MacBook|iMac|Mac mini|Mac Pro)\b/i.test([r.manufacturer,r.type,r.model,r.title].join(' '));
  function readAppleEvidence(){
    if(!admin||demo||!ready||loading||preview||signal.aborted)return Promise.resolve(null);
    const generation=loadGeneration;
    if(appleEvidenceRead&&appleEvidenceGeneration===generation)return appleEvidenceRead;
    appleEvidenceGeneration=generation;
    appleEvidenceRead=(async()=>{
      try{
        const res=await graph(sharedPath('Dell Sync')+'/apple-business-snapshot.json',await getToken(false));
        if(!res.ok)throw Error('Snapshot unavailable');
        const url=new URL((await res.json())['@microsoft.graph.downloadUrl']);
        if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com'))throw Error('Unexpected download location');
        const reply=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
        if(!reply.ok)throw Error('Snapshot unavailable');
        const data=await reply.json(),time=Date.parse(data?.refreshedUtc);
        if(data?.schema!==1||data.source!=='apple-business'||!Number.isFinite(time)||time>Date.now()+300000||!data.devices||typeof data.devices!=='object'||Array.isArray(data.devices)||Object.keys(data.devices).length>10000)throw Error('Invalid Apple snapshot');
        if(signal.aborted||generation!==loadGeneration)return null;
        return {data,time,stale:Date.now()-time>48*3600000};
      }catch{return null}
    })();
    return appleEvidenceRead;
  }
  function attachAppleEvidence(panel,record){
    if(!admin||demo||!ready||preview||!appleAsset(record)||!valid(record.serial))return;
    const serial=workspaceSerial(record.serial);
    if(!/^[A-Z0-9-]{4,64}$/.test(serial))return;
    const evidence=node('div');
    evidence.append(node('p','Apple Business Manager · checking private device registry…'));
    panel.append(evidence);
    const generation=loadGeneration;
    void readAppleEvidence().then(result=>{
      if(!evidence.isConnected||signal.aborted||generation!==loadGeneration||!admin||preview)return;
      evidence.replaceChildren();
      if(!result){evidence.append(node('p','Apple Business Manager · snapshot unavailable'));return;}
      const devices=result.data.devices,match=Object.hasOwn(devices,serial)?devices[serial]:null;
      if(!match||match.serialNumber!==serial){evidence.append(node('p','Apple Business Manager · no exact serial match in the latest registry snapshot'));return;}
      if(records.filter(r=>workspaceSerial(r.serial)===serial).length!==1){evidence.append(node('p','Apple Business Manager · duplicate portal serial; review required'));return;}
      const safe=value=>typeof value==='string'?value.slice(0,100):'';
      const imeis=Array.isArray(match.imeis)?match.imeis.filter(x=>typeof x==='string'&&/^[0-9]{14,16}$/.test(x)).slice(0,6):[];
      const localImei=String(record.imei||'').trim();
      detailsGroup(evidence,'Apple Business Manager · read-only evidence',[
        ['Registry status',safe(match.status)||'Not reported'],['Model',safe(match.model)||'Not reported'],['Product family',safe(match.productFamily)||'Not reported'],['Product type',safe(match.productType)||'Not reported'],['Added to organization',safe(match.addedToOrgDateTime)||'Not reported'],['Released from organization',safe(match.releasedFromOrgDateTime)||'Not reported'],['IMEI',imeis.join(' · ')||'Not reported'],['Snapshot',new Date(result.time).toLocaleString()+(result.stale?' · refresh overdue':'')]
      ]);
      if(imeis.length&&/^[0-9]{14,16}$/.test(localImei)&&!imeis.includes(localImei))evidence.append(node('p','IMEI differs from portal record; review before changing inventory.'));
      evidence.append(node('p','Exact serial match. Apple registry evidence is not live MDM enrollment, cellular service or an automatic change to inventory.'));
    });
  }
  let intuneEvidenceRead=null,intuneEvidenceGeneration=-1,intuneIndexRecords=null,intuneIndexVersion=-1,intuneIndex=null;
  function intunePortalIndex(){
    if(intuneIndexRecords!==records||intuneIndexVersion!==version){intuneIndexRecords=records;intuneIndexVersion=version;intuneIndex=indexPortalIdentifiers(records);}
    return intuneIndex;
  }
  function readIntuneEvidence(interactive=false){
    if(!admin||!getIntuneToken||demo||!ready||loading||preview||signal.aborted)return Promise.resolve(null);
    const generation=loadGeneration;
    if(!interactive&&intuneEvidenceRead&&intuneEvidenceGeneration===generation)return intuneEvidenceRead;
    if(intuneEvidenceGeneration!==generation){intuneConnect.disabled=false;intuneConnect.textContent='Connect Intune as admin';}
    intuneEvidenceGeneration=generation;intuneConnect.hidden=true;
    intuneEvidenceRead=(async()=>{
      let scheduled=null;
      if(!interactive){
        try{
          scheduled=await readIntuneSnapshot({fetcher:fetch,signal,getMetadata:async()=>graph(sharedPath('Dell Sync')+'/intune-snapshot.json',await getToken(false))});
        }catch{ /* preserve existing interactive read-only fallback */ }
        if(signal.aborted||generation!==loadGeneration||!admin||preview)return null;
        if(scheduled){intuneConnect.hidden=!scheduled.stale;return scheduled;}
      }
      try{
        const result=await readIntuneInventory({fetcher:fetch,getToken:getIntuneToken,signal,interactive});
        if(signal.aborted||generation!==loadGeneration||!admin||preview)return null;
        intuneConnect.hidden=true;return result;
      }catch(error){
        if(signal.aborted||generation!==loadGeneration||!admin||preview)return null;
        intuneConnect.hidden=false;return intuneReadError(error);
      }
    })().then(result=>{
      if(!signal.aborted&&generation===loadGeneration&&admin&&!preview){
        const h=intuneEvidenceHealth(result);intuneHealth.textContent='Intune · '+h.label+' · '+h.note;intuneHealth.dataset.tone=h.tone;intuneHealth.hidden=false;
      }
      return result;
    });
    return intuneEvidenceRead;
  }
  intuneConnect.onclick=()=>{
    if(!admin||!getIntuneToken||demo||preview||signal.aborted)return;
    const generation=loadGeneration;intuneConnect.disabled=true;intuneConnect.textContent='Connecting…';
    void readIntuneEvidence(true).then(result=>{
      if(signal.aborted||generation!==loadGeneration)return;
      syncQuickSnapshotGeneration();quickSnapshotResults.intune=result;
      intuneConnect.textContent='Connect Intune as admin';intuneConnect.disabled=false;intuneConnect.hidden=!!result&&!result.errorCode&&!result.stale;draw();
    });
  };
  function attachIntuneEvidence(panel,record){
    if(!admin||!getIntuneToken||demo||!ready||preview||signal.aborted)return;
    const evidence=node('div');evidence.append(node('p','Microsoft Intune · checking private read-only evidence…'));panel.append(evidence);
    const generation=loadGeneration;
    const paint=result=>{
      if(!evidence.isConnected||signal.aborted||generation!==loadGeneration||!admin||preview)return;
      const lookup=intuneQuickLook(record,result,intunePortalIndex()),d=lookup.match;
      evidence.replaceChildren();
      const status=node('p','Microsoft Intune · '+lookup.value);evidence.append(status);
      if(lookup.note)evidence.append(node('p',lookup.note));
      const health=intuneEvidenceHealth(result);evidence.append(node('p',health.label+' · '+health.note));
      const exact=intuneDeviceHref(d?.id);
      if(exact){const link=node('a','Open exact device in Microsoft Intune ↗');link.href=exact;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';evidence.append(link);}
      if(!result||result.errorCode||result.stale){
        const connect=node('button','Connect Intune as admin');connect.type='button';connect.onclick=()=>{
          connect.disabled=true;
          void readIntuneEvidence(true).then(updated=>{if(signal.aborted||generation!==loadGeneration)return;syncQuickSnapshotGeneration();quickSnapshotResults.intune=updated;paint(updated);});
        };evidence.append(connect);
      }
      if(d)detailsGroup(evidence,'Intune · read-only evidence',[
        ['Enrollment date',d.enrolledDateTime],['Last sync',d.lastSyncDateTime],['Compliance',d.complianceState],['Ownership',d.managedDeviceOwnerType],['Management channel',d.managementAgent],['Registration state',d.deviceRegistrationState],['Operating system',[d.operatingSystem,d.osVersion].filter(Boolean).join(' ')],['Model',d.model]
      ]);
    };
    void quickRead('intune').then(paint);
  }
  // Compact read-only evidence for search and stock rows. Cached snapshot readers
  // keep the existing admin-only access boundary and avoid per-device requests.
  function attachQuickEvidence(parent,record,serialCounts){
    const allowed=admin&&!demo&&ready&&!preview&&!signal.aborted;
    const apple=appleAsset(record);
    const number=displayPhone(record.phone);
    const strip=node('div','','asset-quick-evidence');
    const verification=node('details','','asset-quick-verification');
    const verificationBody=node('div','','asset-quick-verification-grid');
    verification.append(node('summary','Verification details'),verificationBody);
    verification.hidden=true;
    const notes=new Map();
    const updateNote=(kind,note)=>{
      const entry=notes.get(kind);
      entry.querySelector('.asset-quick-note').textContent=note||'';
      entry.hidden=!note;
      verification.hidden=![...notes.values()].some(item=>!item.hidden);
    };
    const finish=()=>{strip.append(verification);parent.append(strip);};
    const row=(kind,label,value,tone='neutral',note='',bars='unknown')=>{
      const shortcut=consoleShortcut(kind,record,number,allowed&&(kind!=='apple'||apple));
      const chip=node('a','','asset-quick-chip asset-quick-tone-'+tone);
      chip.href=shortcut.href;chip.target='_blank';chip.rel='noopener noreferrer';chip.referrerPolicy='no-referrer';
      chip.dataset.integration=kind;chip.dataset.bars=bars;
      const brand=node('img','','asset-integration-brand');
      brand.src=new URL(kind+'.svg?v=transparent-270102',integrationBrandBase).href;
      brand.alt='';brand.width=30;brand.height=30;brand.decoding='async';
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
      icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
      icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','2');
      icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');
      if(kind==='cell'){
        icon.setAttribute('viewBox','0 0 32 26');
        for(const [i,h] of [5,10,16,22].entries()){
          const bar=document.createElementNS('http://www.w3.org/2000/svg','rect');
          bar.setAttribute('x',String(2+i*7));bar.setAttribute('y',String(24-h));
          bar.setAttribute('width','5');bar.setAttribute('height',String(h));bar.setAttribute('rx','1');
          bar.setAttribute('class','asset-cell-bar');icon.append(bar);
        }
        if(bars==='off'){path.setAttribute('d','M2 3L30 24');path.setAttribute('class','asset-cell-slash');icon.append(path);}
        if(bars==='unknown'){const mark=document.createElementNS('http://www.w3.org/2000/svg','text');mark.setAttribute('x','22');mark.setAttribute('y','11');mark.setAttribute('class','asset-cell-question');mark.textContent='?';icon.append(mark);}
        icon.setAttribute('aria-label','Recorded service availability, not radio signal strength');chip.title='Recorded cellular availability, not live signal strength';
      }
      const copy=node('div');const labelEl=node('span',label,'asset-quick-label');
      if(kind==='cell'){icon.classList.add('asset-cell-indicator');labelEl.append(icon);}
      copy.append(labelEl,node('b',value));
      const entry=node('div','','asset-quick-verification-item');
      entry.dataset.verification=kind;
      entry.append(node('strong',label),node('small','','asset-quick-note'));
      notes.set(kind,entry);verificationBody.append(entry);updateNote(kind,note);
      const canCopy=Boolean(shortcut.lookup&&navigator.clipboard?.writeText);
      const launch=node('small',canCopy?'Open + copy ↗':'Open console ↗','asset-quick-launch');
      launch.setAttribute('aria-live','polite');copy.append(launch);
      chip.setAttribute('aria-label',label+' — '+(canCopy?'open console in a new tab and copy '+shortcut.lookupLabel:'open console in a new tab'));
      if(canCopy)chip.addEventListener('click',()=>{
        if(chip.dataset.exactDevice==='1')return;
        try{void navigator.clipboard.writeText(shortcut.lookup).then(()=>{
          launch.textContent=shortcut.lookupLabel+' copied · open ↗';
        },()=>{launch.textContent='Open console ↗ · copy unavailable';});}
        catch{launch.textContent='Open console ↗ · copy unavailable';}
      });
      chip.append(brand,copy);strip.append(chip);return chip;
    };
    const state=(chip,value,tone='neutral',note='')=>{
      chip.className='asset-quick-chip asset-quick-tone-'+tone;
      const copy=chip.lastChild;copy.querySelector('b').textContent=value;
      updateNote(chip.dataset.integration,note);
    };
    const serial=workspaceSerial(record.serial),generation=loadGeneration;
    const current=()=>strip.isConnected&&!signal.aborted&&generation===loadGeneration&&admin&&!preview;
    if(!allowed){
      for(const [kind,label] of [['cell','AT&T cellular'],['mdm','Workspace ONE'],['intune','Microsoft Intune'],['apple','Apple Business Manager']])
        row(kind,label,admin?'Evidence unavailable':'Restricted','muted','',kind==='cell'?'unknown':'unknown');
      finish();return;
    }
    syncQuickSnapshotGeneration();
    const cell=attQuickLook(record,number,quickSnapshotResults.carrier,attPortalIndex());
    const cellChip=row('cell','AT&T cellular',cell.value,cell.tone==='neutral'?'muted':cell.tone,cell.note,cell.bars);
    cellChip.dataset.apiPending=String(cell.pending===true);
    const paintCell=resolved=>{
      state(cellChip,resolved.value,resolved.tone==='neutral'?'muted':resolved.tone,resolved.note);
      cellChip.dataset.bars=resolved.bars;
      cellChip.dataset.apiPending=String(resolved.pending===true);
      const icon=cellChip.querySelector('svg');
      icon.querySelectorAll('.asset-cell-slash,.asset-cell-question').forEach(e=>e.remove());
      if(resolved.bars==='off'){
        const slash=document.createElementNS('http://www.w3.org/2000/svg','path');
        slash.setAttribute('d','M2 3L30 24');slash.setAttribute('class','asset-cell-slash');icon.append(slash);
      }else if(resolved.bars==='unknown'){
        const mark=document.createElementNS('http://www.w3.org/2000/svg','text');
        mark.setAttribute('x','22');mark.setAttribute('y','11');mark.setAttribute('class','asset-cell-question');mark.textContent='?';icon.append(mark);
      }
    };
    if(cell.tone!=='neutral'&&!Object.hasOwn(quickSnapshotResults,'carrier'))void quickRead('carrier').then(result=>{
      if(!current())return;
      paintCell(attQuickLook(record,number,result,attPortalIndex()));
    });
    const unique=/^[A-Z0-9-]{4,64}$/.test(serial)&&(serialCounts?serialCounts.get(serial):records.filter(r=>workspaceSerial(r.serial)===serial).length)===1;
    for(const [kind,label,applicable] of [['mdm','Workspace ONE',true],['intune','Microsoft Intune',true],['apple','Apple Business Manager',apple]]){
      if(kind==='intune'){
        if(!getIntuneToken){row(kind,label,'Not assessed','muted','Intune connection unavailable');continue;}
        const chip=row(kind,label,'Checking…','neutral');
        void quickRead('intune').then(result=>{
          if(!current())return;const resolved=intuneQuickLook(record,result,intunePortalIndex());state(chip,resolved.value,resolved.tone,resolved.note);
          const exact=intuneDeviceHref(resolved.match?.id);
          if(exact){chip.href=exact;chip.dataset.exactDevice='1';chip.setAttribute('aria-label','Microsoft Intune — open exact matched device in a new tab');chip.querySelector('.asset-quick-launch').textContent='Open device ↗';}
        });
        continue;
      }
      const filterKey=kind==='apple'?'abm':'mdm';
      const initial=(!unique||!applicable)?snapshotQuickLook(kind,record,null,unique,applicable):{value:'Checking…',tone:'neutral',note:''};
      const chip=row(kind,label,initial.value,applicable?initial.tone:'muted',initial.note);
      if(unique&&applicable)void quickRead(filterKey).then(result=>{
        if(!current())return;const resolved=snapshotQuickLook(kind,record,result,unique,applicable);state(chip,resolved.value,resolved.tone,resolved.note);
      });
    }
    finish();
  }

  async function showDetails(record,startTab='Equipment') {
    const currentSection=section,request=++navGeneration;
    if(!loading&&ready){
      const pending=[];
      if(record.manufacturer==='Dell')pending.push(ensureHardware());
      if(startTab==='Assignment')pending.push(ensureEmployees());
      if(pending.length){status.textContent='Loading selected device details…';await Promise.race([Promise.allSettled(pending),new Promise(resolve=>setTimeout(resolve,750))]);if(!signal.aborted&&section===currentSection&&request===navGeneration)status.textContent='';}
    }
    if(signal.aborted||section!==currentSection||request!==navGeneration)return;
    const current=records.find(r=>rowId(r)===rowId(record));
    if(current)renderDetails(current,startTab);
  }
  function renderDetails(record,startTab='Equipment') {
    const openedVersion=version;
    const dialog = node('dialog', '', 'operation-dialog mdl-detail'),
      head = node('div', '', 'mdl-detail-heading'),
      title = node('h2', record.title),
      close = node('button', 'Close');
    title.id = 'it-asset-title';
    dialog.setAttribute('aria-labelledby', title.id);
    close.onclick = () => dialog.close();
    const identity=node('div','','asset-header-identity'),headerActions=node('div','','asset-header-actions');
    identity.append(node('small',valid(record.tag)?'ASSET  '+record.tag:'IT INVENTORY'),title,headerActions);
    if(admin&&!demo&&portalRoot&&valid(record.tag)&&records.filter(r=>fold(r.tag)===fold(record.tag)).length===1){
      const label=node('button','Asset QR label');label.type='button';headerActions.append(label);
      label.onclick=()=>{
        try{
          const link=labelLink(portalRoot,record.tag),canvas=makeQrCanvas(link),box=node('div');box.style.cssText='display:grid;gap:8px;max-width:320px;margin:10px auto;padding:12px;background:white;color:#172e4a;border-radius:8px';
          const title=node('strong','Asset '+record.tag),description=node('p','Scan with a phone camera, then sign in to Triton. The label contains only the asset tag and portal address.');
          const download=node('button','Download QR image');download.type='button';download.onclick=()=>{const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='asset-qr.png';a.click()};
          const copy=node('button','Copy device link');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(link);copy.textContent='Copied'}catch{copy.textContent='Copy unavailable'}};
          const hide=node('button','Close label');hide.type='button';hide.onclick=()=>box.remove();box.append(title,canvas,description,download,copy,hide);identity.after(box);
        }catch{label.textContent='QR label unavailable for this tag';}
      };
    }
    const photo = photoLink(record);
    if (photo) {
      const summary = node('div','','asset-detail-summary');
      summary.append(photo,identity);
      head.append(summary,close);
    } else {
      head.append(identity,close);
    }
    const body=node('div','','mdl-detail-body'),tabs=node('div','','asset-tabs');
    tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Asset details');
    dialog.append(head,tabs,body);
    const form=node('form','','asset-edit'),edit=node('button','Edit'),save=node('button','Save changes'),message=node('p');
    edit.type='button';save.type='submit';save.hidden=true;body.append(form);
    const inputs=new Map(),panes=new Map();
    const eligibleEmployees = new Set();
    let stockPanel=null;
    const labels=['Equipment','Audit history','Assignment','Warranty & lifecycle',...(canViewFinancials&&!demo?['Financials']:[]),'Device configuration'];
    const buttons=labels.map((name,i)=>{
      const tab=node('button',name),panel=node('div','','asset-pane');
      tab.type='button';tab.id='asset-tab-'+i;panel.id='asset-panel-'+i;
      tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panel.id);
      panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);
      tabs.append(tab);panes.set(name,panel);
      tab.onclick=()=>select(name);
      tab.onkeydown=e=>{
        const n=labels.length,index={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
        if(index===undefined)return;
        e.preventDefault();select(labels[index]);buttons[index].focus();
      };
      return tab;
    });
    function select(name){
      labels.forEach((k,i)=>{
        const active=k===name;
        buttons[i].setAttribute('aria-selected',String(active));
        buttons[i].tabIndex=active?0:-1;
        panes.get(k).hidden=!active;
      });
      if(!edit.hidden){actions.hidden=!['Assignment','Audit history'].includes(name)&&(!admin||!['Equipment','Warranty & lifecycle'].includes(name));edit.textContent=name==='Audit history'?'Add note / edit':'Edit';}
      if(name==='Audit history')activityPane.insertBefore(actions,historyHost);else form.append(actions);
      if(name==='Audit history')void ensureAudit();
      body.scrollTop=0;
    }
    function fields(name,keys){
      const panel=panes.get(name),grid=node('div','','asset-fields');
      panel.append(grid);
      for(const [k,label] of keys){
        const field=node('label',label),input=node(['person','location','status'].includes(k)?'select':'input');
        const current=valid(record[k])?record[k]:'';
        if(k==='status'){
          const values=[...new Set(['',...(current?[current]:[]),...lifecycleStatuses])];
          for(const value of values){const option=node('option',value||'Not recorded');option.value=value;input.append(option);}
        }else if(['person','location'].includes(k)){
          const option=node('option',current||'Not recorded');
          option.value=current;
          input.append(option);
        }else{
          input.placeholder='Not recorded';
          input.maxLength=150;
          if(k==='eid'){
            field.classList.add('asset-eid-field');
            input.inputMode='numeric';input.maxLength=32;input.pattern='[0-9]{32}';
            input.title='32-digit eSIM identifier (EID)';
          }
        }
        input.value=current;
        input.setAttribute('aria-label',label);
        input.disabled=true;
        if(!allowed.includes(k))field.title='Web administrator only';
        input.addEventListener('invalid',()=>select(name));
        field.append(input);grid.append(field);inputs.set(k,input);
      }
    }
    fields('Assignment',[['person','Assigned employee'],['location','Location'],['status','Device status']]);
    if(canEditAsset&&!demo&&canReturnToStock(record)){
      const returned=node('button','Return to Stock','primary');
      returned.type='button';
      returned.disabled=preview||loading||!ready;
      returned.onclick=()=>{
        if(preview||loading||!ready||openedVersion!==version){message.textContent='Refresh inventory before returning this asset.';return;}
        if(edit.hidden){message.textContent='Finish or close the current edit before returning this asset.';return;}
        if(stockPanel){stockPanel.scrollIntoView({block:'nearest'});return;}
        select('Assignment');
        const assignmentPane=panes.get('Assignment');
        returned.hidden=true;edit.disabled=true;
        stockPanel=mountStockReturn({node,record,locations:assignmentLocations(),
          onCancel:()=>{stockPanel?.remove();stockPanel=null;returned.hidden=false;edit.disabled=preview||loading||!ready;},
          onSave:async ({changes,reason})=>{
            if(signal.aborted||!dialog.open||openedVersion!==version||loading||preview||!ready||(!canEditAsset)){
              const error=Error('Inventory changed. Reopen the asset to review the latest values.');error.requiresRefresh=true;throw error;
            }
            await persist(record,changes,reason,{verifyReturn:true});
            dialog.close();rebuild();remember();
            status.textContent=changes.status==='In inventory'?'Return to Stock verified in shared inventory.':'Return recorded as unavailable pending verification.';
            const updated=records.find(asset=>asset.key===record.key);
            if(updated)void showDetails(updated,'Audit history');
          }
        });
        assignmentPane.append(stockPanel);stockPanel.scrollIntoView({block:'nearest'});
      };
      headerActions.append(returned);
    }
    if(hasAssignee(record)){
      const devices=devicesForPerson(record);
      const assigned=node('button',`View all devices for ${record.employeeName||record.person} (${devices.length})`,'service-plaque');
      assigned.type='button';
      assigned.onclick=()=>{dialog.close();openAssignedDevices(record,devices)};
      panes.get('Assignment').append(assigned);
      if(admin&&!impersonatorReadOnly&&!demo&&record.employeeDirectoryEmail){
        const box=node('section','','asset-fields');
        const label=node('label','Preferred display name · administrator only'),preferred=node('input');
        preferred.type='text';preferred.maxLength=100;preferred.value=preferredNames.get(record.employeeDirectoryEmail)||'';
        preferred.placeholder=record.employeeDirectoryName||record.person;preferred.setAttribute('aria-label','Preferred display name');
        label.append(preferred);
        const note=node('small','Applies to this employee across portal equipment and search. Leave blank to use the directory name. Does not change the device assignment or Microsoft/KnowBe4 records.');
        const apply=node('button','Save preferred display name');apply.type='button';
        const feedback=node('p');feedback.setAttribute('role','status');
        apply.disabled=preview||loading||!ready;
        apply.onclick=async()=>{
          apply.disabled=true;
          try{
            if(!admin||impersonatorReadOnly||preview||loading||!ready||openedVersion!==version||signal.aborted)throw Error('Refresh inventory before changing a preferred name.');
            const email=workEmail(record.employeeDirectoryEmail),name=preferred.value.trim();
            if(!email||!validPreferredName(name))throw Error('Enter a valid name, or leave blank to restore the directory name.');
            const key=preferenceKey(email);
            const latest=await client.readPrimary(await getToken(false));
            const latestRows=latest.next.find(t=>t.name===portalSheet)?.changes||[];
            if(latest.itemId!==workbookId||assetRowsSignature(latestRows,key)!==assetRowsSignature(auditRows,key))throw Error('Preferred name changed elsewhere; refresh inventory before retrying.');
            const change={preferredDisplayName:name,changedBy:account};
            await appendWorkbookEdit(key,change);
            const after=await client.readPrimary(await getToken(false));
            const confirmed=after.next.find(t=>t.name===portalSheet)?.changes||[];
            const saved=readPreferredNames(confirmed);
            if(after.itemId!==workbookId||(saved.get(email)||'')!==name)throw Error('Save was not verified. Refresh inventory before retrying.');
            loadWorkbookEdits(after.next);
            fleetSearchCache=null;dialog.close();rebuild();remember();
            status.textContent='Preferred display name saved and verified.';
          }catch(e){feedback.textContent=e.message||'Unable to save preferred display name.';apply.disabled=false;}
        };
        box.append(label,note,apply,feedback);panes.get('Assignment').append(box);
      }
    }
    if (hasDeviceViewer(record)) {
      const model = valid(record.model) ? record.model : record.category;
      const documentation = verifiedModelDocumentation(record,fromDell(record));
      const viewer=detailProduct(record);
      panes.get('Equipment').append(deviceViewer(viewer, model, documentation));
    } else {
      const lookup = modelLookup(record);
      if(lookup)panes.get('Equipment').append(lookup);
    }
    panes.get('Equipment').append(node('h3','Asset category · '+record.category));
    fields('Equipment',[['device','Device name'],['tag','Asset tag'],['manufacturer','Manufacturer'],['type','Form factor'],['model','Model'],['serial','Serial / service tag'],['touch','Touchscreen'],['os','Operating system'],['imei','IMEI'],['eid','EID']]);
    if(record.category==='Phones' || displayPhone(record.phone)){
      const phoneGrid=panes.get('Equipment').querySelector('.asset-fields');
      const phoneField=node('label','Phone number');
      const phoneInput=node('input');
      phoneInput.value=displayPhone(record.phone);
      phoneInput.placeholder='Not recorded';
      phoneInput.readOnly=true;
      phoneInput.type='tel';
      phoneField.append(phoneInput);
      phoneGrid.append(phoneField);
    }
    if(admin){
      fields('Warranty & lifecycle',[['warranty','Confirmed warranty end'],['dueYear','Planned replacement year'],['price','Replacement cost (USD)']]);
      inputs.get('warranty').type='date';
      Object.assign(inputs.get('dueYear'),{type:'number',min:2000,max:2099});
      Object.assign(inputs.get('price'),{type:'number',min:0.01,step:0.01});
    }
    const actions=node('div','','asset-actions');
    message.setAttribute('role','status');
    const reasonField=node('label','Reason / note','asset-reason');const reason=node('textarea');reason.rows=3;reason.maxLength=2000;reason.placeholder='Explain why this asset is changing, or add a standalone note.';reasonField.append(reason);reasonField.hidden=true;
    actions.append(reasonField,message,edit,save);
    form.append(panes.get('Assignment'),panes.get('Equipment'),panes.get('Warranty & lifecycle'));
    form.append(panes.get('Device configuration'));
    if(panes.has('Financials')){
      const pane=panes.get('Financials');form.append(pane);finance(pane,{detail:record});
    }
    const activityPane=panes.get('Audit history');form.append(activityPane);
    const historyTitle=node('h3','Device audit history'),historyHost=node('div','','asset-device-history');
    const assignmentLink=node('button','View assignment & device status','asset-history-open-record');assignmentLink.type='button';assignmentLink.onclick=()=>select('Assignment');
    activityPane.append(historyTitle,assignmentLink,historyHost);
    const refreshHistory=()=>{historyHost.replaceChildren();renderDeviceHistory(historyHost,record,assetEvents,{node,privateHistory:historyNotice});};
    refreshOpenHistory=refreshHistory;refreshHistory();
    form.append(actions);
    select(startTab==='Dell configuration'?'Device configuration':panes.has(startTab)?startTab:'Equipment');
    edit.disabled=preview||loading||!ready||!record.key||(!canEditAsset);
    message.textContent=preview||loading?'Read-only during refresh. Reopen after the update to edit.':!record.key?'A unique identifier is required for editing.':!ready?'Shared editing unavailable. Refresh inventory to retry.':admin?'Web administrator access':canEditAsset?'Asset operator access · assignment, location, status and notes. Audit reason required.':'Read-only asset access.';
    edit.onclick=async()=>{
      edit.hidden=true;save.hidden=false;reasonField.hidden=false;reason.required=true;
      const locations=assignmentLocations();
      const location=inputs.get('location'), current=location.value;
      location.replaceChildren();
      if(!locations.has(current)){
        const existing=node('option',current?current+' · Current record':'Select a location');
        existing.value=current;
        location.append(existing);
      }
      for(const [code,label] of [...locations].sort(([a],[b])=>a.localeCompare(b))){
        const option=node('option',label);
        option.value=code;
        location.append(option);
      }
      location.value=current;
      for(const [k,input] of inputs)input.disabled=!allowed.includes(k)||k==='person'||(k==='location'&&!locations.size);
      const employee = inputs.get('person');
      const currentEmployee = employee.value;
      const locationStatus = locations.size ? '' : ' Location choices are unavailable.';
      message.textContent = 'Loading the Active List from KnowBe4…' + locationStatus;
      try {
        const people = await loadAssignmentRoster();
        if (!dialog.open || signal.aborted) return;
        eligibleEmployees.add('');
        for (const name of people.values()) eligibleEmployees.add(name);
        const names = [...people.values()].sort((a, b) => a.localeCompare(b));
        employee.replaceChildren(new Option('Unassigned', ''), ...names.map(name => new Option(name, name)));
        if (currentEmployee && !eligibleEmployees.has(currentEmployee)) {
          employee.add(new Option(currentEmployee + ' · Current assignment', currentEmployee), 1);
        }
        employee.value = currentEmployee;
        employee.disabled = !allowed.includes('person');
        message.textContent = 'Enter a reason or standalone note before saving.' + locationStatus;
      } catch (error) {
        if (dialog.open && !signal.aborted) {
          message.textContent = 'Employee choices are unavailable. Reopen the asset to retry.' + locationStatus;
        }
      }
    };
    form.onsubmit=async e=>{
      e.preventDefault();save.disabled=true;
      try{
        const changes={};
        for(const [k,input] of inputs){
          if(input.disabled||!allowed.includes(k)||input.value.trim()===(valid(record[k])?record[k]:''))continue;
          let v=input.value.trim();
          if(k==='person'&&!eligibleEmployees.has(v))throw Error('Choose an employee from the Active List or select Unassigned.');
          if(k==='eid'&&v&&!validEid(v))throw Error('EID must contain exactly 32 digits.');
          if(['tag','serial','imei','eid'].includes(k)&&v&&records.some(r=>r!==record&&compact(r[k])===compact(v)))throw Error('That identifier belongs to another asset.');
          if(k==='manufacturer'&&fold(v)==='dell')v='Dell';
          changes[k]=v||(['type','manufacturer'].includes(k)?'Unclassified':'');
        }
        if(!reason.value.trim())throw Error('Enter a reason or note before saving.');
        if(openedVersion!==version||loading||preview)throw Error('Inventory changed. Reopen the asset to review the latest values.');
        await persist(record,changes,reason.value);dialog.close();rebuild();remember();status.textContent='Activity saved to shared inventory.';const updated=records.find(asset=>asset.key===record.key);if(updated)showDetails(updated,'Audit history');
      }catch(error){message.textContent=error.message||'Unable to save activity. Please try again.';save.disabled=false}
    };
    const w=coverage(record),est=estimate(record);
    const life=panes.get('Warranty & lifecycle');
    const configuration=panes.get('Device configuration');
    configuration.classList.add('device-config-pane');
    if(record.manufacturer==='Dell'){
      const plaque=node('button','','service-plaque');
      plaque.type='button';
      plaque.append(node('small','DELL  /  SERVICE TAG'),node('strong',dellTag(record)?record.serial.toUpperCase():'Check identifier'),node('span','View configuration'));
      panes.get('Equipment').append(plaque);
      plaque.onclick=()=>{select('Device configuration');buttons[labels.indexOf('Device configuration')].focus()};
    }
    function paintConfiguration(){
      const advancedWasOpen=configuration.querySelector(':scope > details')?.open||false;
      configuration.replaceChildren();
      renderDeviceConfiguration(configuration,record,fromDell(record),node,detailsGroup,dellTag(record)?factory[compact(record.serial)]:null);
      if(record.manufacturer!=='Dell')return;
      const content=node('details');content.open=advancedWasOpen;content.append(node('summary','Advanced Dell factory records & support'));configuration.append(content);
      if(!dellTag(record))content.append(node('p','A seven-character Dell service tag is required.'));
      else{
        const spec=factory[compact(record.serial)];
        detailsGroup(content,'Dell · '+record.serial,[['Model',record.model],['Form factor',record.type],['Operating system',record.os],['Touchscreen',record.touch]]);
        const apiRecord=fromDell(record);
        if(apiRecord)presentDell(content,apiRecord,dellData,node,detailsGroup);
        if(spec){detailsGroup(content,'Imported Dell record',Object.entries(spec.values));content.append(node('p','Updated '+spec.importedAt))}
        else if(!apiRecord)content.append(node('p',hardwarePending?'Factory specifications are still loading. This panel will update when the existing sync finishes.':'Factory specifications have not been imported for this service tag.'));
        if(dellReference&&compact(record.serial)===compact(dellReference.serviceTag)){
          const full=node('button','View factory record');full.type='button';
          full.onclick=()=>openDellConfiguration(node,ui,dellReference);content.append(full);
        }
        // No guessed service-tag URL; exact verified model documentation is shown above when available.
      }
    }
    attachWorkspaceEvidence(panes.get('Equipment'),record);
    attachIntuneEvidence(panes.get('Equipment'),record);
    attachAppleEvidence(panes.get('Equipment'),record);
    paintConfiguration();
    if(record.manufacturer==='Dell')refreshOpenConfiguration=paintConfiguration;
    detailsGroup(life,'Current schedule',[['Warranty end',w?.end],['Review date',w?.review],['Planned replacement',est.due||'Unscheduled'],['Replacement estimate',est.cost?money(est.cost):'Unpriced']]);
    ui.append(dialog);
    dialog.addEventListener('close', () => {if(refreshOpenHistory===refreshHistory)refreshOpenHistory=null;if(refreshOpenConfiguration===paintConfiguration)refreshOpenConfiguration=null;dialog.remove()}, {
      once: true
    });
    signal.addEventListener('abort', () => dialog.remove(), {
      once: true
    });
    dialog.showModal();
    if(record.manufacturer==='Dell'&&ready&&!loading&&!demo)void ensureHardware();
  }

  const client=workbookClient(signal,owner);
  const {graph,downloadWorkbook}=client;
  async function findAtt(token) {
    const preferred=await graph(sharedPath('AT&T List.xlsx'),token);
    if(preferred.ok){attToken=null;return preferred.json()}
    if(preferred.status!==404)throw Error('Shared AT&T workbook returned '+preferred.status+'.');
    const searchUrl = driveRoot + "/root/search(q='AT%26T')?$select=id,name,webUrl,parentReference,lastModifiedDateTime,eTag";
    const response = await graph(searchUrl, token);
    if (!response.ok) throw Error('AT&T source search returned ' + response.status + '.');
    const data = await response.json();
    let items = data.value || [],
      next = data['@odata.nextLink'];
    while (next) {
      const page = await graph(next, token);
      if (!page.ok) throw Error('AT&T search page unavailable.');
      const data = await page.json();
      items.push(...data.value);
      next = data['@odata.nextLink'];
    }
    if (!items.some(item => /at&t.*list.*\.xlsx$/i.test(item.name)) && getPersonalToken) {
      const personalToken = await getPersonalToken(false);
      const personal = await graph(graphRoot + "/me/drive/root/search(q='AT%26T')?$select=id,name,webUrl,parentReference,lastModifiedDateTime,eTag", personalToken);
      if (personal.ok) {
        const data = await personal.json();
        items.push(...data.value);
        attToken = personalToken;
      }
    }
    const candidates = items.filter(item => /^(?:existing\s+)?at&t\s+list(?:\s*\(\d+\))?\.xlsx$/i.test(item.name));
    if (candidates.length === 1) return candidates[0];
    if (candidates.length > 1) {
      attCandidates = candidates;
      candidatePicker.replaceChildren(new Option('Choose an AT&T workbook', ''), ...candidates.map((item, index) => new Option(item.name + ' · ' + (item.parentReference?.path || '') + ' · ' + (item.lastModifiedDateTime || ''), String(index))));
      candidatePicker.hidden = false;
      throw Error('Multiple AT&T workbooks found. Choose the source in Sources & specifications.');
    }
    return null;
  }

  function setTabs(next, name) {
    return next.filter(tab => activeSheets.has(fold(tab.name))).map(tab => ({
      ...tab,
      records: tab.records.map(record => ({
        ...record,
        sourceName: name
      }))
    }));
  }
  const verifyWorkbook = node('button','Test shared workbook write');
  const workbookStatus = node('p');
  workbookStatus.setAttribute('role','status');
  verifyWorkbook.onclick = async () => {
    if (!ready || loading || preview) {
      workbookStatus.textContent = 'Wait for the working workbook to finish loading.';
      return;
    }
    verifyWorkbook.disabled = true;
    workbookStatus.textContent = 'Testing the shared workbook…';
    try {
      const key = 'write-test:' + crypto.randomUUID();
      await appendWorkbookEdit(key,{});
      const verified = await client.readPrimary(await getToken(false));
      if (!verified.next.find(tab => tab.name === portalSheet)?.changes.some(([asset]) => asset === key)) {
        throw Error('Excel accepted the write, but the test row has not appeared in the workbook download yet.');
      }
      workbookStatus.textContent = 'Verified: the test row was saved and read back from '+workbookName+'.';
    } catch (error) {
      workbookStatus.textContent = 'Unable to complete this request. Please try again.';
    } finally {
      verifyWorkbook.disabled = false;
    }
  };
  sources.append(verifyWorkbook,workbookStatus);
  const sourceStatus = node('p'),
    attLink = node('a', 'Open AT&T workbook');
  attLink.hidden = true;
  attLink.target = '_blank';
  attLink.rel = 'noopener noreferrer';
  const candidatePicker = node('select');
  candidatePicker.hidden = true;
  candidatePicker.setAttribute('aria-label', 'AT&T workbook candidates');
  const importAtt = node('input');
  importAtt.type = 'file';
  importAtt.accept = '.xlsx,.xls,.csv';
  importAtt.setAttribute('aria-label', 'Load AT&T workbook');
  const attSection = node('div', '', 'it-panel');
  attSection.append(node('h2', 'Workbook sources'), sourceStatus, attLink, candidatePicker, node('p', 'Active sheets are MDL, Device Inventory, and AT&T List. Historical and recycle sheets are excluded.'), node('label', 'Load an AT&T workbook'), importAtt);
  const urlField = node('input');
  urlField.type = 'url';
  urlField.placeholder = 'https://tritonstonela.sharepoint.com/…';
  urlField.setAttribute('aria-label', 'AT&T workbook sharing link');
  const connectAtt = node('button', 'Connect AT&T sharing link');
  attSection.append(urlField, connectAtt);
  sources.append(attSection);
  const saveAtt = node('button', 'Save shared AT&T snapshot');
  saveAtt.disabled = true;
  attSection.append(saveAtt);
  const attFileName = 'it-att-snapshot.json';
  async function checkSnapshot() {
    if (!getPersonalToken) return;
    try {
      const token = await getToken(false),
        response = await graph(sharedPath(attFileName), token);
      if (response.status === 404) {
        attReady = true;
        return;
      }
      if (response.ok) {
        attEtag = (await response.json()).eTag;
        attReady = true;
      }
    } catch {
      attReady = false;
    }
  }
  async function loadAttSnapshot() {
    if (!getPersonalToken) return false;
    try {
      const token = await getToken(false),
        response = await graph(sharedPath(attFileName), token);
      if (response.status === 404) {
        attReady = true;
        return false;
      }
      if (!response.ok) throw Error('AT&T snapshot returned ' + response.status + '.');
      const metadata = await response.json();
      const download = await fetch(metadata['@microsoft.graph.downloadUrl'], {
        signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
      if (!download.ok) throw Error('AT&T snapshot download failed.');
      const data = await download.json();
      if (!Array.isArray(data.rows)) throw Error('AT&T snapshot is invalid.');
      attEtag = metadata.eTag;
      attReady = true;
      await attachAtt([{
        name: 'AT&T List',
        records: data.rows.map(row => ({
          ...row,
          values: new Map(row.fields.map(field => [field.key, field.value]))
        }))
      }], data.sourceName || 'Saved AT&T snapshot');
      return true;
    } catch (error) {
      sourceNotes.push('Some results are unavailable.');
      return false;
    }
  }
  saveAtt.onclick = async () => {
    saveAtt.disabled = true;
    try {
      if (!attReady) throw Error('Refresh the source snapshot before saving to protect existing records.');
      attEtag = await saveShared(attFileName, attSnapshot, attEtag);
      sourceStatus.textContent = 'AT&T snapshot saved to SharePoint. Refresh to verify.';
    } catch (error) {
      sourceStatus.textContent = 'Unable to complete this request. Please try again.';
    } finally {
      saveAtt.disabled = false;
    }
  };
  candidatePicker.onchange = async () => {
    if (candidatePicker.value === '') return;
    candidatePicker.disabled = true;
    try {
      attSource = attCandidates[Number(candidatePicker.value)];
      const token = await getToken(false);
      await attachAtt(await downloadWorkbook(attSource, attToken || token), attSource.name);
      attLink.href = attSource.webUrl;
      attLink.hidden = false;
    } catch (error) {
      sourceStatus.textContent = 'Unable to complete this request. Please try again.';
    } finally {
      candidatePicker.disabled = false;
    }
  };
  async function attachAtt(next, name) {
    const allowed = next.filter(tab => fold(tab.name) === 'at&t list');
    if (!allowed.length) throw Error('The selected workbook needs an AT&T List sheet.');
    tabs = tabs.filter(tab => fold(tab.name) !== 'at&t list').concat(setTabs(allowed, name));
    sourceNotes = sourceNotes.filter(note => !note.startsWith('AT&T'));
    sourceNotes.push('Cellular records loaded');
    attSnapshot = {
      sourceName: name,
      importedAt: new Date().toISOString(),
      rows: allowed.flatMap(tab => tab.records.map(row => ({
        sheet: row.sheet,
        row: row.row,
        fields: row.fields
      })))
    };
    saveAtt.disabled = false;
    if(!loading)rebuild();
    sourceStatus.textContent = sourceNotes.join(' · ');
  }
  importAtt.onchange = async () => {
    try {
      const file = importAtt.files[0];
      if (file) await attachAtt(await parse(await file.arrayBuffer(), false), file.name + ' (session import)');
    } catch (error) {
      sourceStatus.textContent = 'Unable to complete this request. Please try again.';
    }
  };
  connectAtt.onclick = async () => {
    connectAtt.disabled = true;
    try {
      const url = new URL(urlField.value);
      if (url.protocol !== 'https:' || !['tritonstonela.sharepoint.com', 'tritonstonela-my.sharepoint.com'].includes(url.hostname)) throw Error('Use a Triton SharePoint or OneDrive sharing link.');
      const encoded = btoa(unescape(encodeURIComponent(url.href))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
      const token = await getToken(true),
        response = await graph(graphRoot + '/shares/u!' + encoded + '/driveItem', token);
      if (!response.ok) throw Error('AT&T source returned ' + response.status + '.');
      attSource = await response.json();
      await attachAtt(await downloadWorkbook(attSource, attToken || token), attSource.name);
      attLink.href = attSource.webUrl;
      attLink.hidden = false;
    } catch (error) {
      sourceStatus.textContent = 'Unable to complete this request. Please try again.';
    } finally {
      connectAtt.disabled = false;
    }
  };
  const factorySection = node('div', '', 'it-panel');
  factorySection.append(node('h2', 'Dell factory specifications'), node('p', 'TechDirect records appear after synchronization. Factory exports can be loaded here and matched by service tag. Inventory OS remains separate from the shipped configuration.'));
  const factoryFile = node('input');
  factoryFile.type = 'file';
  factoryFile.accept = '.csv,.xlsx,.xls';
  factoryFile.setAttribute('aria-label', 'Import Dell factory specifications');
  const factoryStatus = node('p', 'No factory configuration import loaded.');
  const saveFactory = node('button', 'Save shared specifications');
  saveFactory.disabled = true;
  factorySection.append(factoryFile, factoryStatus, saveFactory);
  if(admin){
    const batch=node('div','','it-panel');
    const sample=node('button','Dell reference · loading from SharePoint');
    referenceSample=sample; sample.disabled=true;
    sample.onclick=()=>{if(dellReference)openDellConfiguration(node,ui,dellReference)};
    batch.append(node('h2','Dell reference record'),node('p','Original example. Only exact service tag matches count toward fleet coverage.'),sample,node('h2','Warranty lookup batches'),node('p','Copy up to 100 distinct tags for each Dell lookup. Import a file with Service Tag and Warranty End Date (YYYY-MM-DD). Include additional factory columns when available.'));
    const batches=node('div','','mdl-actions');batch.append(batches);sources.append(batch,factorySection);
    const showBatches=()=>{
      const tags=[...new Set(records.filter(r=>inActiveInventory(r)&&dellTag(r)).map(r=>r.serial.toUpperCase()))].sort();
      batches.replaceChildren();
      for(let i=0;i<tags.length;i+=100){
        const group=tags.slice(i,i+100);
        const label='Copy tags '+(i+1)+'–'+(i+group.length);
        const copy=node('button',label);
        copy.onclick=async()=>{try{await navigator.clipboard.writeText(group.join('\\n'));copy.textContent=label+' · Copied'}catch{copy.textContent='Clipboard unavailable'}};
        batches.append(copy);
      }
    };
    updateBatches=showBatches;
  }
  const factoryFileName = 'it-factory-specifications.json';
  factoryFile.onchange = async () => {
    try {
      const file = factoryFile.files[0];
      if (!file) return;
      const parsed = await parse(await file.arrayBuffer(), false);
      let count = 0;
      const next = {
        ...factory
      };
      for (const tab of parsed)
        for (const row of tab.records) {
          const serial = get(row, 'service tag', 'serial/ service tag', 'serial number', 'serial #', 'serial');
          if (!/^[a-z0-9]{7}$/i.test(serial)) continue;
          next[compact(serial)] = {
            values: {...next[compact(serial)]?.values,...Object.fromEntries(row.fields.filter(field => valid(field.value)).map(field => [field.label, field.value]))},
            source: file.name,
            importedAt: new Date().toISOString()
          };
          count++;
        }
      if (!count) throw Error('No Dell service tags found. Include a Service Tag column and configuration fields.');
      factory = next;
      saveFactory.disabled = false;
      factoryStatus.textContent = count + ' factory configurations imported for this session.';
      draw();
    } catch (error) {
      factoryStatus.textContent = 'Unable to complete this request. Please try again.';
    }
  };
  async function loadFactory() {
    if (!getPersonalToken) return;
    try {
      const token = await getToken(false),
        response = await graph(sharedPath(factoryFileName), token);
      if (response.status === 404) {
        factoryReady = true;
        return;
      }
      if (!response.ok) throw Error('Shared specifications returned ' + response.status + '.');
      const metadata = await response.json(),
        download = await fetch(metadata['@microsoft.graph.downloadUrl'], {
          signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer'
        });
      if (!download.ok) throw Error('Shared specifications download failed.');
      const data = await download.json();
      if (!data.specifications || typeof data.specifications !== 'object') throw Error('Shared specifications file is invalid.');
      factory = {...data.specifications};
      factoryEtag = metadata.eTag;
      factoryReady = true;
      factoryStatus.textContent = Object.keys(factory).length + ' saved factory configurations loaded.';
    } catch (error) {
      factoryStatus.textContent = 'Unable to complete this request. Please try again.';
    }
  }
  saveFactory.onclick = async () => {
    saveFactory.disabled = true;
    try {
      if (!factoryReady) throw Error('Refresh shared specifications before saving to protect existing data.');
      factoryEtag = await saveShared(factoryFileName, {specifications:factory}, factoryEtag);
      factoryStatus.textContent = 'Factory specifications saved to SharePoint.';
    } catch (error) {
      factoryStatus.textContent = 'Unable to complete this request. Please try again.';
    } finally {
      saveFactory.disabled = false;
    }
  };
  let hardwareRead=null,employeeRead=null,snapshotRead=null,hardwarePending=false;
  function ensureHardware(){
    if(!ready||loading||signal.aborted)return Promise.resolve();
    if(!hardwareRead){
      hardwarePending=true;
      const generation=loadGeneration;
      hardwareRead=Promise.all([loadFactory(),getToken(false).then(loadDell)]).then(()=>getToken(false).then(loadDellReference)).catch(()=>{}).finally(()=>{
        hardwarePending=false;
        if(signal.aborted)return;
        if(generation!==loadGeneration){hardwareRead=null;requestViewData();return;}
        sourceStatus.textContent=sourceNotes.join(" · ");
        refreshOpenConfiguration?.();
        if(['Equipment','Lifecycle','Sources & specifications'].includes(section))draw();
      });
    }
    return hardwareRead;
  }
  function ensureEmployees(){
    if(!ready||loading||signal.aborted)return Promise.resolve();
    if(!employeeRead){
      const generation=loadGeneration;
      employeeRead=loadAssignmentRoster().then(()=>{if(!signal.aborted&&generation===loadGeneration)prepareControls();}).catch(()=>{if(!signal.aborted&&generation===loadGeneration)draw();});
    }
    return employeeRead;
  }
  function requestViewData(){
    if(!ready||loading||signal.aborted||demo)return;
    if(refreshOpenConfiguration||section==='Lifecycle'||section==='Sources & specifications'||section==='Equipment'&&(!equipmentPath||equipmentScope().some(r=>r.manufacturer==='Dell')))void ensureHardware();
    if(mode==='assets'||section==='Equipment'&&equipmentPath?.model||search.value.trim())void ensureEmployees();
    if(section==='Audit log')void ensureAudit();
    if(section==='Sources & specifications'&&!snapshotRead)snapshotRead=checkSnapshot();
  }
  async function load(interactive = false) {
    if(refresh.disabled)return;
    loading=true;ready=false;refresh.disabled=true;
    // Keep a complete previous snapshot visible, but read-only until the core is revalidated.
    if(coreComplete&&records.length)preview=true;
    loadGeneration++;auditRead=null;snapshotRead=null;recentShipments=[];recentShipmentState='idle';
    if(!hardwarePending)hardwareRead=null;
    employeeRead=null;
    void syncBranches();
    const savedTime=primaryAt,previousPurchases=purchaseRows;
    let received=false,carrierComplete=false,painted=false;
    freshness.textContent=records.length||cachedSummary?'Last verified inventory · '+new Date(records.length?primaryAt:cachedSummary.time).toLocaleTimeString()+' · checking for updates…':'Connecting to the inventory workbook…';
    if(section==='Dashboard'&&mode==='overview'&&!search.value.trim())draw();
    try {
      const warm=!savedTime&&!interactive&&takeWarm(owner);
      const tokenRead=Promise.resolve().then(()=>getToken(interactive));
      let carrierRead;
      // Start the carrier lookup/download as soon as the primary folder is resolved.
      // The results are committed together, never as a misleading partial total.
      const fetchCarrier=async token=>{
        try{
          const metadata=await findAtt(token)||attSource;
          return metadata?{metadata,data:await downloadWorkbook(metadata,attToken||token)}:{missing:true};
        }catch(error){return {error};}
      };
      const direct=token=>client.readPrimary(token,folder=>{
        driveRoot=folder.driveRoot;activeFolderId=folder.activeFolderId;activeFolderPath=folder.activeFolderPath;
        carrierRead=fetchCarrier(token);
      });
      const primary=warm?warm.catch(()=>tokenRead.then(direct)):tokenRead.then(direct);
      const [result,token]=await Promise.all([primary,tokenRead]);
      if(warm&&pendingInventory?.read===warm)pendingInventory=null;
      signal.throwIfAborted();
      driveRoot=result.driveRoot;
      activeFolderPath=result.activeFolderPath;
      activeFolderId=result.activeFolderId;
      workbookId=result.itemId;
      const nextPurchases=canViewFinancials?purchasesFrom(result.next):null;
      loadWorkbookEdits(result.next);
      const fresh=setTabs(result.next,result.name);
      const oldAtt=tabs.filter(t=>fold(t.name)==='at&t list');
      tabs=fresh.some(t=>fold(t.name)==='at&t list')?fresh:fresh.concat(oldAtt);
      source.href=result.url;source.hidden=false;
      primaryAt=result.readAt;
      sourceNotes=['MDL and Device Inventory loaded'];
      received=true;
      carrierComplete=fresh.some(tab=>fold(tab.name)==='at&t list'&&tab.records.length);
      freshness.textContent=records.length||cachedSummary?'Last verified inventory · checking cellular records…':'Loading cellular inventory…';
      const enrich=async()=>{
        try {
          const supplemental=await (carrierRead||fetchCarrier(token));
          signal.throwIfAborted();
          if(supplemental.error)throw supplemental.error;
          if(supplemental.metadata){
            attSource=supplemental.metadata;
            await attachAtt(supplemental.data,attSource.name);
            carrierComplete=tabs.some(t=>fold(t.name)==='at&t list'&&t.records.length);
            attLink.href=attSource.webUrl;attLink.hidden=false;
          }else sourceNotes.push('AT&T workbook connection needed');
        }catch(error){sourceNotes.push('Some results are unavailable.')}
        if(!carrierComplete){const restored=await loadAttSnapshot();carrierComplete=restored&&tabs.some(t=>fold(t.name)==='at&t list'&&t.records.length);if(carrierComplete)sourceNotes.push('Saved cellular snapshot used · verify currency in Sources & specifications');}
      };
      await enrich();
      signal.throwIfAborted();
      loading=false;
      if(!carrierComplete&&coreComplete&&records.length){
        purchaseRows=previousPurchases;primaryAt=savedTime;preview=true;ready=false;
        freshness.textContent='Cellular refresh incomplete · showing last verified inventory.';
        sourceStatus.textContent=sourceNotes.join(' · ');
        draw();painted=true;return;
      }
      preview=false;coreComplete=carrierComplete;purchaseRows=nextPurchases;
      // Optional sources must not delay the six core widgets.
      rebuild();painted=true;
      remember();
      requestViewData();
      sourceStatus.textContent=sourceNotes.join(' · ');
      freshness.textContent=!coreComplete?(cachedSummary?'Carrier source unavailable · dashboard shows last verified summary.':'Partial inventory · carrier source unavailable.'):sourceNotes.some(x=>/multiple|needed|unavailable|failed|snapshot used/i.test(x))?'Some inventory records need attention. Check Sources & specifications.':'';
    } catch(error){
      if(signal.aborted)return;
      if(!received&&/\b(401|403)\b/.test(error.message)){
        records=[];tabs=[];preview=false;primaryAt=0;coreComplete=false;purchaseRows=null;parsedWorkbooks.clear();cachedSummary=null;clearDashboardSummary();
        lastInventory=null;
        list.replaceChildren();
        ui.querySelectorAll('dialog').forEach(d=>d.close());
      }
      if(preview){purchaseRows=previousPurchases;primaryAt=savedTime;ready=false;}
      freshness.textContent=records.length||cachedSummary?'Refresh incomplete · Showing previously loaded inventory summary.':'Inventory unavailable';
      status.textContent='Unable to complete this request. Please try again.';
    } finally {
      loading=false;refresh.disabled=false;
      if(!painted&&!signal.aborted&&section==='Dashboard'&&mode==='overview'&&!search.value.trim()){
        const message=status.textContent;
        draw();
        if(message)status.textContent=message;
      }else if(!painted&&!demo&&!records.length)overview.replaceChildren(node('p','Check Sources & specifications or refresh inventory.'));
    }
  }
  refresh.onclick = () => {cancelSearchRedraw();saveNavigation(false);void load();};
  clear.onclick = () => {cancelSearchRedraw();if(!scope?.historical)scope=null;
    search.value = '';
    for (const [key, input] of Object.entries(selectors)) input.value = key === 'sort' ? 'title' : '';
    limit = 8;
    draw();saveNavigation();
  };
  search.oninput = () => {
    navGeneration++;limit=8;cancelSearchRedraw();
    list.inert=true;list.setAttribute('aria-busy','true');status.textContent='Searching…';
    searchRedrawTimer=setTimeout(()=>{
      searchRedrawTimer=null;if(signal.aborted)return;
      draw();saveNavigation(false);
    },120);
  };
  search.onkeydown = event => {
    if(event.key==='Escape'){cancelSearchRedraw();search.value='';limit=8;draw();saveNavigation(false);return}
    if (event.key === 'Enter' && search.value.trim()) {
      cancelSearchRedraw();draw();saveNavigation(false);
      event.preventDefault(); // Keep every matching device visible; do not auto-open the first result.
    }
  };
  for (const input of Object.values(selectors)) input.onchange = () => {
    cancelSearchRedraw();limit = 8;
    draw();saveNavigation();
  };
  more.onclick = () => {
    cancelSearchRedraw();limit += 8;
    draw();
  };
  restore();
  if(initialNavigation)restoreNavigation(initialNavigation);else go(Math.max(0,routes.indexOf(new URL(location.href).searchParams.get('inventory'))),false);
  if(!initialQuery&&!exactTag&&!startCategory)saveNavigation(false);
  registerNavigation?.({restore:restoreNavigation,refresh:()=>{saveNavigation(false);void load();}});
  await load();
  if(!signal.aborted&&initialQuery&&canReadEquipment){
    if(mode!=='assets')go(4,false);
    search.value=initialQuery;draw();saveNavigation(false);
    if(['Equipment','Audit history','Assignment'].includes(initialDetail)){
      const value=fold(initialQuery);
      const exact=records.filter(r=>(exactTag?[r.tag]:[r.tag,r.serial,r.imei,r.eid,r.device]).some(x=>valid(x)&&fold(x)===value));
      if(exact.length===1&&!loading&&!preview)showDetails(exact[0],initialDetail);
      else if(exactTag)status.textContent='No single exact asset tag matched. Review the results; no device was opened.';
    }
  }
  if(!signal.aborted&&mode==='assets')saveNavigation(false);
}

export async function homeFleet(settings,signal){
  const owner=settings.userId+':'+fold(settings.account);
  let read=takeWarm(owner);
  if(!read){warmInventory(settings);read=takeWarm(owner)}
  if(!read)throw Error('Account unavailable');
  const {next,readAt}=await read;
  signal.throwIfAborted();
  const allAssets=mergeAssets(next.filter(t=>activeSheets.has(fold(t.name))).flatMap(t=>t.records).filter(isAssetSource));
  const statusByKey=new Map();
  for(const [key,fields] of (next.find(t=>t.name===portalSheet)?.changes||[]).slice(1)){
    const change=JSON.parse(fields);
    if(typeof change?.status==='string')statusByKey.set(key,change.status);
  }
  const keys=allAssets.map(uniqueKey);
  const assets=allAssets.filter((asset,i)=>{
    const key=keys[i];
    if(key&&statusByKey.has(key)&&keys.indexOf(key)===keys.lastIndexOf(key))asset.status=statusByKey.get(key);
    return inActiveInventory(asset);
  });
  const families=new Map();
  for(const asset of assets){const {category}=describeAsset(asset);families.set(category,(families.get(category)||0)+1)}
  return {total:assets.length,unclassified:assets.filter(r=>r.type==='Unclassified'||r.manufacturer==='Unclassified').length,
    locations:new Set(assets.map(r=>r.location).filter(Boolean)).size,readAt,
    families:[...families].sort((a,b)=>b[1]-a[1])};
}


// Read-only portal search. Use the same inventory sources, normalization and session boundaries as IT Assets.
let fleetSearchCache=null;
if(typeof window!=='undefined')window.addEventListener('triton-session-ended',()=>{fleetSearchCache=null});
// Operations 360 uses the same supplemental carrier precedence as the asset
// workspace. A missing or ambiguous supplement must never erase primary rows.
async function readCarrierForFleet(result,token,signal){
  const client=workbookClient(signal);
  const sharedPath=name=>result.activeFolderId
    ?result.driveRoot+'/items/'+encodeURIComponent(result.activeFolderId)+':/'+encodeURIComponent(name)
    :result.driveRoot+'/root:/'+[...result.activeFolderPath,name].map(encodeURIComponent).join('/');
  const isCarrier=t=>fold(t.name)==='at&t list';
  const embedded=result.next.some(t=>isCarrier(t)&&t.records.length);
  const attach=(tabs,status,date='')=>{
    const valid=tabs.filter(t=>isCarrier(t)&&t.records.length);
    if(!valid.length)throw Error('Carrier sheet unavailable');
    return {tabs:result.next.filter(t=>!isCarrier(t)).concat(valid),carrier:{status,date}};
  };
  let failure='Unavailable';
  try{
    const preferred=await client.graph(sharedPath('AT&T List.xlsx'),token);
    let metadata;
    if(preferred.ok)metadata=await preferred.json();
    else if(preferred.status===404){
      let next=result.driveRoot+"/root/search(q='AT%26T')?$select=id,name,parentReference,lastModifiedDateTime";
      const candidates=new Map();
      for(let page=0;next;page++){
        if(page>=50)throw Error('Incomplete carrier search');
        const response=await client.graph(next,token);
        if(!response.ok)throw Error('Carrier search unavailable');
        const data=await response.json();
        if(!Array.isArray(data.value))throw Error('Carrier search invalid');
        for(const item of data.value)if(item.id&&/^(?:existing\s+)?at&t\s+list(?:\s*\(\d+\))?\.xlsx$/i.test(item.name))candidates.set(item.id,item);
        next=data['@odata.nextLink'];
      }
      if(candidates.size===1)metadata=[...candidates.values()][0];
      if(candidates.size>1)failure='Multiple carrier workbooks; source selection required';
    }else throw Error('Carrier source unavailable');
    if(metadata)return attach(await client.downloadWorkbook(metadata,token),'Live shared workbook',metadata.lastModifiedDateTime||'');
  }catch{signal.throwIfAborted();}
  try{
    const response=await client.graph(sharedPath('it-att-snapshot.json'),token);
    if(response.ok){
      const metadata=await response.json(),url=metadata['@microsoft.graph.downloadUrl'];
      if(!url||new URL(url).protocol!=='https:')throw Error('No secure snapshot download');
      const download=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
      if(!download.ok)throw Error('Snapshot unavailable');
      const data=await download.json();
      if(!Array.isArray(data.rows))throw Error('Snapshot invalid');
      const records=data.rows.map(row=>{
        if(!Array.isArray(row.fields)||fold(row.sheet)!=='at&t list')throw Error('Invalid carrier row');
        return {...row,values:new Map(row.fields.map(f=>[f.key,f.value]))};
      });
      return attach([{name:'AT&T List',records}],'Saved carrier snapshot',data.importedAt||metadata.lastModifiedDateTime||'');
    }
  }catch{signal.throwIfAborted();}
  return {tabs:result.next,carrier:{status:embedded?'Embedded carrier sheet':failure,date:''}};
}
async function readFleet(settings,signal,{fresh=false}={}){
  const owner=settings.userId+':'+fold(settings.account);
  if(!settings.userId||!settings.account)throw Error('Account unavailable');
  signal.throwIfAborted();
  let items,source,carrier;
  if(!fresh&&lastInventory?.owner===owner&&Date.now()-lastInventory.time<60000){
    items=structuredClone(lastInventory.items);source='Last complete inventory view';
    const directory=await readEmployeeDirectory(settings,signal).catch(()=>[]);signal.throwIfAborted();groupEmployeeAssets(items,directory,new Map(lastInventory.preferredNames||[]));
  }else if(!fresh&&fleetSearchCache?.owner===owner&&Date.now()-fleetSearchCache.time<60000){
    items=fleetSearchCache.items;source=fleetSearchCache.source||'Primary inventory and available carrier records';carrier=fleetSearchCache.carrier;
  }else{
    const warmed=fresh?null:takeWarm(owner);
    const result=await (warmed?warmed.catch(()=>settings.getToken(false).then(token=>workbookClient(signal).readPrimary(token))):settings.getToken(false).then(token=>workbookClient(signal).readPrimary(token)));
    signal.throwIfAborted();
    const supplemental=await readCarrierForFleet(result,await settings.getToken(false),signal);
    const tabs=supplemental.tabs;carrier=supplemental.carrier;
    items=mergeAssets(tabs.filter(t=>activeSheets.has(fold(t.name))).flatMap(t=>t.records).filter(isAssetSource));
    const admin=fold(settings.account)==='thumphrey@tritonstone.com';
    const hardware=['tag','serial','imei','eid','manufacturer','type','model','touch','os','device','warranty','dueYear','price','status'],assignment=['person','location'];
    const allowed=admin?[...assignment,...hardware]:assignment;
    const edits=Object.create(null);
    const settingsRows=tabs.find(t=>t.name===portalSheet)?.changes||[];
    for(const [asset,fields] of settingsRows.slice(1)){
      if(String(asset).startsWith(preferredPrefix))continue;
      const change=JSON.parse(fields);
      if(!asset||!change||typeof change!=='object'||Array.isArray(change))throw Error('Invalid inventory changes');
      edits[asset]={...edits[asset],...change};
    }
    const keys=items.map(r=>['serial','imei','tag','device'].filter(k=>valid(r[k])&&!/contact|guest|warehouse|reception/i.test(r[k])).map(k=>k+'='+compact(r[k])).join('|')||(admin?'review:'+r.sources.map(s=>[s.sheet,s.row,get(s,'device name'),get(s,'name'),get(s,'location')].join(':')).join('|'):''));
    items.forEach((r,i)=>{
      if(/^macbook\b/i.test(r.model))r.type='Laptop';
      r.status=sourceLifecycleStatus(r);
      const key=keys[i]&&keys.indexOf(keys[i])===keys.lastIndexOf(keys[i])?keys[i]:'';
      if(key&&edits[key]){
        for(const k of [...assignment,...hardware])if(typeof edits[key][k]==='string')r[k]=edits[key][k];
        r.title=r.device||r.model||r.type;
        r.identifiers=[r.tag,r.serial,r.imei,r.eid,r.device].filter(valid).map(compact);
        r.search=fold([...hardware,...assignment].map(k=>r[k]).join(' '));
      }
      describeAsset(r);
      const number=displayPhone(r.phone);
      if(number)r.search+=' '+number+' '+number.replace(/\D/g,'');
    });
    const directory=await readEmployeeDirectory(settings,signal).catch(()=>[]);
    signal.throwIfAborted();groupEmployeeAssets(items,directory,readPreferredNames(settingsRows));
    source='Primary inventory and available carrier records';if(!fresh)fleetSearchCache={owner,time:Date.now(),items,source,carrier};
  }
  signal.throwIfAborted();
  return {items,source,carrier};
}
export async function searchFleet(settings,query,signal){
  if(!settings.userId||!settings.account||!String(query).trim())return {matches:[],total:0};
  const {items,source}=await readFleet(settings,signal);
  return fleetSearchResults(findRecords(items,query,'','').map(row=>({...row,person:row.employeeName||row.person})),source,query);
}
// Read the same primary workbook and saved assignment overlay as Equipment.
// The 360 reader deliberately projects only the fields required by its views.
export async function operationsFleet(settings,signal){
  const {items,source,carrier}=await readFleet(settings,signal,{fresh:true});
  const val=(r,...keys)=>r.sources.map(s=>get(s,...keys)).find(valid)||'';
  const identity=r=>r.sources.filter(s=>fold(get(s,'name','employee name','assigned to'))===fold(r.person));
  return {source,carrier,items:items.filter(inActiveInventory).map(r=>{
    const related=identity(r);
    const emails=[...new Set(related.map(s=>fold(get(s,'work email','work contact: work email','email'))).filter(x=>/^[^ @]+@[^ @]+\.[^ @]+$/.test(x)))];
    const years=r.dueYear||val(r,'planned replacement year','replacement year','replacement due year');
    return {title:r.title,tag:r.tag,serial:r.serial,imei:r.imei,device:r.device,type:r.type,category:r.category,manufacturer:r.manufacturer,model:r.model,person:r.employeeName||r.person,location:r.location,phone:displayPhone(r.phone),status:r.status,email:emails.length===1?emails[0]:'',identityConflict:emails.length>1,conflicts:r.conflicts||[],dueYear:years,warranty:r.warranty||val(r,'warranty end date','warranty expiration date','coverage end date'),price:r.price||val(r,'replacement cost (usd)','replacement cost','replacement estimate'),identifier:r.tag||r.serial||r.imei||r.device};
  })};
}


/** Read-only onboarding projection; same active inventory, lifecycle and stock rules as Equipment. */
export async function employeeEquipmentFleet(settings,signal){
 const {items,source,carrier}=await readFleet(settings,signal,{fresh:true});
 return {source,carrier,items:items.filter(inActiveInventory).map(r=>({
  title:r.title,tag:r.tag,serial:r.serial,device:r.device,type:r.type,category:r.category,model:r.model,
  person:r.person,employeeName:r.employeeName,location:r.location,status:currentLifecycleStatus(r),conflicts:r.conflicts||[],
  identityConflict:Boolean(r.employeeReview)
 }))};
}
