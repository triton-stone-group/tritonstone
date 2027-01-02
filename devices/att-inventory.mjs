// Read-only AT&T Mobility eBonding evidence. This is a normalized private
// snapshot contract, not an AT&T API client. A trusted backend must create it
// only after successful authorized carrier reads. Never publish snapshot data.
import {carrierQuickLook} from './quick-look.mjs?v=270101x';
export const ATT_MAX_AGE_MS=36*60*60*1000;
const clean=v=>typeof v==='string'?v.trim():'';
const phone=v=>{const s=clean(v).replace(/[\s().+-]/g,'');return /^(?:1)?\d{10}$/.test(s)&&!/^0+$/.test(s)?s.slice(-10):'';};
const imei=v=>{const s=clean(v);return /^\d{14,16}$/.test(s)&&!/^0+$/.test(s)?s:'';};
const serial=v=>{const s=clean(v).toUpperCase();return /^[A-Z0-9-]{4,64}$/.test(s)&&!/^(?:UNKNOWN|NONE|NULL|N-A|UNSPECIFIED|0+)$/.test(s)?s:'';};
const date=(value,now)=>{const s=clean(value),t=Date.parse(s);return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(s)&&Number.isFinite(t)&&t>=Date.UTC(2000,0,1)&&t<=now+300000?t:null;};
const stamp=t=>new Date(t).toLocaleString('en-US',{dateStyle:'short',timeStyle:'short',timeZone:'America/New_York'})+' ET';
const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER?v:null;
const add=(map,k,v)=>{if(!k)return;const bucket=map.get(k)||[];bucket.push(v);map.set(k,bucket);};
export function indexAttPortalIdentifiers(records){
  const phones=new Map(),imeis=new Map(),serials=new Map();
  for(const row of records){add(phones,phone(row.phone),row);add(imeis,imei(row.imei),row);add(serials,serial(row.serial),row);}
  return {phones,imeis,serials};
}
export function parseAttSnapshot(data,now=Date.now()){
  const time=date(data?.refreshedUtc,now);
  if(data?.schema!==1||data.source!=='att-mobility-ebonding'||data.complete!==true||time===null||!Array.isArray(data.lines)||!data.lines.length||data.lines.length>10000)throw Error('Invalid AT&T evidence snapshot');
  const phones=new Map(),imeis=new Map();
  for(const raw of data.lines){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid AT&T line record');
    const p=phone(raw.phone),i=imei(raw.imei),s=serial(raw.serialNumber);
    if(!p)throw Error('AT&T snapshot line needs a valid phone');
    const verified=date(raw.statusVerifiedUtc,now);
    const status=clean(raw.status).toLowerCase();
    const u=raw.usage;
    const usageTime=date(u?.asOfUtc,now);
    const usage=usageTime!==null&&usageTime<=time+300000?{time:usageTime,dataBytes:amount(u.dataBytes),voiceMinutes:amount(u.voiceMinutes),messages:amount(u.messages)}:null;
    const line={phone:p,imei:i,serial:s,status,statusTime:verified!==null&&verified<=time+300000?verified:null,usage};
    add(phones,p,line);add(imeis,i,line);
  }
  return {phones,imeis,time};
}
function legacy(record,number,note){
  const base=carrierQuickLook(record,number);
  if(base.tone==='neutral')return base;
  const recorded=base.value.includes('· carrier record')?base.value.split(' · ')[0]+' recorded · API unverified':base.value;
  return {...base,value:recorded,tone:'attention',bars:'unknown',note:[base.note,note].filter(Boolean).join(' · ')};
}
function usageText(usage,now){
  if(!usage||now-usage.time>ATT_MAX_AGE_MS)return 'Usage not current';
  const parts=[];
  if(usage.dataBytes!==null)parts.push((usage.dataBytes>0&&usage.dataBytes<1e6?'<0.001':(usage.dataBytes/1e9).toLocaleString('en-US',{maximumFractionDigits:3}))+' GB');
  if(usage.voiceMinutes!==null)parts.push(usage.voiceMinutes.toLocaleString('en-US',{maximumFractionDigits:2})+' min');
  if(usage.messages!==null)parts.push(usage.messages.toLocaleString('en-US')+' messages');
  return parts.length?'Cycle usage: '+parts.join(' / ')+' · as of '+stamp(usage.time):'Usage not reported';
}
export function attQuickLook(record,number='',result=null,local=null,now=Date.now()){
  const p=phone(number||record.phone),i=imei(record.imei),s=serial(record.serial);
  if(!p&&!i)return legacy(record,number,'');
  if(!result)return legacy(record,number,'AT&T API evidence unavailable');
  if(result.pending===true){const base=legacy(record,number,'No API evidence published yet');return {...base,value:'AT&T API pending · unverified',pending:true};}
  const review=(label,note)=>({value:label,tone:'attention',bars:'unknown',note:[number,note].filter(Boolean).join(' · ')});
  if(!p||!i)return review('Line match needs review','Exact phone and IMEI required');
  if(!local||local.phones.get(p)?.length!==1||local.imeis.get(i)?.length!==1||(s&&local.serials.get(s)?.length!==1))return review('Line match needs review','Duplicate or missing portal identifier');
  const pm=result.phones.get(p)||[],im=result.imeis.get(i)||[];
  if(pm.length!==1||im.length!==1||pm[0]!==im[0]||(s&&pm[0]?.serial&&s!==pm[0].serial))return review('Line status unverified',pm.length||im.length?'Carrier identifiers conflict or are duplicated':'No exact carrier line match');
  const line=pm[0],verified=line.statusTime===null?'Status verification time unavailable':'Last verified '+stamp(line.statusTime);
  const usage=usageText(line.usage,now);
  const note=[number,verified,usage].filter(Boolean).join(' · ');
  if(now-result.time>ATT_MAX_AGE_MS||line.statusTime===null||now-line.statusTime>ATT_MAX_AGE_MS)return review('Carrier status stale / unverified',[verified,'Refresh required',usage].join(' · '));
  if(line.status==='active')return {value:'Active · AT&T verified',tone:'positive',bars:'active',note};
  const inactive={suspended:'Suspended',inactive:'Inactive',cancelled:'Cancelled',canceled:'Cancelled',disconnected:'Disconnected'};
  if(Object.hasOwn(inactive,line.status))return {value:inactive[line.status]+' · AT&T verified',tone:'negative',bars:'off',note};
  return review('Line status unverified',[verified,'Unknown carrier status',usage].join(' · '));
}
