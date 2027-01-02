import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {equipmentCapabilities,normalizeGrants,assetTabs} from '../admin/permissions.mjs';
test('Equipment browsing and assignment edits remain independently authorized',()=>{
 assert.deepEqual(equipmentCapabilities(['asset:equipment']),{browse:true,edit:false});
 assert.deepEqual(equipmentCapabilities(['asset:assets']),{browse:true,edit:true});
 assert.deepEqual(equipmentCapabilities(['asset:locations']),{browse:false,edit:false});
 assert.deepEqual(normalizeGrants(['asset:assets','asset:equipment']),['asset:equipment','asset:assets']);
 assert.equal(assetTabs.find(([key])=>key==='assets')[1],'Equipment · assignment / stock edits');
});
test('legacy asset explorer route uses Equipment list and remains hidden from navigation',()=>{
 const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 assert.match(source,/\{label:'Equipment',routes:\[1\],target:4\}/);
 assert.match(source,/routes:g\.routes\.filter\(i=>i>=0&&allowedSection\(i\)\)/);
 assert.match(source,/route==='assets'\|\|\(route==='equipment'&&state\?\.equipmentView==='list'\)\?4/);
 assert.match(source,/equipmentView:section==='Equipment'\?\(mode==='assets'\?'list':'models'\)/);
 assert.match(source,/const selected=i===4\?1:i/);
});

test('grouped navigation retains route permissions and opens the active equipment list',()=>{
 const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 assert.match(source,/label:'Reports & Planning',routes:\['lifecycle','financials'\]/);
 assert.match(source,/label:'Administration',routes:\['automation','audit'\]/);
 assert.match(source,/label:'Data Reconciliation',routes:\[routes\.indexOf\('delta'\)\],reconciliation:true/);
 assert.match(source,/advanced\.open=false/);
 assert.match(source,/function openAssignedDevices[\s\S]*?if\(!canReadEquipment\|\|signal\.aborted\)return/);
 assert.match(source,/function openAssignedDevices[\s\S]*?appendGroup\('Active devices',active\)/);
});
