// Portal navigation permissions are separate from Microsoft data permissions.
// Only capabilities supported by named employee accounts are assignable here.
export const assetTabs=Object.freeze([['dashboard','Dashboard'],['equipment','Equipment'],['locations','Locations'],['lifecycle','Lifecycle'],['assets','Asset explorer'],['delta','Delta']]);
export const moduleChoices=Object.freeze([['inventory','Inventory'],['employee-setup','Employee Setup']]);
export const availableGrants=Object.freeze([...assetTabs.map(([key])=>'asset:'+key),...moduleChoices.map(([key])=>key)]);
export function defaultGrants(email){
 const user=String(email||'').trim().toLowerCase(),extended=['mthomas@tritonstone.com','bbarnard@tritonstone.com'].includes(user);
 return [...availableGrants.filter(key=>key.startsWith('asset:')&&key!=='asset:delta'),...(user==='bbarnard@tritonstone.com'?['asset:delta']:[]),...(extended?['inventory','employee-setup']:[])];
}
export function normalizeGrants(value){
 if(!Array.isArray(value)||!value.length||value.some(x=>!availableGrants.includes(x))||new Set(value).size!==value.length)throw Error('Invalid portal permissions.');
 return availableGrants.filter(x=>value.includes(x));
}
export function grantedRoutes(grants){
 const routes=[];
 if(grants.some(x=>x.startsWith('asset:')))routes.push('Asset Management','Device Inventory');
 if(grants.includes('inventory'))routes.push('Inventory');
 if(grants.includes('employee-setup'))routes.push('Employee Onboarding & Offboarding');
 return routes;
}
