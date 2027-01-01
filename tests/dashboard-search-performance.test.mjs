import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isUnassignedStock} from '../devices/stock-classification.mjs';

// Execute the actual pure identity/search section without mounting the private portal.
const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
const section=source.slice(source.indexOf('const employeeWords='),source.indexOf('function assetMatcher(records,query)')).replace(/export function/g,'function');
const get=(record,...keys)=>keys.map(key=>record.values.get(key)).find(Boolean)||'';
const compact=value=>String(value??'').trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const {groupEmployeeAssets,employeeSearchMatcher}=new Function('isUnassignedStock','get','compact',section+';return {groupEmployeeAssets,employeeSearchMatcher};')(isUnassignedStock,get,compact);
const asset=(person,email='')=>({person,sources:[{values:new Map([['name',person],['work email',email]])}]});
const letters=n=>{let s='';do{s=String.fromCharCode(97+n%26)+s;n=Math.floor(n/26)-1}while(n>=0);return s};

test('cold search identity matching keeps exact, ambiguous and email-corroborated assignments separate',()=>{
 const directory=[
  {name:'Jeffrey A Sample',email:'jsample@example.invalid',location:'VA'},
  {name:'Jeffrey B Sample',email:'jb@example.invalid',location:'NC'},
  {name:'Robert Example',email:'bobformer@example.invalid',location:'TX'},
  {name:'Jane Unique',email:'jane@example.invalid',location:'CA'}
 ];
 const rows=[asset('Jeff Sample'),asset('Jeff Sample','jsample@example.invalid'),asset('Bob Former'),asset('Jane Unique'),asset('Jane Unique','wrong@example.invalid'),asset('OSR Test Unit'),asset('INDY Driver'),asset('Open')];
 groupEmployeeAssets(rows,directory,new Map([['jane@example.invalid','Janie Unique']]));
 assert.match(rows[0].employeeReview,/More than one employee/);
 assert.match(rows[1].employeeKey,/directory:jsample/);
 assert.match(rows[2].employeeKey,/directory:bobformer/);
 assert.equal(rows[3].employeeName,'Janie Unique');
 assert.match(rows[4].employeeReview,/differs/);
 assert.equal(rows[7].employeeKey,undefined);
 for(const [query,index] of [['osrte',5],['OSR Test',5],['indy',6],['jani',3]]){
  const match=employeeSearchMatcher(rows,query);assert.ok(match,query);assert.ok(match(rows[index]),query);
 }
 assert.equal(employeeSearchMatcher(rows,'nonexistent'),null);
});

test('503 assets and a 1,100-person directory avoid repeated full employee scans',()=>{
 const directory=Array.from({length:1100},(_,i)=>({name:'Casey '+letters(i)+' Example'+letters(i),email:'casey'+letters(i)+'@example.invalid',location:'DEMO'}));
 const rows=Array.from({length:503},(_,i)=>asset(i%3?'Casey '+letters(i)+' Example'+letters(i):'Casey Example'+letters(i)));
 groupEmployeeAssets(rows,directory);
 assert.equal(rows.length,503);
 assert.ok(rows.every(row=>row.employeeKey?.startsWith('directory:')));
 assert.equal(new Set(rows.map(row=>row.employeeKey)).size,503);
 assert.ok(employeeSearchMatcher(rows,'casey'));
 assert.ok(source.includes("byFormerName.get(shape.first+'|'+shape.last)"));
 assert.doesNotMatch(source,/entries\.filter\(d=>compatibleName/);
});

test('employee workbook remains off the UI thread and search batches cancel when superseded',()=>{
 assert.match(source,/parseOffThread\('employee-directory'/);
 assert.doesNotMatch(source,/parser\.read\(await blob\.arrayBuffer\(\)/);
 assert.match(source,/generation!==drawGeneration/);
 assert.match(source,/batch<4&&performance\.now\(\)-start<5/);
 const worker=readFileSync(new URL('../workbook-worker.mjs',import.meta.url),'utf8');
 assert.match(worker,/kind==='employee-directory'/);
 assert.match(worker,/extractRows\(sheets,'active'\)/);
});
