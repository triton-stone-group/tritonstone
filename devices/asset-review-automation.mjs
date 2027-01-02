// Pure scheduled review planner. Data remains private; no mailbox or workbook mutations.
import {readRoster,groupEmployeeAssets,readPreferredNames} from './roster.mjs';
import {mergeAssets,valid} from './inventory-model.mjs';
import {readAssetEvents,sourceLifecycleStatus,currentLifecycleStatus,auditKey} from './asset-audit.mjs';
import {isUnassignedStock} from './stock-classification.mjs';
import {assetReviewState,assetInactivity,assignmentBaseline,findVerifiedRecipient,safeRecipient,usageFor,emailText,EQUIPMENT_REVIEW_CC} from './employee-equipment-summary.mjs';
import {createHash} from 'node:crypto';
const fold=v=>String(v??'').trim().toLowerCase();
const compact=v=>fold(v).replace(/[^\p{L}\p{N}]/gu,'');
const nameKey=v=>{let n=String(v||'').trim(),c=n.split(',').map(x=>x.trim());if(c.length>1&&c[1])n=[c[1],c[0],...c.slice(2)].join(' ');return (n.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/['’]/g,'').match(/[\p{L}\p{N}]+/gu)||[]).join(' ');};
const get=(a,...keys)=>keys.map(k=>a.values.get(k)).find(Boolean)||'';
const hash=v=>createHash('sha256').update(v).digest('hex');
const isActive=a=>!currentLifecycleStatus(a).split('/').some(s=>/^(retired|disposed|removed from circulation|recycled)$/i.test(s.trim()));
const fields=['person','location','tag','serial','imei','eid','manufacturer','type','model','touch','os','device','warranty','dueYear','price','status'];
export function normalizeReviewAssets({mdl,carrier,directory,utils}){
  if(!Array.isArray(directory)||!directory.length)throw Error('Current employee directory required');
  const primary=readRoster(mdl,utils),supplement=readRoster(carrier,utils).filter(t=>fold(t.name)==='at&t list'&&t.records.length);
  if(!primary.some(t=>fold(t.name)==='mdl'&&t.records.length)||!supplement.length)throw Error('Complete MDL and AT&T inventory sources required');
  const tabs=primary.filter(t=>fold(t.name)!=='at&t list').concat(supplement);
  const filter=a=>valid(get(a,'tag #','asset tag #'))||!/^don['’]?t contact$/i.test(get(a,'device name'))||!/^don['’]?t contact$/i.test(get(a,'serial/ service tag','serial #','service tag','serial number','serial'));
  const records=mergeAssets(tabs.filter(t=>['mdl','device inventory','at&t list'].includes(fold(t.name))).flatMap(t=>t.records).filter(filter));
  if(!records.length)throw Error('Empty combined inventory');
  const rows=primary.find(t=>t.name==='Portal Asset Changes')?.changes||[['Asset key','Changed fields','Saved at UTC']];
  const edits=Object.create(null);
  for(const [key,text] of rows.slice(1)){
    if(String(key).startsWith('employee-display:'))continue;
    if(!key)throw Error('Missing asset key');
    const val=JSON.parse(text);
    if(!val||typeof val!=='object'||Array.isArray(val))throw Error('Invalid asset changes');
    const {[auditKey]:audit,...change}=val;edits[key]={...edits[key],...change};
  }
  const keys=records.map(a=>['serial','imei','tag','device'].filter(k=>valid(a[k])&&!/contact|guest|warehouse|reception/i.test(a[k])).map(k=>k+'='+compact(a[k])).join('|')||'review:'+a.sources.map(s=>[s.sheet,s.row,get(s,'device name'),get(s,'name'),get(s,'location')].join(':')).join('|'));
  records.forEach((a,i)=>{
    a.key=keys[i]&&keys.indexOf(keys[i])===keys.lastIndexOf(keys[i])?keys[i]:'';
    a.status=sourceLifecycleStatus(a);for(const k of fields)if(a.key&&typeof edits[a.key]?.[k]==='string')a[k]=edits[a.key][k];
  });
  groupEmployeeAssets(records,directory,readPreferredNames(rows));
  const events=readAssetEvents(rows.filter(([key],i)=>i===0||!String(key).startsWith('employee-display:')));
  return {records,events};
}
export function planAssetDrafts({records,events=[],checkpoint,report,intune,workspace,recipients,claims=[],now=Date.now()}){
  assetReviewState(checkpoint);
  if(!Array.isArray(records)||!records.length||!Array.isArray(claims))throw Error('Complete asset inventory and claim history required');
  const claimed=new Set(claims),groups=new Map(),evidenceReasons={},assessments=[],counts={assigned:0,current:0,active:0,upcoming:0,due:0,overdue:0,evidence:0,recipientGap:0,alreadyClaimed:0,drafts:0};
  for(const a of records){
    if(!isActive(a)||isUnassignedStock(a.person))continue;
    counts.assigned++;
    const x=assetInactivity({asset:a,all:records,checkpoint,assignment:assignmentBaseline([a],events,nameKey),report,intune,workspace,now});
    counts[x.state]=(counts[x.state]||0)+1;
    if(x.state==='evidence')evidenceReasons[x.reason]=(evidenceReasons[x.reason]||0)+1;
    assessments.push({asset:a,review:x});
    const k=a.employeeKey;
    if(!k||a.employeeReview)continue;
    if(!groups.has(k))groups.set(k,{assets:[],due:[]});const g=groups.get(k);g.assets.push(a);
    if(!['due','overdue'].includes(x.state)||!x.cycle)continue;
    const cycle=hash(x.cycle);
    if(claimed.has(cycle)){counts.alreadyClaimed++;continue;}
    g.due.push({a,cycle,due:x.due});
  }
  const plans=[];
  for(const [key,g] of groups){
    if(!g.due.length)continue;
    const name=g.assets[0].employeeName||g.assets[0].person;
    const emails=[...new Set(g.assets.map(a=>safeRecipient(a.employeeDirectoryEmail)).filter(Boolean))];
    const explicit=findVerifiedRecipient(name,g.assets,recipients,now)?.email;
    const email=safeRecipient(explicit||(emails.length===1&&g.assets.every(a=>!a.employeeReview)?emails[0]:''));
    if(!email||g.assets.some(a=>a.employeeReview)){counts.recipientGap+=g.due.length;continue;}
    const cycles=g.due.map(x=>x.cycle).sort(),id=hash(JSON.stringify([email.toLowerCase(),cycles]));
    const items=g.assets.map(a=>({name:a.model||a.device||a.type||'Equipment',tag:valid(a.tag)?String(a.tag):'',type:a.type||'Equipment',usage:usageFor(a,null,records,now,report)}));
    plans.push({id,cycles,to:email,cc:EQUIPMENT_REVIEW_CC,subject:'IT equipment review — '+name,name,items,body:emailText(name,items)});
  }
  counts.drafts=plans.length;
  return {counts,plans,evidenceReasons,assessments};
}
