import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recentAssetTitle,recentAssetSummary,recentShipmentSummary,makeRecentShipmentMatcher} from '../devices/recent-activity.mjs';
const a={key:'tag:1001',tag:'1001',serial:'SERIAL-A',imei:'123456789012345',manufacturer:'Example',model:'Example Phone',location:'Current'};
const b={key:'tag:1002',tag:'1002',serial:'SERIAL-B',imei:'123456789012346',manufacturer:'Example',model:'Laptop'};
const matcher=makeRecentShipmentMatcher([a,b]);
const shipment=values=>({values});
test('exact tag, serial, IMEI and asset key resolve, with no record mutation',()=>{
  const before=JSON.stringify([a,b]);
  for(const values of [{'Asset tag':'1001'},{'Serial number':'serial-a'},{'IMEI':'123456789012345'},{'Asset key':'tag:1001'},{Reference:'Test shipment - Asset #1001'},{Reference:'Serial: SERIAL-A'},{Reference:'IMEI: 123456789012345'}])
    assert.equal(matcher(shipment(values)),a);
  assert.equal(JSON.stringify([a,b]),before);
});
test('unlabelled names, SIM descriptions, partial identifiers and ambiguous or conflicting matches remain unlinked',()=>{
  for(const values of [{Reference:'Example Person - Example Phone'},{Reference:'Example person SIM Card'},{Reference:'Asset 100'},{Reference:'1001'},{'Asset tag':'1001','Serial number':'SERIAL-B'},{'Asset tag':'1001','IMEI':'unknown-id'}])
    assert.equal(matcher(shipment(values)),null);
  assert.equal(makeRecentShipmentMatcher([a,{...b,tag:a.tag}])(shipment({'Asset tag':'1001'})),null);
});
test('compact historical asset summary uses event fields and excludes audit notes',()=>{
  const event={fields:{location:{before:'Old',after:'Portsmouth'},status:{before:'Unavailable',after:'In inventory'}},note:'Long audit note should not be on Recent Activity'};
  assert.equal(recentAssetTitle(a),'Example Phone');
  assert.equal(recentAssetSummary(a,event),'Asset 1001 · Location: Portsmouth · In inventory');
  assert.equal(recentAssetSummary(a,{fields:{}}),'Asset 1001 · Current location: Current');
});
test('shipment summary uses recorded fields rather than street addresses',()=>{
  assert.equal(recentShipmentSummary({Direction:'Outgoing',Carrier:'UPS','Tracking / PRO':'TEST-TRACK',Origin:'Example street',Destination:'Other street'},'In transit'),'Outgoing · UPS · In transit · TEST-TRACK');
});
