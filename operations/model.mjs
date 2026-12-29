import {warrantyKey,recordKey} from './alert-decisions.mjs?v=alerts261223';
// Private operational projections. Never guess matches or persist identity records.
export const clean=v=>String(v??'').trim();
export const fold=v=>clean(v).toLowerCase().replace(/\s+/g,' ');
export const nameKey=v=>{const s=fold(v);if((s.match(/,/g)||[]).length===1){const [last,first]=s.split(',').map(clean);if(last&&first)return first+' '+last;}return s.replace(/\s+/g,' ');};
const emailKey=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fold(v))?fold(v):'';
export const personName=v=>!!nameKey(v)&&!(/^(?:unassigned|available|spare|in stock|open|warehouse|reception|guest|unknown|none|n\/?a|don.t contact|not assigned|-)$/i.test(clean(v)));
const retired=a=>/retired|removed from circulation|disposed|recycl|decommission/i.test(clean(a.status));
const unavailable=a=>/reserved|in transit|repair|retired|removed from circulation|disposed|lost|stolen|recycl|damaged|unavailable|decommission|in service/i.test(clean(a.status));
export const available=a=>!personName(a.person)&&!!clean(a.location)&&/^in inventory$/i.test(clean(a.status))&&!unavailable(a);
export const fields=r=>r?.values||{};
export function branchMatcher(branches){
 const key=value=>fold(value).replace(/[^\p{L}\p{N}]/gu,'');
 const direct=new Map(),aliases=new Map();
 const add=(index,value,b)=>{const k=key(value);if(!k)return;if(!index.has(k))index.set(k,new Set());index.get(k).add(b);};
 for(const b of branches){
  for(const code of [b.code,fields(b).Code])add(direct,code,b);
  for(const name of [b.branchName,fields(b).Branch,...(b.matchCodes||[])])add(aliases,name,b);
 }
 return value=>{const k=key(value),set=direct.get(k)||aliases.get(k);return set?.size===1?[...set][0]:null};
}
export function buildPeople(assets,training,transitions,directory=[]){
 const branch=branchMatcher(directory),sameLocation=(a,b)=>fold(a)===fold(b)||(!!branch(a)&&branch(a)===branch(b));
 const people=[],byEmail=new Map(),byName=new Map(),unknown=new Map();
 const remember=p=>{people.push(p);if(p.email){if(!byEmail.has(p.email))byEmail.set(p.email,[]);byEmail.get(p.email).push(p);} const k=nameKey(p.name);if(!byName.has(k))byName.set(k,[]);byName.get(k).push(p);return p;};
 const newPerson=(name,email,kind)=>({name:clean(name),email,kind,locations:new Set(),title:'',training:[],assets:[],transitions:[],review:kind!=='Active List match'});
 const unique=arr=>arr?.length===1?arr[0]:null;
 for(const t of training?.people||[]){if(!personName(t.name))continue;
  const e=emailKey(t.email),k=nameKey(t.name);
  // Duplicate email/name rows are not silently grouped when the source says review is needed.
  let p=e?unique(byEmail.get(e)):null;
  if(p&&nameKey(p.name)!==k)p=null;
  if(!p)p=remember(newPerson(t.name,e,training.hasRoster&&['active','email'].includes(t.method)&&!t.review?'Active List match':'Training export'));
  if(t.location)p.locations.add(clean(t.location));if(t.title&&!p.title)p.title=clean(t.title);p.training.push(t);if(t.review)p.review=true;
 }
 function lookup(name,email,forceReview=false,location=''){const k=nameKey(name),e=emailKey(email);if(forceReview)return null;
  if(e){const p=unique(byEmail.get(e));return p&&nameKey(p.name)===k?p:null;}
  const candidates=byName.get(k)||[];
  const p=unique(candidates.filter(x=>x.email||x.kind==='Training export'));
  // Associate name-only rows only when the recorded locations also agree.
  if(p&&location&&p.locations.size&&[...p.locations].some(v=>sameLocation(v,location))){p.review=true;return p;}
  return null;
 }
 function provisional(name,email,reason,location=''){const k=nameKey(name)+'|'+emailKey(email)+'|'+reason+'|'+fold(location);
  if(!unknown.has(k))unknown.set(k,remember(newPerson(name,emailKey(email),reason)));
  return unknown.get(k);
 }
 for(const a of assets){if(!personName(a.person))continue;const p=lookup(a.person,a.email,a.identityConflict,a.location)||provisional(a.person,a.email,a.identityConflict?'Conflicting assignment identity':'Inventory assignment',a.location);p.assets.push(a);if(a.location)p.locations.add(clean(a.location));if(a.identityConflict||a.conflicts?.length)p.review=true;}
 for(const t of transitions){const v=fields(t);if(!personName(v.Employee))continue;const candidates=byName.get(nameKey(v.Employee))||[];const p=unique(candidates)||provisional(v.Employee,'','Transition record');p.review=true;p.transitions.push(t);}
 return people.map(p=>({...p,locations:[...p.locations].sort(),recovery:p.assets.filter(a=>!retired(a))})).sort((a,b)=>a.name.localeCompare(b.name)||a.email.localeCompare(b.email));
}
// Match only existing source-linked profiles; do not treat directory accounts
// or name-only similarities as evidence of employment or device ownership.
export function matchDirectory(people,accounts){
 const index=new Map();
 for(const a of accounts||[]){
  for(const mail of new Set([emailKey(a.mail),emailKey(a.upn)].filter(Boolean))){
   if(!index.has(mail))index.set(mail,[]);
   index.get(mail).push(a);
  }
 }
 return people.map(p=>{
  const matches=index.get(emailKey(p.email))||[];
  if(matches.length===1&&nameKey(matches[0].name)===nameKey(p.name))return {...p,directoryStatus:'Verified account match',directoryName:matches[0].name,directoryEmail:matches[0].upn};
  if(matches.length)return {...p,review:true,directoryStatus:'Conflicting directory identity — review'};
  return {...p,directoryStatus:p.email?'No exact directory match — review':'Work email not recorded — review',review:true};
 });
}
export function buildBranches(directory,assets,people,shipments){
 const match=branchMatcher(directory),out=directory.map(b=>({branch:b,assets:[],people:[],shipments:[]}));
 const byBranch=new Map(out.map(x=>[x.branch,x]));const unmapped={assets:[],people:[],shipments:[]};
 for(const a of assets){const b=match(a.location);(b?byBranch.get(b).assets:unmapped.assets).push(a);}
 for(const p of people){const b=new Set(p.locations.map(match).filter(Boolean));if(b.size===1&&p.locations.every(x=>match(x)===[...b][0]))byBranch.get([...b][0]).people.push(p);else unmapped.people.push(p);}
 for(const s of shipments){const v=fields(s),direction=fold(v.Direction);const loc=direction==='incoming'?v.Destination:direction==='outgoing'?v.Origin:(v.Branch||v.Location);const b=match(loc);(b?byBranch.get(b).shipments:unmapped.shipments).push(s);}
 return {branches:out.sort((a,b)=>a.branch.branchName.localeCompare(b.branch.branchName)),unmapped};
}
export const openRecord=r=>! /^(?:completed|closed|delivered|cancelled|canceled|received)$/i.test(clean(fields(r).Status));
export function quality(assets,branches,branchAvailable=true){
 const match=branchMatcher(branches);
 return assets.map(a=>({asset:a,issues:[!clean(a.tag)&&'Missing asset tag',!clean(a.serial)&&!clean(a.imei)&&'Missing serial / IMEI',(!clean(a.location)||(branchAvailable&&!match(a.location)))&&'Location not matched to directory',a.identityConflict&&'Conflicting work email',a.conflicts?.length&&'Conflicting inventory sources',/unclassified|requires review/i.test(a.type+' '+a.manufacturer)&&'Classification missing',/phone/i.test(a.type)&&!a.phone&&'Phone number missing',!clean(a.status)&&'Device status not recorded'].filter(Boolean)})).filter(x=>x.issues.length);
}
export function forecast(assets,year){
 const years=Array.from({length:5},(_,i)=>({year:year+i,count:0,priced:0,cost:0}));let unscheduled=0,overdue=0,later=0;
 for(const a of assets){if(retired(a))continue;const y=/^\d{4}$/.test(clean(a.dueYear))?Number(a.dueYear):0;if(!y){unscheduled++;continue;}if(y<year){overdue++;continue;}if(y>=year+5){later++;continue;}const row=years[y-year];row.count++;const price=clean(a.price).replace(/[$,]/g,'');if(/^\d+(?:\.\d{1,2})?$/.test(price)&&Number(price)>0){row.priced++;row.cost+=Number(price);}}
 return {years,unscheduled,overdue,later};
}
export function dueAlerts({assets,transitions,shipments,tasks},today){
 const limit=new Date(today+'T00:00:00Z');limit.setUTCDate(limit.getUTCDate()+30);const max=limit.toISOString().slice(0,10);
 const due=(v)=>/^\d{4}-\d{2}-\d{2}$/.test(clean(v))&&v<=max;
 return [
  ...assets.filter(a=>!retired(a)&&due(a.warranty)).map(a=>({kind:'Warranty',title:a.model||a.title,date:a.warranty,route:'asset',item:a,key:warrantyKey(a,assets,a.warranty)})),
  ...transitions.filter(openRecord).filter(r=>due(fields(r)['Due date'])).map(r=>({kind:'Employee transition',title:fields(r).Employee,date:fields(r)['Due date'],route:'transition',key:recordKey('transition',r,transitions,fields(r)['Due date'])})),
  ...shipments.filter(openRecord).filter(r=>due(fields(r).ETA||fields(r)['Due date'])).map(r=>({kind:'Shipment',title:fields(r)['Tracking / PRO']||fields(r).Container||'Shipment',date:fields(r).ETA||fields(r)['Due date'],route:'shipment',key:recordKey('shipment',r,shipments,fields(r).ETA||fields(r)['Due date'])})),
  ...tasks.filter(openRecord).filter(r=>due(fields(r)['Due date'])).map(r=>({kind:'Task',title:fields(r).Task,date:fields(r)['Due date'],route:'task',key:recordKey('task',r,tasks,fields(r)['Due date'])}))
 ].sort((a,b)=>a.date.localeCompare(b.date));
}
export function csv(rows){return rows.map(row=>row.map(v=>{let x=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');}
