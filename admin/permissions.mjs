// The grant catalog controls portal navigation. Microsoft remains the data authorization boundary.
export const assetTabs=Object.freeze([['dashboard','Dashboard'],['equipment','Equipment · browse and search'],['locations','Locations'],['lifecycle','Lifecycle'],['assets','Equipment · assignment / stock edits'],['financials','Financials · view'],['automation','Automation Center · status'],['delta','Delta']]);
export const shipmentTabs=Object.freeze([['ocean','Ocean containers · view'],['speedship','SpeedShip · view'],['eta','Shipping ETA']]);
export const hrTabs=Object.freeze([['Overview','Overview'],['People Directory','People directory'],['Org Chart','Org chart'],['ADP','ADP'],['Benefits & Leave','Benefits & leave'],['Open Enrollment','Open enrollment'],['Payroll & Job Changes','Payroll & job changes'],['Hiring','Hiring'],['Onboarding','Onboarding'],['Performance & Development','Performance & development'],['Training & Compliance','Training & compliance'],['HR Requests','HR requests'],['Employee Relations','Employee relations'],['Offboarding','Offboarding']]);
export const employeeTabs=Object.freeze([['employee:new','New Hires'],['employee:departures','Departures'],['employee:changes','Role Changes'],['employee:requirements','Role Requirements'],['employee-records','Transition Records · view']]);
export const moduleChoices=Object.freeze([['inventory','Inventory'],['knowbe4','KnowBe4 · reports'],['contracts','Contract Management · view'],['crm','Rock-It CRM · launch & demos']]);
export const groupDefinitions=Object.freeze([
 ['Asset Management',assetTabs.map(([key,label])=>['asset:'+key,label])],
 ['Shipment Tracker',shipmentTabs.map(([key,label])=>['shipment:'+key,label])],
 ['Employee Setup',employeeTabs],
 ['Triton HR · demonstration workspace',hrTabs.map(([key,label])=>['hr:'+key,label])],
 ['Company modules',moduleChoices]
]);
export const availableGrants=Object.freeze(groupDefinitions.flatMap(([,choices])=>choices.map(([key])=>key)));
export const protectedViews=Object.freeze([['Asset Management','Global administrator audit history; source imports; automation changes; financial imports'],['Owner workspace','Admin Center, Todd Files, personal Outlook / task synchronization, IT Operations Center owner controls, executive vision and private resources']]);
export const sharedFiles=Object.freeze({'asset:locations':'operations-branch-map.json','shipment:ocean':'operations-shipments.json','shipment:speedship':'speedship-shipments.json','employee-records':'operations-employee-lifecycle.json'});
export const safeOperationFile=(name,file)=>{if(name==='Branch Directory'&&file==='operations-branch-map.json')return 'asset:locations';if(name==='Shipment Tracker')return file==='speedship-shipments.json'?'shipment:speedship':file==='operations-shipments.json'?'shipment:ocean':null;if(name==='Employee Onboarding & Offboarding'&&file==='operations-employee-lifecycle.json')return 'employee-records';return null;};
const legacyAssets=['dashboard','equipment','locations','lifecycle','assets'].map(k=>'asset:'+k);
// Retain the original permission keys to preserve all saved rosters. Editing is never implied by browsing.
export function equipmentCapabilities(grants){
 const values=Array.isArray(grants)?grants:[];
 const edit=values.includes('asset:assets');
 return {browse:edit||values.includes('asset:equipment'),edit};
}
export function defaultGrants(email){
 const user=String(email||'').trim().toLowerCase(),extended=['mthomas@tritonstone.com','bbarnard@tritonstone.com'].includes(user);
 return normalizeGrants([...legacyAssets,...(user==='bbarnard@tritonstone.com'?['asset:delta']:[]),...(extended?['inventory',...employeeTabs.slice(0,4).map(([key])=>key)]:[])]);
}
export function normalizeGrants(value){
 if(!Array.isArray(value)||!value.length||value.some(x=>x!=='employee-setup'&&!availableGrants.includes(x))||new Set(value).size!==value.length)throw Error('Invalid portal permissions.');
 const expanded=value.flatMap(key=>key==='employee-setup'?employeeTabs.slice(0,4).map(([k])=>k):[key]);
 return availableGrants.filter(x=>expanded.includes(x));
}
export function grantedRoutes(grants){
 const routes=[];
 if(grants.some(x=>x.startsWith('asset:')))routes.push('Asset Management','Device Inventory');
 if(grants.includes('inventory'))routes.push('Inventory');
 if(employeeTabs.some(([key])=>grants.includes(key))||grants.includes('employee-setup'))routes.push('Employee Onboarding & Offboarding');
 if(grants.some(x=>x.startsWith('shipment:')))routes.push('Shipment Tracker');
 if(grants.includes('shipment:eta'))routes.push('Shipping ETA');
 if(grants.includes('knowbe4'))routes.push('KnowBe4');
 if(grants.includes('contracts'))routes.push('Contract Management');
 if(grants.includes('crm'))routes.push('Rock-It CRM');
 for(const [section] of hrTabs)if(grants.includes('hr:'+section))routes.push('HR: '+section);
 return routes;
}
export function employeeViews(grants){return employeeTabs.filter(([key])=>grants.includes(key)).map(([key,label])=>key==='employee-records'?'Transition Records':label);}
export function firstShipmentView(grants,requested){
 const choices=['ocean','speedship','eta'].filter(x=>grants.includes('shipment:'+x));
 return choices.includes(requested)?requested:choices[0]||null;
}
