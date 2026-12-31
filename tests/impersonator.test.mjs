import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';import {grantedRoutes,defaultGrants} from '../admin/permissions.mjs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),roster=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
test('role preview uses the production route policy without changing Microsoft identity',()=>{
 const from=html.indexOf("let portalAccessMode='owner';"),to=html.indexOf("const previewIdentity=",from);
 assert.ok(from>0&&to>from);const code=html.slice(from,to);
 const state=vm.runInNewContext(code+"\nportalPermissionPolicy=policy;const owner=[employeeMode(),portalCan('asset:financials')];impersonator={grants:employeeGrants,sources:{}};const preview=[employeeMode(),portalCan('asset:financials'),portalCan('asset:delta'),operatorRoutes()];impersonator=null;[owner,preview,employeeMode()]",{policy:{grantedRoutes},employeeGrants:defaultGrants('bbarnard@tritonstone.com')});
 assert.deepEqual(JSON.parse(JSON.stringify(state)),[[false,true],[true,false,true,grantedRoutes(defaultGrants('bbarnard@tritonstone.com'))],false]);
 assert.match(html,/const assetViewer=employeeMode\(\),previewAtMount=impersonator,writeForMountedView=previewAtMount\?blockImpersonatorWrite:getWorkbookWriteToken/);
 assert.match(html,/getWorkbookWriteToken:writeForMountedView,impersonatorReadOnly:!!previewAtMount/);
 assert.match(html,/async function getWorkbookWriteToken\(\) \{\s*if\(impersonator\)return blockImpersonatorWrite\(\)/);
 assert.match(roster,/async function persist\([^\n]+\n\s*if\(impersonatorReadOnly\)throw Error/);
 assert.match(html,/portalAccessMode='owner';portalGrants=\[\];portalSourceItems=\{\};impersonator=null/);
});
