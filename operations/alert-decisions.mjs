// Private reminder decisions are independent of equipment and task status.
const str=v=>String(v??'').trim();
const valid=v=>!!str(v)&&! /^(?:n\/?a|none|null|unknown|not available|not enrolled on vmw|-)$/i.test(str(v));
const comp=v=>str(v).toLowerCase().replace(/[^a-z0-9]/g,'');
export function assetIdentity(a){
 for(const type of ['serial','imei','tag']){const v=comp(a[type]);if(valid(a[type])&&v)return [type,v];}
 return null;
}
export function warrantyKey(a,assets,date){
 const id=assetIdentity(a);if(!id||assets.filter(b=>valid(b[id[0]])&&comp(b[id[0]])===id[1]).length!==1)return '';
 return JSON.stringify(['warranty',...id,date]);
}
export function recordKey(kind,r,records,date){
 const id=str(r.id);if(!id||records.filter(b=>str(b.id)===id).length!==1)return '';
 return JSON.stringify([kind,id,date,str(r.updatedAt)]);
}
export function readDecisions(raw){
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.some(d=>!d||typeof d.key!=='string'||!d.key||!['acknowledged','dismissed','restored'].includes(d.decision)||typeof d.at!=='string'||!d.at||typeof d.reason!=='string'||!d.reason.trim()||typeof d.actor!=='string'||!d.actor))throw Error('Reminder history is invalid. No reminders have been suppressed.');
 return raw;
}
export function latestDecisions(history){
 const map=new Map();for(const d of readDecisions(history))map.set(d.key,d);
 return map;
}
export function separateAlerts(alerts,history){
 const decisions=latestDecisions(history),active=[],handled=[];
 for(const a of alerts){const d=a.key&&decisions.get(a.key);if(d&&d.decision!=='restored')handled.push({...a,decision:d});else active.push(a);}
 return {active,handled};
}
