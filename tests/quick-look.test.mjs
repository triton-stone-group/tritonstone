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
