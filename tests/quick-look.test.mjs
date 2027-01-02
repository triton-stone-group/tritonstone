import test from 'node:test';
import assert from 'node:assert/strict';
import {carrierQuickLook} from '../devices/quick-look.mjs';
const serial='EXAMPLE123',imei='123456789012345',phone='(555) 010-1234';
const source=fields=>({sheet:'AT&T List',values:new Map(Object.entries({'serial number':serial,'imei':imei,...fields}))});
const record=(sources=[],extra={})=>({serial,imei,model:'Example phone',sources,...extra});
test('carrier bar status requires explicitly recorded, exact and unambiguous evidence',()=>{
  assert.equal(carrierQuickLook(record([source({'line status':'Active'})]),phone).bars,'active');
  assert.equal(carrierQuickLook(record([source({'service status':'Suspended'})]),phone).bars,'off');
  assert.equal(carrierQuickLook(record([source({status:'Active'})]),phone).bars,'unknown');
  assert.equal(carrierQuickLook(record([source({'line status':'Active','service status':'Suspended'})]),phone).bars,'unknown');
  assert.equal(carrierQuickLook(record([source({'line status':'Active','imei':'000000000000001'})]),phone).bars,'unknown');
  assert.equal(carrierQuickLook(record([source({'line status':'Active'}),source({'line status':'Active'})]),phone).bars,'unknown');
  assert.equal(carrierQuickLook(record(),phone).bars,'unknown');
  assert.equal(carrierQuickLook(record([], {imei:''})).value,'No cellular line recorded');
  assert.equal(carrierQuickLook(record([], {imei:'',model:'Example tablet Wi-Fi only'})).value,'Wi-Fi only');
  assert.equal(carrierQuickLook(record([], {imei:''}),phone).bars,'unknown');
  assert.match(carrierQuickLook(record([source({'line status':'Active'})]),phone).note,/not live Premier/);
});

import {quickMetadata,snapshotQuickLook} from '../devices/quick-look.mjs';
test('quick metadata never guesses unit storage, finish or service date',()=>{
  assert.deepEqual(quickMetadata({model:'Sample Phone 256 GB Blue'}),{storage:'',ram:'',color:'',os:'',inService:''});
  let r={os:'iOS 19.2',sources:[source({'storage capacity':'128 GB','installed ram':'8 GB','device color':'Blue','in service date':'2026-11-20'})]};
  assert.deepEqual(quickMetadata(r),{storage:'128 GB',ram:'8 GB',color:'Blue',os:'iOS 19.2',inService:'2026-11-20'});
  r.sources.push(source({'storage capacity':'256 GB'}));
  assert.equal(quickMetadata(r).storage,'Conflicting source values');
});
test('badge and service filters share conservative exact identifier snapshot results',()=>{
  const result={time:Date.now(),stale:false,data:{devices:{[serial]:{serialNumber:serial,enrollmentStatus:'Enrolled',imei}}}};
  assert.equal(snapshotQuickLook('mdm',record(),result,true).filter,'positive');
  assert.equal(snapshotQuickLook('mdm',record([],{imei:'000000000000001'}),result,true).filter,'review');
  assert.equal(snapshotQuickLook('mdm',record(),{...result,stale:true},true).filter,'review');
  assert.equal(snapshotQuickLook('mdm',record(),result,false).filter,'review');
  assert.equal(snapshotQuickLook('apple',record(),null,true,false).filter,'na');
  assert.equal(snapshotQuickLook('apple',record(),{...result,data:{devices:{}}},true).filter,'unmatched');
});


test('laptop enrollment uses exact evidence rather than assuming platform incompatibility',()=>{
  const laptop=record([],{model:'Example laptop',imei:'',type:'Laptop'});
  const result={time:Date.now(),stale:false,data:{devices:{[serial]:{serialNumber:serial,enrollmentStatus:'Enrolled'}}}};
  assert.equal(snapshotQuickLook('mdm',laptop,result,true,true).filter,'positive');
  assert.equal(snapshotQuickLook('mdm',laptop,{...result,data:{devices:{}}},true,true).filter,'unmatched');
});

import {consoleShortcut} from '../devices/quick-look.mjs';
test('console shortcuts never send private identifiers in external URLs',()=>{
  const sample=record([],{model:'Example phone'});
  for(const kind of ['cell','mdm','intune','apple']){
    const link=consoleShortcut(kind,sample,phone,true);
    assert.equal(new URL(link.href).protocol,'https:');
    assert.ok(!link.href.includes(serial)&&!link.href.includes(imei)&&!link.href.includes(phone));
    assert.equal(consoleShortcut(kind,sample,phone,false).lookup,'');
  }
  assert.equal(consoleShortcut('cell',sample,'(555) 010-1234',true).lookup,'5550101234');
  assert.equal(consoleShortcut('cell',sample,'',true).lookup,'');
  assert.equal(consoleShortcut('mdm',sample,'',true).lookup,serial);
  assert.equal(consoleShortcut('intune',{model:'Example laptop'},'',true).lookup,'Example laptop');
  assert.equal(consoleShortcut('unknown',sample,phone,true).href,'');
});

test('confirmed enrollment is positive and confirmed non-enrollment is negative, but stale and missing evidence never imply current status',()=>{
  const result={time:Date.now(),stale:false,data:{devices:{[serial]:{serialNumber:serial,enrollmentStatus:'Unenrolled',imei}}}};
  assert.equal(snapshotQuickLook('mdm',record(),result,true).tone,'negative');
  assert.equal(snapshotQuickLook('mdm',record(),result,true).filter,'negative');
  assert.equal(snapshotQuickLook('mdm',record(),{...result,stale:true},true).tone,'attention');
  assert.equal(snapshotQuickLook('mdm',record(),null,true).tone,'attention');
  const absent=snapshotQuickLook('mdm',record(),{...result,data:{devices:{}}},true);
  assert.equal(absent.tone,'attention');
  assert.equal(absent.value,'No exact match');
  assert.match(absent.note,/enrollment not established/);
  const appleResult={time:Date.now(),stale:false,data:{devices:{[serial]:{serialNumber:serial,status:'Released',imeis:[imei]}}}};
  assert.equal(snapshotQuickLook('apple',record(),appleResult,true).tone,'negative');
  assert.equal(snapshotQuickLook('apple',record(),appleResult,true,false).tone,'neutral');
});
test('console links use verified login and device inventory entry points',()=>{
  assert.equal(new URL(consoleShortcut('mdm',record()).href).hostname,'cn927.awmdm.com');
  assert.equal(new URL(consoleShortcut('mdm',record()).href).hash,'#/Device/List');
  assert.match(consoleShortcut('intune',record()).href,/allDevices$/);
  assert.equal(new URL(consoleShortcut('apple',record()).href).pathname,'/login');
});


test('non-match is not a confirmed negative and conflicting IMEI is flagged',()=>{
  const ws={time:Date.now(),stale:false,data:{devices:{OTHER123:{serialNumber:'OTHER123',imei,enrollmentStatus:'Enrolled'}}}};
  assert.equal(snapshotQuickLook('mdm',record(),ws,true).filter,'review');
  const abm={...ws,data:{devices:{OTHER123:{serialNumber:'OTHER123',imeis:[imei],status:'Assigned'}}}};
  assert.equal(snapshotQuickLook('apple',record(),abm,true).filter,'review');
  const normalized={...ws,data:{devices:{[serial]:{serialNumber:'  '+serial.toLowerCase()+' ',imei,enrollmentStatus:'Enrolled'}}}};
  assert.equal(snapshotQuickLook('mdm',record(),normalized,true).filter,'positive');
});
