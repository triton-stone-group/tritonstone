import {normalizeZip,lookupZip,getWeather} from './weather.mjs?v=270101e';
const FILE='Triton Portal Dashboard Preferences.json';
const PATH='https://graph.microsoft.com/v1.0/me/drive/root:/'+encodeURIComponent(FILE);
const catalog=[
 ['quick','Quick Access','Personalized visual launcher for your assigned modules.'],
 ['recent','Recently Opened','Return to modules opened during this session.'],
 ['priorities','My Priorities','Personal action items that sync across devices.'],
 ['assigned','Assigned Work','Open tasks assigned to you from the portal Task Tracker.'],
 ['clock','Local Time','Your local time, date and time zone.'],
 ['assets','Equipment tools','Optional direct equipment lookup and location shortcuts.'],
 ['work','Work & Resources','Additional assigned modules not already pinned in Quick Access.'],
 ['operations','Operations Overview','The existing IT metrics and operational alerts (owner only).']
];
export const defaultLayout=()=>[{id:'quick',wide:true},{id:'priorities',wide:false}];
// Stable keys: permissions still come from the authenticated route list, not saved preferences.
const moduleDefinitions=[
 ['assets','Asset Management',0,'Asset Management'],
 ['inventory','Inventory',1,'Inventory'],
 ['employee','Employee Setup',2,'Employee Onboarding & Offboarding'],
 ['shipments','Shipment Tracker',3,'Shipment Tracker'],
 ['security','Security Training',4,'KnowBe4'],
 ['contracts','Contracts',5,'Contract Management'],
 ['crm','Rock-It CRM',6,'Rock-It CRM'],
 ['tasks','Task Tracker',7,'Task Tracker'],
 ['it','IT Operations Center',8,'IT Operations Center'],
 ['hr','Triton HR',9,'HR: Overview']
];
const moduleIds=new Set(moduleDefinitions.map(([id])=>id));
export function cleanPins(value){
 if(value==null||!Array.isArray(value))return null;
 return [...new Set(value.filter(x=>typeof x==='string'&&moduleIds.has(x)))];
}
export function moduleCards(links=[]){
 return moduleDefinitions.flatMap(([id,label,scene,route])=>{
  const direct=links.find(l=>l.route===route);
  const link=direct||(id==='assets'?links.find(l=>l.route==='Device Inventory'):id==='hr'?links.find(l=>l.route.startsWith('HR: ')):null);
  return link?[{id,label,scene,route:link.route,open:link.open}]:[];
 });
}
export function visibleCards(cards,pins){
 const clean=cleanPins(pins);if(clean===null)return cards;
 return clean.flatMap(id=>cards.filter(c=>c.id===id));
}
// Compare the actual destination callback so separately routed equipment views stay available.
export function remainingShortcuts(links,pinned,group){
 const shown=new Set(pinned.map(card=>card.open));
 return links.filter(link=>link.group===group&&!shown.has(link.open));
}
export function mergePins(selected,previous,allowed){
 const desired=cleanPins(selected)||[];
 return [...desired.filter(id=>allowed.includes(id)),...(cleanPins(previous)||[]).filter(id=>!allowed.includes(id))];
}
export function cleanPriorities(value){
 const seen=new Set();return (Array.isArray(value)?value:[]).filter(x=>x&&typeof x.id==='string'&&x.id.length<=80&&typeof x.text==='string'&&x.text.trim()&&!seen.has(x.id)&&seen.add(x.id)).slice(0,50).map(x=>({id:x.id,text:x.text.trim().slice(0,160),done:x.done===true}));
}
export function migrateLayout(version,widgets){
 const layout=cleanLayout(widgets);if(version>=3)return layout;
 // Replace the old default, but preserve intentional ordering and optional widgets.
 const legacy=widgets.map(w=>w?.id).join(',');if(['quick,recent','quick,recent,weather'].includes(legacy)&&widgets.every(w=>w.id==='weather'||w.wide!==true))return defaultLayout();
 return layout;
}
export function firstName(identity={}){
 const claims=identity.idTokenClaims||{};
 const name=String(claims.given_name||identity.name||'').trim();
 if(name&&name.includes(','))return name.split(',').at(-1).trim().split(/\s+/)[0]||'';
 return name.split(/\s+/)[0]||'';
}
export function greeting(identity,now=new Date()){
 const hour=now.getHours();
 const part=hour<12?'morning':hour<17?'afternoon':'evening';
 const name=firstName(identity);
 return 'Good '+part+(name?', '+name:'')+'!';
}
export function cleanLayout(value,allowed=catalog.map(([id])=>id)){
 if(!Array.isArray(value))return defaultLayout().filter(w=>allowed.includes(w.id));
 const seen=new Set();
 return value.filter(w=>w&&allowed.includes(w.id)&&!seen.has(w.id)&&seen.add(w.id))
 .map(w=>({id:w.id,wide:w.id==='operations'||w.id==='quick'||w.wide===true}));
}
export function availableWidgets({links,owner,loadAssigned}){
 return catalog.filter(([id])=>id==='assets'?links.some(x=>x.group==='assets'):id==='work'?links.some(x=>x.group==='work'):id==='operations'?owner:id==='assigned'?!!loadAssigned:true);
}
export async function readLayout(token,signal,request=fetch,employeeId=null){
 // The preview reads only the selected employee's own preference file, using existing delegated access.
 if(employeeId!==null&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(employeeId))throw Error('Invalid employee identity');
 const path=employeeId===null?PATH:'https://graph.microsoft.com/v1.0/users/'+encodeURIComponent(employeeId)+'/drive/root:/'+encodeURIComponent(FILE);
 const res=await request(path,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});
 if(res.status===404)return {layout:defaultLayout(),etag:null,weatherZip:'',priorities:[],quickPins:null};
 if(!res.ok)throw Error('OneDrive returned '+res.status);
 const file=await res.json(),url=file['@microsoft.graph.downloadUrl'];
 if(file.name!==FILE||!file.file||!file.eTag||!url||new URL(url).protocol!=='https:')throw Error('Unrecognized preferences file');
 const response=await request(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});
 if(!response.ok)throw Error('Preferences download failed');
 const data=await response.json();
 if(![1,2,3,4].includes(data.version)||!Array.isArray(data.widgets))throw Error('Unrecognized preferences format');
 return {layout:migrateLayout(data.version,data.widgets),etag:file.eTag,weatherZip:normalizeZip(data.weatherZip),priorities:cleanPriorities(data.priorities),quickPins:cleanPins(data.quickPins)};
}
export async function writeLayout(token,widgets,etag,signal,request=fetch,weatherZip='',priorities=[],quickPins=null){
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 if(etag)headers['If-Match']=etag;else headers['If-None-Match']='*';
 const res=await request(PATH+':/content'+(etag?'':'?@microsoft.graph.conflictBehavior=fail'),{
  method:'PUT',headers,body:JSON.stringify({version:4,widgets:cleanLayout(widgets),weatherZip:normalizeZip(weatherZip),priorities:cleanPriorities(priorities),quickPins:cleanPins(quickPins)}),signal
 });
 if([409,412].includes(res.status))throw Error('Your dashboard changed on another device. Reload the dashboard before saving again.');
 if(!res.ok)throw Error('Microsoft could not save your layout ('+res.status+'). Try again.');
 const item=await res.json();
 if(!item.eTag)throw Error('OneDrive did not confirm the save. Reload to check your layout.');
 return item.eTag;
}
export async function getDashboardToken(client,account,write,isCurrent){
 if(!isCurrent())throw Error('A current personal portal session is required.');
 const scope=write?'Files.ReadWrite':'Files.Read';
 let result;
 try{result=await client.acquireTokenSilent({scopes:[scope],account})}
 catch(error){
  if(write)throw Error('Your existing Microsoft session could not authorize the save. Sign out and back in, then retry. No new permission has been requested.');
  throw error;
 }
 if(!isCurrent()||result.account?.homeAccountId!==account.homeAccountId||!result.accessToken)throw Error('Choose the same Triton Microsoft account used to sign in.');
 return result.accessToken;
}
export function mountPersonalDashboard(host,{identity,owner=false,preview=false,links=[],reviewLinks=[],recent=[],sessionStart,getToken,signal,openOperations,loadAssigned,readPreview=null}){
 const d=host.ownerDocument;
 const el=(tag,value='',cls='')=>{const x=d.createElement(tag);x.textContent=value;if(cls)x.className=cls;return x};
 const append=(parent,tag,value='',cls='')=>{const x=el(tag,value,cls);parent.append(x);return x};
 const button=(parent,label,action,cls='')=>{const x=append(parent,'button',label,cls);x.type='button';x.onclick=action;return x};
 const page=append(host,'div','','pd-page');
 const hero=append(page,'header','','pd-hero'),hello=append(hero,'div','','pd-hello');
 hero.dataset.scene='night';
 const date=append(hello,'p','','pd-date'),title=append(hello,'h1');
 const weatherActions=append(hello,'div','','pd-weather-actions');
 const locationButton=button(weatherActions,'Set location',()=>editZip(),'pd-location');locationButton.disabled=true;locationButton.setAttribute('aria-haspopup','dialog');
 const weatherSummary=append(hello,'p','','pd-hero-weather');weatherSummary.hidden=true;weatherSummary.setAttribute('role','status');
 const weatherBody=append(hero,'div','','pd-banner-weather');weatherBody.hidden=true;
 const bar=append(page,'div','','pd-toolbar');
 const status=append(bar,'p','Loading your saved dashboard…','pd-status');status.setAttribute('role','status');
 const customize=button(bar,'+ Add widgets',()=>edit(),'pd-compact');customize.disabled=true;
 const grid=append(page,'div','','pd-grid');
 const catalog=availableWidgets({links,owner,loadAssigned}), ids=catalog.map(([id])=>id);
 let layout=defaultLayout(),etag=null,loaded=false,dialog,clockNodes=[],weatherZip='',weather=null,weatherMessage='',weatherRequest=null,weatherFetchedAt=0,weatherLoading=false,previewUnavailable=false,saving=false,priorities=[],priorityBody=null,assignedPromise=null,quickPins=null;
 const cards=moduleCards(links);
 const active=()=>!signal.aborted;
 const hourFormat=(at,timeZone)=>{try{return new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZone}).format(new Date(at))}catch{return ''}};
 function neutralScene(){const h=new Date().getHours();return h>=6&&h<18?'sun':'night'}
 function weatherLocationLabel(){
  return weather?weather.location.city+', '+weather.location.state+' · '+weatherZip:weatherZip||'Set location';
 }
 function weatherSource(){
  return (weather.observed?'Station observation':'Hourly forecast')+(Number.isFinite(weather.asOf)?' · '+hourFormat(weather.asOf,weather.timeZone):'')+' · NWS'+(weatherMessage?' · Refresh unavailable':'');
 }
 function showForecast(){
  if(!weather||dialog?.open||!active())return;
  dialog=el('dialog','','pd-dialog pd-forecast-dialog');dialog.setAttribute('aria-label','Local weather and forecast');
  const head=append(dialog,'header','','pd-dialog-head');append(head,'h2','Local weather');button(head,'Close',()=>dialog.close());
  append(dialog,'p',weatherLocationLabel(),'pd-forecast-location');
  const current=append(dialog,'div','','pd-forecast-current');
  append(current,'strong',weather.temperature+'°F');append(current,'span',weather.description);
  const detail=append(dialog,'div','','pd-forecast-stats');
  for(const [name,value] of [['Wind',weather.wind],['Humidity',weather.humidity],['Precipitation chance',weather.rain]])if(value!=null&&value!==''){const item=append(detail,'div');append(item,'span',name);append(item,'strong',value)}
  if(weather.upcoming.length){
   append(dialog,'h3','Hourly forecast','pd-forecast-heading');
   const forecast=append(dialog,'div','','pd-forecast-list');
   for(const f of weather.upcoming){
    const item=append(forecast,'div','','pd-forecast-row');append(item,'span',hourFormat(f.at,weather.timeZone),'pd-forecast-time');append(item,'strong',f.temperature+'°F');append(item,'span',f.description,'pd-forecast-condition');append(item,'span',f.precip==null?'—':f.precip+'% precip.','pd-forecast-precip');
   }
  }else append(dialog,'p','Hourly forecast is currently unavailable.','pd-muted');
  append(dialog,'small',weatherSource(),'pd-weather-source');
  if(weatherMessage)append(dialog,'p',weatherMessage,'pd-muted');
  d.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 }
 function updateWeatherDisplay(){
  hero.dataset.scene=weather?.scene||neutralScene();
  weatherSummary.hidden=!previewUnavailable;
  weatherSummary.textContent=previewUnavailable?'Weather preferences unavailable in this preview.':'';
  locationButton.hidden=previewUnavailable;
  const location=weatherLocationLabel();
  locationButton.replaceChildren();
  append(locationButton,'span',location,'pd-location-label');
  append(locationButton,'span','✎','pd-location-edit').setAttribute('aria-hidden','true');
  locationButton.setAttribute('aria-label',weatherZip?'Edit weather location: '+location:'Set weather location');
  locationButton.title=weatherZip?'Edit weather location':'Set weather location';
  weatherBody.replaceChildren();weatherBody.hidden=!weatherZip||previewUnavailable;
  if(weatherBody.hidden)return;
  if(!weather){
   append(weatherBody,'span',weatherLoading?'Loading weather…':weatherMessage?'Weather unavailable':'Loading weather…','pd-weather-state');
   if(weatherMessage&&!weatherLoading)button(weatherBody,'Retry',()=>void refreshWeather(true),'pd-weather-retry');
   return;
  }
  const forecast=button(weatherBody,'',showForecast,'pd-weather-trigger');
  forecast.setAttribute('aria-label',weather.temperature+' degrees Fahrenheit, '+weather.description+'. Open weather forecast');
  forecast.setAttribute('aria-haspopup','dialog');
  forecast.title='Open local weather forecast';
  append(forecast,'strong',weather.temperature+'°','pd-weather-temp').setAttribute('aria-hidden','true');
  const summary=append(forecast,'span','','pd-weather-now');
  append(summary,'span',weather.description,'pd-weather-condition');
  const action=append(summary,'span','Forecast','pd-weather-open');append(action,'span','›','pd-weather-chevron').setAttribute('aria-hidden','true');
  if(weatherMessage)append(weatherBody,'small','Last available update · '+hourFormat(weather.asOf,weather.timeZone),'pd-weather-source pd-weather-stale');
 }
 async function refreshWeather(force=false,resolved=null){
  if(!weatherZip||!active()||(!force&&Date.now()-weatherFetchedAt<30*60*1000))return;
  weatherRequest?.abort();const controller=new AbortController();weatherRequest=controller;const combined=AbortSignal.any([signal,controller.signal]);const zip=weatherZip;weatherFetchedAt=Date.now();weatherLoading=true;weatherMessage=weather?'':'Loading local weather…';updateWeatherDisplay();
  try{const place=resolved||await lookupZip(zip,combined);const result=await getWeather(place,combined);if(!active()||controller.signal.aborted||zip!==weatherZip)return;weather=result;weatherMessage='';}
  catch{if(!active()||controller.signal.aborted)return;weatherMessage=weather?'Weather refresh unavailable; showing the last successful update.':'Local weather is unavailable. Try again shortly.';}
  if(active()&&!controller.signal.aborted){weatherLoading=false;updateWeatherDisplay();}
 }
 const refreshTimer=setInterval(()=>{if(!d.hidden)void refreshWeather()},30*60*1000);
 const resumeWeather=()=>{if(!d.hidden)void refreshWeather()};d.addEventListener('visibilitychange',resumeWeather);
 function time(){
  const now=new Date();
  title.textContent=greeting(identity,now);
  date.textContent=now.toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  for(const [clock,zone] of clockNodes){
   clock.textContent=now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
   zone.textContent=Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_',' ');
  }
 }
 time();const timer=setInterval(time,30000);
 signal.addEventListener('abort',()=>{clearInterval(timer);clearInterval(refreshTimer);weatherRequest?.abort();d.removeEventListener('visibilitychange',resumeWeather);if(dialog?.open)dialog.close()},{once:true});
 const label=id=>catalog.find(x=>x[0]===id)?.[1]||id;
 function shortcuts(card,items,compact=false){
  const list=append(card,'div','','pd-shortcuts');
  const addItems=(shown)=>{list.replaceChildren();for(const item of shown)button(list,item.label,item.open,'pd-shortcut');};
  addItems(compact?items.slice(0,6):items);
  if(compact&&items.length>6){let expanded=false;const more=button(card,'All '+items.length+' shortcuts',()=>{expanded=!expanded;addItems(expanded?items:items.slice(0,6));more.textContent=expanded?'Show fewer':'All '+items.length+' shortcuts';},'pd-link');}
  if(!items.length)append(card,'p','No modules are currently assigned.','pd-muted');
 }
 function launchCards(card){
  const head=append(card,'div','','pd-launcher-head');append(head,'h2','Quick Access');
  {const control=button(head,'Customize Quick Access',()=>editQuick(),'pd-compact pd-customize-quick');control.disabled=preview||!loaded;}
  const modules=visibleCards(cards,quickPins);const list=append(card,'div','','pd-module-grid');
  for(const item of modules){
   const tile=button(list,'',()=>item.open(),'pd-module-card');tile.dataset.module=item.id;
   const picture=append(tile,'span','','pd-module-picture');picture.dataset.scene=String(item.scene);picture.setAttribute('aria-hidden','true');
   const caption=append(tile,'span','','pd-module-caption');append(caption,'strong',item.label);append(caption,'span','›','pd-module-arrow').setAttribute('aria-hidden','true');
  }
  if(!modules.length)append(card,'p',cards.length?'No modules pinned. Customize Quick Access to add modules.':'No modules are currently assigned.','pd-muted');
 }
 function editQuick(){
  if(!loaded||preview||dialog?.open||saving)return;
  let draft=visibleCards(cards,quickPins).map(c=>c.id),restoreDefault=false;
  dialog=el('dialog','','pd-dialog pd-quick-dialog');dialog.setAttribute('aria-label','Customize Quick Access');
  const head=append(dialog,'header','','pd-dialog-head');append(head,'h2','Customize Quick Access');button(head,'Close',()=>dialog.close());
  const list=append(dialog,'div','','pd-edit-list pd-quick-list'),feedback=append(dialog,'p','','pd-muted');feedback.setAttribute('role','status');
  const foot=append(dialog,'footer','','pd-dialog-foot');
  button(foot,'Reset to all modules',()=>{draft=cards.map(c=>c.id);restoreDefault=true;renderPins()});
  const save=button(foot,'Save Quick Access',async()=>{
   if(saving)return;saving=true;save.disabled=true;feedback.textContent='Saving preferences…';
   try{
    const next=restoreDefault?null:mergePins(draft,quickPins,cards.map(c=>c.id));
    if(!await persist(layout,weatherZip,priorities,next))return;draw();dialog.close();
   }catch(error){if(active())feedback.textContent=error.message||'Unable to save Quick Access.';}finally{saving=false;save.disabled=false;}
  },'pd-primary');
  function renderPins(){
   list.replaceChildren();const ordered=[...draft.map(id=>cards.find(c=>c.id===id)),...cards.filter(c=>!draft.includes(c.id))].filter(Boolean);
   for(const item of ordered){
    const row=append(list,'div','','pd-edit-row pd-quick-row');const copy=append(row,'label','','pd-pin-label');
    const input=append(copy,'input');input.type='checkbox';input.checked=draft.includes(item.id);input.setAttribute('aria-label','Pin '+item.label);
    const pic=append(copy,'span','','pd-pin-picture');pic.dataset.scene=String(item.scene);pic.setAttribute('aria-hidden','true');append(copy,'strong',item.label);
    input.onchange=()=>{restoreDefault=false;if(input.checked)draft.push(item.id);else draft=draft.filter(x=>x!==item.id);renderPins();};
    const index=draft.indexOf(item.id);
    if(index>=0){const actions=append(row,'div','','pd-edit-actions');
     const up=button(actions,'↑',()=>{restoreDefault=false;[draft[index-1],draft[index]]=[draft[index],draft[index-1]];renderPins()});up.disabled=index===0;up.setAttribute('aria-label','Move '+item.label+' up');
     const down=button(actions,'↓',()=>{restoreDefault=false;[draft[index+1],draft[index]]=[draft[index],draft[index+1]];renderPins()});down.disabled=index===draft.length-1;down.setAttribute('aria-label','Move '+item.label+' down');
    }
   }
  }
  renderPins();d.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 }
 function equipmentLookup(card){
  const equipment=links.find(l=>l.label==='Equipment'&&l.route==='Device Inventory');if(!equipment)return;
  const form=append(card,'form','','pd-equipment-form');const input=append(form,'input');input.type='search';input.maxLength=120;input.placeholder='Asset tag, serial, model or employee';input.setAttribute('aria-label','Find equipment');input.required=true;const submit=button(form,'Find',()=>{},'pd-compact');submit.type='submit';form.onsubmit=e=>{e.preventDefault();const term=input.value.trim();if(term)equipment.open(term);};
 }
 function drawPriorities(){
  if(!priorityBody)return;
  priorityBody.replaceChildren();
  const pending=priorities.filter(x=>!x.done),done=priorities.filter(x=>x.done);
  append(priorityBody,'small',pending.length+' open'+(done.length?' · '+done.length+' completed':''),'pd-muted');
  const feedback=append(priorityBody,'p','','pd-feedback');feedback.setAttribute('role','status');
  const list=append(priorityBody,'ul','','pd-priority-list');
  async function change(next){if(saving||!loaded||preview)return;saving=true;for(const b of priorityBody.querySelectorAll('button,input'))b.disabled=true;customize.disabled=locationButton.disabled=true;feedback.textContent='Saving…';try{if(await persist(layout,weatherZip,next))drawPriorities();}catch(e){if(active())feedback.textContent=e.message||'Could not save. Try again.';}finally{saving=false;customize.disabled=locationButton.disabled=false;if(active()){for(const b of priorityBody.querySelectorAll('button,input'))b.disabled=preview||!loaded;}}}
  for(const item of [...pending,...done]){
   const li=append(list,'li','','pd-priority'+(item.done?' done':''));
   const toggle=button(li,item.done?'✓':'○',()=>void change(priorities.map(x=>x.id===item.id?{...x,done:!x.done}:x)),'pd-check');toggle.setAttribute('aria-label',(item.done?'Reopen ':'Complete ')+item.text);toggle.disabled=preview||!loaded;append(li,'span',item.text);
   const remove=button(li,'×',()=>void change(priorities.filter(x=>x.id!==item.id)),'pd-remove');remove.setAttribute('aria-label','Remove '+item.text);remove.disabled=preview||!loaded;
  }
  if(!priorities.length)append(priorityBody,'p','Add an action item to keep your important work in sight.','pd-muted');
  {const form=append(priorityBody,'form','','pd-priority-form');const input=append(form,'input');input.type='text';input.maxLength=160;input.required=true;input.placeholder='Add a priority…';input.setAttribute('aria-label','New priority');const add=button(form,'Add',()=>{},'pd-compact');add.type='submit';input.disabled=add.disabled=preview||!loaded;form.onsubmit=e=>{e.preventDefault();const value=input.value.trim();if(!value)return;if(priorities.length>=50){feedback.textContent='Remove completed items before adding more.';return;}void change([...priorities,{id:crypto.randomUUID(),text:value,done:false}]);};if(done.length)button(priorityBody,'Clear completed',()=>void change(pending),'pd-link').disabled=preview||!loaded;}
 }
 function drawAssigned(card){
  const body=append(card,'div','','pd-assigned');const link=links.find(x=>x.route==='Task Tracker');
  append(body,'small','Loading assigned work…','pd-muted');
  if(!assignedPromise)assignedPromise=loadAssigned().catch(()=>null);
  void assignedPromise.then(result=>{if(!active()||!body.isConnected)return;body.replaceChildren();if(!result){append(body,'p','Assigned work unavailable. Open Task Tracker to review.','pd-muted');}else{
   append(body,'strong',result.total+' open · '+result.overdue+' overdue','pd-work-count');
   for(const task of result.items){const row=append(body,'div','','pd-task-row');append(row,'span',task.title);append(row,'small',task.due||'No due date');}
   if(!result.total)append(body,'p','No open tasks assigned to your account.','pd-muted');
  }if(link)button(body,'Open Task Tracker',link.open,'pd-link');});
 }
 function draw(){
  grid.replaceChildren();clockNodes=[];priorityBody=null;
  const visible=cleanLayout(layout,ids);
  const pinned=visible.some(w=>w.id==='quick')?visibleCards(cards,quickPins):[];
  const workLinks=remainingShortcuts(links,pinned,'work'),assetLinks=remainingShortcuts(links,pinned,'assets');
  if(reviewLinks.length){
   const queue=append(grid,'article','','pd-widget pd-wide pd-review-queue');
   append(queue,'h2','IT review queues');
   const list=append(queue,'div','','pd-review-links');
   for(const item of reviewLinks){const b=button(list,'',item.open,'pd-review-link');const copy=append(b,'span','','pd-review-copy');append(copy,'strong',item.label);append(copy,'small',item.description);append(b,'span','›','pd-module-arrow').setAttribute('aria-hidden','true');}
  }
  for(const widget of visible){
   if(widget.id==='work'&&!workLinks.length)continue;
   if(widget.id==='assets'&&!assetLinks.length&&!links.some(l=>l.label==='Equipment'&&l.route==='Device Inventory'))continue;
   const card=append(grid,'article','','pd-widget'+(widget.wide?' pd-wide':''));
   card.dataset.widget=widget.id;
   if(widget.id!=='quick')append(card,'h2',label(widget.id));
   if(widget.id==='quick'){card.classList.add('pd-launcher','pd-wide');launchCards(card);}
   if(widget.id==='priorities'){priorityBody=append(card,'div','','pd-priorities');drawPriorities();}
   if(widget.id==='assigned'&&loadAssigned)drawAssigned(card);
   if(widget.id==='assets'){equipmentLookup(card);if(assetLinks.length)shortcuts(card,assetLinks);}
   if(widget.id==='work')shortcuts(card,workLinks);
   if(widget.id==='recent'){
    if(preview){append(card,'p','Employee session activity is not available in this read-only preview.','pd-muted');continue;}
    const ordered=recent.filter(x=>links.some(link=>link.route===x.route)).slice(0,5);
    const list=append(card,'ul','','pd-activity');
    for(const item of ordered){const row=append(list,'li');const l=links.find(link=>link.route===item.route);button(row,l.label,l.open,'pd-link');append(row,'small',new Date(item.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))}
    const row=append(list,'li');append(row,'span','Portal session started');append(row,'small',new Date(sessionStart||Date.now()).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}));
    append(card,'small','Activity from this session.','pd-muted');
   }
   if(widget.id==='clock'){clockNodes.push([append(card,'strong','','pd-clock'),append(card,'p','','pd-muted')]);}
   if(widget.id==='operations'&&owner)button(card,'Open operations overview',()=>openOperations(),'pd-primary');
  }
  if(!grid.childElementCount)append(grid,'p','Your dashboard is empty. Add a widget to get started.','pd-muted');
  time();updateWeatherDisplay();
 }
 async function persist(next,zip,nextPriorities=priorities,nextPins=quickPins){
  const token=await getToken(true);if(!active())return false;
  etag=await writeLayout(token,next,etag,signal,fetch,zip,nextPriorities,nextPins);if(!active())return false;
  layout=next;weatherZip=zip;priorities=cleanPriorities(nextPriorities);quickPins=cleanPins(nextPins);status.textContent='Layout saved · synced to your Microsoft account.';return true;
 }
 function editZip(){
  if(!loaded||preview||dialog?.open||saving)return;
  dialog=el('dialog','','pd-dialog pd-zip-dialog');dialog.setAttribute('aria-label','Weather location');
  const head=append(dialog,'header','','pd-dialog-head');append(head,'h2','Weather location');button(head,'Close',()=>dialog.close());
  const form=append(dialog,'form','','pd-zip-form');const label=append(form,'label','U.S. ZIP code');label.htmlFor='pd-zip';const input=append(form,'input');input.id='pd-zip';input.type='text';input.inputMode='numeric';input.autocomplete='postal-code';input.maxLength=5;input.pattern='[0-9]{5}';input.required=true;input.placeholder='Enter ZIP code';input.value=weatherZip;
  append(form,'p','Your ZIP is saved privately with your dashboard. Only the ZIP is sent to the lookup service, and its estimated coordinates to the weather service. No GPS or Microsoft location permission is used.','pd-muted');
  const feedback=append(form,'p','','pd-muted');feedback.setAttribute('role','status');const actions=append(form,'div','','pd-dialog-foot');
  const clear=button(actions,'Clear location',()=>void saveZip(''));clear.disabled=!weatherZip;const save=button(actions,'Save ZIP',()=>{},'pd-primary');save.type='submit';
  async function saveZip(zip){if(saving)return;saving=true;save.disabled=clear.disabled=true;feedback.textContent='Saving your location…';try{let place=null;if(zip){zip=normalizeZip(zip);if(!zip)throw Error('Enter a five-digit U.S. ZIP code.');place=await lookupZip(zip,signal);}if(!active())return;const previous=weatherZip;if(!await persist(layout,zip))return;if(previous!==zip){weatherRequest?.abort();weather=null;weatherFetchedAt=0;weatherLoading=false;weatherMessage='';}updateWeatherDisplay();dialog.close();if(zip)void refreshWeather(true,place);}catch(error){if(active())feedback.textContent=error.message||'Unable to save the location.';}finally{saving=false;save.disabled=false;clear.disabled=!weatherZip;}}
  form.onsubmit=e=>{e.preventDefault();void saveZip(input.value)};
  d.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();input.focus();
 }
 function edit(){
  if(!loaded||preview||dialog?.open||saving)return;
  let draft=structuredClone(cleanLayout(layout,ids));
  dialog=el('dialog','','pd-dialog');dialog.setAttribute('aria-label','Customize dashboard');
  const header=append(dialog,'header','','pd-dialog-head');append(header,'h2','Customize dashboard');button(header,'Close',()=>dialog.close());
  const list=append(dialog,'div','','pd-edit-list');
  const feedback=append(dialog,'p','','pd-muted');feedback.setAttribute('role','status');
  const foot=append(dialog,'footer','','pd-dialog-foot');button(foot,'Reset to default',()=>{draft=defaultLayout();renderEditor()});
  const save=button(foot,'Save layout',async()=>{
   if(saving)return;saving=true;save.disabled=true;feedback.textContent='Saving to your work OneDrive…';
   try{
    // Write only this user's preferences; never write company records.
    const next=cleanLayout(draft,ids);
    // Keep temporarily unavailable saved widgets without exposing them.
    const persisted=[...next,...layout.filter(w=>!ids.includes(w.id))];
    if(!await persist(persisted,weatherZip))return;
    draw();dialog.close();
   }catch(error){if(active())feedback.textContent=error.message||'Unable to save your layout.';}
   finally{saving=false;save.disabled=false;}
  },'pd-primary');
  function renderEditor(){
   list.replaceChildren();
   const ordered=[...draft.map(w=>catalog.find(x=>x[0]===w.id)),...catalog.filter(([id])=>!draft.some(w=>w.id===id))].filter(Boolean);
   for(const [id,name,description] of ordered){
    const row=append(list,'div','','pd-edit-row');
    const copy=append(row,'div');append(copy,'strong',name);append(copy,'small',description);
    const actions=append(row,'div','','pd-edit-actions');
    const index=draft.findIndex(w=>w.id===id);row.dataset.selected=String(index>=0);
    if(index<0)button(actions,'+ Add',()=>{draft.push({id,wide:id==='operations'||id==='quick'});renderEditor()});
    else{
     if(id!=='operations'&&id!=='quick')button(actions,draft[index].wide?'Half width':'Full width',()=>{draft[index].wide=!draft[index].wide;renderEditor()});
     const up=button(actions,'↑',()=>{[draft[index-1],draft[index]]=[draft[index],draft[index-1]];renderEditor()});up.disabled=index===0;up.setAttribute('aria-label','Move '+name+' up');
     const down=button(actions,'↓',()=>{[draft[index],draft[index+1]]=[draft[index+1],draft[index]];renderEditor()});down.disabled=index===draft.length-1;down.setAttribute('aria-label','Move '+name+' down');
     const remove=button(actions,'×',()=>{draft.splice(index,1);renderEditor()});remove.setAttribute('aria-label','Remove '+name);
    }
   }
  }
  renderEditor();d.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 }
 draw();
 async function load(){
  try{
   const result=preview?(readPreview?await readPreview():null):await readLayout(await getToken(false),signal);
   if(!result)throw Error('Employee preferences unavailable');
   if(!active())return;
   layout=result.layout;etag=result.etag;weatherZip=result.weatherZip;priorities=result.priorities;quickPins=result.quickPins;loaded=true;previewUnavailable=preview&&!etag;draw();customize.disabled=locationButton.disabled=preview;if(weatherZip)void refreshWeather(true);
   status.textContent=preview?(etag?'Read-only employee preview · saved layout loaded':'Read-only employee preview · saved preferences not found or accessible; default layout shown'):etag?'Personal layout · synced to your Microsoft account.':'Default layout · add widgets to personalize it.';
  }catch{if(active()){previewUnavailable=preview;updateWeatherDisplay();status.textContent=preview?'Read-only employee preview · Microsoft did not provide saved preferences; default layout shown. ':'Your saved layout could not be loaded. Default widgets are shown. ';button(status,'Retry',()=>{status.textContent='Loading your saved dashboard…';void load()});}}
 }
 void load();
}
