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

// The original row text remains evidence, not a reconstructed transfer event.
// Notes may contain several names/dates in one cell; preserve the wording and order.
const present=value=>! /^(?:|n\/?a|none|null|unknown|not available|-)$/i.test(String(value??'').trim());
const norm=value=>String(value??'').trim().toLowerCase();
const historyColumn=label=>/^(?:(?:inventory |asset |equipment |device |assignment |transfer |historical |history )?(?:notes?|comments?|remarks?)|(?:asset |equipment |device |assignment |transfer |user |employee )?history|(?:old|previous|prior|former) (?:users?|employees?|owners?|assignees?)(?: name)?)(?:\s*\d+)?$/i.test(String(label??'').trim().replace(/[_-]+/g,' '));
export function workbookHistory(record){
  const found=new Map();
  for(const source of record.sources||[]){
    const fields=Array.isArray(source.fields)?source.fields:[...((source.values instanceof Map?source.values:new Map()).entries())].map(([label,value])=>({label,value}));
    const ref=[source.sourceName,source.sheet&&source.sheet+(source.row?' · row '+source.row:'')].filter(Boolean).join(' / ');
    for(const field of fields){
      const label=String(field.label||field.key||'').trim();
      const value=String(field.value??'').trim();
      if(!historyColumn(label)||!present(value))continue;
      const key=norm(label)+'\u0000'+value;
      if(!found.has(key))found.set(key,{kind:'workbook',label,note:value,sources:[]});
      const entry=found.get(key);
      if(ref&&!entry.sources.includes(ref))entry.sources.push(ref);
    }
  }
  return [...found.values()];
}
// Separate only explicit date-prefixed passages; do not interpret dates in prose,
// guess missing years, reorder notes, or fabricate a separate event/actor.
export function workbookNoteSegments(value){
  const text=String(value??'');
  const marks=[...text.matchAll(/(^|\s)(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s*(?:--+|-(?=\s*[A-Za-z]))/g)].filter(m=>{
    const [month,day]=m[2].split('/').map(Number);return month>=1&&month<=12&&day>=1&&day<=31;
  });
  if(!marks.length)return [{date:null,text}];
  const starts=marks.map(m=>m.index+m[1].length);
  const parts=[];
  if(text.slice(0,starts[0]).trim())parts.push({date:null,text:text.slice(0,starts[0]).trim()});
  for(let i=0;i<marks.length;i++)parts.push({date:marks[i][2],text:text.slice(starts[i],starts[i+1]??text.length).trim()});
  return parts;
}
const eventKind=event=>event.kind==='workbook'?'workbook':event.action==='Historical edit'?'legacy':'portal';
const assetName=record=>[record.model,record.device,record.title,record.type].find(present)||'Equipment';
const metadata=record=>[
  record.tag&&'Asset #'+record.tag,
  record.serial&&'Serial '+record.serial,
  record.imei&&'IMEI '+record.imei,
  record.device&&record.device!==assetName(record)&&record.device
].filter(Boolean).join(' · ');
const timeOrder=(a,b)=>String(b.at||'').localeCompare(String(a.at||''));
const eventText=e=>[e.action,e.label,e.note,e.actor,e.at,e.asset,...(e.sources||[]),...Object.entries(e.fields||{}).flatMap(([k,v])=>[fieldLabels[k]||k,v?.before,v?.after])].join(' ');
export function buildAssetHistory(records,events){
  const groups=[],byKey=new Map();
  for(const record of records){
    const group={record,entries:workbookHistory(record)};
    groups.push(group);
    // The inventory merge computes a unique stable key; never merge orphaned history by employee name.
    if(record.key){
      if(!byKey.has(record.key))byKey.set(record.key,group);
      else byKey.set(record.key,null);
    }
  }
  const orphans=new Map();
  for(const event of events){
    let group=event.key&&byKey.get(event.key);
    if(!group){
      const key=event.key||event.id||event;
      if(!orphans.has(key)){group={record:null,entries:[],asset:event.asset||event.key||'Unmatched equipment'};orphans.set(key,group);groups.push(group);}
      else group=orphans.get(key);
    }
    group.entries.push({...event,kind:eventKind(event)});
  }
  const result=groups.filter(g=>g.entries.length);
  for(const group of result){
    group.entries.sort((a,b)=>{
      const rank=e=>e.kind==='portal'?0:e.kind==='workbook'?1:2;
      return rank(a)-rank(b)||(a.kind==='workbook'?0:timeOrder(a,b));
    });
    group.label=group.record?assetName(group.record):'Equipment not matched to current inventory';
    group.identifiers=group.record?metadata(group.record):String(group.asset||'');
    group.search=[group.label,group.identifiers,group.record?.person,group.record?.location,group.record?.key,...group.entries.map(eventText)].join(' ').toLowerCase();
  }
  const rank=g=>g.entries.some(e=>e.kind==='portal')?0:g.entries.some(e=>e.kind==='workbook')?1:2;
  return result.sort((a,b)=>rank(a)-rank(b)||(rank(a)===0?timeOrder(a.entries[0],b.entries[0]):0)||a.label.localeCompare(b.label)||a.identifiers.localeCompare(b.identifiers,undefined,{numeric:true}));
}
export function filterHistory(groups,query='',kind=''){
  const words=norm(query).split(/\s+/).filter(Boolean);
  return groups.filter(group=>words.every(word=>group.search.includes(word))).map(group=>({...group,entries:kind?group.entries.filter(e=>e.kind===kind):group.entries})).filter(group=>group.entries.length);
}
export function renderAssetAudit(host,events,{node,records=[],filter=false,openAsset,state={query:'',kind:''}}){
  const groups=buildAssetHistory(records,events);
  const all=groups.flatMap(g=>g.entries);
  const counts=Object.fromEntries(['workbook','portal','legacy'].map(kind=>[kind,all.filter(e=>e.kind===kind).length]));
  const summary=node('div','','asset-history-summary');
  if(filter){
    for(const [label,value] of [['Equipment with history',groups.length],['Workbook notes / prior users',counts.workbook],['Portal activity',counts.portal],['Earlier edits',counts.legacy]]){
      const item=node('div','','asset-history-metric');item.append(node('strong',String(value)),node('small',label));summary.append(item);
    }
    host.append(summary);
  }
  const bar=node('div','','asset-audit-controls'),list=node('div','','asset-audit-list');
  const search=node('input'),kind=node('select');
  search.type='search';search.placeholder='Search asset #, serial, employee, previous user or notes';search.setAttribute('aria-label','Search activity');
  kind.setAttribute('aria-label','Filter activity type');
  kind.append(new Option('All history',''),new Option('Historical workbook notes','workbook'),new Option('Portal activity','portal'),new Option('Earlier edits','legacy'));
  search.value=state.query||'';kind.value=state.kind||'';
  if(filter){bar.append(search,kind);host.append(bar)}
  host.append(list);
  let limit=20;
  function entryNode(event){
    const card=node('div','','asset-history-entry asset-history-'+event.kind);
    const top=node('div','','asset-audit-title');
    const date=event.at&&new Date(event.at);
    if(event.kind==='workbook'){
      const parts=workbookNoteSegments(event.note),dated=parts.some(p=>p.date);
      top.append(node('strong',event.label),node('small',dated?'Historical · dates as written in workbook':'Historical · date not recorded'));
      card.append(top);
      if(parts.length>1){
        const chronology=node('div','','asset-history-entries');
        for(const part of parts){
          const passage=node('div','','asset-history-entry');
          passage.append(node('p',part.text,'asset-history-original'));chronology.append(passage);
        }
        card.append(chronology);
        const original=node('details');original.append(node('summary','View original workbook note'),node('p',event.note,'asset-history-original'));card.append(original);
      }else card.append(node('p',event.note,'asset-history-original'));
      if(event.sources.length)card.append(node('small','Workbook source: '+event.sources.join(' • '),'asset-history-source'));
      return card;
    }
    const legacy=event.kind==='legacy';
    top.append(node('strong',legacy?'Earlier workbook edit':event.action),node('small',date&&!isNaN(date)?date.toLocaleString():String(event.at||'Time not recorded')));
    card.append(top,node('small',legacy?'Historical edit · actor not recorded':'Portal activity · '+(event.actor||'Actor not recorded')));
    if(!legacy&&event.note)card.append(node('p','Reason / note: '+event.note));
    const fields=Object.entries(event.fields||{});
    for(const [field,{before,after}] of fields){
      if(legacy&&before===null){
        const row=node('div','','asset-history-legacy-field');
        row.append(node('b',fieldLabels[field]||field),node('span','Recorded value: '+String(after||'Blank')));card.append(row);
      }else{
        const row=node('div','','asset-audit-diff');
        row.append(node('b',fieldLabels[field]||field),node('span',before===null?'Not recorded':String(before||'Blank / unassigned')),node('span',String(after||'Blank / unassigned')));card.append(row);
      }
    }
    if(legacy)card.append(node('small','Previous values and reason were not captured in this edit.','asset-history-source'));
    return card;
  }
  function draw(){
    const matches=filterHistory(groups,search.value,kind.value),total=matches.reduce((n,g)=>n+g.entries.length,0);
    const count=node('p',filter?matches.length+' equipment record'+(matches.length===1?'':'s')+' · '+total+' history entr'+(total===1?'y':'ies'):total+' history entr'+(total===1?'y':'ies'),'asset-history-count');
    count.setAttribute('role','status');list.replaceChildren(count);
    if(!matches.length)list.append(node('p',filter?'No matching history. Try a different filter or search.':'No historical notes or recorded portal activity for this equipment.'));
    for(const group of matches.slice(0,filter?limit:matches.length)){
      const card=node('article','','asset-audit-event asset-history-card');
      if(filter){
        const top=node('div','','asset-history-header'),identity=node('div');
        identity.append(node('strong',group.label),node('small',group.identifiers||'Identifier not recorded'));
        if(group.record)identity.append(node('small','Current assignment: '+(group.record.person||'Unassigned')+' · '+(group.record.location||'Location not recorded')));
        top.append(identity);
        if(openAsset&&group.record){const btn=node('button','Open equipment history');btn.type='button';btn.onclick=()=>openAsset(group.record);top.append(btn);}
        card.append(top);
      }
      const entries=node('div','','asset-history-entries');
      for(const event of group.entries)entries.append(entryNode(event));
      card.append(entries);list.append(card);
    }
    if(filter&&matches.length>limit){const more=node('button','Show more history ('+(matches.length-limit)+' remaining)');more.type='button';more.onclick=()=>{limit+=20;draw()};list.append(more)}
  }
  search.oninput=kind.onchange=()=>{state.query=search.value;state.kind=kind.value;limit=20;draw()};draw();
}
