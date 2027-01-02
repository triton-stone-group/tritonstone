import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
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
 assert.match(source,/\{label:'Equipment Management',key:'equipment',routes:\[1\],target:4,/);
 assert.match(source,/routes:g\.routes\.filter\(i=>i>=0&&allowedSection\(i\)&&\(i!==5\|\|admin\)\)/);
 assert.match(source,/route==='assets'\|\|\(route==='equipment'&&state\?\.equipmentView==='list'\)\?4/);
 assert.match(source,/equipmentView:section==='Equipment'\?\(mode==='assets'\?'list':'models'\)/);
 assert.match(source,/const selected=i===4\?1:i/);
});

test('grouped navigation retains route permissions and opens the active equipment list',()=>{
 const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 assert.match(source,/label:'Reports & Planning',key:'reports',routes:\['lifecycle','employee-reports','financials','utilization'\]/);
 assert.match(source,/label:'Administration',key:'admin',routes:\['automation','audit','sources'\]/);
 assert.match(source,/label:'Data Reconciliation',key:'delta',routes:\[routes\.indexOf\('delta'\)\],reconciliation:true/);
 assert.match(source,/advanced\.open=false/);
 assert.match(source,/function openAssignedDevices[\s\S]*?if\(!canReadEquipment\|\|signal\.aborted\)return/);
 assert.match(source,/function openAssignedDevices[\s\S]*?appendGroup\('Active devices',active\)/);
});

test('dashboard shows five permission-filtered groups below the existing summary widgets',()=>{
 const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 const declaration=source.slice(source.indexOf('  const primaryGroups=['),source.indexOf('  let reconciliationCount=null;'));
 const routes=['dashboard','equipment','locations','lifecycle','assets','sources','financials','automation','audit','delta','utilization','employee-reports'];
 const groups=(allowed,admin)=>new Function('routes','allowedSection','admin',declaration+'return primaryGroups;')(routes,i=>allowed.includes(i),admin);
 assert.deepEqual(groups(routes.map((_,i)=>i),true).map(g=>g.key),['equipment','locations','delta','reports','admin']);
 assert.deepEqual(groups([0,1,4,9],false).map(g=>g.key),['equipment','delta']);
 assert.deepEqual(groups([0,3,6,10],true).find(g=>g.key==='reports').routes,[3,6,10]);
 assert.equal(groups([0,5],false).length,0);
 assert.match(source,/nav\.hidden=i===0/);
 assert.match(source,/availableButton\.hidden=scoped\|\|section!=='Equipment'/);
 assert.ok(source.indexOf("const row=add(root,'div','','command tech-command fleet-dashboard-grid')")<source.indexOf("const grid=add(root,'section','','asset-management-widgets')"));
 assert.match(source,/Warranty review in Equipment/);
 assert.match(source,/related\.push\(recentActivityButton\)/);
 assert.match(source,/asset-management-widgets\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
});

test('management cards use five distinct generated WebP photos and describe permitted destinations',()=>{
 const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 const keys=['equipment','locations','delta','reports','admin'];
 const hashes=new Set();
 for(const key of keys){
  const image=readFileSync(new URL('../devices/workspace-photos/'+key+'.webp',import.meta.url));
  assert.equal(image.toString('ascii',0,4),'RIFF');assert.equal(image.toString('ascii',8,12),'WEBP');
  assert.ok(image.length<100000,'optimized module image');hashes.add(createHash('sha256').update(image).digest('hex'));
 }
 assert.equal(hashes.size,keys.length);
 assert.match(source,/picture\.src=new URL\('\.\/workspace-photos\/'\+group\.key\+'\.webp',import\.meta\.url\)\.href/);
 assert.match(source,/asset-management-widgets\{[^}]+grid-auto-rows:1fr/);
 for(const route of ['equipment','assets','locations','lifecycle','financials','utilization','delta','employee-reports','automation','audit','sources'])assert.match(source,new RegExp("^    '?"+route+"'?:\\[", 'm'));
 assert.match(source,/guide\.hidden=!details/);
 assert.match(source,/workspaceChoice\.hidden=primaryGroups\.length<2/);
});

test('dashboard has one navigation control per authorized destination and informational counters',()=>{
 const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 assert.match(source,/const hero=add\(row,'article','','core'\)/);
 assert.match(source,/main\.dataset\.assetDestination=routes\[target\]/);
 assert.match(source,/for\(const i of group\.routes\)if\(i!==target\)shortcut\(i\)/);
 assert.match(source,/metric\(reconciliationCount===null/);
 assert.match(source,/slice\.addEventListener\('click',display\)/);
});

test('employee reports navigation uses the existing administrator-only employee summary workflow',()=>{
 const source=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
 assert.match(source,/if\(admin&&!impersonatorReadOnly\)\{sections\.push\('Utilization Review','Employee Equipment Reports'\)/);
 assert.match(source,/What can I do here\?/);
 assert.match(source,/function renderEmployeeReports[\s\S]*?openAssignedDevices\(record,devices\)/);
 assert.match(source,/if\(admin&&!impersonatorReadOnly&&!demo&&ready&&!loading&&!preview&&coreComplete&&active\.length\)/);
});
