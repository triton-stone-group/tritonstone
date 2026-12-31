import {assetTabs,employeeTabs,hrTabs,shipmentTabs,normalizeGrants,grantedRoutes,sharedFiles,equipmentCapabilities} from './permissions.mjs?v=equipment-unified261231j';

// No authentication, live content, network requests, account switching or writes.
// This projection uses the same saved roster grants and grant policy as production.
const assetLabel=k=>({'equipment':'Equipment','assets':'Equipment · assignment / stock edits','financials':'Financials','automation':'Automation Center'}[k]||assetTabs.find(([id])=>id===k)?.[1]);
const shipLabel=k=>({'ocean':'Ocean containers','speedship':'SpeedShip','eta':'Shipping ETA'}[k]);
export function previewModel(values){
 const grants=normalizeGrants(values),allowed=new Set(grants),routes=grantedRoutes(grants);
 const make=(route,label,choices)=>({route,label,tabs:choices.map(([key,name])=>({key,label:name,allowed:key==='asset:equipment'?equipmentCapabilities(grants).browse:allowed.has(key)}))});
 const definitions=[
  make('Shipment Tracker','Shipment Tracker',shipmentTabs.map(([k])=>['shipment:'+k,shipLabel(k)])),
  make('Employee Onboarding & Offboarding','Employee Setup',employeeTabs.map(([k,v])=>[k,k==='employee-records'?'Transition Records':v])),
  make('KnowBe4','KnowBe4',[['knowbe4','Reports']]),
  make('Asset Management','Asset Management',assetTabs.map(([k])=>['asset:'+k,assetLabel(k)])),
  make('Contract Management','Contract Management',[['contracts','Contracts']]),
  make('Inventory','Inventory',[['inventory','Inventory']]),
  make('Rock-It CRM','Rock-It CRM',[['crm','Launch & demos']]),
  ...hrTabs.map(([k,v])=>make('HR: '+k,'HR: '+v,[['hr:'+k,v]]))
 ];
 return {grants,routes,modules:definitions.map(def=>({...def,allowed:routes.includes(def.route)})),protectedRoutes:['Admin Center','User Access','Todd Files','IT Operations Center','Private Outlook / task sync','Global asset audit','Source imports','Automation settings','Financial imports','HR Executive Vision']};
}
const node=(p,t,v='',cls='')=>{const e=document.createElement(t);e.textContent=v;e.className=cls;p.append(e);return e;};
const btn=(p,label,fn,cls='')=>{const e=node(p,'button',label,cls);e.type='button';e.onclick=fn;return e;};
const descriptions={
 'asset:assets':'Assignment and stock-edit controls are permitted in the real portal, subject to Microsoft workbook access. The preview cannot change an asset.',
 'asset:financials':'Financial reports and authorized invoices can be viewed. Imports are owner-only.',
 'asset:automation':'Automation status can be viewed. Configuration and execution are owner-only.',
 'asset:delta':'Delta reconciliation review is available; global audit administration remains owner-only.',
 'shipment:ocean':'Ocean shipment records are read-only and require a named Microsoft file grant.',
 'shipment:speedship':'SpeedShip shipment records are read-only and require a named Microsoft file grant.',
 'shipment:eta':'The external tracking service requires the employee’s own authorized account.',
 'employee-records':'Transition records are read-only and require a named Microsoft file grant.',
 'contracts':'Contract records can be viewed where Microsoft permits access. Owner write controls are excluded.'
};
export function openEmployeePreview({person,grants,sourceStatus={},checkedAt=new Date(),signal,isCurrent}){
 if(signal.aborted||!isCurrent())return;
 const model=previewModel(grants),visible=model.modules.filter(m=>m.allowed);
 const dialog=document.createElement('dialog');dialog.className='triton-employee-preview';
 const style=node(dialog,'style');style.textContent=`
 .triton-employee-preview{width:min(1340px,calc(100vw - 28px));max-width:none;height:min(840px,calc(100dvh - 30px));max-height:none;border:1px solid #839fbd;border-radius:14px;padding:0;background:#edf3fa;color:#17334e;box-shadow:0 18px 78px #06142899;overflow:hidden}
 .triton-employee-preview::backdrop{background:#081728bf;backdrop-filter:blur(3px)}
 .triton-employee-preview *{box-sizing:border-box}.triton-employee-preview h1,.triton-employee-preview h2,.triton-employee-preview h3,.triton-employee-preview p{color:inherit;margin:0}.triton-employee-preview h1{font-size:23px;line-height:1.2}.triton-employee-preview h2{font-size:24px}.triton-employee-preview h3{font-size:17px}
 .triton-employee-preview .pv-layout{height:100%;display:grid;grid-template-rows:auto 1fr;overflow:hidden}
 .triton-employee-preview .pv-banner{padding:15px 20px;background:#fff5d5;color:#553b08;border-bottom:1px solid #e4c979;display:flex;align-items:center;justify-content:space-between;gap:15px}.triton-employee-preview .pv-banner p{font-size:13px;line-height:1.4;margin-top:4px;color:#664d1c}
 .triton-employee-preview button{font:inherit;cursor:pointer;padding:9px 12px;border:1px solid #aebfd0;color:#17395a;background:#fff;border-radius:6px;text-align:left}.triton-employee-preview button:hover{background:#e3eef9}.triton-employee-preview .pv-exit{background:#254f7c;color:#fff;border-color:#254f7c;white-space:nowrap;font-weight:700}
 .triton-employee-preview .pv-body{display:grid;grid-template-columns:250px minmax(0,1fr);min-height:0;overflow:hidden}.triton-employee-preview .pv-nav{background:#152946;color:#e6effc;padding:18px 12px;overflow:auto;display:flex;flex-direction:column;gap:5px}.triton-employee-preview .pv-brand{font-size:17px;font-weight:750;padding:3px 10px 14px;border-bottom:1px solid #45617d;margin-bottom:7px}.triton-employee-preview .pv-nav button{background:transparent;border-color:transparent;color:#eaf3ff;line-height:1.35;font-size:14px;padding:11px 12px}.triton-employee-preview .pv-nav button:hover,.triton-employee-preview .pv-nav button[aria-current=page]{background:#294d76;border-color:#456f9b}
 .triton-employee-preview .pv-main{min-width:0;overflow:auto;padding:24px;display:flex;flex-direction:column;gap:17px}.triton-employee-preview .pv-top{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap}.triton-employee-preview .pv-top small{color:#536b82}.triton-employee-preview .pv-tabs{background:white;border:1px solid #d3deeb;border-radius:8px;display:flex;gap:5px;overflow-x:auto;padding:6px}.triton-employee-preview .pv-tabs button{white-space:nowrap;border-color:transparent;background:transparent;font-size:14px}.triton-employee-preview .pv-tabs button[aria-pressed=true]{background:#ddebfa;color:#124c87;border-bottom:3px solid #3679bf;font-weight:700}
 .triton-employee-preview .pv-card{background:white;border:1px solid #cbd9e7;border-radius:9px;padding:16px;display:grid;gap:10px;line-height:1.5}.triton-employee-preview .pv-help{font-size:14px;color:#536b82}.triton-employee-preview .pv-good{color:#156443;font-weight:700}.triton-employee-preview .pv-warn{color:#8b5411;font-weight:700}.triton-employee-preview .pv-label{font-size:13px;color:#526c85;font-weight:650}.triton-employee-preview .pv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:8px}.triton-employee-preview .pv-check{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #e0e8f0;padding:9px 0;font-size:13px}.triton-employee-preview .pv-check span:last-child{font-weight:700;white-space:nowrap}.triton-employee-preview .pv-check .pv-muted{color:#64748b}
 @media(max-width:660px){.triton-employee-preview .pv-body{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.triton-employee-preview .pv-nav{padding:8px;flex-direction:row;overflow-x:auto}.triton-employee-preview .pv-nav button{white-space:nowrap}.triton-employee-preview .pv-brand{display:none}.triton-employee-preview .pv-main{padding:14px}.triton-employee-preview .pv-banner{padding:12px}.triton-employee-preview h1{font-size:18px}}
 `;
 const layout=node(dialog,'div','','pv-layout'),banner=node(layout,'header','','pv-banner'),heading=node(banner,'div');
 node(heading,'h1','Impersonator diagnostics · '+(person.name||person.email));
 node(heading,'p','Saved permissions · signed in as Todd Humphrey · live data and changes disabled');
 btn(banner,'Exit preview',()=>dialog.close(),'pv-exit');
 const body=node(layout,'div','','pv-body'),nav=node(body,'nav','','pv-nav'),main=node(body,'main','','pv-main');
 nav.setAttribute('aria-label','Employee preview navigation');node(nav,'div','TRITON MANAGEMENT PORTAL','pv-brand');
 let selected=model.routes.find(route=>visible.some(m=>m.route===route))||visible[0]?.route||'',tab='',display='employee';
 const navButtons=new Map();
 const redraw=()=>{
   if(signal.aborted||!isCurrent()){dialog.close();return;}
   main.replaceChildren();for(const [key,b] of navButtons){if((display==='employee'&&key===selected)||(display==='diagnostics'&&key==='diagnostics'))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
   const top=node(main,'div','','pv-top');
   const title=node(top,'div');node(title,'h2',display==='diagnostics'?'Permission diagnostics':visible.find(x=>x.route===selected)?.label||'No assigned modules');
   node(title,'small',person.email+' · saved grants checked '+new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/New_York'}).format(checkedAt)+' ET');
   if(display==='diagnostics'){
      const summary=node(main,'section','','pv-card');node(summary,'h3','Portal access');node(summary,'p',model.grants.length+' granted views across '+visible.length+' navigation entries.','pv-good');node(summary,'p','This checks saved portal permissions, not the employee’s Microsoft sign-in token or Conditional Access.','pv-help');
      for(const mod of model.modules){const card=node(main,'section','','pv-card');node(card,'h3',mod.label);for(const t of mod.tabs){const r=node(card,'div','','pv-check');node(r,'span',t.label);node(r,'span',t.allowed?'Granted':'Not granted',t.allowed?'pv-good':'pv-muted');if(t.allowed&&Object.hasOwn(sharedFiles,t.key)){const q=node(card,'p',sourceStatus[t.key]||'File access not verified.','pv-help');}}}
      const protectedCard=node(main,'section','','pv-card');node(protectedCard,'h3','Owner-only functions');for(const label of model.protectedRoutes){const r=node(protectedCard,'div','','pv-check');node(r,'span',label);node(r,'span','Not available','pv-muted');}return;
   }
   const mod=visible.find(x=>x.route===selected);if(!mod)return;
   const allowed=mod.tabs.filter(t=>t.allowed);if(!allowed.some(t=>t.key===tab))tab=allowed[0]?.key||'';
   const strip=node(main,'div','','pv-tabs');strip.setAttribute('aria-label','Visible module tabs');
   for(const t of allowed){const b=btn(strip,t.label,()=>{tab=t.key;redraw();});b.setAttribute('aria-pressed',String(t.key===tab));}
   const entry=allowed.find(t=>t.key===tab);if(!entry)return;
   const panel=node(main,'section','','pv-card');node(panel,'h3',entry.label);node(panel,'p','Visible to this employee','pv-good');node(panel,'p',descriptions[tab]||'This view is granted in the portal. Microsoft still controls access to its underlying records.','pv-help');
   if(Object.hasOwn(sharedFiles,tab)){node(panel,'span','Microsoft file sharing','pv-label');node(panel,'p',sourceStatus[tab]||'File access not verified.','pv-help');}
   const hidden=mod.tabs.filter(t=>!t.allowed);if(hidden.length){const card=node(main,'section','','pv-card');node(card,'h3','Hidden from employee');for(const t of hidden){const r=node(card,'div','','pv-check');node(r,'span',t.label);node(r,'span','Not granted','pv-muted');}}
   const hint=node(main,'section','','pv-card');node(hint,'p','This is a navigation and permission simulation, not a copy of the employee’s live records, device, browser, or Microsoft sign-in. Use Permission diagnostics to identify missing grants.','pv-help');
 };
 for(const m of visible)navButtons.set(m.route,btn(nav,m.label,()=>{selected=m.route;tab='';display='employee';redraw();}));
 navButtons.set('diagnostics',btn(nav,'Permission diagnostics',()=>{display='diagnostics';redraw();}));
 const close=()=>{if(dialog.open)dialog.close();else dialog.remove();};
 signal.addEventListener('abort',close,{once:true});
 dialog.addEventListener('close',()=>{signal.removeEventListener('abort',close);dialog.remove();},{once:true});
 document.body.append(dialog);dialog.showModal();redraw();return dialog;
}
