// Asset events share the existing append-only workbook row with the edit itself.
export const auditKey='_portalAudit';
export const fieldLabels={person:'Assigned employee',location:'Location',tag:'Asset tag',serial:'Serial / service tag',imei:'IMEI',manufacturer:'Manufacturer',type:'Form factor',model:'Model',touch:'Touchscreen',os:'Operating system',device:'Device name',warranty:'Warranty end',dueYear:'Replacement year',price:'Replacement cost',status:'Device status',storageShelf:'Stockroom shelf',storageBin:'Stockroom bin',cellularStatus:'Cellular status'};
export function makeAssetEvent(record,changes,reason,actor,at,id){
  const note=String(reason??'').trim();
  if(!note||note.length>2000)throw Error('Enter a reason or note (1–2,000 characters).');
  if(!actor||!id||!at)throw Error('Sign in before saving activity.');
  const fields=Object.fromEntries(Object.entries(changes).map(([key,after])=>[key,{before:String(record[key]??''),after:String(after??'')}]));
  const action=Object.hasOwn(changes,'status')?statusAction(changes.status):Object.hasOwn(changes,'location')?'Location transfer':Object.hasOwn(changes,'person')?'Assignment change':Object.keys(changes).length?'Asset updated':'Note added';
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
// Current disposition comes from an explicitly recorded status, never free-form history notes.
export const lifecycleStatuses=['In service','In inventory','Ready for Redeployment','Awaiting reset','Reserved','In transit','Under repair','Retired / removed from circulation','Disposed / recycled','Lost','Stolen','Unavailable'];
export function sourceLifecycleStatus(record){
  const statuses=[...new Set((record.sources||[]).flatMap(source=>['status','device status','asset status','disposition'].map(label=>source.values?.get?.(label))).filter(present).map(value=>String(value).trim()))];
  return statuses.join(' / ');
}
export function currentLifecycleStatus(record){
  return Object.hasOwn(record,'status')?String(record.status||''):sourceLifecycleStatus(record);
}
export function unavailableLifecycle(record){
  return /awaiting reset|reserved|in transit|repair|retired|removed from circulation|disposed|lost|stolen|recycl|damaged|unavailable|decommission|in service/i.test(currentLifecycleStatus(record));
}
function statusAction(status){
  return ({
    'In service':'Returned to service','In inventory':'Returned to inventory','Ready for Redeployment':'Returned to inventory','Awaiting reset':'Returned to inventory','Reserved':'Reserved','In transit':'Marked in transit',
    'Under repair':'Sent for repair','Retired / removed from circulation':'Removed from circulation',
    'Disposed / recycled':'Disposed / recycled','Lost':'Reported lost','Stolen':'Reported stolen','Unavailable':'Marked unavailable'
  })[status]||'Device status changed';
}
export function renderDeviceHistory(host,record,events,{node,privateHistory=''}){
  const make=(tag,txt,cls)=>node(tag,txt,cls);
  const snapshot=make('section','','asset-current-snapshot');
  snapshot.append(make('h4','Current device record'));
  const grid=make('dl','','asset-current-grid');
  const person=present(record.person)&&!/^(unassigned|available|spare|in stock|open)$/i.test(record.person)?record.person:'Unassigned';
  for(const [label,value] of [['Assigned to',person],['Location',present(record.location)?record.location:'Not recorded'],['Device status',currentLifecycleStatus(record)||'Not recorded'],['Stockroom shelf',record.storageShelf||'Not recorded'],['Stockroom bin',record.storageBin||'Not recorded'],['Cellular status',record.cellularStatus||'Not recorded'],['Identifier',metadata(record)||'Not recorded']]){
    const cell=make('div','','asset-current-cell');cell.append(make('dt',label),make('dd',value));grid.append(cell);
  }
  snapshot.append(grid);host.append(snapshot);
  if(privateHistory)host.append(make('p',privateHistory,'asset-history-access'));
  if(!record.key)host.append(make('p','This record has no unique identifier. Workbook notes are shown, but logged changes cannot be safely matched.','asset-history-access'));
  renderAssetAudit(host,events.filter(e=>record.key&&e.key===record.key),{node,records:[record]});
}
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
    group.search=[group.label,group.identifiers,group.record?.person,group.record?.location,group.record&&currentLifecycleStatus(group.record),group.record?.key,...group.entries.map(eventText)].join(' ').toLowerCase();
  }
  const rank=g=>g.entries.some(e=>e.kind==='portal')?0:g.entries.some(e=>e.kind==='workbook')?1:2;
  return result.sort((a,b)=>rank(a)-rank(b)||(rank(a)===0?timeOrder(a.entries[0],b.entries[0]):0)||a.label.localeCompare(b.label)||a.identifiers.localeCompare(b.identifiers,undefined,{numeric:true}));
}
export function filterHistory(groups,query='',kind=''){
  const words=norm(query).split(/\s+/).filter(Boolean);
  return groups.filter(group=>words.every(word=>group.search.includes(word))).map(group=>({...group,entries:kind?group.entries.filter(e=>e.kind===kind):group.entries})).filter(group=>group.entries.length);
}

// A previous-user cell is reference information, not a dated transfer event.
export const isPreviousUser=entry=>entry.kind==='workbook'&&/^(?:old|previous|prior|former)\s+(?:users?|employees?|owners?|assignees?)(?:\s+name)?(?:\s*\d+)?$/i.test(String(entry.label||'').trim().replace(/[_-]+/g,' '));
export function historyBreakdown(entries){
 const previous=[],notes=[],portal=[],legacy=[];
 for(const e of entries){
   if(isPreviousUser(e))previous.push(e);
   else if(e.kind==='workbook')notes.push(e);
   else if(e.kind==='legacy')legacy.push(e);
   else portal.push(e);
 }
 return {previous,notes,portal,legacy,passages:notes.reduce((n,e)=>n+workbookNoteSegments(e.note).length,0)};
}
export function readableWorkbookDate(value){
 if(!value)return 'Date not recorded';
 const [month,day,year]=String(value).split('/');
 const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 if(!months[Number(month)-1]||!Number(day))return String(value);
 return months[Number(month)-1]+' '+Number(day)+(year?year.length===2?", '"+year:', '+year:' · year unknown');
}
export function workbookPassageText(part){
 if(!part.date)return part.text;
 // Strip only the visible date prefix from the rendered passage. The full note
 // and original date spelling are retained under Source / original note.
 return part.text.slice(part.date.length).replace(/^\s*-+\s*/,'')||part.text;
}
const plural=(n,label)=>n+' '+label+(n===1?'':'s');
const sourceSummary=parts=>parts.filter(Boolean).join(' · ');
function dateLabel(value){
 if(!value)return 'Date not recorded';
 const d=new Date(value);
 return isNaN(d)?String(value):d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}
function timeLabel(value){
 if(!value)return '';
 const d=new Date(value);return isNaN(d)?'':d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
}
export function historySort(groups,order='history'){
 const scored=groups.map(g=>({group:g,stats:historyBreakdown(g.entries)}));
 const name=(a,b)=>a.group.label.localeCompare(b.group.label)||a.group.identifiers.localeCompare(b.group.identifiers,undefined,{numeric:true});
 scored.sort((a,b)=>{
   if(order==='name')return name(a,b);
   // Real portal changes first, then the most documented equipment. Do not
   // infer a last transfer date from free-form notes or incomplete dates.
   const pa=a.stats.portal[0],pb=b.stats.portal[0];
   return Number(!!pb)-Number(!!pa)||(pa&&pb?timeOrder(pa,pb):0)
     ||(b.stats.passages+b.stats.legacy.length+b.stats.previous.length)-(a.stats.passages+a.stats.legacy.length+a.stats.previous.length)||name(a,b);
 });
 return scored;
}
export function renderAssetAudit(host,events,{node,records=[],filter=false,openAsset,state={query:'',kind:''}}){
  const groups=buildAssetHistory(records,events),all=groups.flatMap(g=>g.entries);
  const totals=historyBreakdown(all),workbook=totals.notes.length+totals.previous.length;
  const make=(tag,txt,cls)=>node(tag,txt,cls);
  const el=(tag,cls)=>make(tag,'',cls);
  const add=(parent,tag,txt,cls)=>{const e=make(tag,txt,cls);parent.append(e);return e};
  const makeButton=(txt,fn,cls)=>{const b=make('button',txt,cls);b.type='button';b.onclick=fn;return b};
  if(filter){
    const summary=el('div','asset-history-summary asset-history-summary-simple');
    for(const [value,label,sub] of [[groups.length,'Equipment records','With available history'],[workbook,'Workbook entries','Notes and previous users'],[totals.portal.length,'Portal changes','Individual logged changes'],[totals.legacy.length,'Earlier edits','Limited change details']]){
      const item=el('div','asset-history-metric');item.append(make('strong',String(value)),make('small',label),make('small',sub,'asset-history-muted'));summary.append(item);
    }
    host.append(summary);
  }
  const bar=el('div','asset-history-toolbar'),list=el('div','asset-history-list');
  const search=el('input'),kind=el('select'),sort=el('select');
  search.type='search';search.placeholder='Asset #, serial, current or former employee…';search.setAttribute('aria-label','Search activity');
  kind.setAttribute('aria-label','Filter activity type');
  kind.append(new Option('All records',''),new Option('Workbook history','workbook'),new Option('Portal changes','portal'),new Option('Earlier edits','legacy'));
  sort.setAttribute('aria-label','Sort equipment');sort.append(new Option('Activity first','history'),new Option('Name A–Z','name'));
  const searchLabel=el('label','asset-history-search');searchLabel.append(make('span','Find equipment','asset-history-control-label'),search);
  const filterLabel=el('label','asset-history-filter');filterLabel.append(make('span','Show','asset-history-control-label'),kind);
  const sortLabel=el('label','asset-history-sort');sortLabel.append(make('span','Sort by','asset-history-control-label'),sort);
  search.value=state.query||'';kind.value=state.kind||'';sort.value=state.order||'history';
  if(filter){bar.append(searchLabel,filterLabel,sortLabel);host.append(bar)}
  host.append(list);
  let limit=15;
  let selected=state.selected||null;
  const uniqueId=g=>g.record?.key||g.identifiers||g.label;
  function sourceDetails(event,original=false){
    const details=el('details','asset-history-evidence');
    details.append(make('summary',original?'Source & original workbook note':'Workbook source'));
    if(event.sources?.length)add(details,'p',event.sources.join(' • '),'asset-history-source');
    if(original)add(details,'p',event.note,'asset-history-original');
    return details;
  }
  function section(title,description,cls=''){
    const block=el('section','asset-history-section '+cls);
    block.append(make('h4',title));if(description)add(block,'p',description,'asset-history-muted');
    return block;
  }
  function timelineItem(date,time,kindLabel,body,klass){
    const row=el('div','asset-history-timeline-row '+klass),when=el('div','asset-history-when'),content=el('div','asset-history-what');
    when.append(make('strong',date));if(time)add(when,'small',time,'asset-history-muted');
    if(kindLabel)add(content,'span',kindLabel,'asset-history-event-label');
    content.append(body);row.append(when,content);return row;
  }
  function diffRows(event,legacy){
    const root=el('div','asset-history-changes');
    for(const [field,value] of Object.entries(event.fields||{})){
      const {before,after}=value||{},row=el('div','asset-history-change');
      add(row,'b',fieldLabels[field]||field,'asset-history-change-name');
      const pair=el('div','asset-history-pair');
      if(!(legacy&&before===null)){
        const left=el('div','asset-history-value');left.append(make('small','Before'),make('span',before===null?'Not recorded':String(before||'Blank / unassigned')));pair.append(left);
        const arrow=make('span','→','asset-history-arrow');arrow.setAttribute('aria-hidden','true');pair.append(arrow);
      }
      const right=el('div','asset-history-value');right.append(make('small',legacy&&before===null?'Recorded value':'After'),make('strong',String(after||'Blank / unassigned')));pair.append(right);
      row.append(pair);root.append(row);
    }
    return root;
  }
  function loggedTimeline(entries,legacy){
    const timeline=el('div','asset-history-timeline');
    for(const e of entries){
      const body=el('div','asset-history-event-body');
      body.append(make('strong',legacy?'Workbook field updated':e.action,'asset-history-event-title'));
      if(!legacy){add(body,'small','Changed by: '+(e.actor||'Not recorded'),'asset-history-muted');if(e.note)add(body,'p','Reason: '+e.note,'asset-history-original')}
      else if(Object.values(e.fields||{}).some(v=>v?.before===null))add(body,'small','Original value and reason not captured.','asset-history-muted');
      body.append(diffRows(e,legacy));
      timeline.append(timelineItem(dateLabel(e.at),timeLabel(e.at),legacy?'Earlier edit':'Portal activity',body,legacy?'history-legacy':'history-portal'));
    }
    return timeline;
  }
  function workbookTimeline(entries){
    const timeline=el('div','asset-history-timeline');
    for(const e of entries){
      const noteBlock=el('div','asset-history-note-group');
      for(const part of workbookNoteSegments(e.note)){
        const body=el('div','asset-history-event-body');
        add(body,'p',workbookPassageText(part),'asset-history-original');
        noteBlock.append(timelineItem(readableWorkbookDate(part.date),'','',body,'history-workbook'));
      }
      noteBlock.append(sourceDetails(e,true));timeline.append(noteBlock);
    }
    return timeline;
  }
  function historyBody(group,stats){
    const body=el('div','asset-history-expanded');
    if(stats.portal.length){
      const block=section('Logged device activity','Newest first · who changed what, when and why.','history-portal-section');block.append(loggedTimeline(stats.portal,false));body.append(block);
    }
    if(stats.previous.length){
      const block=section('Previous users recorded','From the workbook; dates and order may not be available.','history-previous-section');
      const people=el('div','asset-history-previous-users');
      for(const e of stats.previous){
        const item=el('div','asset-history-previous-user');add(item,'strong',e.note);item.append(sourceDetails(e));people.append(item);
      }
      block.append(people);body.append(block);
    }
    if(stats.notes.length){
      const block=section('Historical activity','Dates as written. Source notes are shown in their original order.','history-workbook-section');block.append(workbookTimeline(stats.notes));body.append(block);
    }
    if(stats.legacy.length){
      const block=section('Earlier workbook edits','Older recorded changes with limited detail.','history-legacy-section');block.append(loggedTimeline(stats.legacy,true));body.append(block);
    }
    if(filter&&openAsset&&group.record)body.append(makeButton('Open device audit history',()=>openAsset(group.record),'asset-history-open-record'));
    return body;
  }
  function assetAccordion(group,stats,autoOpen){
    const card=el('details','asset-history-accordion'),head=el('summary','asset-history-row');
    const identity=el('div','asset-history-identity'),assignment=el('div','asset-history-assignment'),count=el('div','asset-history-row-count');
    const r=group.record;
    add(identity,'strong',group.label,'asset-history-asset-name');
    add(identity,'small',r?sourceSummary([r.tag&&'Asset #'+r.tag,r.serial&&'Serial '+r.serial,!r.serial&&r.imei&&'IMEI '+r.imei,!r.tag&&!r.serial&&!r.imei&&r.device])||'Identifier not recorded':group.identifiers,'asset-history-muted');
    if(r){
      add(assignment,'small','CURRENT ASSIGNMENT','asset-history-control-label');
      add(assignment,'strong',r.person||'Unassigned','asset-history-assignee');
      add(assignment,'small',r.location||'Location not recorded','asset-history-muted');
      if(currentLifecycleStatus(r))add(assignment,'small',currentLifecycleStatus(r),'asset-history-muted');
    }else add(assignment,'small','Current record not matched','asset-history-muted');
    const activityCount=stats.passages+stats.portal.length+stats.legacy.length;
    add(count,'strong',activityCount?plural(activityCount,'activity item'):'Previous users only','asset-history-activity-count');
    add(count,'small',stats.previous.length?plural(stats.previous.length,'previous-user record'):'','asset-history-muted');
    const toggle=add(count,'span','View history','asset-history-toggle');toggle.setAttribute('aria-hidden','true');
    head.append(identity,assignment,count);card.append(head);
    const id=uniqueId(group);card.dataset.historyId=id;
    const fill=()=>{if(!card.querySelector('.asset-history-expanded'))card.append(historyBody(group,stats));};
    if(autoOpen||selected===id){fill();card.open=true;toggle.textContent='Hide history';}
    card.addEventListener('toggle',()=>{
      toggle.textContent=card.open?'Hide history':'View history';
      if(card.open){
        fill();selected=id;state.selected=id;
        for(const other of list.querySelectorAll('.asset-history-accordion[open]'))if(other!==card)other.open=false;
      }else if(selected===id){selected=null;state.selected=null;}
    });
    return card;
  }
  function draw(){
    const matches=historySort(filterHistory(groups,search.value,kind.value),sort.value);
    const matched=matches.reduce((n,{group})=>n+group.entries.length,0);
    const visible=filter?Math.min(limit,matches.length):matches.length;
    const line=el('div','asset-history-result-line');
    const count=make('p',filter?matches.length+' matching equipment record'+(matches.length===1?'':'s')+(visible<matches.length?' · showing '+visible:''):matched+' source entr'+(matched===1?'y':'ies'),'asset-history-count');
    count.setAttribute('role','status');line.append(count);
    if(filter&&matches.length>0)add(line,'span','Select a device to expand its history.','asset-history-muted');
    list.replaceChildren(line);
    if(!matches.length){
      const empty=el('div','asset-history-empty');
      add(empty,'strong',filter&&kind.value==='portal'&&!search.value?'No portal changes recorded yet':filter?'No matching history':'No activity recorded yet');
      add(empty,'p',filter?'Try a different search or choose All records.':'This device has no historical notes or recorded changes yet. New activity will appear here.');list.append(empty);
    }
    for(const {group,stats} of matches.slice(0,visible))list.append(filter?assetAccordion(group,stats,matches.length===1):historyBody(group,stats));
    if(filter&&matches.length>visible)list.append(makeButton('Show more equipment ('+(matches.length-visible)+' remaining)',()=>{limit+=15;draw()},'asset-history-more'));
  }
  search.oninput=kind.onchange=sort.onchange=()=>{
    state.query=search.value;state.kind=kind.value;state.order=sort.value;selected=null;state.selected=null;limit=15;draw();
  };draw();
}
