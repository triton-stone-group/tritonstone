import test from 'node:test';
import assert from 'node:assert/strict';
import {filterAssets,assetMatcher,assetResultWindow,fleetSearchResults} from '../devices/inventory-model.mjs';
const rows=['Alex Smith','Jo Smith','John Smith','Jo Smith','Joan Reed'].map((person,i)=>({person,search:'jo smith notes',device:i===0?'JO-PC':'',tag:String(100+i),model:'Pro 16',phone:i===1?'555-0100':'',identifiers:[]}));
const find=query=>filterAssets(rows,{query}).map(r=>r.tag);
test('whole assigned names only, multiple devices and reverse order',()=>{
 assert.deepEqual(find('JO'),['101','103']);
 assert.deepEqual(find('Smith, Jo'),['101','103']);
 assert.deepEqual(find('John'),['102']);
 assert.deepEqual(find('notes'),[]);
 assert.deepEqual(find('Unknown Person'),[]);
 assert.equal(rows.filter(assetMatcher(rows,'Jo')).length,2);
});
test('technical searches and combined filters',()=>{
 assert.deepEqual(find('5550100'),['101']);
 assert.deepEqual(find('100'),['100','101']);
 assert.equal(find('Pro 16').length,5);
 assert.deepEqual(find('Jo Pro'),['101','103']);
});

test('show every assigned device in both inventory results and global search',()=>{
 const devices=Array.from({length:12},(_,i)=>({person:i%2?'Casey Q. Example':'Casey Example',tag:'FAKE-'+i,serial:'SERIAL-'+i,model:'Demo '+i,identifiers:[],type:'Laptop'}));
 const matched=devices.filter(assetMatcher(devices,'Casey Example'));
 assert.equal(matched.length,12);assert.equal(assetResultWindow(matched,8,true).rows.length,12);assert.equal(assetResultWindow(matched,8,true).next,false);
 assert.equal(assetResultWindow(matched,8,false).rows.length,8);assert.equal(assetResultWindow(matched,16,false).rows.length,4);
 const global=fleetSearchResults(matched,'Fictional workbook','Casey Example');assert.equal(global.total,12);assert.equal(global.matches.length,12);assert.equal(new Set(global.matches.map(x=>x.lookup)).size,12);
});
