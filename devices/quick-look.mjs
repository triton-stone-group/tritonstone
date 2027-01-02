import {normalize, valid} from './inventory-model.mjs?v=approved-names261231';
const text=value=>String(value??'').trim();
const serial=value=>valid(value)?text(value).toUpperCase():'';
const imei=value=>/^\d{14,16}$/.test(text(value))?text(value):'';
const statusKeys=['line status','service status','subscriber status','cellular status','wireless status'];

// Carrier workbook and imported snapshots are evidence of recorded status only.
// Do not infer a live subscription or radio signal from identifiers or asset status.
export function carrierQuickLook(record, number=''){
  const carrier=(record.sources||[]).filter(source=>text(source.sheet).toLowerCase()==='at&t list');
  const localSerial=serial(record.serial),localImei=imei(record.imei);
  const matches=carrier.filter(source=>{
    const remote=normalize(source),s=serial(remote.serial),i=imei(remote.imei);
    return ((localSerial&&s===localSerial)||(localImei&&i===localImei))&&
      !(localSerial&&s&&s!==localSerial)&&!(localImei&&i&&i!==localImei);
  });
  const line=number||'Phone number not recorded';
  const sourceNote='AT&T record · not live Premier';
  if(matches.length>1||carrier.length>matches.length)return {value:'Carrier match needs review',tone:'attention',bars:'unknown',note:line+' · '+sourceNote};
  if(matches.length===1){
    const statuses=statusKeys.map(key=>text(matches[0].values.get(key))).filter(valid).map(value=>value.toLowerCase());
    const isActive=value=>value==='active';
    const isInactive=value=>/^(?:inactive|cancelled|canceled|disconnected|suspended)$/.test(value);
    if(statuses.length&&statuses.every(isActive))return {value:'Active · carrier record',tone:'positive',bars:'active',note:line+' · '+sourceNote};
    if(statuses.length&&statuses.every(isInactive))return {value:statuses[0][0].toUpperCase()+statuses[0].slice(1)+' · carrier record',tone:'negative',bars:'off',note:line+' · '+sourceNote};
    return {value:'Line recorded · status unverified',tone:'attention',bars:'unknown',note:line+' · '+sourceNote};
  }
  if(number||localImei)return {value:number?'Line recorded · status unverified':'Cellular ID recorded · line unverified',tone:'attention',bars:'unknown',note:line+' · No exact carrier record'};
  const wifiOnly=/\bwi[ -]?fi[ -]+only\b/i.test([record.model,record.type].join(' '));
  return {value:wifiOnly?'Wi-Fi only':'No cellular line recorded',tone:'neutral',bars:'off',note:wifiOnly?'Recorded model description':'Service availability not confirmed'};
}

const evidenceText=value=>typeof value==='string'?value.trim().slice(0,100):'';
const recordedField=(record,keys)=>{
  const values=new Map();
  for(const source of record.sources||[]){
    for(const key of keys){
      const value=text(source.values?.get(key));
      if(valid(value))values.set(value.toLowerCase(),value);
    }
  }
  return values.size>1?'Conflicting source values':values.size===1?[...values.values()][0]:'';
};
// Display actual, explicit fields only. Model availability is not proof of this
// unit's storage, finish or service start; registry dates are not service dates.
export function quickMetadata(record){
  return {
    storage:recordedField(record,['storage capacity','device storage','storage','internal storage','storage size']),
    ram:recordedField(record,['ram','installed ram','memory capacity','system memory']),
    color:recordedField(record,['device color','device colour','color','colour','finish']),
    os:valid(record.os)?text(record.os):recordedField(record,['os version','operating system version','operating system','os']),
    inService:recordedField(record,['in service date','in-service date','date in service','placed in service','service start date','asset in service date'])
  };
}
const stamp=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
export function workspaceCheckInLabel(raw,now=Date.now()){
  const seen=evidenceText(raw);if(!seen)return '';
  if(!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(seen))return 'Check-in timezone unverified';
  const at=Date.parse(seen);if(!Number.isFinite(at)||at>now+5*60000)return 'Check-in timestamp unverified';
  return 'Last reported '+stamp(at);
}
// The same exact-serial/IMEI evidence powers both the badges and the filters.
export function snapshotQuickLook(kind,record,result,unique,applicable=true){
  const registry=kind==='apple';
  const make=(value,tone='neutral',note='',filter='other')=>({value,tone,note,filter});
  if(!applicable)return make(registry?'Not applicable':'Not assessed for this device','neutral','','na');
  if(!unique)return make('Serial needs review','attention','','review');
  if(!result)return make('Snapshot unavailable','attention','','review');
  const id=serial(record.serial),devices=result.data.devices;
  const match=Object.hasOwn(devices,id)?devices[id]:null;
  const snapshot=(registry?'Registry snapshot ':'Snapshot ')+stamp(result.time);
  if(!match||serial(match.serialNumber)!==id){
    const localImei=imei(record.imei);
    const candidates=localImei?Object.values(devices).filter(d=>registry?(Array.isArray(d.imeis)&&d.imeis.some(v=>imei(v)===localImei)):imei(d.imei)===localImei):[];
    if(candidates.length)return make('Identifier needs review','attention',snapshot+' · IMEI found but serial differs or is ambiguous','review');
    return make(registry?'No exact registry match':'No exact match','attention',snapshot+(result.stale?' · stale':' · not found in snapshot; enrollment not established'),result.stale?'review':'unmatched');
  }
  const local=imei(record.imei);
  const remote=registry?(Array.isArray(match.imeis)?match.imeis.map(imei).filter(Boolean):[]):[imei(match.imei)].filter(Boolean);
  if(local&&remote.length&&!remote.includes(local))return make('IMEI mismatch','attention',snapshot,'review');
  const value=evidenceText(registry?match.status:match.enrollmentStatus)||'Not reported';
  const seen=registry?'':workspaceCheckInLabel(match.lastSeen),owner=registry?'':evidenceText(match.ownership);
  const note=[seen,owner,snapshot].filter(Boolean).join(' · ');
  const positive=registry?/^assigned$/i.test(value):/^enrolled$/i.test(value);
  const negative=registry?/^(?:unassigned|released|not assigned|removed)$/i.test(value):/^(?:unenrolled|un-enrolled|not enrolled|inactive|retired|unmanaged|not managed|enrollment failed|removed|deleted)$/i.test(value);
  return make(value+(result.stale?' · stale':''),result.stale?'attention':positive?'positive':negative?'negative':'neutral',note,result.stale?'review':positive?'positive':negative?'negative':'other');
}

// Public sign-in links only. Never place an inventory identifier in a URL.
// An explicit link click may copy a lookup value locally; it makes no API call.
const consoleLinks=Object.freeze({
  cell:'https://www.wireless.att.com/business/index.jsp',
  mdm:'https://cn927.awmdm.com/AirWatch/#/Device/List',
  intune:'https://intune.microsoft.com/?ref=AdminCenter#view/Microsoft_Intune_DeviceSettings/DevicesMenu/~/allDevices',
  apple:'https://business.apple.com/login?r=https%253A%252F%252Fbusiness.apple.com%252F'
});
export function consoleShortcut(kind,record,number='',allowed=false){
  const href=Object.hasOwn(consoleLinks,kind)?consoleLinks[kind]:'';
  const result=(lookup='',lookupLabel='')=>({href,lookup,lookupLabel});
  if(!href||!allowed)return result();
  if(kind==='cell'){
    const digits=String(number).replace(/\D/g,'');
    return /^(?:1)?\d{10}$/.test(digits)?result(digits.slice(-10),'phone number'):result();
  }
  const id=serial(record.serial);
  if(/^[A-Z0-9-]{4,64}$/.test(id))return result(id,'serial');
  const model=text(record.model||record.device||'');
  return valid(model)&&model.length<=100?result(model,'model'):result();
}
