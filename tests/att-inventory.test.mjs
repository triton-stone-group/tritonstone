import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseAttSnapshot,indexAttPortalIdentifiers,attQuickLook,ATT_MAX_AGE_MS} from '../devices/att-inventory.mjs';

// Entirely invented test identifiers; never use a tenant snapshot as a fixture.
const now=Date.parse('2027-01-01T20:00:00Z'),at=(n=now)=>new Date(n).toISOString();
const row={phone:'(202) 555-0100',imei:'111111111111111',serial:'EXAMPLE001',model:'Example tablet',sources:[]};
const remote={phone:'12025550100',imei:row.imei,serialNumber:row.serial,status:'Active',statusVerifiedUtc:at(),usage:{dataBytes:1500000000,voiceMinutes:0,messages:3,asOfUtc:at()}};
const snapshot=(lines=[remote],overrides={})=>parseAttSnapshot({schema:1,source:'att-mobility-ebonding',complete:true,refreshedUtc:at(),lines,...overrides},now);
const match=(r=row,result=snapshot(),local=indexAttPortalIdentifiers([r]),clock=now)=>attQuickLook(r,r.phone,result,local,clock);
test('fresh authenticated exact match displays carrier status, reported usage and last verification',()=>{
  const view=match(); assert.equal(view.tone,'positive');assert.equal(view.bars,'active');
  assert.match(view.value,/AT&T verified/);assert.match(view.note,/Last verified/);assert.match(view.note,/1\.5 GB \/ 0 min \/ 3 messages/);assert.match(view.note,/as of/);
});
test('verified inactive and suspended states display red; no guess from usage',()=>{
  for(const status of ['Suspended','Disconnected','Cancelled','Inactive']){const view=match(row,snapshot([{...remote,status}]));assert.equal(view.tone,'negative');assert.equal(view.bars,'off');assert.match(view.value,new RegExp(status));}
  assert.equal(match(row,snapshot([{...remote,status:'unknown'}])).tone,'attention');
});
test('legacy workbook is never shown as live verified API evidence',()=>{
  const legacy={...row,sources:[{sheet:'AT&T List',values:new Map([['serial number',row.serial],['imei',row.imei],['line status','Active']])}]};
  const view=attQuickLook(legacy,legacy.phone,null,indexAttPortalIdentifiers([legacy]),now);assert.equal(view.tone,'attention');assert.equal(view.bars,'unknown');assert.match(view.note,/not live Premier/);
  assert.equal(attQuickLook({model:'Example tablet Wi-Fi only'},'',null,null,now).tone,'neutral');
});
test('unpublished API evidence is pink-ready, temporary lookup failures remain yellow',()=>{
  const pending=match(row,{pending:true});assert.equal(pending.tone,'attention');assert.equal(pending.pending,true);assert.equal(pending.bars,'unknown');assert.match(pending.value,/API pending/);
  const unavailable=match(row,null);assert.equal(unavailable.tone,'attention');assert.notEqual(unavailable.pending,true);
  assert.notEqual(match(row,snapshot()).pending,true);
});
test('missing, conflicting or duplicate identities never produce verified status',()=>{
  for(const changed of [{...row,imei:'222222222222222'},{...row,phone:'2025550101'},{...row,imei:''},{...row,phone:''},{...row,serial:'OTHER001'}])assert.equal(match(changed).tone,'attention');
  for(const carrierRows of [[remote,{...remote,imei:'222222222222222'}],[remote,{...remote,phone:'2025550101'}],[{...remote,imei:''}],[{...remote,serialNumber:'OTHER001'}]])assert.equal(match(row,snapshot(carrierRows)).tone,'attention');
  for(const other of [{...row,imei:'222222222222222',serial:'OTHER001'},{...row,phone:'2025550101',serial:'OTHER001'},{...row,phone:'2025550101',imei:'222222222222222'}])assert.equal(match(row,snapshot(),indexAttPortalIdentifiers([row,other])).tone,'attention');
});
test('old snapshot or old per-line status cannot remain verified',()=>{
  const old=at(now-ATT_MAX_AGE_MS-1000);
  assert.equal(match(row,snapshot([{...remote,statusVerifiedUtc:old}])).tone,'attention');
  const oldResult=snapshot([{...remote,statusVerifiedUtc:old,usage:null}],{refreshedUtc:old});
  assert.equal(match(row,oldResult).tone,'attention');assert.match(match(row,oldResult).note,/Last verified/);
  assert.equal(match(row,snapshot(),indexAttPortalIdentifiers([row]),now+ATT_MAX_AGE_MS+1).tone,'attention');
  assert.equal(match(row,snapshot([{...remote,statusVerifiedUtc:undefined}])).tone,'attention');
});
test('missing, negative and stale usage is not rendered as zero; genuine zero is displayed',()=>{
  assert.match(match(row,snapshot([{...remote,usage:null}])).note,/Usage not current/);
  assert.match(match(row,snapshot([{...remote,usage:{dataBytes:-1,voiceMinutes:'0',asOfUtc:at()}}])).note,/Usage not reported/);
  assert.match(match(row,snapshot([{...remote,usage:{dataBytes:0,voiceMinutes:0,messages:0,asOfUtc:at()}}])).note,/0 GB \/ 0 min \/ 0 messages/);
  assert.match(match(row,snapshot([{...remote,usage:{dataBytes:42,asOfUtc:at()}}])).note,/<0\.001 GB/);
  assert.match(match(row,snapshot([{...remote,usage:{...remote.usage,asOfUtc:at(now-ATT_MAX_AGE_MS-1)}}])).note,/Usage not current/);
});
test('reject malformed, incomplete, incorrectly sourced or future snapshots',()=>{
  for(const bad of [{schema:2},{source:'csv'},{complete:false},{refreshedUtc:at(now+600000)},{refreshedUtc:'not-a-date'},{lines:[]},{lines:[{...remote,phone:'not-a-phone'}]}])assert.throws(()=>snapshot([remote],bad));
});
test('portal reads only private carrier evidence under existing admin and generation boundary; filter and card share resolver',()=>{
  const roster=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
  assert.match(roster,/function readAttEvidence\(\)\{\s*if\(!admin\|\|demo\|\|!ready\|\|loading\|\|preview\|\|signal\.aborted\)/);
  assert.match(roster,/sharedPath\('Dell Sync'\)\+'\/att-wireless-snapshot\.json'/);
  assert.match(roster,/attEvidenceRead&&attEvidenceGeneration===generation/);
  assert.match(roster,/if\(carrier&&attQuickLook\(r,displayPhone\(r\.phone\),quickSnapshotResults\.carrier,attPortalIndex\(\)\)\.tone!==carrier\)/);
  assert.match(roster,/paintCell\(attQuickLook\(record,number,result,attPortalIndex\(\)\)\)/);
  assert.match(roster,/cellChip\.dataset\.bars=resolved\.bars/);
  assert.match(roster,/cellChip\.dataset\.apiPending=String\(resolved\.pending===true\)/);
  assert.match(roster,/data-api-pending="true"/);
  assert.match(roster,/if\(!current\(\)\)return;\s*paintCell/);
  assert.doesNotMatch(roster,/https?:\/\/[^\s'"]*orderingMobility/);
});
