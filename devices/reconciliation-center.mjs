// Read-only grouping: one work item per uniquely identified active asset/line.
// Each original finding and its independent decision remains intact.
const text=v=>String(v??'').trim();
const tag=v=>{const x=text(v).toUpperCase();return /^(?:|N\/?A|NONE|UNKNOWN|-)$/i.test(x)?'':x};
const phone=v=>{const x=text(v).replace(/\D/g,'');return x.length===10?x:x.length===11&&x[0]==='1'?x.slice(1):''};
const closed=d=>d?.status==='No action needed';
function buckets(assets,key){const m=new Map();for(const a of assets){const k=key(a);if(k){const list=m.get(k)||[];list.push(a);m.set(k,list)}}return m}
export function consolidateReconciliation({assets,inventory=[],wireless=[],api=[],inventoryDecisions=new Map(),wirelessDecisions=new Map(),apiDecisions=new Map()}){
 const byId=new Map(assets.map(a=>[a.id,a])),tags=buckets(assets,a=>tag(a.tag)),phones=buckets(assets,a=>phone(a.phone)),groups=new Map(),seen=new Set();
 const totals={inventory:0,wireless:0,api:0};
 function add(source,c,a,other,decision){
  const id=source+'|'+c.id;if(seen.has(id))return;seen.add(id);
  const key=a?'asset|'+a.id:other||id;
  const group=groups.get(key)||{id:key,assetId:a?.id||null,title:a?.title||c.title||c.type||'Report finding',subtitle:a?.subtitle||'',findings:[]};
  const open=!closed(decision);if(open)totals[source]++;
  group.findings.push({source,id:c.id,title:c.title||c.type||'Finding',detail:c.detail||c.why||'',decision,open});groups.set(key,group);
 }
 for(const c of inventory)add('inventory',c,byId.get(c.assetId),null,inventoryDecisions.get(c.id));
 for(const c of wireless){
  const t=tag(c.asset),p=phone(c.number),ts=t?tags.get(t)||[]:[],ps=p?phones.get(p)||[]:[];
  // If both identifiers exist, both must agree. Ambiguous carrier-only lines
  // remain line work items and never silently attach to an arbitrary asset.
  const a=t&&p?(ts.length===1&&ps.length===1&&ts[0]===ps[0]?ts[0]:null):t?(ts.length===1?ts[0]:null):p?(ps.length===1?ps[0]:null):null;
  add('wireless',c,a,p?'line|'+p:null,wirelessDecisions.get(c.id));
 }
 for(const c of api)add('api',c,byId.get(c.assetId),null,apiDecisions.get(c.id));
 const all=[...groups.values()].map(g=>({...g,open:g.findings.filter(f=>f.open).length}));
 const outstanding=all.filter(g=>g.open>0);
 const raw=Object.values(totals).reduce((a,b)=>a+b,0);
 return {all,outstanding,totals,raw,combined:outstanding.length,grouped:raw-outstanding.length};
}
export function apiReviewCases(records,{rowId,lookups,evidence}){
 const result=[];
 for(const r of records){
  const values=lookups(r),confirmed=values.some(e=>['positive','negative','other'].includes(e.filter)||e.match!=null),review=values.some(e=>e.filter==='review');
  if(confirmed&&!review)continue;
  const title=confirmed?'Conflicting or incomplete API evidence':review?'Unconfirmed identity · needs review':'No external identity match';
  // Only stable identity/status evidence, not sync time, is fingerprinted.
  const id=JSON.stringify([rowId(r),r.serial||'',r.imei||'',r.model||'',values.map(e=>[e.filter,e.value]),evidence(r)]);
  result.push({assetId:rowId(r),id,title,detail:values.map((e,i)=>['Intune','Workspace ONE','Apple Business Manager'][i]+': '+e.value).join(' · '),values});
 }
 return result;
}
export function readApiDecisions(data){
 if(!data)return new Map();
 if(data.schema!=='triton-api-review-v1'||!Array.isArray(data.decisions)||data.decisions.length>10000)throw Error('Invalid API review checkpoint.');
 const map=new Map();
 for(const row of data.decisions){if(!Array.isArray(row)||typeof row[0]!=='string'||map.has(row[0])||!['No action needed','Review later'].includes(row[1]?.status)||typeof row[1]?.note!=='string'||!row[1].note.trim())throw Error('Invalid API decision.');map.set(row[0],row[1]);}
 return map;
}

export function buildInventoryCases(records,{isActive,rowId,normalize,valid}){
 const text=v=>String(v??'').trim(),canon=v=>text(v).toLowerCase().replace(/[^a-z0-9]/g,''),display=v=>text(v)||'Not recorded / unassigned';
 const fields={person:'Assigned to',location:'Location',tag:'Asset tag',serial:'Serial / service tag',imei:'IMEI',eid:'EID',model:'Model'};
    return records.filter(r=>isActive(r)&&r.conflicts?.length).map(r=>{
      const asset=valid(r.tag)?'Asset '+r.tag:r.imei?'IMEI '+r.imei:r.serial?'Serial '+r.serial:r.title||'Asset record';
      const collision=r.conflicts.some(x=>/identifier|ambiguous/i.test(x)), own=r.sources.map(s=>({source:s,n:normalize(s)}));
      const related=collision?records.filter(x=>x!==r&&['tag','serial','imei'].some(k=>valid(r[k])&&valid(x[k])&&canon(r[k])===canon(x[k]))):[];
      const rows=[...own,...related.flatMap(x=>x.sources.map(s=>({source:s,n:normalize(s)})))];
      const distinct=k=>[...new Set(rows.map(x=>text(x.n[k])).filter(valid).map(canon))].length>1;
      const keys=Object.keys(fields).filter(k=>r.conflicts.some(c=>c.startsWith(k+' differs'))||(collision&&['tag','serial','imei','person','location','model'].includes(k)&&distinct(k)));
      const fieldsToReview=keys.map(k=>({label:fields[k],current:display(r[k]),sources:rows.map(x=>({source:x.source.sheet+' · row '+x.source.row,value:display(x.n[k])}))}));
      if(collision||!keys.length)fieldsToReview.push({label:'Record identity',current:asset,sources:rows.map(x=>({source:x.source.sheet+' · row '+x.source.row,value:[x.n.tag&&'Tag '+x.n.tag,x.n.serial&&'Serial '+x.n.serial,x.n.imei&&'IMEI '+x.n.imei,x.n.person,x.n.model].filter(Boolean).join(' · ')||'No identifier'}))});
      return {assetId:rowId(r),id:JSON.stringify([rowId(r),fieldsToReview,r.conflicts]),title:asset+' · '+display(r.model),subtitle:display(r.person)+' · '+display(r.location),fields:fieldsToReview,conflicts:r.conflicts,researchIdentifiers:[valid(r.tag)&&'Asset '+r.tag,valid(r.serial)&&'Serial '+r.serial,valid(r.imei)&&'IMEI '+r.imei,valid(r.phone)&&'Phone '+r.phone].filter(Boolean).join(' · ')};
    });
}
