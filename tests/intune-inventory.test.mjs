import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readIntuneInventory,indexIntuneDevices,indexPortalIdentifiers,intuneQuickLook,intuneDeviceHref} from '../devices/intune-inventory.mjs';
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
