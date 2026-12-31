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
 assert.match(source,/if\(i!==4&&i!==5&&allowedSection\(i\)\)nav\.append\(btn\)/);
 assert.match(source,/route==='assets'\|\|\(route==='equipment'&&state\?\.equipmentView==='list'\)\?4/);
 assert.match(source,/equipmentView:section==='Equipment'\?\(mode==='assets'\?'list':'models'\)/);
 assert.match(source,/n===\(i===4\?1:i\)/);
});
