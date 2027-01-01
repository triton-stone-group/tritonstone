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
