// Asset events share the existing append-only workbook row with the edit itself.
export const auditKey='_portalAudit';
export const fieldLabels={person:'Assigned employee',location:'Location',tag:'Asset tag',serial:'Serial / service tag',imei:'IMEI',manufacturer:'Manufacturer',type:'Form factor',model:'Model',touch:'Touchscreen',os:'Operating system',device:'Device name',warranty:'Warranty end',dueYear:'Replacement year',price:'Replacement cost'};
export function makeAssetEvent(record,changes,reason,actor,at,id){
  const note=String(reason??'').trim();
  if(!note||note.length>2000)throw Error('Enter a reason or note (1–2,000 characters).');
  if(!actor||!id||!at)throw Error('Sign in before saving activity.');
  const fields=Object.fromEntries(Object.entries(changes).map(([key,after])=>[key,{before:String(record[key]??''),after:String(after??'')}]));
  const action=Object.hasOwn(changes,'location')?'Location transfer':Object.hasOwn(changes,'person')?'Assignment change':Object.keys(changes).length?'Asset updated':'Note added';
  return {version:1,id,at,actor,action,note,asset:record.tag||record.serial||record.device||record.key,fields};
}
export function readAssetEvents(rows){
  return rows.slice(1).flatMap(([key,json,at])=>{
    if(!key||String(key).startsWith('write-test:'))return [];
    const change=JSON.parse(json);
    if(!change||typeof change!=='object'||Array.isArray(change))throw Error('Invalid asset change row.');
    const audit=change[auditKey];
    if(audit?.version===1&&audit.fields&&audit.id)return [{...audit,key}];
    const fields=Object.fromEntries(Object.entries(change).filter(([k])=>k!==auditKey).map(([k,after])=>[k,{before:null,after:String(after??'')}]));
    return Object.keys(fields).length?[{key,asset:key,at:at||'',actor:'Not recorded',action:'Historical edit',note:'Reason not recorded',fields}]:[];
  }).reverse();
}
export function assetRow(key,changes,event){
  return [key,JSON.stringify({...changes,[auditKey]:event}),event.at];
}
export function assetRowsSignature(rows,key){
  return JSON.stringify(rows.slice(1).filter(row=>row[0]===key));
}
export function renderAssetAudit(host,events,{node,filter=false,openAsset}){
  const bar=node('div','','asset-audit-controls'),list=node('div','','asset-audit-list');
  const search=node('input'),action=node('select');
  if(filter){
    search.type='search';search.placeholder='Search asset, person, location or note';search.setAttribute('aria-label','Search activity');
    action.setAttribute('aria-label','Filter activity type');
    action.append(new Option('All activity',''),...Array.from(new Set(events.map(e=>e.action))).sort().map(e=>new Option(e,e)));
    bar.append(search,action);host.append(bar);
  }
  host.append(list);
  function draw(){
    const query=search.value.trim().toLowerCase();
    const matches=events.filter(e=>(!action.value||e.action===action.value)&&(!query||JSON.stringify(e).toLowerCase().includes(query)));
    list.replaceChildren(node('p',matches.length+' recorded event'+(matches.length===1?'':'s')));
    if(!matches.length)list.append(node('p','No recorded activity.'));
    for(const event of matches){
      const card=node('article','','asset-audit-event'),top=node('div','','asset-audit-title');
      const date=event.at&&new Date(event.at);
      top.append(node('strong',event.action),node('small',date&&!isNaN(date)?date.toLocaleString():String(event.at||'Time not recorded')));
      card.append(top,node('small',event.asset+' · '+event.actor),node('p',event.note));
      for(const [field,{before,after}] of Object.entries(event.fields)){
        const row=node('div','','asset-audit-diff');
        row.append(node('b',fieldLabels[field]||field),node('span',before===null?'Previous value not recorded':String(before||'Not recorded')),node('span',String(after||'Not recorded')));
        card.append(row);
      }
      if(openAsset){const btn=node('button','Open asset');btn.type='button';btn.onclick=()=>openAsset(event.key);card.append(btn);}
      list.append(card);
    }
  }
  search.oninput=action.onchange=draw;draw();
}
