import {availableInventory} from '../devices/stock-classification.mjs?v=stock261231b';
const clean=v=>String(v??'').trim();
const fold=v=>clean(v).toLowerCase().replace(/\s+/g,' ');
const key=v=>fold(v).replace(/[^a-z0-9]/g,'');
export const equipmentNames=['Computer','Desk phone','Mobile phone','Tablet'];
const category=(v)=>{const s=fold(v);return /desk\s*phone|landline|voip|\bip phone\b/.test(s)?'Desk phone':/mobile|cell|smartphone|iphone/.test(s)?'Mobile phone':/tablet|ipad/.test(s)?'Tablet':/computer|laptop|desktop|chromebook|workstation/.test(s)?'Computer':'';};
export function requirementsFor(role,overrides={}){
 return equipmentNames.map(name=>{
  const match=(role?.equipment||[]).find(eq=>category(eq.name)===name);
  const raw=clean(match?.value),explicit=overrides[name];
  return {name,source:explicit?'HR request':raw?'Role requirements':'Not specified',raw:explicit||raw,
   required:explicit==='Required'||explicit==='Not required'?explicit:/^(?:yes|required)(?:\s|$)/i.test(raw)?'Required':/^(?:no|not required|n\/a)(?:\s|$)/i.test(raw)?'Not required':'Review'};
 });
}
const branchKey=v=>({hsv:'hv',indy:'in',dadfw:'dfw',vadfw:'dfw'}[key(v)]||key(v));
function typeOf(r){
 const t=fold([r.type,r.category,r.model].join(' '));
 if(/desk\s*phone|landline|voip|\bip phone\b/.test(t))return 'Desk phone';
 if(/tablet|ipad/.test(t))return 'Tablet';
 if(/smartphone|iphone|android phone|\bphones\b/.test(t))return 'Mobile phone';
 if(/laptop|desktop|notebook|2[- ]?in[- ]?1|chromebook|all[- ]in[- ]one|macbook|optiplex/.test(t))return 'Computer';
 return '';
}
const history=r=>/retired|removed from circulation|disposed|recycled/i.test(r.status||'');
const conflict=r=>r.identityConflict||Boolean(r.conflicts?.length);
const badStatus=r=>/lost|stolen|unavailable|repair|in transit|reserved|damaged|quarantined/i.test(r.status||'');
export function equipmentReadiness({employee,branch,role,overrides={},confirmed={},fleet}){
 const name=fold(employee),branchCode=branchKey(branch?.code||branch?.name),branchKeys=new Set([branchKey(branch?.code),branchKey(branch?.name)].filter(Boolean));
 const rows=(fleet?.items||[]).filter(r=>!history(r));
 return requirementsFor(role,overrides).map(req=>{
  const candidates=rows.filter(r=>typeOf(r)===req.name);
  const assigned=candidates.filter(r=>name&&[r.person,r.employeeName].some(x=>fold(x)===name));
  const isLocal=r=>branchKeys.has(branchKey(r.location));
  const stock=candidates.filter(r=>!conflict(r)&&!badStatus(r)&&availableInventory(r,r.status));
  const local=stock.filter(isLocal),elsewhere=stock.filter(r=>!isLocal(r));
  const complete=Boolean(fleet&&(!['Mobile phone','Tablet'].includes(req.name)||fleet.carrier?.status==='Live shared workbook'||fleet.carrier?.status==='Embedded carrier sheet'));
  const ready=assigned.some(r=>!conflict(r)&&!badStatus(r)&&isLocal(r)&&/^in service$/i.test(clean(r.status)));
  let state='Review requirement',action='Confirm the hiring request.';
  if(req.required==='Not required'){state='Not required';action='No equipment requested.';}
  else if(req.required==='Required'){
   if(confirmed[req.name]){state='Confirmed ready';action='Manually confirmed in this draft.';}
   else if(!fleet){state='Inventory not checked';action='Check live inventory.';}
   else if(ready){state='In service · verify handoff';action='Confirm device is ready for the employee.';}
   else if(assigned.length){state='Assigned · verify readiness';action='Confirm deployment, location and any source discrepancies.';}
   else if(req.name==='Desk phone'){state='Manual verification';action='Desk phones are not reliably tracked in asset inventory. Confirm with the branch.';}
   else if(!branchCode||!name){state='Enter employee and branch';action='Complete employee name and branch.';}
   else if(local.length){state='Available locally';action='Confirm suitability and reserve or assign in Asset Management.';}
   else if(elsewhere.length){state='Available elsewhere';action='Confirm transfer or shipping and assignment.';}
   else if(!complete){state='Inventory incomplete';action='Verify cellular source before deciding to purchase.';}
   else{state='No available stock';action='Check backfill equipment or arrange procurement.';}
  }
  return {...req,state,action,assigned,local,elsewhere,complete};
 });
}
export function equipmentSummary(rows){
 return rows.map(r=>r.name+': '+r.required+' ('+r.source+') — '+r.state+(r.assigned.length?' · Assigned assets: '+r.assigned.map(a=>a.tag||a.serial||a.device||a.model).join(', '):'')).join('\n');
}
