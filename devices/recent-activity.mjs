// Presentation-only recent activity helpers. Never infer an asset from a person or model.
const text=value=>String(value??'').trim();
const normalized=value=>text(value).toUpperCase();
const present=value=>! /^(?:|n\/?a|none|null|unknown|not available|not recorded|-)$/i.test(text(value));
const short=(value,max=100)=>{const s=text(value);return s.length>max?s.slice(0,max-1)+'…':s;};
const identifierFields={
  key:['Asset key','Asset Key','Asset ID','Asset Id'],
  tag:['Asset tag','Asset Tag'],
  serial:['Serial number','Serial Number','Serial','Service tag','Service Tag'],
  imei:['IMEI']
};
export function recentAssetTitle(record,fallback='Asset record'){
  if(!record)return short(fallback)||'Asset record';
  const model=[record.model,record.device,record.title].find(present);
  const manufacturer=present(record.manufacturer)&&!/^unclassified$/i.test(text(record.manufacturer))?text(record.manufacturer):'';
  return short([manufacturer&&model&&!normalized(model).startsWith(normalized(manufacturer)+' ')&&normalized(model)!==normalized(manufacturer)?manufacturer:'',model||manufacturer].filter(Boolean).join(' ')||fallback);
}
export function recentAssetSummary(record,event){
  const field=name=>event?.fields?.[name]?.after;
  const id=record&&present(record.tag)?'Asset '+short(record.tag,35):record&&present(record.serial)?'Serial '+short(record.serial,35):'';
  const person=field('person'),location=field('location'),status=field('status');
  return [id,present(person)?'Assigned to '+short(person,60):'',present(location)?'Location: '+short(location,55):'',present(status)?short(status,50):'',
    !present(person)&&!present(location)&&!present(status)&&record&&present(record.location)?'Current location: '+short(record.location,55):''].filter(Boolean).join(' · ');
}
export function recentShipmentSummary(values,status){
  return [values.Direction,values.Carrier,status,values['Tracking / PRO']].filter(present).map(value=>short(value,60)).join(' · ');
}
export function makeRecentShipmentMatcher(records){
  const indexes=Object.fromEntries(Object.keys(identifierFields).map(name=>[name,new Map()]));
  for(const record of records)for(const name of Object.keys(indexes)){
    if(!present(record[name]))continue;
    const id=normalized(record[name]),matches=indexes[name].get(id)||[];
    matches.push(record);indexes[name].set(id,matches);
  }
  return shipment=>{
    const values=shipment?.values||{};
    const evidence=[];
    for(const [name,labels] of Object.entries(identifierFields))for(const label of labels){
      if(present(values[label]))evidence.push([name,values[label]]);
    }
    // Only an explicitly labelled identifier, not a name, description or partial match.
    const ref=text(values.Reference);
    for(const match of ref.matchAll(/(?:^|[\s,;|])(?:asset(?:\s+tag)?|serial(?:\s+number)?|service\s+tag|imei)\s*(?:[:#]\s*|\s+)([a-z0-9][a-z0-9-]{2,63})(?=$|[\s,;|])/gi)){
      const label=match[0].trim().toLowerCase(),name=label.startsWith('imei')?'imei':/serial|service/.test(label)?'serial':'tag';
      evidence.push([name,match[1]]);
    }
    // Every supplied identifier must identify the exact same single record.
    if(!evidence.length)return null;
    let record=null;
    for(const [name,id] of evidence){
      const matches=indexes[name].get(normalized(id))||[];
      if(matches.length!==1||(record&&record!==matches[0]))return null;
      record=matches[0];
    }
    return record;
  };
}
