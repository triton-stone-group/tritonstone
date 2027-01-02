import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readIntuneInventory,readIntuneSnapshot,parseIntuneSnapshot,indexIntuneDevices,indexPortalIdentifiers,intuneQuickLook,intuneDeviceHref,intuneReadError,intuneEvidenceHealth,intuneReviewGroups,INTUNE_MAX_AGE_MS} from '../devices/intune-inventory.mjs';
const date='2026-12-01T12:00:00Z';
const id='00000000-0000-4000-8000-000000000001';
const a={serial:'TEST-123',imei:'123456789012345'};
const b={serial:'TEST-456',imei:'123456789012346'};
const local=indexPortalIdentifiers([a,b]);
const device={id,serialNumber:'test-123',imei:a.imei,managementAgent:'mdm',deviceRegistrationState:'registered',enrolledDateTime:date,lastSyncDateTime:date,complianceState:'compliant'};
const other={...device,id:'00000000-0000-4000-8000-000000000002',serialNumber:b.serial,imei:b.imei};
const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
const snapshot=(...devices)=>({...indexIntuneDevices(devices),time:Date.now()});
test('read-only Intune request projects only expected metadata, paginates and gets one token',async()=>{
 let tokenCalls=0,calls=[];
 const controller=new AbortController();
 const result=await readIntuneInventory({getToken:async(interactive)=>{assert.equal(interactive,false);tokenCalls++;return 'fixture-token';},signal:controller.signal,fetcher:async(url,opts)=>{
   calls.push([url,opts]);assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,'Bearer fixture-token');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.signal,controller.signal);
   assert.equal(new URL(url).origin,'https://graph.microsoft.com');
   if(calls.length===1){
     const selection=new URL(url).searchParams.get('$select').split(',');
     assert.ok(selection.includes('id')&&selection.includes('serialNumber')&&selection.includes('managementAgent'));
     assert.ok(!selection.includes('activationLockBypassCode')&&!selection.includes('userPrincipalName')&&!selection.includes('phoneNumber'));
     return response({value:[{...device,activationLockBypassCode:'fixture-unused'}],'@odata.nextLink':'https://graph.microsoft.com/v1.0/deviceManagement/managedDevices?$skiptoken=fake'});
   }
   return response({value:[other]});
 }});
 assert.equal(tokenCalls,1);assert.equal(calls.length,2);assert.equal(result.count,2);assert.equal(result.serials.get(a.serial)[0].activationLockBypassCode,undefined);
 assert.equal(intuneQuickLook(a,result,local).value,'Enrolled');
});
test('reject incomplete, malicious, cyclic and failed pagination, not an empty inventory',async()=>{
 for(const next of ['https://example.invalid/api','https://graph.microsoft.com/v1.0/users','https://graph.microsoft.com.evil.invalid/v1.0/deviceManagement/managedDevices']){
  let count=0;await assert.rejects(readIntuneInventory({getToken:async()=> 'test',fetcher:async()=>{count++;return response({value:[device],'@odata.nextLink':next});}}));assert.equal(count,1);
 }
 let count=0;await assert.rejects(readIntuneInventory({getToken:async()=> 'test',fetcher:async()=>++count===1?response({value:[device],'@odata.nextLink':'https://graph.microsoft.com/v1.0/deviceManagement/managedDevices?$skiptoken=fake'}):response({},403)}));
 assert.equal(intuneQuickLook(a,null,local).tone,'attention');
 assert.equal(intuneQuickLook(a,snapshot(),local).value,'No Intune match');
});
test('only exact unambiguous serial or IMEI matches pass; conflict and duplicates never create a positive badge',()=>{
 const result=snapshot(device,other);
 assert.equal(intuneQuickLook(a,result,local).tone,'positive');
 const onlyImei={imei:a.imei};
 assert.equal(intuneQuickLook(onlyImei,result,indexPortalIdentifiers([onlyImei])).tone,'positive');
 const conflict={serial:a.serial,imei:b.imei};
 assert.equal(intuneQuickLook(conflict,result,indexPortalIdentifiers([conflict])).tone,'attention');
 assert.equal(intuneQuickLook(a,snapshot({...device,imei:b.imei}),local).value,'Intune ID mismatch');
 assert.equal(intuneQuickLook(a,snapshot(device,{...other,serialNumber:a.serial}),local).tone,'attention');
 assert.equal(intuneQuickLook(a,result,indexPortalIdentifiers([a,{...b,serial:a.serial}])).tone,'attention');
 assert.equal(intuneQuickLook({serial:'UNKNOWN'},result,indexPortalIdentifiers([])).value,'No usable device ID');
});
test('distinguish confirmed MDM enrollment, pending, non-management, revoked, unknown, and missing evidence',()=>{
 assert.equal(intuneQuickLook(a,snapshot(device),local).filter,'positive');
 assert.equal(intuneQuickLook(a,snapshot({...device,deviceRegistrationState:'notRegisteredPendingEnrollment'}),local).value,'Enrollment pending');
 assert.equal(intuneQuickLook(a,snapshot({...device,deviceRegistrationState:'revoked'}),local).filter,'negative');
 assert.equal(intuneQuickLook(a,snapshot({...device,managementAgent:'eas'}),local).filter,'negative');
 assert.equal(intuneQuickLook(a,snapshot({...device,enrolledDateTime:'0001-01-01T00:00:00Z'}),local).filter,'review');
 assert.equal(intuneQuickLook(a,snapshot({...device,managementAgent:'unknown'}),local).filter,'review');
 assert.match(intuneQuickLook(a,snapshot(),local).note,/accessible Intune inventory/);
});
test('exact link uses verified console route and only an actual GUID, not serial or model',()=>{
 assert.equal(intuneDeviceHref(id),'https://intune.microsoft.com/?ref=AdminCenter#view/Microsoft_Intune_ManagedDevices/ManagedDeviceMenu.MenuView/~/overview/managedDeviceId/'+id);
 assert.equal(intuneDeviceHref('TEST-123'),'');
 assert.equal(intuneDeviceHref('https://other.invalid'),'');
});

test('safe diagnostic separates permissions, token, query and network failures without exposing response details',async()=>{
 const errors=[];
 for(const status of [400,401,403,429,500]){
   await assert.rejects(readIntuneInventory({getToken:async()=> 'fixture-only',fetcher:async()=>response({error:{message:'Sensitive fixture text'}},status)}),error=>{
     const diagnostic=intuneReadError(error);errors.push(diagnostic.errorCode);
     assert.doesNotMatch(diagnostic.note,/Sensitive fixture text|fixture-only/);
     assert.equal(intuneQuickLook(a,diagnostic,local).filter,'review');return true;
   });
 }
 assert.deepEqual(errors,['graph-400','graph-401','graph-403','graph-429','graph-other']);
 assert.match(intuneReadError({intuneCode:'auth-interaction',message:'do not copy',microsoftCode:'AADSTS65001'}).note,/AADSTS65001/);
 assert.doesNotMatch(intuneReadError({intuneCode:'auth-other',message:'do not copy',microsoftCode:'secret-token'}).note,/secret-token|do not copy/);
});

test('optional admin token stays separate from the portal identity and cannot escape the tenant',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const section=source.slice(source.indexOf('let intuneMemoryClient=null'),source.indexOf('function renderRockItHub(view)',source.indexOf('let intuneMemoryClient=null')));
 const make=new Function('fixture',`
   const {owner,adminClient,normalClient}=fixture;
   const oneDriveConfig={tenantId:'tenant-fixture'};
   let microsoftAccount=owner,portalAccessMode='owner',sessionExpires=Date.now()+60000,portalSessionClosing=false;
   let impersonating=false;
   const employeeMode=()=>impersonating,foldAccessOwner=x=>x===owner;
   const microsoft=normalClient;
   ${section}
   intuneMemoryClient=Promise.resolve(adminClient);
   return {getIntuneInventoryToken,clearIntuneConnection,impersonate:()=>{impersonating=true;}};
 `);
 const owner={homeAccountId:'fixture-owner',tenantId:'tenant-fixture',username:'fixture-owner@tritonstone.com'};
 const admin={homeAccountId:'fixture-admin',tenantId:'tenant-fixture',username:'fixture-admin@tritonstone.com'};
 const scope='DeviceManagementManagedDevices.Read.All';
 let ownerCalls=0,adminCalls=0,popups=0;
 const normalClient={acquireTokenSilent:async req=>{ownerCalls++;assert.equal(req.account,owner);assert.deepEqual(req.scopes,[scope]);return {account:owner,accessToken:'fixture-owner-token',scopes:[scope]}}};
 const adminClient={acquireTokenPopup:async req=>{popups++;assert.equal(req.prompt,'select_account');assert.deepEqual(req.scopes,[scope]);return {account:admin,accessToken:'fixture-admin-token',scopes:[scope]}},acquireTokenSilent:async req=>{adminCalls++;assert.equal(req.account,admin);return {account:admin,accessToken:'fixture-admin-token',scopes:[scope]}}};
 const session=make({owner,normalClient,adminClient});
 assert.equal(await session.getIntuneInventoryToken(false),'fixture-owner-token');assert.equal(ownerCalls,1);assert.equal(popups,0);
 assert.equal(await session.getIntuneInventoryToken(true),'fixture-admin-token');assert.equal(popups,1);
 assert.equal(await session.getIntuneInventoryToken(false),'fixture-admin-token');assert.equal(adminCalls,1);
 session.clearIntuneConnection();
 assert.equal(await session.getIntuneInventoryToken(false),'fixture-owner-token');
 session.impersonate();
 await assert.rejects(session.getIntuneInventoryToken(false),e=>e.intuneCode==='session');
 const wrong=make({owner,normalClient,adminClient:{acquireTokenPopup:async()=>({account:{...admin,tenantId:'wrong-tenant'},accessToken:'fixture-other',scopes:[scope]})}});
 await assert.rejects(wrong.getIntuneInventoryToken(true),e=>e.intuneCode==='auth-account');
});


const snapshotFields=['id','serialNumber','imei','manufacturer','model','operatingSystem','osVersion','managementAgent','deviceRegistrationState','enrolledDateTime','lastSyncDateTime','complianceState','managedDeviceOwnerType'];
const snapshotDevice=d=>Object.fromEntries(snapshotFields.map(k=>[k,d[k]||'']));
const dailySnapshot=(devices=[device,other],time=Date.now())=>({schema:1,source:'intune',complete:true,total:devices.length,refreshedUtc:new Date(time).toISOString(),devices:devices.map(snapshotDevice)});
test('protected daily snapshot provides enrollment and verification time without an Intune admin token',async()=>{
 const data=dailySnapshot();
 let downloads=0;
 const result=await readIntuneSnapshot({getMetadata:async()=>response({name:'intune-snapshot.json','@microsoft.graph.downloadUrl':'https://tritonstonela.sharepoint.com/private/snapshot'}),fetcher:async(url,opts)=>{
  downloads++;assert.equal(new URL(url).hostname,'tritonstonela.sharepoint.com');
  assert.equal(opts.method,'GET');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.headers,undefined);
  return response(data);
 }});
 assert.equal(downloads,1);assert.equal(result.count,2);assert.equal(result.source,'snapshot');
 assert.equal(intuneQuickLook(a,result,local).value,'Enrolled');
 assert.match(intuneQuickLook(a,result,local).note,/Verified/);
 assert.equal(intuneQuickLook({serial:'MISSING'},result,local).filter,'unmatched');
});
test('stale and incomplete snapshots cannot claim current enrollment or absence',()=>{
 const stale=parseIntuneSnapshot(dailySnapshot([device],Date.now()-49*3600000));
 assert.equal(intuneQuickLook(a,stale,local).filter,'review');
 assert.equal(intuneQuickLook(b,stale,local).filter,'review');
 assert.match(intuneQuickLook(a,stale,local).note,/overdue.*Verified/);
 for(const bad of [{...dailySnapshot(),complete:false},{...dailySnapshot(),total:9},dailySnapshot([]),dailySnapshot([device,device]),dailySnapshot([device],Date.now()+3600000),{...dailySnapshot(),source:'other'}])
  assert.throws(()=>parseIntuneSnapshot(bad));
});
test('snapshot download refuses unexpected hosts, broken metadata and embedded credentials',async()=>{
 for(const url of ['https://evil.sharepoint.com/x','https://tritonstonela.sharepoint.com.evil.invalid/x','http://tritonstonela.sharepoint.com/x','https://fake@tritonstonela.sharepoint.com/x']){
  await assert.rejects(readIntuneSnapshot({getMetadata:async()=>response({name:'intune-snapshot.json','@microsoft.graph.downloadUrl':url}),fetcher:async()=>assert.fail('Unsafe download attempted')}));
 }
});

test('private scheduled evidence validates complete inventory and prioritizes freshness',()=>{
 const fields=['manufacturer','model','operatingSystem','osVersion','managedDeviceOwnerType'];
 const fixture={...Object.fromEntries(fields.map(k=>[k,''])),...device};
 const now=Date.now(),data={schema:1,source:'intune',complete:true,total:1,refreshedUtc:new Date(now-3000).toISOString(),devices:[fixture]};
 const current=parseIntuneSnapshot(data,now);
 assert.equal(current.source,'snapshot');assert.equal(current.count,1);
 assert.equal(intuneEvidenceHealth(current,now).label,'Daily snapshot current');
 assert.equal(intuneQuickLook(a,current,local).filter,'positive');
 assert.equal(intuneQuickLook(b,current,local).filter,'unmatched');
 const stale=parseIntuneSnapshot({...data,refreshedUtc:new Date(now-INTUNE_MAX_AGE_MS-1).toISOString()},now);
 assert.equal(intuneQuickLook(a,stale,local).tone,'attention');
 assert.equal(intuneQuickLook(b,stale,local).filter,'review');
 assert.equal(intuneEvidenceHealth(stale,now).label,'Daily sync overdue');
 for(const bad of [{...data,complete:false},{...data,total:2},{...data,devices:[]},{...data,devices:[{...fixture,id:'invalid'}]},{...data,refreshedUtc:new Date(now+600000).toISOString()}]){
  assert.throws(()=>parseIntuneSnapshot(bad,now));
 }
 assert.equal(intuneReviewGroups([a,b],stale,local),null);
});
test('review groups do not infer unenrolled from missing Intune evidence or other MDM',()=>{
 const managed={...a,category:'Laptops'},otherMdm={...b,category:'Phones'};
 const pc={serial:'TEST-789',category:'Desktops',model:'Windows workstation'},chrome={serial:'TEST-Chrome',category:'Laptops',model:'Chromebook'};
 const missing={serial:'UNKNOWN',category:'Other'},negative={serial:'NEG-123',category:'Laptops'};
 const all=[managed,otherMdm,pc,chrome,missing,negative];
 const suspect={...device,id:'00000000-0000-4000-8000-000000000003',serialNumber:negative.serial,imei:'',managementAgent:'eas'};
 const result=intuneReviewGroups(all,snapshot(device,suspect),indexPortalIdentifiers(all),r=>r===otherMdm);
 assert.deepEqual(Object.values(result).map(rows=>rows.length),[1,1,1,1,1,1]);
 assert.equal(result.computerReview[0],pc);assert.equal(result.otherNoMatch[0],chrome);
});


test('Intune non-match is not evidence of confirmed non-enrollment',()=>{
 assert.equal(intuneQuickLook(a,snapshot(),local).tone,'attention');
 assert.equal(intuneQuickLook(a,snapshot(),local).filter,'unmatched');
});


test('Surface numeric serial candidate is review only, never confirmed or linked',()=>{
 const asset={serial:'123456788',manufacturer:'Microsoft',model:'Surface Laptop 4'};
 const candidate={...device,serialNumber:'000123456788',manufacturer:'Microsoft Corporation',model:'Surface Laptop 4',imei:''};
 const result=snapshot(candidate),loc=indexPortalIdentifiers([asset]);
 const evidence=intuneQuickLook(asset,result,loc);
 assert.equal(evidence.value,'Possible leading-zero serial match');assert.equal(evidence.filter,'review');assert.equal(evidence.match,null);
 assert.equal(intuneQuickLook(asset,snapshot({...candidate,model:'Surface Go 2'}),loc).filter,'unmatched');
 assert.equal(intuneQuickLook(asset,snapshot(candidate,{...candidate,id:other.id}),loc).filter,'unmatched');
 assert.equal(intuneQuickLook(asset,result,indexPortalIdentifiers([asset,{...asset,serial:candidate.serialNumber}])).filter,'unmatched');
 assert.equal(intuneQuickLook({...asset,manufacturer:'Dell'},result,loc).filter,'unmatched');
 assert.equal(intuneQuickLook({...asset,imei:a.imei},snapshot({...candidate,imei:b.imei}),indexPortalIdentifiers([{...asset,imei:a.imei}])).filter,'unmatched');
});
