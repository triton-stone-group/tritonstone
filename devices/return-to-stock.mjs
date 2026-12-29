// Guided return workflow. Vendor checks are operator attestations: this module
// does not call Apple or Workspace ONE, issue wipes, or release company assets.
const text=value=>String(value??'').trim();
const usable=value=>! /^(?:|n\/?a|none|null|unknown|not available|-)$/i.test(text(value));
const appleMobile=record=>/apple/i.test(text(record.manufacturer))&&/iphone|ipad|phones|tablets/i.test([record.category,record.model,record.type,record.device].map(text).join(' '));
const blockedStatus=value=>/retired|disposed|lost|stolen|removed from circulation/i.test(text(value));
export function canReturnToStock(record){
  return !!record?.key&&!String(record.key).startsWith('review:')&&[record.serial,record.imei,record.tag].some(usable)&&!blockedStatus(record.status);
}
export function stockChecklist(record){
  const apple=appleMobile(record);
  return [
    ['received','Device physically received; serial, IMEI or asset tag matches this record.'],
    ['wiped','Data securely erased and setup is ready for the next user, or the equipment has no data storage.'],
    ...(apple?[
      ['abm','Apple Business: corporate ownership retained, correct MDM assignment and Activation Lock cleared.'],
      ['uem','Workspace ONE: old employee enrollment and outstanding management commands reconciled; ready for new enrollment.']
    ]:[
      ['management','Device management, previous user enrollment and pending commands reconciled, or management is not applicable.']
    ]),
    ['condition','Condition, accessories and any SIM/eSIM or service-line disposition reviewed for reissue.']
  ];
}
export function stockReturnPlan({record,locations,location,checks={},notes='',available=false}){
  if(!canReturnToStock(record))throw Error('A unique asset identifier and eligible lifecycle status are required.');
  if(!(locations instanceof Map)||!locations.has(location))throw Error('Choose the actual stock location from the Branch Directory.');
  const checklist=stockChecklist(record);
  if(checks.received!==true)throw Error('Confirm physical receipt and identity first.');
  const missing=checklist.filter(([key])=>checks[key]!==true);
  if(available&&missing.length)throw Error('Complete all verification checks before making the asset available.');
  const disposition=available?'In inventory':'Unavailable';
  const mode=available?'Return to Stock — available for reissue':'Return to Stock — pending verification (not available for reissue)';
  const evidence=checklist.map(([key,label])=> (checks[key]===true?'Confirmed by operator: ':'Pending: ')+label).join('\n');
  const previous='Previous assignment: '+(usable(record.person)?record.person:'Unassigned')+'; previous location: '+(usable(record.location)?record.location:'Not recorded')+'.';
  const reason=[mode,previous,evidence,notes.trim()?'Additional note: '+notes.trim():''].filter(Boolean).join('\n');
  if(reason.length>2000)throw Error('Shorten the additional note before saving.');
  return {changes:{person:'',location,status:disposition},reason};
}
export function verifyStockReturnRows(rows,key,event,changes){
  const matching=rows.slice(1).filter(row=>row[0]===key);
  let seen=false,latest={};
  for(const row of matching){
    const data=JSON.parse(row[1]);
    const audit=data._portalAudit;
    if(audit?.id===event.id&&audit?.at===event.at&&Object.entries(changes).every(([k,v])=>data[k]===v))seen=true;
    for(const k of Object.keys(changes))if(Object.hasOwn(data,k))latest[k]=data[k];
  }
  return seen&&Object.entries(changes).every(([k,v])=>latest[k]===v);
}
export function mountStockReturn({node,record,locations,onSave,onCancel}){
  const panel=node('section','','asset-stock-return');
  panel.setAttribute('aria-label','Return to Stock verification');
  panel.style.cssText='display:grid;gap:12px;margin:14px 0;padding:16px;border:1px solid #466589;border-radius:12px;';
  panel.append(node('h3','Return to Stock'),node('p','Verify the original systems before approving availability. These are manual confirmations; this action does not send wipe commands or release a device.'));
  const identity=node('p',[record.serial&&'Serial: '+record.serial,record.imei&&'IMEI: '+record.imei,record.tag&&'Asset: '+record.tag].filter(Boolean).join(' · '));
  panel.append(identity,node('p','Current assignment: '+(usable(record.person)?record.person:'Unassigned')));
  const destination=node('label','Stock location'),location=node('select');
  location.setAttribute('aria-label','Stock location');location.append(new Option('Choose the actual stock location',''));
  for(const [key,label] of [...locations].sort((a,b)=>String(a[1]).localeCompare(String(b[1]))))location.append(new Option(label,key));
  destination.append(location);panel.append(destination);
  const checks={};
  for(const [key,label] of stockChecklist(record)){
    const row=node('label');row.style.cssText='display:flex;gap:10px;align-items:flex-start;';
    const input=node('input');input.type='checkbox';input.style.cssText='min-height:auto;width:19px;height:19px;flex:0 0 19px;margin-top:3px;';
    input.setAttribute('aria-label',label);checks[key]=input;row.append(input,node('span',label));panel.append(row);
  }
  const notesLabel=node('label','Optional shelf, carrier or verification note'),notes=node('textarea');notes.rows=3;notes.maxLength=400;
  notes.placeholder='Physical shelf, verification reference, or remaining action';notesLabel.append(notes);panel.append(notesLabel);
  const message=node('p','');message.setAttribute('role','status');panel.append(message);
  const actions=node('div','','asset-actions'),cancel=node('button','Cancel'),pending=node('button','Record pending verification'),save=node('button','Return to Stock — Available','primary');
  for(const b of [cancel,pending,save])b.type='button';
  actions.append(cancel,pending,save);panel.append(actions);
  let busy=false,locked=false;
  const read=()=>Object.fromEntries(Object.entries(checks).map(([k,i])=>[k,i.checked]));
  function update(){
    const confirmed=Object.values(checks).every(i=>i.checked);
    const canSave=!!location.value&&checks.received.checked&&!busy&&!locked;
    pending.disabled=!canSave||confirmed;save.disabled=!canSave||!confirmed;cancel.disabled=busy;
    for(const i of [location,notes,...Object.values(checks)])i.disabled=busy||locked;
  }
  for(const i of [location,...Object.values(checks)])i.addEventListener('change',update);
  cancel.onclick=()=>onCancel();
  async function submit(available){
    if(busy||locked)return;
    let plan;
    try{plan=stockReturnPlan({record,locations,location:location.value,checks:read(),notes:notes.value,available});}
    catch(error){message.textContent=error.message;return;}
    busy=true;message.textContent='Saving and verifying the existing shared inventory record…';update();
    try{await onSave(plan);locked=true;}
    catch(error){message.textContent=error.message||'Unable to complete return.';if(error.requiresRefresh)locked=true;}
    finally{busy=false;update();}
  }
  pending.onclick=()=>submit(false);save.onclick=()=>submit(true);update();
  if(!locations.size)message.textContent='Stock locations are unavailable. Refresh Asset Management and try again.';
  return panel;
}
