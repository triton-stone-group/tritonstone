import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeAssets,assetMatcher,accountSearchMatcher,assetAccountAliases,filterAssets} from '../devices/inventory-model.mjs';
import {isUnassignedStock} from '../devices/stock-classification.mjs';

const fixture=(sheet,values)=>({sheet,values:new Map(Object.entries(values)),fields:[]});
const rows=mergeAssets([
 fixture('MDL',{'name':'Todd Example','serial/ service tag':'TEXAMPLE123','tag #':'1901','model':'Dell Test Laptop','location':'VA'}),
 fixture('MDL',{'name':'Current Driver','serial/ service tag':'IDEXAMPLE123','model':'iPhone Test','location':'IN'}),
 fixture('AT&T List',{'employee name':'Current Driver','serial number':'IDEXAMPLE123','vmw username':'indriver1','device model':'iPhone Test','cell number':'(555) 010-0012','imei':'123456789012345','location':'IN','prior user':'Retired Driver'}),
 fixture('AT&T List',{'employee name':'Open device staying at branch','serial number':'VAEXAMPLE123','vmw username':'vardcdriver','device model':'iPhone Test','location':'VARDC'}),
 fixture('Device Inventory',{'status':'OSR Test - Activation Pending','serial/ service tag':'OSREXAMPLE123','model':'Test Chromebook','location':'CORP'}),
 fixture('Device Inventory',{'status':'OSR Test - Activation Pending','serial/ service tag':'OSREXAMPLE456','model':'Test iPad','location':'CORP'}),
 fixture('AT&T List',{'employee name':'Another Driver','serial number':'OTHER123','vmw username':'radriver1','device model':'iPhone Test','location':'RA'})
]);
const serials=(matcher)=>rows.filter(matcher).map(r=>r.serial).sort();

test('partial employee names, current device accounts, friendly aliases and identifiers match without edits',()=>{
 const expected=[
  ['Tod',['TEXAMPLE123']],['EXAMP',['TEXAMPLE123']],
  ['Indy Driver',['IDEXAMPLE123']],['indriver1',['IDEXAMPLE123']],['INDRIV',['IDEXAMPLE123']],
  ['VA Driver',['VAEXAMPLE123']],['vardcdriver',['VAEXAMPLE123']],['VA Dr',['VAEXAMPLE123']],
  ['OSR Tester',['OSREXAMPLE123','OSREXAMPLE456']],['osrtestunit',['OSREXAMPLE123','OSREXAMPLE456']],
  ['OSR Tes',['OSREXAMPLE123','OSREXAMPLE456']],['radriv',['OTHER123']],
  ['1901',['TEXAMPLE123']],['123456789012345',['IDEXAMPLE123']],['5550100012',['IDEXAMPLE123']],
  ['Retired Driver',[]]
 ];
 const before=JSON.stringify(rows);
 for(const [query,result] of expected)assert.deepEqual(serials(assetMatcher(rows,query)),result,query);
 assert.equal(JSON.stringify(rows),before);
 assert.equal(rows[1].person,'Current Driver');
 assert.equal(rows[2].person,'Open device staying at branch');
 assert.ok(assetAccountAliases(rows[1]).includes('Indy Driver'));
 for(const row of rows.filter(r=>r.serial.startsWith('OSREXAMPLE')))assert.equal(row.person,'');
 assert.equal(filterAssets(rows,{query:'OSR Tester',location:'CORP'}).length,2);
});

test('aliases do not merge separate equipment or match old users, notes or unrelated usernames',()=>{
 assert.equal(accountSearchMatcher(rows,'Retired Driver'),null);
 assert.equal(rows.length,6);
 const other=mergeAssets([fixture('MDL',{'name':'Other Employee','serial/ service tag':'ORIGINAL123','notes':'OSR Tester','old user':'Indy Driver','work email':'tuser@example.invalid'})]);
 assert.equal(accountSearchMatcher(other,'OSR Tester'),null);
 assert.equal(accountSearchMatcher(other,'Indy Driver'),null);
 assert.ok(accountSearchMatcher(other,'tuser')(other[0]));
 other[0].person='New Employee';
 assert.equal(accountSearchMatcher(other,'tuser'),null);
});

test('both roster and global portal search use the same account-aware matcher',()=>{
 const roster=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 const section=roster.slice(roster.indexOf('const employeeWords='),roster.indexOf('function filterAssets(records,filters)')).replace(/export function/g,'function');
 const get=(record,...keys)=>keys.map(key=>record.values.get(key)).find(Boolean)||'';
 const compact=value=>String(value??'').trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const wrapper=new Function('isUnassignedStock','get','compact','accountSearchMatcher','baseAssetMatcher',section+';return {groupEmployeeAssets,assetMatcher};')(isUnassignedStock,get,compact,accountSearchMatcher,assetMatcher);
 wrapper.groupEmployeeAssets(rows);
 for(const [q,n] of [['Tod',1],['indriver1',1],['Indy Driver',1],['VA Driver',1],['OSR Tester',2],['osrtestunit',2]])assert.equal(rows.filter(wrapper.assetMatcher(rows,q)).length,n,q);
 assert.match(roster,/searchFleet\(settings,query,signal\)[\s\S]*?findRecords\(items,query/);
 assert.match(roster,/function findRecords\(records, query, location, type\)[\s\S]*?assetMatcher\(records,query\)/);
});
