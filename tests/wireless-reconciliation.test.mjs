import test from 'node:test';
import assert from 'node:assert/strict';
import {phone,readStewardship,readBilling,compareWireless,reviewCsv,clarificationDraft,modelKey} from '../devices/wireless-reconciliation.mjs';
const steward=[['Data',[
  ['_month','_subs_actv','_rev_voice','_rev_data','_rev_other','_mou','_kb_total','_msg_total'],
  ['2026-10-01',2,10,20,0,5,20,3],['2026-11-01',3,null,null,null,null,null,null]
]]];
const fields=['Cell Number','User Def1','User Def2','3mo Avg Data GBs','3mo Avg Voice Mins','3mo Avg SMS Counts','Device Ordered Make','Last Bill Cycle Date','Device In Use Model','Device In Use SN','Device In Use IMEI 1','Device In Use IMEI 2','Last Bill Service Price','Last Bill Total','Last Bill Other Charges','Inslm Blnce Amt'];
const rows=[
  [2025550101,'Person A','X',0,0,0,'Apple','2026-11-16','iPhone 17 Pro (A3256)','TESTSERIAL','123456789012345',null,25,31,0,90],
  [2025550102,'Person B','Y',0.2,4,2,'Apple','2026-11-16','iPhone 16 Pro (A3083)','TESTSERIAL2','123456789012346',null,25,70,40,0]
];
const billing=[['Sheet1',[fields,...rows]]];
const asset=(number,model,extra={})=>({key:number,phone:number,person:'Person A',location:'X',model,serial:'TESTSERIAL',imei:'123456789012345',sources:[{sheet:'AT&T List'}],...extra});
test('normalizes line numbers and safe equivalent model labels',()=>{assert.equal(phone('+1 (202) 555-0101'),'2025550101');assert.equal(phone('12'),'');assert.equal(modelKey('iPhone 18 Pro'),modelKey('iPhone 18 Pro (A3472)'));assert.notEqual(modelKey('iPhone 13 Pro (A2483)'),modelKey('iPhone 17 Pro (A3256)'));});
test('refuses to interpret missing November as zero',()=>{const s=readStewardship(steward);assert.equal(s.latest.active,3);assert.equal(s.latest.spend,null);assert.equal(s.latest.complete,false);assert.equal(s.lastComplete.spend,30);});
test('recognizes aligned and verified shifted billing layout, rejects ambiguity',()=>{assert.equal(readBilling(billing).shifted,false);const shifted=rows.map(r=>[...r.slice(0,6),'SmartPhone',...r.slice(6)]);const b=readBilling([['Sheet1',[fields,...shifted]]]);assert.equal(b.shifted,true);assert.equal(b.lines[0].model,'iPhone 17 Pro (A3256)');assert.equal(b.lines[1].other,40);assert.throws(()=>readBilling([['Sheet1',[fields,[...rows[0].slice(0,7),'unknown-date',...rows[0].slice(8)]]]]),/ambiguous/);});
test('stewardship alone does not imply missing individual lines',()=>{const r=compareWireless({assets:[asset('2025550101','iPhone 13 Pro')],stewardship:readStewardship(steward)});assert.equal(r.summary.matched,null);assert.equal(r.summary.carrierOnly,null);assert.ok(r.cases.some(c=>c.type==='Report completeness'));});
test('exact joins, duplicate guards, missing and zero-use exceptions',()=>{const assets=[asset('2025550101','iPhone 13 Pro (A2483)'),asset('2025550103','iPhone 16 Pro'),asset('','iPhone 16 Pro'),asset('', 'Wi-Fi laptop',{sources:[{sheet:'MDL'}]})];const r=compareWireless({assets,stewardship:readStewardship(steward),billing:readBilling(billing)});assert.deepEqual([r.summary.assets,r.summary.matched,r.summary.carrierOnly,r.summary.portalOnly,r.summary.noNumber,r.summary.lowUsage,r.summary.lowService],[3,1,1,1,1,1,25]);assert.ok(r.cases.some(c=>c.type==='Model difference'&&c.why.includes('Serial agrees')));assert.ok(r.cases.some(c=>c.type==='Additional charges'));assert.ok(r.cases.some(c=>c.type==='No reported usage'));const d=compareWireless({assets:[assets[0],assets[0]],billing:readBilling(billing)});assert.ok(d.cases.some(c=>c.type==='Duplicate number'));assert.ok(!d.cases.some(c=>c.type==='Model difference'));});
test('exports only selected questions in neutral carrier draft; neutralizes spreadsheet formulas',()=>{const r=compareWireless({assets:[],billing:readBilling(billing),stewardship:readStewardship(steward)});const c=r.cases.find(x=>x.type==='Carrier only');const d=new Map([[c.id,{status:'Carrier clarification needed',note:'=HYPERLINK("https://example.invalid")'}]]);const draft=clarificationDraft(r,d,{period:'2026-11'});assert.ok(draft.includes('questions, not conclusions'));assert.ok(draft.includes('line ending 0101'));assert.ok(!draft.includes('line ending 0102'));assert.ok(!draft.includes('HYPERLINK'));assert.ok(reviewCsv(r,d).includes("'=HYPERLINK"));});
import {makeWirelessState,compareLoadedReports,reviewWindow} from '../devices/wireless-reconciliation.mjs';
test('automatically compares after stewardship; enhances when billing is loaded in either order',()=>{
  const s=makeWirelessState(), assets=[asset('2025550101','iPhone 13 Pro (A2483)')];
  assert.equal(compareLoadedReports(s,assets),false);
  s.stewardship=readStewardship(steward);assert.equal(compareLoadedReports(s,assets,'2026-12-31'),true);assert.equal(s.result.summary.matched,null);
  s.billing=readBilling(billing);assert.equal(compareLoadedReports(s,assets),true);assert.equal(s.result.summary.matched,1);
  const other=makeWirelessState();other.billing=readBilling(billing);assert.equal(compareLoadedReports(other,assets),false);other.stewardship=readStewardship(steward);assert.equal(compareLoadedReports(other,assets),true);assert.equal(other.result.summary.carrierNumbers,2);
});
test('one finding at a time, bounds and show-all fallback',()=>{
  const items=['a','b','c'];assert.deepEqual(reviewWindow(items,0),{current:0,visible:['a']});assert.deepEqual(reviewWindow(items,1),{current:1,visible:['b']});assert.deepEqual(reviewWindow(items,10),{current:2,visible:['c']});assert.deepEqual(reviewWindow([],0),{current:0,visible:[]});assert.deepEqual(reviewWindow(items,1,true),{current:1,visible:items});
});
import {findingCategory,findingDetail,summarizeFindingCategories} from '../devices/wireless-reconciliation.mjs';
test('five exclusive categories, dynamic subcategory counts and review progress',()=>{
  const types=[['Model difference',4,'Priority'],['Additional charges',2,'Priority'],['No reported usage',1,'Priority'],['Identifier incomplete',35],['Location label',26],['Assignment label',10],['Modem vs device label',4],['Retained or lost device',10],['Very low reported usage',7],['No number',5],['Triton only',2],['Report completeness',1],['Report scope',1],['Report layout',1],['Subscriber count',1]];
  const items=types.flatMap(([type,count,priority])=>Array.from({length:count},(_,i)=>({id:type+i,type,priority:priority||'Review'})));
  const g=summarizeFindingCategories(items,new Map([[items[0].id,{status:'Internal verification needed'}]]));
  assert.deepEqual(g.map(x=>x.count),[7,75,17,7,4]);assert.equal(g.reduce((n,x)=>n+x.count,0),110);assert.deepEqual(g[1].subcategories.map(x=>x.count),[35,26,10,4]);assert.equal(g[0].reviewed,1);assert.equal(findingCategory({type:'Carrier only',priority:'Priority'}),'priority');assert.equal(findingCategory({type:'Unexpected',priority:'Review'}),'reports');
  assert.match(findingDetail({type:'Model difference',why:'Serial agrees; model labels differ.'}),/serial agrees/);
  assert.match(findingDetail({type:'Model difference',why:'Model labels differ'}),/identity needs verification/);
});
import {makeReviewCheckpoint,restoreReviewCheckpoint} from '../devices/wireless-reconciliation.mjs';
test('checkpoint restores review and evidence, excludes raw report rows, rejects invalid findings',()=>{
  const s=makeWirelessState();s.stewardship=readStewardship(steward);s.billing=readBilling(billing);
  compareLoadedReports(s,[asset('2025550101','iPhone 13 Pro (A2483)')],'2026-12-31T12:00:00Z');
  const finding=s.result.cases[0];s.decisions.set(finding.id,{status:'No action needed',note:'Verified from source',reviewedBy:'Reviewer'});
  s.filter='accuracy';s.subcategory='Identifier incomplete';s.caseIndex=2;
  const checkpoint=JSON.parse(JSON.stringify(makeReviewCheckpoint(s,'Reviewer','2026-12-31T13:00:00Z')));
  assert.equal(checkpoint.billing.lines,undefined);assert.equal(checkpoint.stewardship.periods,undefined);
  const restored=restoreReviewCheckpoint(makeWirelessState(),checkpoint);
  assert.deepEqual(restored.result,JSON.parse(JSON.stringify(s.result)));assert.deepEqual(restored.decisions.get(finding.id),s.decisions.get(finding.id));
  assert.equal(restored.filter,'accuracy');assert.equal(restored.caseIndex,2);assert.equal(restored.restored,true);assert.equal(restored.dirty,false);
  assert.equal(summarizeFindingCategories(restored.result.cases,restored.decisions).reduce((n,x)=>n+x.closed,0),1);
  checkpoint.decisions.push(['unrecognized',{status:'Resolved',note:'x'}]);assert.throws(()=>restoreReviewCheckpoint(makeWirelessState(),checkpoint),/invalid decisions/);
});
import {reviewStates,reviewStatus,reviewQuestion,applyLocationRules} from '../devices/wireless-reconciliation.mjs';
test('four decisions, legacy status migration, and remembered exact location pairs',()=>{
 assert.deepEqual(reviewStates,['No action needed','Update our records','Ask AT&T','Review later']);
 assert.equal(reviewStatus('Explained difference'),'No action needed');assert.equal(reviewStatus('Confirmed discrepancy'),'Review later');
 const cases=[{id:'a',type:'Location label',priority:'Review',ours:'IN',theirs:'INDY'},{id:'b',type:'Location label',priority:'Review',ours:'IN',theirs:'INDY'},{id:'c',type:'Location label',priority:'Review',ours:'IN',theirs:'CLT'},{id:'d',type:'Model difference',priority:'Priority',ours:'IN',theirs:'INDY'}];
 const decisions=new Map([['b',{status:'Ask AT&T',note:'Check transfer'}]]);
 const rules=[{id:JSON.stringify(['in','indy']),ours:'IN',theirs:'INDY',approvedBy:'Reviewer',approvedAt:'2026-12-31'}];
 applyLocationRules(cases,decisions,rules);
 assert.equal(decisions.get('a').status,'No action needed');assert.equal(decisions.get('a').ruleId,rules[0].id);
 assert.equal(decisions.get('b').status,'Ask AT&T');assert.equal(decisions.has('c'),false);assert.equal(decisions.has('d'),false);
 assert.equal(reviewQuestion(cases[0]),'Are these the same location?');
});
import {makeInventoryReviewState,inventoryCheckpoint,restoreInventoryCheckpoint} from '../devices/wireless-reconciliation.mjs';
test('inventory review resumes separately and does not carry decisions onto changed records',()=>{
 const cases=[{id:'asset-a|old-values'},{id:'asset-b|values'}],s=makeInventoryReviewState();
 s.index=1;s.decisions.set(cases[0].id,{status:'No action needed',note:'Checked'});
 s.decisions.set(cases[1].id,{status:'Ask AT&T',note:'Clarify'});
 const saved=inventoryCheckpoint(s,cases,'reviewer');
 const restored=makeInventoryReviewState();restoreInventoryCheckpoint(restored,JSON.parse(JSON.stringify(saved)),[{id:'asset-a|new-values'},cases[1]]);
 assert.equal(restored.index,1);assert.equal(restored.decisions.has(cases[0].id),false);
 assert.equal(restored.decisions.get(cases[1].id).status,'Ask AT&T');
});
import {validateReportManifest,resumeMatchingWirelessDecisions} from '../devices/wireless-reconciliation.mjs';
test('archived reports index permits safe workbook names and rejects path traversal',()=>{
 const d={schema:'triton-wireless-report-pair-v1',stewardship:{name:'Stewardship 12.21.26.xlsx'},billing:{name:'Billing 12.21.26.xlsx'}};
 assert.equal(validateReportManifest(d),d);assert.throws(()=>validateReportManifest({...d,billing:{name:'../other.xlsx'}}),/filename/);
});
test('resuming archived reports retains decisions only for identical report pair and evidence',()=>{
 const c={id:'x',type:'Location label',ours:'IN',theirs:'INDY'};
 const previous={reportRefs:{stewardship:'one.xlsx',billing:'two.xlsx'},result:{cases:[c]},decisions:new Map([['x',{status:'No action needed',note:'verified'}]]),filter:'accuracy'};
 const fresh={...makeWirelessState(),reportRefs:previous.reportRefs,result:{cases:[c]}};
 resumeMatchingWirelessDecisions(fresh,previous);assert.equal(fresh.decisions.get('x').status,'No action needed');
 const changed={...makeWirelessState(),reportRefs:previous.reportRefs,result:{cases:[{...c,theirs:'CLT'}]}};
 resumeMatchingWirelessDecisions(changed,previous);assert.equal(changed.decisions.has('x'),false);
 const different={...makeWirelessState(),reportRefs:{stewardship:'new.xlsx',billing:'two.xlsx'},result:{cases:[c]}};
 resumeMatchingWirelessDecisions(different,previous);assert.equal(different.decisions.has('x'),false);
});

import {compatibleModemLabel} from '../devices/wireless-reconciliation.mjs';
test('recognized modem/device pairs only remove model-label deltas; identity and other findings remain independent',()=>{
 const n='2025550101';
 const pair=(model,carrier,extra={},bExtra={})=>compareWireless({assets:[asset(n,model,extra)],billing:{lines:[{...readBilling(billing).lines[0],model:carrier,...bExtra}],dates:['2026-11-16'],warnings:[],shifted:false}});
 assert.equal(modelKey('A3472'),modelKey('iPhone 18 Pro'));
 assert.notEqual(modelKey('iPhone 17 Pro (A3472)'),modelKey('iPhone 18 Pro'));
 assert.notEqual(modelKey('iPad Air (4th generation) (A2153)'),modelKey('iPad Air (3rd generation)'));
 assert.equal(modelKey('A2153'),modelKey('iPad Air (3rd generation)'));
 assert.equal(modelKey('iPad Air (A2153)'),modelKey('iPad Air (3rd generation)'));
 assert.equal(modelKey('iPad (A2428)'),modelKey('iPad (10.2-inch, 8th generation)'));
 assert.equal(modelKey('A2428'),modelKey('iPad (8th generation)'));
 assert.equal(compatibleModemLabel('Dell Pro 14 2-in-1','EXM-G1A'),true);
 assert.equal(compatibleModemLabel('Cradlepoint W1850-5GB','EM9190'),true);
 assert.equal(compatibleModemLabel('Dell Pro 14 2-in-1','EM9190'),false);
 assert.notEqual(modelKey('EXM-G1A'),modelKey('Pro 14 2 in 1'));
 for(const [device,modem] of [['Pro 14 2 in 1','EXM-G1A'],['W1850-5GB','EM9190']]){
  const r=pair(device,modem,{imei:'',serial:''},{serial:''});
  assert.equal(r.summary.recognizedModemLabels,1);
  assert.ok(!r.cases.some(c=>c.id==='model-'+n));
  assert.ok(r.cases.some(c=>c.type==='Identifier incomplete'));
  assert.ok(r.cases.some(c=>c.type==='No reported usage'));
  const conflict=pair(device,modem,{imei:'111111111111111'});
  assert.equal(conflict.summary.recognizedModemLabels,0);
  assert.ok(conflict.cases.some(c=>c.type==='IMEI difference'));
  assert.ok(conflict.cases.some(c=>c.type==='Modem vs device label'));
  const serialConflict=pair(device,modem,{serial:'DIFFERENT'});
  assert.ok(serialConflict.cases.some(c=>c.type==='Serial difference'));
  assert.equal(serialConflict.summary.recognizedModemLabels,0);
 }
 assert.ok(pair('Unrelated laptop','EXM-G1A').cases.some(c=>c.type==='Modem vs device label'));
 assert.ok(pair('iPhone 13 Pro','iPhone 17 Pro').cases.some(c=>c.type==='Model difference'));
 const apple=pair('iPhone 18 Pro','A3472');
 assert.ok(!apple.cases.some(c=>c.type==='Model difference'));
 assert.deepEqual(apple.summary.modelCounts,[{model:'iPhone 18 Pro',portal:1,carrier:1,delta:0}]);
});

test('unique exact IMEI resolves ONLY omitted carrier serial on compatible equipment, centrally reviewable',()=>{
 const bill=()=>{const b=readBilling(billing);b.lines[0].serial='';return b;};
 const base=asset('2025550101','iPhone 17 Pro (A3256)');
 const check=(assets,modify=()=>{})=>{const b=bill();modify(b);return compareWireless({assets,billing:b,stewardship:readStewardship(steward)});};
 const good=check([base]);assert.equal(good.summary.recognizedImeiMatches,1);
 assert.ok(good.cases.find(c=>c.type==='Identifier incomplete').autoResolution);
 const state=makeWirelessState();state.stewardship=readStewardship(steward);state.billing=bill();compareLoadedReports(state,[base]);
 assert.equal(state.decisions.get('serial-missing-2025550101').status,'No action needed');
 assert.equal(state.decisions.get('serial-missing-2025550101').ruleId,'unique-imei-v1');
 for(const a of [{...base,serial:''},{...base,imei:''},{...base,imei:'123456789012999'},{...base,model:'iPhone 15 Pro (A2848)'},{...base,model:''}])assert.equal(check([a]).summary.recognizedImeiMatches,0);
 assert.equal(check([base,asset('2025550103','iPhone 17 Pro',{imei:'123456789012999'})]).summary.recognizedImeiMatches,0);
 assert.equal(check([base,asset('2025550103','iPhone 17 Pro',{serial:'DIFFERENT'})]).summary.recognizedImeiMatches,0);
 assert.equal(check([base],b=>b.lines[1].imeis.push(base.imei)).summary.recognizedImeiMatches,0);
 assert.equal(check([base],b=>b.lines[0].serial='CONFLICT').summary.recognizedImeiMatches,0);
 assert.equal(check([base],b=>b.lines[0].imeis=['123456789012999',base.imei]).summary.recognizedImeiMatches,1);
});