import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPeople,matchDirectory,buildBranches,quality,forecast,dueAlerts,csv,available} from '../operations/model.mjs';
import {qrMatrix,labelLink} from '../operations/qr.mjs';
const branches=[{id:'a',code:'A',branchName:'Fictional North',values:{Branch:'Fictional North',Code:'A'}},{id:'b',code:'B',branchName:'Fictional South',values:{Branch:'Fictional South',Code:'B'}}];
const assets=[{tag:'FAKE1',person:'Test Person',email:'test@example.invalid',location:'A',type:'Laptop',model:'Fictional laptop',status:'In service',serial:'S1',dueYear:'2027',price:'$1,200'},{tag:'FAKE2',person:'Test Person',email:'other@example.invalid',location:'B',type:'Phone',model:'Fictional phone',status:'In service',serial:'S2',dueYear:'2027'},{tag:'FAKE3',person:'Unassigned',location:'A',type:'Laptop',status:'In inventory',serial:'S3'},{tag:'FAKE4',person:'',location:'Unmatched',type:'Phone',status:'Retired / removed from circulation',dueYear:'2027',price:'1'}];
const training={hasRoster:true,people:[{name:'Person, Test',email:'test@example.invalid',location:'A',status:'Completed',method:'email'}]};
const transitions=[{id:'t',values:{Employee:'Test Person',Transition:'Offboarding',Status:'In progress','Due date':'2026-12-25'}}];
test('employee profiles separate equal names with conflicting emails, do not assume ambiguous transitions',()=>{
 const p=buildPeople(assets,training,transitions);
 assert.equal(p.length,3);assert.equal(p.find(x=>x.email==='test@example.invalid').assets[0].tag,'FAKE1');
 assert.equal(p.find(x=>x.email==='other@example.invalid').assets[0].tag,'FAKE2');
 assert.equal(p.find(x=>x.kind==='Transition record').transitions.length,1);assert.ok(!p.find(x=>x.email==='test@example.invalid').transitions.length);
});
test('branch locations map exact codes; no partial or inferred shipments',()=>{
 const ship=[{values:{Direction:'Incoming',Destination:'Fictional North'}},{values:{Direction:'Outgoing',Origin:'A regional office'}}];
 const result=buildBranches(branches,assets,buildPeople(assets,training,[]),ship);
 assert.equal(result.branches[0].assets.length,2);assert.equal(result.branches[0].shipments.length,1);assert.equal(result.unmapped.assets.length,1);assert.equal(result.unmapped.shipments.length,1);assert.equal(result.branches[0].assets.filter(available).length,1);
});
test('quality and forecast reflect recorded and missing values, not guesses',()=>{
 assert.ok(quality(assets,branches).find(x=>x.asset.tag==='FAKE4').issues.includes('Location not matched to directory'));
 assert.ok(!quality(assets,[],false).some(x=>x.asset.tag==='FAKE1'));
 const plan=forecast(assets,2026);assert.deepEqual(plan.years[1],{year:2027,count:2,priced:1,cost:1200});assert.equal(plan.unscheduled,1);
 const alerts=dueAlerts({assets,transitions,shipments:[],tasks:[]},'2026-12-23');assert.equal(alerts.length,1);assert.equal(alerts[0].kind,'Employee transition');
});
test('report text is formula-safe and QR contains no identity or HTTP query',()=>{
 assert.equal(csv([['=SUM(1,2)','plain']]),'"\'=SUM(1,2)","plain"');
 const url=labelLink('https://example.invalid/tritonstone/','FAKE-1');
 assert.equal(url,'https://example.invalid/tritonstone/#asset=FAKE-1');assert.equal(qrMatrix(url).length,37);assert.throws(()=>qrMatrix('x'.repeat(107)));
});

test('name-only asset record matches exact identity and branch alias with review flag',()=>{
 const data=[{...assets[0],email:'',location:'Fictional North'}];
 const p=buildPeople(data,training,[],branches);assert.equal(p.length,1);assert.equal(p[0].assets.length,1);assert.equal(p[0].review,true);
});

test('directory identity matches require unique exact work email and name; never infer employment',()=>{
 const people=buildPeople(assets,training,transitions);
 const matched=matchDirectory(people,[{id:'a',name:'Test Person',mail:'test@example.invalid',upn:'account@example.invalid'},{id:'b',name:'Different Name',mail:'other@example.invalid',upn:'b@example.invalid'}]);
 assert.equal(matched.find(p=>p.email==='test@example.invalid').directoryStatus,'Verified account match');
 assert.equal(matched.find(p=>p.email==='other@example.invalid').directoryStatus,'Conflicting directory identity — review');
 assert.equal(matched.length,people.length);
 assert.equal(matchDirectory(people,[{name:'Test Person',mail:'test@example.invalid',upn:'same@example.invalid'},{name:'Test Person',mail:'test@example.invalid',upn:'other@example.invalid'}]).find(p=>p.email==='test@example.invalid').directoryStatus,'Conflicting directory identity — review');
});
