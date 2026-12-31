import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultGrants, normalizeGrants, grantedRoutes,availableGrants,sharedFiles,safeOperationFile,firstShipmentView} from '../admin/permissions.mjs';
test('migration preserves existing named employee access and does not grant new sensitive sections',()=>{
  assert.ok(defaultGrants('bbarnard@tritonstone.com').includes('asset:delta'));
  assert.ok(!defaultGrants('mthomas@tritonstone.com').includes('asset:delta'));
  for(const n of ['bbarnard@tritonstone.com','mthomas@tritonstone.com','new@tritonstone.com']){
    const g=defaultGrants(n);for(const key of ['asset:financials','asset:automation','shipment:ocean','contracts','employee-records'])assert.ok(!g.includes(key));
  }
  assert.deepEqual(grantedRoutes(defaultGrants('mthomas@tritonstone.com')),['Asset Management','Device Inventory','Inventory','Employee Onboarding & Offboarding']);
  assert.deepEqual(grantedRoutes(normalizeGrants(['inventory'])),['Inventory']);
  assert.deepEqual(grantedRoutes(normalizeGrants(['asset:delta'])),['Asset Management','Device Inventory']);
});
test('unknown and protected administrative capabilities are rejected',()=>{
  for(const val of [[],['asset:automation:write'],['admin'],['inventory','inventory'],['owner-files'],['hr:Executive Vision']])assert.throws(()=>normalizeGrants(val));
  assert.deepEqual(normalizeGrants([...availableGrants].reverse()),availableGrants);
});
test('shipment and HR deep links follow explicitly assigned subviews',()=>{
  assert.deepEqual(grantedRoutes(normalizeGrants(['shipment:speedship','hr:Hiring'])),['Shipment Tracker','HR: Hiring']);
  assert.equal(firstShipmentView(['shipment:speedship'],'ocean'),'speedship');
  assert.equal(firstShipmentView(['shipment:eta'],'ocean'),'eta');
  assert.equal(firstShipmentView([],'ocean'),null);
  assert.deepEqual(grantedRoutes(normalizeGrants(['shipment:eta'])),['Shipment Tracker','Shipping ETA']);
});
test('owner data bridges accept only cataloged company record files',()=>{
  assert.equal(safeOperationFile('Shipment Tracker','speedship-shipments.json'),'shipment:speedship');
  assert.equal(safeOperationFile('Employee Onboarding & Offboarding','operations-employee-lifecycle.json'),'employee-records');
  for(const f of ['operations-tasks.json','../../private.json','automation-status.json'])assert.equal(safeOperationFile('Shipment Tracker',f),null);
  assert.deepEqual(Object.keys(sharedFiles).sort(),['asset:locations','employee-records','shipment:ocean','shipment:speedship']);
});
import {makeBranchMap,verifySourceShares,removeManagedShares} from '../admin/user-access.mjs';
test('named source grants are read-only, avoid email, and revoke only portal-created permissions',async()=>{
 const realFetch=globalThis.fetch,oid='11111111-1111-4111-8111-111111111111',drive='b!Ui8AVCnB9UeuKopw8Gsptd3QzsL-1JNBpyeT4L6baUffUGza1QWNRbX7sqOg_047';
 const user={id:oid,name:'Sample Person'},created={},calls=[],perms=[];const key='shipment:speedship',name=sharedFiles[key],itemId='example-item';
 const json=v=>new Response(JSON.stringify(v),{status:200,headers:{'Content-Type':'application/json'}});
 globalThis.fetch=async(url,opts={})=>{
   const p=decodeURIComponent(new URL(url).pathname),method=opts.method||'GET';calls.push({p,method});
   if(p.endsWith('/'+name))return json({id:itemId,name,file:{},parentReference:{driveId:drive}});
   if(p.endsWith('/permissions')&&method==='GET')return json({value:perms});
   if(p.endsWith('/invite')&&method==='POST'){const b=JSON.parse(opts.body);assert.deepEqual(b.recipients,[{objectId:oid}]);assert.deepEqual(b.roles,['read']);assert.equal(b.requireSignIn,true);assert.equal(b.sendInvitation,false);perms.push({id:'p1',roles:['read'],grantedToV2:{user:{id:oid}}});return json({value:perms});}
   if(p.endsWith('/permissions/p1')&&method==='DELETE'){perms.length=0;return new Response(null,{status:204});}
   throw Error('Unexpected destination '+p);
 };
 try{
   const result=await verifySourceShares('test-token',new AbortController().signal,user,[key],{},created);
   assert.deepEqual(result[key],{itemId,permissionId:'p1',managed:true});assert.deepEqual(created,result);
   const remaining=await removeManagedShares('test-token',new AbortController().signal,user,result,[]);
   assert.deepEqual(remaining,{});assert.equal(perms.length,0);
   const existing={id:'preexisting',roles:['read'],grantedToV2:{user:{id:oid}}};perms.push(existing);
   const found=await verifySourceShares('test-token',new AbortController().signal,user,[key],{},{});assert.equal(found[key].managed,false);
   await removeManagedShares('test-token',new AbortController().signal,user,found,[]);assert.deepEqual(perms,[existing]);
   assert.equal(calls.filter(x=>x.method==='POST').length,1);
 }finally{globalThis.fetch=realFetch;}
});
test('Locations map only exposes allowlisted attributes and never the full branch directory',()=>{
 assert.equal(safeOperationFile('Branch Directory','operations-branch-map.json'),'asset:locations');
 assert.equal(safeOperationFile('Branch Directory','operations-branches.json'),null);
 const output=makeBranchMap([{id:'private-id',values:{Branch:'Example',Code:'EX',City:'Example City',Latitude:'1',Longitude:'2',Manager:'Private person',Email:'private@example.test',Notes:'Private note','Photo URL':'javascript:bad'}}]);
 assert.equal(output.records[0].values.Branch,'Example');assert.equal(output.records[0].values.Latitude,'1');assert.equal(output.records[0].values['Photo URL'],'');assert.equal(output.records[0].id,'branch-1');for(const k of ['Manager','Email','Notes'])assert.ok(!Object.hasOwn(output.records[0].values,k));assert.throws(()=>makeBranchMap([]));
});
