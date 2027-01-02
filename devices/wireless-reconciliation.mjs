// Read-only comparison of carrier reports and the current authenticated asset inventory.
// Never persist raw carrier files or modify assets/lines from this module.
const txt=v=>String(v??'').trim();
const fold=v=>txt(v).toLowerCase();
const key=v=>fold(v).replace(/[^a-z0-9]/g,'');
const known=v=>!!txt(v)&&! /^(?:—|-|n\/?a|none|unknown|null|not recorded)$/i.test(txt(v));
export const phone=v=>{const s=txt(v).replace(/[^0-9]/g,'');return s.length===10?s:s.length===11&&s[0]==='1'?s.slice(1):''};
const num=v=>v==null||txt(v)===''?null:typeof v==='number'&&Number.isFinite(v)?v:/^-?\d+(?:\.\d+)?$/.test(txt(v).replace(/[$,]/g,''))?Number(txt(v).replace(/[$,]/g,'')):null;
const date=v=>{if(v instanceof Date&&Number.isFinite(+v))return v.toISOString().slice(0,10);if(typeof v==='number'&&v>30000&&v<80000)return new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5).toISOString().slice(0,10);if(/^\d{4}-\d{2}-\d{2}/.test(txt(v)))return txt(v).slice(0,10);return ''};
const money=v=>v==null?'Not available':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);
const label=v=>known(v)?txt(v):'Not recorded';
const findHeader=(rows,required)=>rows.findIndex(r=>required.every(h=>r.map(fold).includes(h)));
const index=r=>new Map(r.map((v,i)=>[fold(v),i]).filter(([v])=>v));
const requireHeaders=(h,fields)=>{if(fields.some(f=>!h.has(f)))throw Error('Report format not recognized: required columns are missing. Request the standard export.');};
const sumKnown=(values)=>values.every(v=>v!=null)?values.reduce((a,b)=>a+b,0):null;
const rounded=n=>Math.round(n*100)/100;
const idMatch=(a,b)=>known(a)&&known(b)&&key(a)===key(b);
const bucket=(items,fn)=>{const m=new Map();for(const x of items){const k=fn(x);if(k)m.set(k,[...(m.get(k)||[]),x]);}return m;};

export function readStewardship(sheets){
  const data=sheets.find(([name])=>fold(name)==='data')?.[1];
  if(!data)throw Error('Stewardship workbook needs its Data sheet.');
  const hi=findHeader(data,['_month','_subs_actv','_rev_voice','_rev_data']);
  if(hi<0)throw Error('Stewardship Data sheet has no recognized monthly header.');
  const h=index(data[hi]); requireHeaders(h,['_month','_subs_actv','_rev_voice','_rev_data','_rev_other','_mou','_kb_total','_msg_total']);
  const field=(r,k)=>r[h.get(k)];
  const monthly=new Map(),seen=new Set(),warnings=[];
  for(const r of data.slice(hi+1)){
    const period=date(field(r,'_month')).slice(0,7);if(!period){if(r.some(known))warnings.push('A stewardship row has no recognized reporting period.');continue;}
    const account=[field(r,'_fan_id'),field(r,'_l2_id'),field(r,'l3_id'),field(r,'_type')].map(txt).join('|');
    const identity=period+'|'+account;if(seen.has(identity))throw Error('Stewardship has duplicate account/month rows. Ask for a corrected report before using totals.');seen.add(identity);
    const record={active:num(field(r,'_subs_actv')),start:num(field(r,'_bop_subs')),suspended:num(field(r,'_subs_susp')),spend:sumKnown(['_rev_voice','_rev_data','_rev_other'].map(k=>num(field(r,k)))),minutes:num(field(r,'_mou')),data:num(field(r,'_kb_total')),texts:num(field(r,'_msg_total'))};
    if(!monthly.has(period))monthly.set(period,[]);monthly.get(period).push(record);
  }
  const periods=[...monthly].sort(([a],[b])=>a.localeCompare(b)).map(([period,rows])=>{
    const aggregate={period};for(const k of Object.keys(rows[0]))aggregate[k]=sumKnown(rows.map(r=>r[k]));
    aggregate.complete=aggregate.spend!==null&&aggregate.minutes!==null&&aggregate.data!==null&&aggregate.texts!==null&&!(aggregate.active>0&&aggregate.spend===0&&aggregate.minutes===0&&aggregate.data===0&&aggregate.texts===0);
    return aggregate;
  });
  if(!periods.length||periods.at(-1).active==null)throw Error('Stewardship has no usable monthly subscriber totals.');
  return {periods,latest:periods.at(-1),lastComplete:periods.filter(p=>p.complete).at(-1)||null,warnings:[...new Set(warnings)]};
}

export function readBilling(sheets){
  const found=sheets.map(([name,rows])=>({name,rows,hi:findHeader(rows,['cell number','device in use model','last bill total'])})).filter(x=>x.hi>=0);
  if(found.length!==1)throw Error('Choose the standard Billing and Usage workbook with one recognized line-detail sheet.');
  const {rows,hi}=found[0], h=index(rows[hi]);requireHeaders(h,['cell number','user def1','user def2','device in use model','device in use sn','device in use imei 1','last bill total','last bill service price','last bill cycle date','3mo avg data gbs','3mo avg voice mins','3mo avg sms counts']);
  const samples=rows.slice(hi+1).filter(r=>phone(r[h.get('cell number')]));
  if(!samples.length)throw Error('Billing report has no valid wireless numbers.');
  const cycle=h.get('last bill cycle date'), type=h.get('device ordered make');
  const shifted=type!=null&&samples.every(r=>/^(smartphone|tablet|laptop|aircard\/mifi|other data only|feature phone)$/i.test(txt(r[type]))&&!!date(r[cycle+1])&&!date(r[cycle]));
  const aligned=samples.every(r=>!!date(r[cycle]));
  if(!shifted&&!aligned)throw Error('Billing column alignment or bill dates are ambiguous; request a corrected export.');
  const at=(r,k)=>h.has(k)?r[h.get(k)+(shifted&&h.get(k)>=type?1:0)]:undefined;
  const lines=[],bad=[];
  for(const [i,r] of rows.slice(hi+1).entries()){
    if(!r.some(known))continue;
    const number=phone(at(r,'cell number')); if(!number){bad.push(hi+i+2);continue;}
    const model=txt(at(r,'device in use model')), imeis=['device in use imei 1','device in use imei 2'].map(k=>txt(at(r,k))).filter(v=>/^\d{15}$/.test(v));
    if(!model||!imeis.length)throw Error('Billing hardware columns are not reliably aligned at row '+(hi+i+2)+'.');
    const usage=['3mo avg data gbs','3mo avg voice mins','3mo avg sms counts'].map(k=>num(at(r,k)));
    const service=num(at(r,'last bill service price')), bill=num(at(r,'last bill total'));
    if(service==null||bill==null)throw Error('Billing charge columns are missing or invalid at row '+(hi+i+2)+'.');
    lines.push({number,person:txt(at(r,'user def1')),location:txt(at(r,'user def2')),model,serial:txt(at(r,'device in use sn')),imeis,usage,service,bill,other:num(at(r,'last bill other charges')),installment:num(at(r,'last bill installment')),balance:num(at(r,'inslm blnce amt')),cycle:date(at(r,'last bill cycle date')),row:hi+i+2});
  }
  if(bad.length)throw Error('Billing detail has '+bad.length+' nonempty rows without a valid line number. Check rows '+bad.slice(0,10).join(', ')+'.');
  const dates=[...new Set(lines.map(x=>x.cycle))].sort();
  return {lines,shifted,dates,warnings:shifted?['The carrier export has shifted hardware/billing headings. Recognized the one-column-shift layout from device types and bill dates; review column mapping with the carrier. Three-month metric labels remain provisional.']:[]};
}

// Normalize known equivalent product labels; never conflate actual generation changes.
export function modelKey(value){
  const raw=fold(value); const code=raw.match(/\b(a\d{4}|sm-x\d+[a-z0-9]*)\b/)?.[1];
  const aliases={'a2153':'ipadair3rdgeneration','a2428':'ipad8thgeneration','a3472':'iphone18pro'};
  if(code&&aliases[code]){
    const description=raw.replace(code,'').replace(/[()\s-]/g,'');
    if(!description||description===aliases[code]||(code==='a2153'&&description==='ipadair')||(code==='a2428'&&description==='ipad'))return aliases[code];
    return key(raw); // A conflicting product name must remain a reviewable discrepancy.
  }
  if(/ipad air.*3rd generation/.test(raw))return 'ipadair3rdgeneration';
  if(/ipad.*8th generation/.test(raw))return 'ipad8thgeneration';
  if(/iphone\s+18\s+pro(?!\s+max)/.test(raw))return 'iphone18pro';
  return code||key(raw);
}
// These are compatible descriptions, not interchangeable hardware identifiers.
// A modem model may be installed in several devices; only the explicit portal-device
// / carrier-modem pair is recognized, after a unique wireless-number join.
// Sources: NIST List of Certified Devices, entries 387 and 1201 (2026-10-20),
// and Dell PB14250 product specification (2-in-1 configuration).
const compatibleModemLabels=new Map([
  ['exmg1a',new Set(['pro142in1','dellpro142in1','dellpro14plus2in1','pro14plus2in1','dellpro14pluspb14250','pb14250'])],
  ['em9190',new Set(['w18505gb','cradlepointw18505gb','ericssoncradlepointw18505gb'])]
]);
export function compatibleModemLabel(portalModel,carrierModel){
  return compatibleModemLabels.get(key(carrierModel))?.has(key(portalModel))===true;
}
function nameSimilar(a,b){const words=v=>fold(v).match(/[a-z0-9]+/g)||[];const x=words(a),y=words(b);if(key(a)===key(b))return true;if(!x.length||!y.length)return false;return x[0]===y[0]&&x.at(-1)===y.at(-1);}
const isCarrierAsset=r=>r.sources?.some(s=>fold(s.sheet)==='at&t list');
const reserved=r=>/inventory|unassigned|open device|lost|retir|needs to be wiped|stock/i.test([r?.person,r?.status].join(' '));
const assetLabel=r=>[r.person,r.model,r.location,r.tag&&'Asset '+r.tag].filter(known).join(' · ');
export function compareWireless({assets,stewardship,billing}){
  // Include all assets carrying a wireless number, even if the source is not AT&T List;
  // isolate carrier-linked no-number stock from ordinary Wi-Fi/noncellular assets.
  const linked=assets.filter(r=>isCarrierAsset(r)||phone(r.phone)),p=bucket(linked,r=>phone(r.phone));
  const cases=[], add=(id,type,priority,ours,theirs,why,action,extras={})=>cases.push({id,type,priority,ours:label(ours),theirs:label(theirs),why,action,...extras});
  const latest=stewardship?.latest;
  if(latest&&!latest.complete)add('stewardship-incomplete','Report completeness','Review','Current portal inventory',latest.period+' · missing or incomplete spend/usage','The latest reporting period contains incomplete spend or usage.','Request the completed period; do not interpret missing data as zero.');
  if(latest&&p.size!==latest.active)add('stewardship-portal-count','Subscriber count','Review',p.size+' unique populated wireless numbers',latest.active+' active subscribers · '+latest.period,'Different snapshot dates and subscriber definitions may explain this.','Confirm period, account scope and live subscriber status.');
  for(const [i,w] of (stewardship?.warnings||[]).entries())add('stewardship-warning-'+i,'Report completeness','Review','Not applicable',w,'A source row could not be read.','Confirm the report.');
  const summary={assets:linked.length,portalNumbers:p.size,carrierNumbers:null,matched:null,carrierOnly:null,portalOnly:null,noNumber:linked.filter(r=>!phone(r.phone)).length,lowUsage:0,lowService:0,recognizedModemLabels:0,recognizedImeiMatches:0,modelCounts:[]};
  if(!billing)return {summary,cases};
  const c=bucket(billing.lines,x=>x.number), matched=[...c.keys()].filter(k=>p.has(k));
  // Check uniqueness across the entire active asset inventory and BOTH carrier IMEI fields.
  const validImei=v=>/^\d{15}$/.test(txt(v));
  const portalImeis=bucket(assets,r=>validImei(r.imei)?txt(r.imei):'');
  const portalSerials=bucket(assets,r=>known(r.serial)?key(r.serial):'');
  const carrierImeis=new Map();
  for(const row of billing.lines)for(const id of new Set(row.imeis.filter(validImei).map(txt))){
    if(!carrierImeis.has(id))carrierImeis.set(id,[]);
    carrierImeis.get(id).push(row);
  }
  Object.assign(summary,{carrierNumbers:c.size,matched:matched.length,carrierOnly:[...c.keys()].filter(k=>!p.has(k)).length,portalOnly:[...p.keys()].filter(k=>!c.has(k)).length});
  if(latest&&latest.active!==c.size)add('report-count','Report scope','Review',c.size+' distinct Billing and Usage numbers',latest.active+' Stewardship active subscribers','Reports disagree in count, but their scope and snapshot timing may differ.','Ask the carrier to confirm which lines and dates each report covers.');
  if(latest&&billing.dates.some(d=>d.slice(0,7)!==latest.period))add('report-date','Report timing','Review',latest.period,billing.dates.join(', '),'Billing and stewardship periods differ.','Confirm comparable reporting periods.');
  for(const [i,w] of billing.warnings.entries())add('billing-warning-'+i,'Report layout','Review','Standard export expected',w,'The report contains an identified layout issue.','Confirm mapping before relying on usage-unit interpretation.');
  for(const [k,rows] of p)if(rows.length>1)add('portal-duplicate-'+k,'Duplicate number','Priority',rows.map(assetLabel).join(' / '),c.has(k)?c.get(k).length+' report row(s)':'Not in report','Multiple inventory records share a number.','Verify physical assets and line mapping.',{number:k});
  for(const [k,rows] of c)if(rows.length>1)add('carrier-duplicate-'+k,'Duplicate number','Priority',p.has(k)?p.get(k).map(assetLabel).join(' / '):'Not in inventory',rows.map(r=>r.person+' · '+r.model).join(' / '),'Multiple carrier rows share a number.','Confirm duplicates before totaling charges.',{number:k});
  for(const [k,rows] of c)if(!p.has(k))add('carrier-only-'+k,'Carrier only','Priority','No number match',rows.map(r=>r.person+' · '+r.model).join(' / '),'A billed number is not recorded in the current inventory. This does not prove equipment is missing.','Check live line, hardware identity, scope and assignments.',{number:k,bill:rows.length===1?rows[0].bill:null});
  for(const [k,rows] of p)if(!c.has(k))add('portal-only-'+k,'Triton only','Review',rows.map(assetLabel).join(' / '),'No number match in billing report','May be reassigned, disconnected, on another account or added after the report.','Confirm live service status and reporting dates.',{number:k});
  for(const [i,r] of linked.filter(r=>!phone(r.phone)).entries())add('no-number-'+(r.key||r.serial||r.imei||i),'No number','Review',assetLabel(r),'No number to compare','Carrier-linked equipment without a recorded number may be stock or disconnected.','Check whether a line is needed; preserve intentional stock.',{asset:r.tag});
  for(const k of matched){
    const ps=p.get(k),cs=c.get(k);if(ps.length!==1||cs.length!==1)continue;const a=ps[0],b=cs[0],ref={number:k,asset:a.tag,bill:b.bill,service:b.service,balance:b.balance};
    const bothSerial=known(a.serial)&&known(b.serial),identicalSerial=bothSerial&&idMatch(a.serial,b.serial);
    const pi=txt(a.imei),hasImei=/^\d{15}$/.test(pi)&&b.imeis.length>0;
    const identifierConflict=(bothSerial&&!identicalSerial)||(hasImei&&!b.imeis.includes(pi));
    const compatibleModem=compatibleModemLabel(a.model,b.model)&&!identifierConflict;
    if(compatibleModem)summary.recognizedModemLabels++;
    if(known(a.model)&&known(b.model)&&modelKey(a.model)!==modelKey(b.model)&&!compatibleModem){
      const modem=compatibleModemLabels.has(key(b.model));
      add('model-'+k,modem?'Modem vs device label':'Model difference',modem?'Review':'Priority',a.model,b.model,identicalSerial?'Serial agrees; model labels differ.':modem?'Carrier may identify a modem rather than the entire device.':'Model labels differ; equipment identity needs verification.','Verify device model/serial or confirm equivalent carrier modem label.',ref);
    }
    if(bothSerial&&!identicalSerial)add('serial-'+k,'Serial difference','Priority',a.serial,b.serial,'Both reports contain different serials.','Check physical device and assignment; do not overwrite automatically.',ref);
    if(!bothSerial){
      // Only close a missing CARRIER serial, never a missing Triton serial,
      // duplicate serial/IMEI, conflicting IMEI, or unknown/different equipment model.
      const modelsAgree=known(a.model)&&known(b.model)&&(modelKey(a.model)===modelKey(b.model)||compatibleModem);
      const verified=known(a.serial)&&!known(b.serial)&&hasImei&&b.imeis.includes(pi)&&
        portalImeis.get(pi)?.length===1&&carrierImeis.get(pi)?.length===1&&
        portalSerials.get(key(a.serial))?.length===1&&modelsAgree&&!identifierConflict;
      const evidence=verified?'Verified unique 15-digit IMEI match (ending '+pi.slice(-4)+'), matching wireless number and compatible equipment model. Triton serial is present and unique; carrier serial is omitted. No equipment or carrier changes needed.':'';
      if(verified)summary.recognizedImeiMatches++;
      add('serial-missing-'+k,'Identifier incomplete','Review',label(a.serial),label(b.serial),'One or both sources have no serial available.','Check IMEI or device serial if needed.',{...ref,...(verified?{autoResolution:evidence}:{})});
    }
    if(hasImei&&!b.imeis.includes(pi))add('imei-'+k,'IMEI difference','Priority',pi,b.imeis.join(' / '),'Portal IMEI differs from both reported carrier IMEIs.','Confirm device identity and recent SIM/eSIM swaps.',ref);
    if(known(a.person)&&known(b.person)&&!nameSimilar(a.person,b.person))add('owner-'+k,'Assignment label','Review',assetLabel(a),b.person+' · '+b.location,'Names or assignments differ; abbreviations, shared devices and recent employee changes are possible.','Confirm owner or document shared/reserved device.',ref);
    if(known(a.location)&&known(b.location)&&key(a.location)!==key(b.location))add('location-'+k,'Location label','Review',a.location,b.location,'Location labels differ; branch aliases may explain this.','Confirm branch or document alias.',ref);
    if(reserved(a)||/lost|open device|inventory|warehouse|unassigned/i.test(b.person)){
      if(b.bill>0)add('reserved-'+k,'Retained or lost device','Review',assetLabel(a),b.person+' · '+money(b.bill)+' last bill','A retained, shared, stock or lost device has reported charges.','Confirm intentional retention, recovery, loss, or installment obligations.',ref);
    }
  }
  for(const [k,rows] of c){
    if(rows.length!==1)continue;const b=rows[0],a=p.get(k)?.[0],ref={number:k,asset:a?.tag,bill:b.bill,service:b.service,balance:b.balance};
    const u=b.usage, zero=u.every(v=>v===0),low=u.every(v=>v!=null)&& (billing.shifted?u[0]<=1&&u[1]<=.1&&u[2]<=1:u[0]<=.1&&u[1]<=1&&u[2]<=1);
    if(low){summary.lowUsage++;summary.lowService+=Math.max(0,b.service);add('usage-'+k,zero?'No reported usage':'Very low reported usage',zero?'Priority':'Review',a?assetLabel(a):'No line match',b.person+' · '+u.join(' / ')+' · '+money(b.bill)+' last bill',zero?'All three reported three-month averages are zero.':billing.shifted?'Provisional low-use screen across raw metrics; units need carrier confirmation.':'Three-month usage is below the review thresholds (0.1 GB, 1 min, 1 SMS).','Check business need and current activity; retain if justified.',ref);}
    if(u.some(v=>v==null))add('usage-missing-'+k,'Usage unavailable','Review',a?assetLabel(a):'No line match',b.person,'Usage was not fully reported. Missing values are not zero.','Request complete usage.',ref);
    if(b.other!=null&&Math.abs(b.other)>=25)add('charge-'+k,'Additional charges','Priority',a?assetLabel(a):'No line match',money(b.other)+' other charges · '+money(b.bill)+' last bill','Reported additional charge meets the $25 review threshold; it may be legitimate.','Request itemization and verify business reason.',ref);
  }
  summary.lowService=rounded(summary.lowService);
  const modelGroup=v=>{if(key(v)==='a3472')return 'iPhone 18 Pro';const raw=txt(v).replace(/\s*\(A\d{4}\)\s*$/i,'').trim();return /^iphone\b/i.test(raw)?raw:'';};
  const counts=new Map(); const count=(group,side)=>{if(!group)return;const k=key(group),row=counts.get(k)||{model:group,portal:0,carrier:0};row[side]++;counts.set(k,row);};
  linked.forEach(a=>count(modelGroup(a.model),'portal'));for(const rows of c.values())if(rows.length===1)count(modelGroup(rows[0].model),'carrier');
  summary.modelCounts=[...counts.values()].sort((a,b)=>a.model.localeCompare(b.model,undefined,{numeric:true})).map(r=>({...r,delta:r.portal-r.carrier}));
  cases.sort((a,b)=>(a.priority==='Priority'?0:1)-(b.priority==='Priority'?0:1));
  return {summary,cases};
}

export const reviewStates=['No action needed','Update our records','Ask AT&T','Review later'];
const neutralStatus='Not reviewed';
const legacyStatuses={'Needs review':neutralStatus,'Explained difference':'No action needed','Internal verification needed':'Review later','Carrier clarification needed':'Ask AT&T','Confirmed discrepancy':'Review later','Resolved':'No action needed'};
export const reviewStatus=v=>reviewStates.includes(v)||v===neutralStatus?v:(Object.hasOwn(legacyStatuses,v)?legacyStatuses[v]:neutralStatus);
const locationRuleId=(a,b)=>JSON.stringify([fold(a),fold(b)]);
export function applyLocationRules(cases,decisions,rules){
  for(const c of cases)if(c.type==='Location label'&&c.priority!=='Priority'){
    const id=locationRuleId(c.ours,c.theirs),rule=rules.find(r=>r.id===id);
    if(rule&&!decisions.has(c.id))decisions.set(c.id,{status:'No action needed',note:'Confirmed location code equivalence: '+rule.ours+' = '+rule.theirs,reviewedBy:rule.approvedBy,updatedAt:rule.approvedAt,ruleId:id});
  }
}
export function reviewQuestion(c){
  return ({'Location label':'Are these the same location?','Assignment label':'Is this the correct assignment?','Model difference':'Which model is actually assigned?','Identifier incomplete':'Do we need to complete this device record?','Modem vs device label':'Are these descriptions of the same equipment?','Additional charges':'Are these charges expected?','No reported usage':'Do we still need this service?','Very low reported usage':'Do we still need this service?','Retained or lost device':'Are we intentionally keeping this device or line?','No number':'Should this device have a wireless number?','Triton only':'Is this number still active or in scope?','Carrier only':'Does this number belong in our inventory?','Report completeness':'Is the report complete?','Report layout':'Do we need to clarify the report format?','Report scope':'Do both reports cover the same lines?','Subscriber count':'Do these totals cover the same period and scope?'})[c.type]||'Does this difference need action?';
}
// Exclusive review queues; severity wins over the subject area to avoid double counting.
export const wirelessReviewCategories=[
  {id:'priority',label:'Priority findings',description:'Review first: possible equipment identity, charges or inactivity questions. Not confirmed errors.'},
  {id:'accuracy',label:'Record accuracy',description:'Check whether the two records describe the same equipment, person or branch. Usually a documentation question, not evidence of missing equipment.'},
  {id:'usage',label:'Equipment retention and usage',description:'Confirm that retained devices and low-use lines still have a business purpose.'},
  {id:'numbers',label:'Wireless number differences',description:'Verify missing numbers or numbers appearing in only one source.'},
  {id:'reports',label:'Report clarification',description:'Confirm report layouts, coverage, dates and completeness before drawing conclusions.'}
];
const findingDefinitions={
 'Model difference':['priority','Compare the actual device model and serial; matching serials suggest a labeling issue, not necessarily a different device.'],
 'Serial difference':['priority','Verify the actual hardware serial and any replacement history.'],
 'IMEI difference':['priority','Verify the device identity and any SIM or eSIM swaps.'],
 'Duplicate number':['numbers','Verify which inventory records or carrier rows share the number.'],
 'Carrier only':['numbers','Check whether a billed number belongs to our inventory or scope.'],
 'Additional charges':['priority','Ask for itemization and confirm the business reason; charges may be legitimate.'],
 'No reported usage':['usage','Check current activity, business purpose and any remaining installment.'],
 'Identifier incomplete':['accuracy','Serial number missing from one or both sources; verify using serial or IMEI when needed. This does not mean equipment is missing.'],
 'Location label':['accuracy','Branch codes, aliases or assignments differ; confirm the correct location.'],
 'Assignment label':['accuracy','Employee, shared-device or stock labels differ; confirm the assignment.'],
 'Modem vs device label':['accuracy','Carrier may identify the internal cellular modem rather than the full device; confirm equivalent hardware.'],
 'Retained or lost device':['usage','Confirm intentional stock, recovery, loss or installment obligations.'],
 'Very low reported usage':['usage','Confirm business need and current activity; usage units may need clarification.'],
 'Usage unavailable':['usage','Request complete usage; missing values are not zero.'],
 'No number':['numbers','Confirm whether stock or disconnected equipment should have a wireless number.'],
 'Triton only':['numbers','Confirm live service status, account scope and report dates.'],
 'Report completeness':['reports','Confirm the completed reporting period; missing values are not zero.'],
 'Report layout':['reports','Confirm report column mapping before relying on usage units.'],
 'Report scope':['reports','Confirm the accounts and lines included in both reports.'],
 'Subscriber count':['reports','Confirm the reporting period and subscriber definition.'],
 'Report timing':['reports','Align the dates of the compared snapshots.']
};
export function findingCategory(c){return c.priority==='Priority'?'priority':findingDefinitions[c.type]?.[0]||'reports';}
export function findingDetail(c){
  if(c.type==='Model difference')return c.why?.includes('Serial agrees')?'Model mismatch · serial agrees':'Model mismatch · identity needs verification';
  return c.type;
}
export function summarizeFindingCategories(cases,decisions=new Map()){
  return wirelessReviewCategories.map(category=>{
    const items=cases.filter(c=>findingCategory(c)===category.id), groups=new Map();
    for(const c of items){const g=groups.get(c.type)||{type:c.type,count:0,reviewed:0,description:findingDefinitions[c.type]?.[1]||'Review the reported difference and verify the source records.'};g.count++;if(reviewStatus(decisions.get(c.id)?.status)!==neutralStatus)g.reviewed++;groups.set(c.type,g);}
    return {...category,count:items.length,closed:items.filter(c=>reviewStatus(decisions.get(c.id)?.status)==='No action needed').length,reviewed:[...groups.values()].reduce((n,g)=>n+g.reviewed,0),subcategories:[...groups.values()]};
  });
}
const safeCsv=v=>{let s=txt(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export function reviewCsv(result,decisions,meta={}){
  const rows=[['Report period',meta.period||'','Bill cycle',meta.cycle||'','Inventory checked',meta.checked||''],['Triton linked records',result.summary.assets,'Portal numbers',result.summary.portalNumbers,'Carrier numbers',result.summary.carrierNumbers??'Not provided'],['Category','Subcategory','Case detail','Priority','Line','Asset','Triton record','Carrier report','Observation','Suggested next step','Last billed total','Service charge','Installment balance','Disposition','Reviewer notes','Reviewed by','Reviewed at UTC']];
  if(result.summary.carrierNumbers!=null){const n=result.summary.carrierNumbers,lo=n+15,hi=Math.ceil(n*1.5)+25,actual=num(meta.assistedMinutes);rows.splice(2,0,['Manual estimate (minutes)',lo+'–'+hi,'Reviewer/assisted time (minutes)',actual??'Not recorded','Estimated net reclaimed (minutes)',actual==null?'Not calculated':Math.max(0,lo-actual)+'–'+Math.max(0,hi-actual)]);}
  for(const c of result.cases){const d=decisions.get(c.id)||{};rows.push([wirelessReviewCategories.find(x=>x.id===findingCategory(c)).label,c.type,findingDetail(c),c.priority,c.number||'',c.asset||'',c.ours,c.theirs,c.why,c.action,c.bill??'',c.service??'',c.balance??'',reviewStatus(d.status),d.note||'',d.reviewedBy||'',d.updatedAt||'']);}
  return rows.map(r=>r.map(safeCsv).join(',')).join('\r\n');
}
export function clarificationDraft(result,decisions,meta={}){
  const selected=result.cases.filter(c=>reviewStatus(decisions.get(c.id)?.status)==='Ask AT&T');
  const lines=['Hi [Name],','','Thank you for sending the reports and for your help. We are reconciling our internal inventory with the carrier reporting so both records stay accurate. Could we review the following items together? They are questions, not conclusions about which source is correct. Snapshot dates, device naming and recent changes may explain the differences.','','Reporting period: '+(meta.period||'Not recorded')+'; billing cycle: '+(meta.cycle||'Not recorded'),''];
  for(const c of selected){lines.push(c.type+(c.number?' — line ending '+c.number.slice(-4):''),'Our record: '+c.ours,'Carrier report: '+c.theirs,'Question: '+c.action,'');}
  lines.push('We appreciate your help confirming the details. Once we understand the differences, we can make any updates needed on our side. Thank you!');
  return lines.join('\n');
}
// Checkpoints contain only the review snapshot, not the raw uploaded workbooks.
export function makeReviewCheckpoint(state,actor='',now=new Date().toISOString()){
  if(!state.result||!state.stewardship||!state.meta)throw Error('Compare the reports first.');
  return {schema:'triton-wireless-review-v1',savedAt:now,savedBy:txt(actor),meta:state.meta,stewardName:state.stewardName,billName:state.billName,stewardship:{latest:state.stewardship.latest,lastComplete:state.stewardship.lastComplete},billing:state.billing?{dates:state.billing.dates}:null,result:state.result,decisions:[...state.decisions],assistedMinutes:state.assistedMinutes,filter:state.filter,subcategory:state.subcategory,caseIndex:state.caseIndex,reportRefs:state.reportRefs||{},locationRules:state.locationRules||[]};
}
export function restoreReviewCheckpoint(state,d){
  const valid=d?.schema==='triton-wireless-review-v1'&&d.meta&&/^\d{4}-\d{2}$/.test(d.meta.period||'')&&Number.isFinite(Date.parse(d.meta.checked))&&d.stewardship?.latest&&Array.isArray(d.result?.cases)&&d.result.cases.length<=10000&&d.result?.summary&&Array.isArray(d.result.summary.modelCounts)&&Array.isArray(d.decisions)&&(!d.billing||Array.isArray(d.billing.dates));
  if(!valid)throw Error('This is not a recognized wireless review checkpoint.');
  const ids=new Set();
  for(const c of d.result.cases){if(!c||typeof c.id!=='string'||ids.has(c.id)||!['Priority','Review'].includes(c.priority)||!['type','ours','theirs','why','action'].every(k=>typeof c[k]==='string'))throw Error('Checkpoint contains invalid or duplicate findings.');ids.add(c.id);}
  const decisions=new Map();
  for(const entry of d.decisions){if(!Array.isArray(entry)||entry.length!==2||!ids.has(entry[0])||decisions.has(entry[0])||!(reviewStates.includes(entry[1]?.status)||entry[1]?.status===neutralStatus||Object.hasOwn(legacyStatuses,entry[1]?.status))||typeof entry[1]?.note!=='string')throw Error('Checkpoint contains invalid decisions.');decisions.set(entry[0],{...entry[1],status:reviewStatus(entry[1].status),...(reviewStatus(entry[1].status)!==entry[1].status?{previousStatus:entry[1].status}:{})});}
  const locationRules=d.locationRules??[];
  if(!Array.isArray(locationRules)||locationRules.length>1000||locationRules.some(r=>!r||typeof r.ours!=='string'||typeof r.theirs!=='string'||!r.ours.trim()||!r.theirs.trim()||r.id!==locationRuleId(r.ours,r.theirs)||typeof r.approvedBy!=='string'||typeof r.approvedAt!=='string'))throw Error('Invalid saved location rules.');
  Object.assign(state,{reportRefs:d.reportRefs||{},locationRules,stewardship:d.stewardship,billing:d.billing,stewardName:txt(d.stewardName),billName:txt(d.billName),result:d.result,meta:d.meta,decisions,assistedMinutes:txt(d.assistedMinutes),filter:wirelessReviewCategories.some(g=>g.id===d.filter)?d.filter:'priority',subcategory:txt(d.subcategory)||'All',caseIndex:Math.max(0,Number.isInteger(d.caseIndex)?d.caseIndex:0),query:'',showAll:false,restored:true,savedAt:txt(d.savedAt),savedBy:txt(d.savedBy),dirty:false,error:''});
  return state;
}
export function makeWirelessState(){return {assistedMinutes:'',stewardship:null,billing:null,stewardName:'',billName:'',result:null,decisions:new Map(),meta:null,busy:false,error:'',filter:'priority',subcategory:'All',query:'',caseIndex:0,showAll:false,restored:false,savedAt:'',savedBy:'',dirty:false,sharedVersion:null,locationRules:[],reportRefs:{},archiveAttempted:false,archiveSaved:false};}
// Called after each successfully parsed report; stewardship is the required trigger.
export function compareLoadedReports(state,assets,checked=new Date().toISOString()){
  if(!state.stewardship)return false;
  state.meta={period:state.stewardship.latest.period,cycle:state.billing?.dates.join(', ')||'',checked};
  state.result=compareWireless({assets,stewardship:state.stewardship,billing:state.billing});
  applyLocationRules(state.result.cases,state.decisions,state.locationRules||[]);
  for(const c of state.result.cases)if(c.autoResolution&&!state.decisions.has(c.id))state.decisions.set(c.id,{status:'No action needed',note:c.autoResolution,reviewedBy:'Verified IMEI identity rule',updatedAt:checked,ruleId:'unique-imei-v1'});
  state.filter='priority';state.subcategory='All';state.query='';state.caseIndex=0;state.showAll=false;state.restored=false;state.dirty=true;
  return true;
}
export function validateReportManifest(data){
  if(data?.schema!=='triton-wireless-report-pair-v1')throw Error('Invalid shared report index.');
  for(const kind of ['stewardship','billing']){const item=data[kind];if(item!=null&&(!item||typeof item.name!=='string'||!/^[-a-zA-Z0-9 _().&]{1,200}\.xlsx$/i.test(item.name)||item.name.includes('..')||item.originalName!=null&&typeof item.originalName!=='string'))throw Error('Invalid archived report filename.');}
  return data;
}
// Reuse only decisions made against identical evidence; keep location rules across report periods.
export function resumeMatchingWirelessDecisions(state,previous){
  const refs=previous.reportRefs||{},current=state.reportRefs||{};
  const samePair=refs.stewardship||refs.billing?refs.stewardship===current.stewardship&&refs.billing===current.billing:previous.stewardName===state.stewardName&&previous.billName===state.billName;
  if(!samePair)return;
  const fingerprint=c=>JSON.stringify([c.type,c.priority,c.number,c.asset,c.ours,c.theirs,c.why,c.action,c.bill,c.service,c.balance,c.autoResolution||'']);
  const old=new Map(previous.result.cases.map(c=>[c.id,c]));
  for(const c of state.result.cases){const decision=previous.decisions.get(c.id),before=old.get(c.id);if(decision&&before&&fingerprint(before)===fingerprint(c))state.decisions.set(c.id,decision);}
  state.filter=previous.filter;state.subcategory=previous.subcategory;state.caseIndex=previous.caseIndex;state.assistedMinutes=previous.assistedMinutes;state.savedAt=previous.savedAt;state.savedBy=previous.savedBy;
}
export function reviewWindow(items,index,all=false){
  const current=Math.max(0,Math.min(Number.isInteger(index)?index:0,items.length-1));
  return {current,visible:all?items:items.slice(current,current+1)};
}
const css=`
.wireless-review{border:1px solid #b7cee5;border-radius:12px;background:#f7fbff!important;padding:16px;display:grid;gap:12px;min-width:0}
.wireless-review .wr-controls,.wireless-review .wr-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}
.wireless-review .wr-box{background:white;border:1px solid #cbd9e7;border-radius:9px;padding:12px;display:grid;gap:5px;min-width:0;overflow-wrap:anywhere}
.wireless-review .wr-box strong{font-size:24px;color:#163f6c!important}
.wireless-review label{font-weight:700;display:grid;gap:5px;min-width:0}
.wireless-review input,.wireless-review select,.wireless-review textarea{font:inherit;box-sizing:border-box;width:100%;min-width:0;color:#172e49!important;background:white!important;border:1px solid #b5c9dd!important;border-radius:6px;padding:8px}
.wireless-review .wr-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 .wireless-review .wr-category{display:grid;gap:4px;text-align:left;align-content:start;background:white!important;color:#172e49!important;border:1px solid #b5c9dd!important;border-radius:9px;padding:12px;white-space:normal;cursor:pointer}
.wireless-review .wr-category[aria-pressed=true]{outline:2px solid #1765a8;background:#e7f2ff!important}
.wireless-review .wr-category strong{font-size:22px;color:#163f6c!important}
.wireless-review .wr-subcategory{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:8px;border-bottom:1px solid #d5e1ee}
 .wireless-review .wr-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px}
.wireless-review .wr-decision{background:white!important;color:#172e49!important;border:1px solid #b5c9dd!important;border-radius:8px;padding:10px;cursor:pointer}
.wireless-review .wr-decision[aria-pressed=true]{outline:2px solid #1765a8;background:#e7f2ff!important;font-weight:700}
.wireless-review .wr-case{display:grid;gap:8px;border:1px solid #cad9e7;border-radius:10px;padding:12px;background:white;overflow-wrap:anywhere}
.wireless-review .wr-research{background:#eef5ff!important;border:1px solid #b7cee5;border-left:4px solid #1765a8;border-radius:8px;padding:12px;color:#172e49!important;display:grid;gap:6px;overflow-wrap:anywhere}
.wireless-review .wr-research h4,.wireless-review .wr-research p,.wireless-review .wr-research li{margin:0;color:#172e49!important}
.wireless-review .wr-research ul{margin:0;padding-left:20px;display:grid;gap:5px}
.wireless-review .wr-case-title{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.wireless-review .wr-priority{padding:4px 8px;border-radius:6px;background:#fff0d6;color:#755019!important;font-weight:700}
.wireless-review .wr-side{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.wireless-review .wr-value{padding:8px;background:#eff5fb;border-radius:7px;display:grid;gap:4px;min-width:0}
.wireless-review .wr-case-list{display:grid;gap:10px;max-height:72vh;overflow:auto;padding:3px}
.wireless-review .wr-table{width:100%;border-collapse:collapse;font-size:14px}.wireless-review .wr-table th,.wireless-review .wr-table td{padding:7px;border-bottom:1px solid #d5e1ee;text-align:right;color:#172e49!important}.wireless-review .wr-table th:first-child,.wireless-review .wr-table td:first-child{text-align:left}.wireless-review .wr-note{color:#516a80!important;font-size:13px}

/* Standalone light work surface, independent of the dark asset dashboard. */
.fleet .delta-panel .wireless-review,.wireless-review{color:#172e49!important; background:#f7f9fc!important; color-scheme:light; padding:12px;gap:10px;min-width:0}
.fleet .delta-panel .wireless-review :is(h3,h4,b,strong,label,summary),.wireless-review :is(h3,h4,b,strong,label,summary){color:#172e49!important;line-height:1.35}
.fleet .delta-panel .wireless-review :is(p,small,span,li),.wireless-review :is(p,small,span,li){color:#405970!important;margin:0;opacity:1}
.fleet .delta-panel .wireless-review h3,.wireless-review h3{font-size:19px;margin:0}
.fleet .delta-panel .wireless-review h4,.wireless-review h4{font-size:15px;margin:0}
.fleet .delta-panel .wireless-review .wr-case,.wireless-review .wr-case{background:#fff!important;border:1px solid #cbd9e7!important;color:#172e49!important;box-shadow:none;padding:16px;gap:12px;min-width:0}
.fleet .delta-panel .wireless-review .wr-value,.wireless-review .wr-value{background:#f0f5fa!important;border:1px solid #d8e3ed;padding:10px;gap:5px}
.fleet .delta-panel .wireless-review .wr-value strong,.wireless-review .wr-value strong{font-size:clamp(17px,2vw,23px);letter-spacing:0;line-height:1.25;overflow-wrap:anywhere;display:block}
.fleet .delta-panel .wireless-review .wr-value.wr-different{border-color:#c38a48;background:#fff6e9!important}
.fleet .delta-panel .wireless-review .wr-value.wr-different strong{color:#80400c!important}
.fleet .delta-panel .wireless-review .wr-value.wr-current{background:#edf4fb!important;border-color:#9cbad7}
.wireless-review .wr-source-grid{align-items:stretch;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:8px}
.wireless-review .wr-source-grid .wr-value{align-content:start}.wireless-review .wr-field{display:grid;gap:7px;min-width:0}
.wireless-review .wr-case-head{display:flex;justify-content:space-between;align-items:start;gap:10px;flex-wrap:wrap}
.wireless-review .wr-case-head>div{min-width:0;display:grid;gap:3px}
.wireless-review .wr-count{font-weight:700;font-size:13px}
.wireless-review .wr-case-body{display:grid;gap:10px;min-width:0}
.wireless-review .wr-identifiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:6px 12px;padding:10px;border:1px solid #d8e3ed;border-radius:8px}
.wireless-review .wr-identifiers>div{display:grid;gap:2px;min-width:0;overflow-wrap:anywhere}
.wireless-review .wr-identifiers b{font-size:14px;font-variant-numeric:tabular-nums}
.wireless-review .wr-tools{background:#fff!important;border:1px solid #d8e3ed;border-radius:8px;padding:8px 10px;min-width:0}
.wireless-review .wr-tools>summary,.wireless-review .wr-research>summary{cursor:pointer;padding:3px 0;font-size:14px;font-weight:700}
.wireless-review .wr-tools[open]>summary,.wireless-review .wr-research[open]>summary{margin-bottom:10px}
.wireless-review .wr-tools-inner{display:grid;gap:10px;min-width:0}
.fleet .delta-panel .wireless-review button,.wireless-review button{font:650 14px/1.35 system-ui;background:#fff!important;color:#17436c!important;border:1px solid #a9bfd4!important;box-shadow:none;min-height:40px;padding:9px 12px;white-space:normal;transform:none}
.fleet .delta-panel .wireless-review button[aria-pressed=true],.wireless-review button[aria-pressed=true]{background:#dcecff!important;color:#113b66!important;border:2px solid #2867a1!important;outline:none}
.fleet .delta-panel .wireless-review button.wr-primary,.wireless-review button.wr-primary{background:#174e82!important;color:#fff!important;border-color:#174e82!important}
.fleet .delta-panel .wireless-review button:focus-visible,.wireless-review button:focus-visible{outline:3px solid #2874ba!important;outline-offset:2px;transform:none}
.fleet .delta-panel .wireless-review button:disabled,.wireless-review button:disabled{opacity:.56!important;cursor:not-allowed}
.fleet .delta-panel .wireless-review .wr-priority,.wireless-review .wr-priority{background:#fff0d6!important;color:#755019!important}
.wireless-review .wr-case-list{max-height:none;overflow:visible;padding:0}
.wireless-review .wr-actions{gap:7px;min-width:0}
.wireless-review .wr-actions>label{flex:1 1 180px}
.wireless-review .wr-actions>button{flex:0 1 auto}
.wireless-review .wr-footer{border-top:1px solid #d8e3ed;padding-top:10px;justify-content:space-between}
.wireless-review .wr-footer>div{display:flex;flex-wrap:wrap;gap:7px}
.wireless-review .wr-options{grid-template-columns:repeat(4,minmax(0,1fr))}
.wireless-review .wr-note{font-size:13px}
.wireless-review :is(input,select,textarea){font-size:16px;max-width:100%}
@media(max-width:640px){.fleet .delta-panel .wireless-review,.wireless-review{padding:8px}.fleet .delta-panel .wireless-review .wr-case,.wireless-review .wr-case{padding:12px}.wireless-review .wr-side{grid-template-columns:1fr 1fr}.wireless-review .wr-source-grid{grid-template-columns:1fr}.wireless-review .wr-source-grid.wr-short{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.wireless-review .wr-short .wr-value{padding:7px 5px}.wireless-review .wr-short .wr-value strong{font-size:16px}.wireless-review .wr-short .wr-value small{font-size:12px}.wireless-review .wr-identifiers{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.wireless-review .wr-options{grid-template-columns:repeat(2,minmax(0,1fr))}.wireless-review .wr-value{padding:8px}.wireless-review .wr-footer>div{width:100%}.wireless-review .wr-footer>div>button{flex:1 1 125px}.wireless-review .wr-actions>button{min-height:44px}.wireless-review .wr-options button{min-height:44px}}

`;
export function mountWirelessReview(parent,{state,assets,signal,readSheets,inventoryNote='',reviewStore=null,actor='',reportStore=null,onArchiveReady=()=>{},onChange=()=>{}}){
  const el=(p,t,v='',cls='')=>{const e=document.createElement(t);e.textContent=v;if(cls)e.className=cls;p.append(e);return e;};
  const section=el(parent,'section','','wireless-review');section.setAttribute('aria-label','Wireless stewardship reconciliation');el(section,'style',css);
  el(section,'h3','AT&T Stewardship Report · Delta review');
  el(section,'p','Compare our inventory with the carrier reports. Identify differences without assigning fault; confirm the facts before contacting anyone or changing records.');
  el(section,'p','Saved reports open automatically from the private shared Asset Management folder. Upload a new validated workbook only when a new report arrives; it is archived automatically. Select a category, choose a decision and save your progress.','wr-note');
  if(inventoryNote)el(section,'small',inventoryNote,'wr-note');
  const tools=el(section,'details','','wr-tools');el(tools,'summary','Reports, downloads & review files');tools.open=!reportStore&&!state.result;
  const toolsInner=el(tools,'div','','wr-tools-inner'),fileControls=el(toolsInner,'div','','wr-controls'), actions=el(toolsInner,'div','','wr-actions'), status=el(section,'p','','wr-note');status.setAttribute('role','status');
  const output=el(section,'div');output.style.display='grid';output.style.gap='12px';
  function fileInput(kind,titleText){const label=el(fileControls,'label',titleText),input=el(label,'input');input.type='file';input.accept='.xlsx';input.disabled=state.busy;
    const info=el(label,'small',state[kind==='stewardship'?'stewardName':'billName']||'No report selected');
    input.onchange=async()=>{const file=input.files?.[0];if(!file)return;
      if(!reportStore?.write){state.error='Your access allows opening saved reports, not uploading new shared reports. Ask an authorized editor.';state.refresh?.();input.value='';return;}
      if((state.decisions.size||state.dirty)&&!confirm('A new report changes the current comparison. Save or download any unsaved review decisions first. Continue?')){input.value='';return;}
      state.busy=true;state.error='';state.refresh?.();
      try{if(!/\.xlsx$/i.test(file.name)||file.size>25*1024*1024)throw Error('Choose an .xlsx report up to 25 MB.');
        const sheets=await readSheets(file,signal);signal.throwIfAborted();if(kind==='stewardship')readStewardship(sheets);else readBilling(sheets);
        await reportStore.write(kind,file);await openArchive(true);
      }catch(e){if(!signal.aborted)state.error=e.message||'Could not save report.';}
      finally{state.busy=false;input.value='';if(!signal.aborted)state.refresh?.();}
    };
    return input;
  }
  const ste=fileInput('stewardship','Upload new Stewardship report (.xlsx)'),bil=fileInput('billing','Upload new Billing and Usage report (.xlsx)');
  const archive=reportStore?el(actions,'button','Reload saved reports'):null;if(archive)archive.type='button';
  const run=el(actions,'button','Recompare with current inventory');run.type='button';
  const clear=el(actions,'button','Clear report session');clear.type='button';
  const download=el(actions,'button','Download review draft (.csv)');download.type='button';
  const clarification=el(actions,'button','Download carrier clarification draft (.txt)');clarification.type='button';
  const checkpoint=el(actions,'button','Download resumable review (.json)');checkpoint.type='button';
  const resumeLabel=el(actions,'label','Resume downloaded review'),resumeInput=el(resumeLabel,'input');resumeInput.type='file';resumeInput.accept='.json';
  const resumeShared=reviewStore?el(actions,'button','Open saved shared review'):null;
  const saveShared=reviewStore?.write?el(actions,'button','Save review progress to SharePoint'):null;
  for(const b of [resumeShared,saveShared].filter(Boolean))b.type='button';
  const saveStatus=el(section,'p','','wr-note');saveStatus.setAttribute('role','status');
  function markDirty(){state.dirty=true;saveStatus.textContent='Unsaved review changes — save progress or download a checkpoint.';onChange();}
  if(reviewStore&&!reviewStore.write)el(section,'small','Shared reviews can be opened here. Your permissions allow download/resume; shared saves require an authorized editor.','wr-note');
  function savedText(){return state.dirty?'Unsaved review changes — save progress or download a checkpoint.':state.savedAt?'Review checkpoint saved '+new Date(state.savedAt).toLocaleString()+(state.savedBy?' by '+state.savedBy:'')+'.':'No saved review opened.';}
  const mayReplace=()=>!state.result||!state.dirty||confirm('Replace this unsaved comparison? Download or save the current review first.');
  resumeInput.onchange=async()=>{const f=resumeInput.files?.[0];if(!f)return;try{if(!mayReplace())return;if(f.size>10*1024*1024)throw Error('Review file is too large.');restoreReviewCheckpoint(state,JSON.parse(await f.text()));state.sharedVersion=null;refresh();}catch(e){saveStatus.textContent=e.message||'Could not open review.';}finally{resumeInput.value='';}};
  if(resumeShared)resumeShared.onclick=async()=>{if(!mayReplace())return;state.busy=true;refresh();try{const saved=await reviewStore.read();if(!saved){state.sharedVersion=null;state.error='No shared review saved yet. Upload both source reports to start.';return;}restoreReviewCheckpoint(state,saved.data);state.sharedVersion=saved.etag; }catch(e){state.error=e.message||'Could not open saved review.';}finally{state.busy=false;refresh();}};
  async function persistShared(advance=false){if(!saveShared||!state.result||state.busy)return;const oldIndex=state.caseIndex;if(advance)state.caseIndex++;state.busy=true;refresh();try{const data=makeReviewCheckpoint(state,actor);state.sharedVersion=await reviewStore.write(data,state.sharedVersion);state.savedAt=data.savedAt;state.savedBy=data.savedBy;state.dirty=false;state.error='';}catch(e){state.caseIndex=oldIndex;state.error=e.message||'Shared save failed. Download a checkpoint to preserve your notes.';}finally{state.busy=false;refresh();}}
  if(saveShared)saveShared.onclick=()=>persistShared();

  async function openArchive(alreadyBusy=false){
    if(!reportStore||!alreadyBusy&&state.busy)return;
    if(!alreadyBusy&&state.dirty&&state.decisions.size&&!confirm('Reload saved reports and saved decisions? Download unsaved notes first.'))return;
    state.archiveAttempted=true;state.busy=true;state.error='';state.refresh?.();
    try{
      const pair=await reportStore.read();
      if(!pair){state.error='No reports have been archived yet. Upload both workbooks to begin.';return;}
      const parsed={};for(const kind of ['stewardship','billing'])if(pair.files[kind]){const sheets=await readSheets(pair.files[kind],signal);signal.throwIfAborted();parsed[kind]=kind==='stewardship'?readStewardship(sheets):readBilling(sheets);}
      let previous=null,version=null,warning='';if(reviewStore){try{const saved=await reviewStore.read();if(saved){previous=restoreReviewCheckpoint(makeWirelessState(),saved.data);version=saved.etag;}}catch(e){warning='Saved decisions could not be opened: '+(e.message||'check access');}}
      state.stewardship=parsed.stewardship||null;state.billing=parsed.billing||null;state.stewardName=pair.manifest.stewardship?.originalName||pair.manifest.stewardship?.name||'';state.billName=pair.manifest.billing?.originalName||pair.manifest.billing?.name||'';
      state.reportRefs={stewardship:pair.manifest.stewardship?.name||'',billing:pair.manifest.billing?.name||''};
      state.decisions=new Map();state.locationRules=previous?.locationRules||state.locationRules||[];state.sharedVersion=version;state.result=null;state.assistedMinutes='';state.restored=false;
      if(state.stewardship){compareLoadedReports(state,assets);if(previous)resumeMatchingWirelessDecisions(state,previous);}
      state.archiveSaved=true;state.error=warning;state.dirty=state.result?.cases.some(c=>c.autoResolution&&state.decisions.get(c.id)?.ruleId==='unique-imei-v1'&&!previous?.decisions.has(c.id))||false;
    }catch(e){if(!signal.aborted)state.error=e.message||'Could not load saved reports.';}
    finally{if(!alreadyBusy){state.busy=false;state.refresh?.();}}
  }
  if(archive)archive.onclick=()=>openArchive();
  state.compareNow=()=>compareLoadedReports(state,assets);
  run.onclick=()=>{if(state.decisions.size&&!confirm('Re-running compares the latest inventory and clears current draft decisions. Continue?'))return;state.error='';state.decisions.clear();state.assistedMinutes='';state.compareNow();refresh();};
  clear.onclick=()=>{if(state.result&&(state.decisions.size||state.dirty)&&!confirm('Clear this session and all draft review notes? Save or download them first if needed.'))return;Object.assign(state,makeWirelessState());ste.value=bil.value='';refresh();};
  const saveFile=(content,type,name)=>{const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  checkpoint.onclick=()=>{if(!state.result)return;const data=makeReviewCheckpoint(state,actor);saveFile(JSON.stringify(data,null,2),'application/json','Triton-wireless-review-'+state.meta.period+'.json');saveStatus.textContent='Checkpoint download started. Keep this file in an approved company location; it contains review data.';};
  download.onclick=()=>{if(!state.result)return;saveFile('\uFEFF'+reviewCsv(state.result,state.decisions,{...state.meta,assistedMinutes:state.assistedMinutes}),'text/csv;charset=utf-8','Triton-wireless-delta-'+(state.meta.period||'review')+'.csv');};
  const updateClarification=()=>{clarification.disabled=!state.result||!state.result.cases.some(c=>reviewStatus(state.decisions.get(c.id)?.status)==='Ask AT&T');};
  clarification.onclick=()=>{if(!state.result)return;saveFile(clarificationDraft(state.result,state.decisions,state.meta),'text/plain;charset=utf-8','Triton-carrier-clarification-draft.txt');};
  function refresh(){
    ste.disabled=bil.disabled=state.busy||!reportStore?.write;clear.disabled=state.busy;if(archive)archive.disabled=state.busy;onArchiveReady({loading:state.busy,loaded:state.archiveSaved,count:state.result?.cases.length??null});onChange();run.disabled=state.busy||!state.stewardship||state.restored;download.disabled=!state.result||state.busy;checkpoint.disabled=!state.result||state.busy;resumeInput.disabled=state.busy;if(resumeShared)resumeShared.disabled=state.busy;if(saveShared)saveShared.disabled=state.busy||!state.result;saveStatus.textContent=savedText();updateClarification();
    fileControls.querySelectorAll('small')[0].textContent=state.stewardName||'No report selected';
    fileControls.querySelectorAll('small')[1].textContent=state.billName||'No report selected';
    status.textContent=state.busy?'Opening or saving shared reports and comparing inventory…':state.error?state.error:state.result?(state.billing?'Saved reports loaded. Start reviewing the findings below; no inventory changes made.':'Stewardship comparison complete. Add the Billing and Usage report for individual line deltas.'):'Select the Stewardship report to begin the automatic comparison.';
    output.replaceChildren();if(!state.result)return;
    const overview=el(output,'details','','wr-tools');el(overview,'summary','Report totals & analysis');const overviewBody=el(overview,'div','','wr-tools-inner');
    el(overviewBody,'p','Inventory compared: '+new Date(state.meta.checked).toLocaleString()+(state.restored?' · Saved comparison snapshot; re-upload both original reports to start a fresh comparison.':' · Active report comparison, not a confirmed inventory discrepancy.'),'wr-note');
    const s=state.result.summary, st=state.stewardship, grid=el(overviewBody,'div','','wr-summary');
    const metric=(name,value,detail='')=>{const b=el(grid,'div','','wr-box');el(b,'span',name);el(b,'strong',String(value));if(detail)el(b,'small',detail)};
    metric('Triton carrier-linked assets',s.assets,'Includes assets with a number and carrier-linked stock');metric('Triton populated numbers',s.portalNumbers);metric('Stewardship active subscribers',st.latest.active,st.latest.period);
    metric('Billing report distinct lines',s.carrierNumbers??'Not uploaded',state.billing?.dates.join(', ')||'Required for line deltas');
    metric('Matched numbers',s.matched??'Not available');metric('Still open',state.result.cases.filter(c=>reviewStatus(state.decisions.get(c.id)?.status)!=='No action needed').length,'Remaining findings to review');metric('Review findings',state.result.cases.length,'Includes explained differences; multiple findings may relate to a line');
    if(state.billing){metric('Carrier-only numbers',s.carrierOnly);metric('Triton-only numbers',s.portalOnly);metric('Carrier-linked assets without number',s.noNumber);metric('Low-use line candidates',s.lowUsage);metric('Low-use service charges to review',money(s.lowService),'Not confirmed savings');}
    if(s.recognizedModemLabels>0)metric('Recognized modem labels',s.recognizedModemLabels,'Compatible device/modem descriptions excluded from model deltas; other findings remain.');
    if(s.recognizedImeiMatches>0)metric('Verified IMEI matches',s.recognizedImeiMatches,'Carrier serial omitted; exact unique IMEI, Triton serial and compatible equipment verified. Review decisions are retained for audit.');
    if(st.lastComplete)el(overviewBody,'p','Last complete stewardship period: '+st.lastComplete.period+' · '+money(st.lastComplete.spend)+' service spend (excludes equipment and taxes).');
    if(!st.latest.complete)el(overviewBody,'p','Latest period is incomplete. Missing spend/usage is not zero.','wr-priority');
    if(!state.billing)el(overviewBody,'p','Stewardship is account-level only. Upload the Billing and Usage report to compare individual numbers, devices, assignments, usage and charges.','wr-note');
    if(s.modelCounts.length){const table=el(overviewBody,'table','','wr-table');table.setAttribute('aria-label','iPhone model count comparison');const header=el(table,'tr');for(const label of ['iPhone model','Triton','Carrier','Delta'])el(header,'th',label);for(const r of s.modelCounts){const tr=el(table,'tr');for(const value of [r.model,r.portal,r.carrier,r.delta>0?'+'+r.delta:r.delta])el(tr,'td',String(value));}}
    if(state.billing){const box=el(overviewBody,'div','','wr-box'),n=s.carrierNumbers,lo=n+15,hi=Math.ceil(n*1.5)+25;el(box,'strong','Automation time estimate');el(box,'p','Manual line-by-line comparison: '+lo+'–'+hi+' minutes (1–1.5 minutes per line plus 15–25 minutes for exceptions).','wr-note');const l=el(box,'label','Actual assisted review time in minutes (optional)'),t=el(l,'input');t.type='number';t.min='0';t.step='1';t.value=state.assistedMinutes;const result=el(box,'small');const update=()=>{const v=num(t.value);state.assistedMinutes=v!=null&&v>=0?t.value:'';result.textContent=state.assistedMinutes===''?'Enter your total assisted review time to estimate the net time reclaimed.':Math.max(0,lo-v)+'–'+Math.max(0,hi-v)+' estimated minutes reclaimed. Not a measured manual baseline.';};t.oninput=()=>{update();markDirty();};update();}
    const reviewHeading=el(output,'h3','Review findings');reviewHeading.tabIndex=-1;
    el(output,'p','Select a category and then a subcategory. Start with priority findings; every finding belongs to exactly one category. A flagged difference is not a confirmed error, and one device can have multiple findings.','wr-note');
    const categoryGrid=el(output,'div','','wr-summary'),subgroup=el(output,'div','','wr-box');
    const rulesBox=el(output,'details','','wr-box');const rulesTitle=el(rulesBox,'summary','Remembered location code pairs'),ruleList=el(rulesBox,'div');
    function renderRules(){ruleList.replaceChildren();rulesTitle.textContent='Remembered location code pairs ('+state.locationRules.length+')';el(ruleList,'p','Open the saved shared review before uploading next month’s reports to reuse these confirmed pairs. Other findings remain open.','wr-note');for(const r of state.locationRules){const line=el(ruleList,'div','','wr-actions');el(line,'span',r.ours+' = '+r.theirs);const remove=el(line,'button','Remove');remove.type='button';remove.disabled=state.busy;remove.onclick=()=>{if(!confirm('Stop using this location equivalence?'))return;state.locationRules=state.locationRules.filter(x=>x.id!==r.id);for(const [id,d] of state.decisions)if(d.ruleId===r.id)state.decisions.delete(id);markDirty();renderRules();renderCategories();renderCases();};}}renderRules();
    const filterRow=el(output,'div','','wr-controls');const fl=el(filterRow,'label','Subcategory'),filter=el(fl,'select');
    const sl=el(filterRow,'label','Decision filter'),disposition=el(sl,'select');for(const name of ['All','Still open',neutralStatus,...reviewStates])disposition.append(new Option(name,name));
    function renderCategories(){
      categoryGrid.replaceChildren();subgroup.replaceChildren();const groups=summarizeFindingCategories(state.result.cases,state.decisions);
      const selected=groups.find(g=>g.id===state.filter)||groups[0];
      for(const g of groups){const b=el(categoryGrid,'button','','wr-category');b.type='button';b.setAttribute('aria-pressed',String(g.id===selected.id));el(b,'strong',String(g.count));el(b,'b',g.label);el(b,'small',g.closed+' no action · '+(g.count-g.closed)+' still open');b.onclick=()=>{state.filter=g.id;state.subcategory='All';state.caseIndex=0;renderCategories();renderCases();};}
      el(subgroup,'h4',selected.label+' · '+selected.count+' findings');el(subgroup,'p',selected.description,'wr-note');
      if(!selected.subcategories.length)el(subgroup,'p','No findings in this category.');
      for(const sub of selected.subcategories){const line=el(subgroup,'div','','wr-subcategory'),copy=el(line,'div');el(copy,'b',sub.type+' · '+sub.count);el(copy,'p',sub.description,'wr-note');const b=el(line,'button','Review '+sub.type);b.type='button';b.setAttribute('aria-pressed',String(state.subcategory===sub.type));b.onclick=()=>{state.subcategory=sub.type;state.caseIndex=0;renderCategories();renderCases();};}
      filter.replaceChildren(new Option('All subcategories','All'),...selected.subcategories.map(x=>new Option(x.type+' ('+x.count+')',x.type)));filter.value=state.subcategory;
    }
    const ql=el(filterRow,'label','Find line, person or model'),query=el(ql,'input');query.type='search';query.value=state.query;
    const progress=el(output,'p'),nav=el(output,'div','','wr-actions'),prev=el(nav,'button','Previous finding'),next=el(nav,'button','Next finding'),toggle=el(nav,'button','Show all findings'),nextCategory=el(nav,'button','Next category'),list=el(output,'div','','wr-case-list');
    for(const b of [prev,next,toggle,nextCategory])b.type='button';
    function renderCases(){list.replaceChildren();const all=state.result.cases,reviewed=all.filter(c=>reviewStatus(state.decisions.get(c.id)?.status)!==neutralStatus).length;
      const shown=all.filter(c=>findingCategory(c)===state.filter&&(state.subcategory==='All'||c.type===state.subcategory)&&(disposition.value==='All'||disposition.value==='Still open'&&reviewStatus(state.decisions.get(c.id)?.status)!=='No action needed'||reviewStatus(state.decisions.get(c.id)?.status)===disposition.value)&&(!state.query||fold([c.number,c.ours,c.theirs,c.type,assets.find(a=>c.number&&phone(a.phone)===c.number)?.person].join(' ')).includes(fold(state.query))));
      const window=reviewWindow(shown,state.caseIndex,state.showAll);state.caseIndex=window.current;
      const position=()=>state.showAll?shown.length+' shown':shown.length?'Finding '+(state.caseIndex+1)+' of '+shown.length:'No findings match';
      progress.textContent=all.filter(c=>reviewStatus(state.decisions.get(c.id)?.status)!=='No action needed').length+' still open · '+reviewed+' of '+all.length+' findings reviewed · '+position();prev.disabled=state.showAll||state.caseIndex===0;next.disabled=state.showAll||state.caseIndex>=shown.length-1;nextCategory.disabled=state.filter===wirelessReviewCategories.at(-1).id;toggle.textContent=state.showAll?'Review one at a time':'Show all findings';
      for(const c of window.visible){const card=el(list,'article','','wr-case'),head=el(card,'div','','wr-case-title');el(head,'strong',c.type+(c.number?' · '+c.number:''));el(head,'span',c.priority,'wr-priority');el(card,'small',wirelessReviewCategories.find(g=>g.id===findingCategory(c)).label+' / '+findingDetail(c),'wr-note');
        const linked=assets.filter(a=>c.number&&phone(a.phone)===c.number);if(linked.length===1)el(card,'p',assetLabel(linked[0]),'wr-note');
        const side=el(card,'div','','wr-side');for(const [name,value] of [['Our records',c.ours],['AT&T records',c.theirs]]){const b=el(side,'div','','wr-value');el(b,'small',name);el(b,'strong',value);}
        const detail=el(card,'details','','wr-research');el(detail,'summary','Research guidance');el(detail,'h4','Why this is on the list');el(detail,'p',c.why);el(detail,'h4','Start your research here');el(detail,'p',c.action);
        if(c.number)el(detail,'p','Search the portal and AT&T Billing and Usage report using wireless number '+c.number+(c.asset?' (asset '+c.asset+')':'')+'.');
        else if(c.asset)el(detail,'p','Search Equipment using asset '+c.asset+'.');
        else el(detail,'p','Check the reporting period, source reports and the values shown above before deciding.');
        if(c.bill!=null)el(card,'small','Last bill '+money(c.bill)+(c.service!=null?' · Service '+money(c.service):'')+(c.balance!=null?' · Installment balance '+money(c.balance):''));
        const d=state.decisions.get(c.id)||{status:neutralStatus,note:''};let chosen=reviewStatus(d.status);
        el(card,'h4',reviewQuestion(c));const choices=el(card,'div','','wr-options');choices.setAttribute('role','group');choices.setAttribute('aria-label','Choose a decision');
        const buttons=[];for(const name of reviewStates){const b=el(choices,'button',name,'wr-decision');b.type='button';b.disabled=state.busy;b.setAttribute('aria-pressed',String(chosen===name));b.onclick=()=>{chosen=name;save();};buttons.push(b);}
        const nl=el(card,'label','Notes (optional)'), note=el(nl,'textarea');note.rows=2;note.value=d.note;note.disabled=state.busy;note.placeholder='What did we confirm, or what needs to happen?';
        const selected=el(card,'small',chosen===neutralStatus?'Choose a decision':chosen,'wr-note');
        const save=()=>{state.decisions.set(c.id,{status:chosen,note:note.value,reviewedBy:actor,updatedAt:new Date().toISOString()});for(const b of buttons)b.setAttribute('aria-pressed',String(chosen===b.textContent));selected.textContent=chosen===neutralStatus?'Choose a decision':chosen;markDirty();updateClarification();renderCategories();const n=all.filter(c=>reviewStatus(state.decisions.get(c.id)?.status)!==neutralStatus).length;progress.textContent=all.filter(c=>reviewStatus(state.decisions.get(c.id)?.status)!=='No action needed').length+' still open · '+n+' of '+all.length+' findings reviewed · '+position();if(remember)remember.disabled=state.busy||chosen!=='No action needed';};
        let remember=null;
        if(c.type==='Location label'&&c.priority!=='Priority'){
          remember=el(card,'button','Remember these location codes for future reports');remember.type='button';remember.disabled=state.busy||chosen!=='No action needed';
          remember.onclick=()=>{const id=locationRuleId(c.ours,c.theirs);if(!confirm('Confirm ALL occurrences of '+c.ours+' and '+c.theirs+' refer to the same location? Only this exact location-code pair will be remembered; other discrepancies will still be reviewed.'))return;
            if(!state.locationRules.some(r=>r.id===id))state.locationRules.push({id,ours:c.ours,theirs:c.theirs,approvedBy:txt(actor),approvedAt:new Date().toISOString()});
            applyLocationRules(all,state.decisions,state.locationRules);markDirty();renderRules();renderCategories();renderCases();
          };
        }
        note.oninput=save;
        if(saveShared){const b=el(card,'button','Save decision');b.type='button';b.disabled=state.busy;b.onclick=()=>persistShared();const advance=el(card,'button','Save & next');advance.type='button';advance.disabled=state.busy||state.showAll||state.caseIndex>=shown.length-1;advance.onclick=()=>persistShared(true);}
        else {const b=el(card,'button','Download review checkpoint');b.type='button';b.disabled=state.busy;b.onclick=()=>checkpoint.click();}

      }
    }
    nextCategory.onclick=()=>{const index=wirelessReviewCategories.findIndex(g=>g.id===state.filter);if(index<wirelessReviewCategories.length-1){state.filter=wirelessReviewCategories[index+1].id;state.subcategory='All';state.caseIndex=0;renderCategories();renderCases();}};
    prev.onclick=()=>{state.caseIndex--;renderCases()};next.onclick=()=>{state.caseIndex++;renderCases()};toggle.onclick=()=>{state.showAll=!state.showAll;renderCases()};filter.onchange=()=>{state.subcategory=filter.value;state.caseIndex=0;renderCategories();renderCases()};disposition.onchange=()=>{state.caseIndex=0;renderCases()};query.oninput=()=>{state.query=query.value;state.caseIndex=0;renderCases()};renderCategories();renderCases();
  }
  state.refresh=refresh;refresh();if(reportStore&&!state.archiveAttempted&&!state.result)void openArchive();
}

// Source reconciliation is one asset at a time, independently saved from the carrier review.
export function makeInventoryReviewState(){return {decisions:new Map(),history:[],index:0,etag:null,loaded:false,busy:false,error:'',dirty:false,savedAt:''};}
export function inventoryCheckpoint(state,cases,actor='',now=new Date().toISOString()){
  return {schema:'triton-inventory-quality-v1',savedAt:now,savedBy:actor,index:state.index,decisions:[...state.decisions].filter(([id])=>cases.some(c=>c.id===id)),history:[...(state.history||[]),...[...state.decisions].filter(([id])=>!cases.some(c=>c.id===id))]};
}
export function restoreInventoryCheckpoint(state,data,cases){
  if(data?.schema!=='triton-inventory-quality-v1'||!Array.isArray(data.decisions)||data.decisions.length>10000)throw Error('Not an inventory quality review checkpoint.');
  const decisions=new Map(),current=new Set(cases.map(c=>c.id)),history=new Map();
  if(data.history!=null&&(!Array.isArray(data.history)||data.history.length>10000))throw Error('Invalid inventory history.');
  for(const e of data.history||[]){if(!Array.isArray(e)||e.length!==2||typeof e[0]!=='string'||!reviewStates.includes(e[1]?.status)||typeof e[1]?.note!=='string')throw Error('Invalid historical decision.');history.set(e[0],e[1]);}
  for(const e of data.decisions){if(!Array.isArray(e)||e.length!==2||typeof e[0]!=='string'||!reviewStates.includes(e[1]?.status)||typeof e[1]?.note!=='string')throw Error('Invalid review decision.');if(current.has(e[0]))decisions.set(e[0],e[1]);else history.set(e[0],e[1]);}
  Object.assign(state,{decisions,history:[...history],index:Math.max(0,Math.min(Number.isInteger(data.index)?data.index:0,cases.length-1)),savedAt:txt(data.savedAt),dirty:false,loaded:true,error:''});
}
// Derive evidence and a research checklist from the exact rows used by the
// reconciliation. This presentation-only helper never changes the case ID.
export function inventoryResearch(c){
  const guidance={
    'Assigned to':'Check Employee Setup or the current assignment record. Confirm with the employee or branch if needed; a name variation may be harmless.',
    'Location':'Check the branch directory and current device assignment. Confirm both codes refer to the same branch or identify where the device actually is.',
    'Asset tag':'Search both tags in Equipment and check the physical Triton asset label before correcting a record.',
    'Serial / service tag':'Compare the physical serial/service tag or Intune device record with both spreadsheet rows. Check replacement history.',
    'IMEI':'Compare the IMEI on the actual device or in Intune with AT&T’s current equipment record. Check SIM/eSIM or device replacement history.',
    'EID':'Compare the device’s EID in Settings or device management with AT&T’s eSIM record.',
    'Model':'Verify the exact model in the device settings or management record using its serial or IMEI. Model labels may describe the same hardware.',
    'Record identity':'Search the shared tag, serial or IMEI in Equipment and both source sheets. Determine whether this is one device recorded twice or two devices sharing an incorrect identifier.'
  };
  const items=(c.fields||[]).map(f=>{
    const sources=(f.sources||[]).map(v=>v.source+' shows “'+v.value+'”').join('; ');
    return {reason:f.label+': '+(sources||'No source values available')+'.',research:guidance[f.label]||'Check these exact source rows and verify the current record.'};
  });
  const collision=(c.conflicts||[]).some(x=>/identifier|ambiguous/i.test(x));
  return {intro:collision?'A shared or ambiguous device identifier links conflicting records. This is not proof that either record is wrong.':'The source spreadsheets contain different recorded values for this asset. This may be a real discrepancy or just a labeling difference.',items,identifiers:c.researchIdentifiers||''};
}
export function mountInventoryQuality(parent,{state,cases,store,actor='',onContinue,onCompare,onChange=()=>{}}){
  const el=(p,t,v='',cls='')=>{const e=document.createElement(t);e.textContent=v;if(cls)e.className=cls;p.append(e);return e;};
  const root=el(parent,'section','','wireless-review');el(root,'style',css);
  const heading=el(root,'h3','Inventory source review');
  const status=el(root,'p','','wr-note');status.setAttribute('role','status');
  const body=el(root,'div','','wr-case-body');
  const tools=el(root,'details','','wr-tools');el(tools,'summary','Review files & backups');
  const controls=el(tools,'div','','wr-actions'),open=el(controls,'button','Open saved inventory review'),backup=el(controls,'button','Download review backup'),resumeLabel=el(controls,'label','Resume backup'),resume=el(resumeLabel,'input');resume.type='file';resume.accept='.json';
  const download=()=>{const blob=new Blob([JSON.stringify(inventoryCheckpoint(state,cases,actor),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Triton-inventory-quality-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  backup.onclick=download;
  async function load(){if(state.busy||state.dirty&&!confirm('Replace unsaved decisions? Download a backup first.'))return;state.busy=true;render();try{const result=await store.read();if(result){restoreInventoryCheckpoint(state,result.data,cases);state.etag=result.etag;}else{state.etag=null;state.loaded=true;state.error='';}}catch(e){state.error=e.message||'Could not load saved review.';state.loaded=true;}finally{state.busy=false;render();}}
  open.onclick=load;resume.onchange=async()=>{const file=resume.files?.[0];if(!file)return;try{if(state.dirty&&!confirm('Replace unsaved decisions?'))return;if(file.size>10*1024*1024)throw Error('Backup too large.');restoreInventoryCheckpoint(state,JSON.parse(await file.text()),cases);state.etag=null;}catch(e){state.error=e.message;}finally{resume.value='';render();}};
  async function save(next=false){if(state.busy)return;if(!store?.write){download();if(next)state.index=Math.min(state.index+1,cases.length-1);render();return;}const old=state.index;if(next)state.index=Math.min(state.index+1,cases.length-1);state.busy=true;render();try{const data=inventoryCheckpoint(state,cases,actor);state.etag=await store.write(data,state.etag);state.savedAt=data.savedAt;state.dirty=false;state.error='';}catch(e){state.index=old;state.error=e.message||'Could not save. Download a backup.';}finally{state.busy=false;render();}}
  function render(){onChange();body.replaceChildren();open.disabled=state.busy||!store;backup.disabled=state.busy;resume.disabled=state.busy;
    status.textContent=state.error|| (state.busy?'Working…':state.dirty?'Unsaved decisions — save or download a backup.':state.savedAt?'Saved '+new Date(state.savedAt).toLocaleString():'No saved decisions yet.');
    const count=cases.filter(c=>state.decisions.has(c.id)).length;el(body,'p',count+' of '+cases.length+' assets reviewed','wr-count');
    if(!cases.length){el(body,'p','No inventory source differences found.');const go=el(body,'button','Continue to stewardship review');go.onclick=onContinue;return;}
    state.index=Math.max(0,Math.min(state.index,cases.length-1));const c=cases[state.index],card=el(body,'article','','wr-case');
    const head=el(card,'div','','wr-case-head'),identity=el(head,'div');el(identity,'h3',c.title);el(identity,'p',c.subtitle);el(head,'span','Asset '+(state.index+1)+' of '+cases.length,'wr-count');
    for(const f of c.fields){const row=el(card,'div','','wr-field');el(row,'h4',f.label+' comparison');const side=el(row,'div','','wr-source-grid'+(f.sources.length===2&&[f.current,...f.sources.map(s=>s.value)].every(v=>String(v).length<=18)?' wr-short':''));const ours=el(side,'div','','wr-value wr-current');el(ours,'small','Current portal');el(ours,'strong',f.current);
      for(const value of f.sources){const box=el(side,'div','','wr-value'+(key(value.value)!==key(f.current)?' wr-different':''));const [source,...rowRef]=value.source.split(' · ');el(box,'small',source);el(box,'strong',value.value);if(rowRef.length)el(box,'small',rowRef.join(' · '));}}
    const research=inventoryResearch(c);
    if(research.identifiers){const ids=el(card,'div','','wr-identifiers');ids.setAttribute('aria-label','Device identifiers');for(const item of research.identifiers.split(' · ')){const field=el(ids,'div'),match=item.match(/^(Asset|Serial|IMEI|Phone) (.+)$/);if(match){el(field,'small',match[1]);el(field,'b',match[2]);}else el(field,'b',item);}}
    if(onCompare&&c.fields.some(f=>f.label==='Asset tag')){const b=el(card,'button','Compare asset tags in Equipment');b.type='button';b.onclick=()=>onCompare(c);}
    const details=el(card,'details','','wr-research');el(details,'summary','Research guidance');el(details,'p',research.intro);
    const steps=el(details,'ul');for(const item of research.items)el(steps,'li',item.research);
    el(details,'p','Confirm the correct value before choosing a decision.');
    el(card,'h4','What needs to happen?');const opts=el(card,'div','','wr-options'),buttons=[];const d=state.decisions.get(c.id);let choice=d?.status||'';const noteLabel=el(card,'label','Notes (optional)'),note=el(noteLabel,'textarea');note.rows=2;note.value=d?.note||'';note.disabled=state.busy;note.placeholder='What did we confirm or what should we correct?';
    const nav=el(card,'div','','wr-actions wr-footer'),navigation=el(nav,'div'),saveActions=el(nav,'div'),prev=el(navigation,'button','Previous'),skip=el(navigation,'button','Next without saving'),saveButton=el(saveActions,'button',store?.write?'Save decision':'Download backup'),next=el(saveActions,'button',store?.write?'Save & next':'Download & next','wr-primary'),go=el(body,'button','Continue to stewardship review');
    const record=()=>{if(!choice)return;state.decisions.set(c.id,{status:choice,note:note.value,reviewedBy:actor,updatedAt:new Date().toISOString()});state.dirty=true;onChange();status.textContent='Unsaved decision — save or download a backup.';for(const b of buttons)b.setAttribute('aria-pressed',String(b.textContent===choice));saveButton.disabled=next.disabled=state.busy;};
    for(const name of reviewStates){const b=el(opts,'button',name,'wr-decision');b.type='button';b.disabled=state.busy;b.setAttribute('aria-pressed',String(choice===name));b.onclick=()=>{choice=name;record();};buttons.push(b);}
    note.oninput=record;prev.disabled=state.busy||state.index===0;skip.disabled=state.busy||state.index===cases.length-1;saveButton.disabled=next.disabled=state.busy||!choice;go.disabled=state.busy;
    prev.onclick=()=>{state.index--;render();};skip.onclick=()=>{state.index++;render();};saveButton.onclick=()=>save();next.onclick=()=>save(true);go.onclick=()=>{if(!state.dirty||confirm('There are unsaved inventory review decisions. Continue anyway?'))onContinue();};
  }
  state.refresh=render;render();if(!state.loaded&&store)void load();
}

