import {normalizeZip,lookupZip,getWeather} from './weather.mjs?v=270101b';
const FILE='Triton Portal Dashboard Preferences.json';
const PATH='https://graph.microsoft.com/v1.0/me/drive/root:/'+encodeURIComponent(FILE);
const catalog=[
 ['quick','Quick Access','Open your assigned portal modules.'],
 ['recent','Recent Activity','See which modules you opened in this session.'],
 ['weather','Local Weather','Current conditions and a short forecast for your selected ZIP.'],
 ['clock','Local Time','Your local time, date and time zone.'],
 ['assets','Equipment & Locations','Shortcuts to assigned asset management views.'],
 ['work','Work & Resources','Shortcuts to the work modules you can access.'],
 ['operations','Operations Overview','The existing IT metrics and operational alerts (owner only).']
];
export const defaultLayout=()=>[{id:'quick',wide:false},{id:'recent',wide:false},{id:'weather',wide:true}];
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
 .map(w=>({id:w.id,wide:w.id==='operations'||w.wide===true}));
}
export function availableWidgets({links,owner}){
 return catalog.filter(([id])=>id==='assets'?links.some(x=>x.group==='assets'):id==='work'?links.some(x=>x.group==='work'):id==='operations'?owner:true);
}
export async function readLayout(token,signal,request=fetch){
 const res=await request(PATH,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});
 if(res.status===404)return {layout:defaultLayout(),etag:null,weatherZip:''};
 if(!res.ok)throw Error('OneDrive returned '+res.status);
 const file=await res.json(),url=file['@microsoft.graph.downloadUrl'];
 if(file.name!==FILE||!file.file||!file.eTag||!url||new URL(url).protocol!=='https:')throw Error('Unrecognized preferences file');
 const response=await request(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});
 if(!response.ok)throw Error('Preferences download failed');
 const data=await response.json();
 if(![1,2].includes(data.version)||!Array.isArray(data.widgets))throw Error('Unrecognized preferences format');
 const layout=cleanLayout(data.widgets);
 // Existing layouts gain the new widget once; version 2 preserves explicit removal.
 if(data.version===1&&!layout.some(w=>w.id==='weather'))layout.push({id:'weather',wide:true});
 return {layout,etag:file.eTag,weatherZip:normalizeZip(data.weatherZip)};
}
export async function writeLayout(token,widgets,etag,signal,request=fetch,weatherZip=''){
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 if(etag)headers['If-Match']=etag;else headers['If-None-Match']='*';
 const res=await request(PATH+':/content'+(etag?'':'?@microsoft.graph.conflictBehavior=fail'),{
  method:'PUT',headers,body:JSON.stringify({version:2,widgets:cleanLayout(widgets),weatherZip:normalizeZip(weatherZip)}),signal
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
export function mountPersonalDashboard(host,{identity,owner=false,preview=false,links=[],recent=[],sessionStart,getToken,signal,openOperations}){
 const d=host.ownerDocument;
 const el=(tag,value='',cls='')=>{const x=d.createElement(tag);x.textContent=value;if(cls)x.className=cls;return x};
 const append=(parent,tag,value='',cls='')=>{const x=el(tag,value,cls);parent.append(x);return x};
 const button=(parent,label,action,cls='')=>{const x=append(parent,'button',label,cls);x.type='button';x.onclick=action;return x};
 const page=append(host,'div','','pd-page');
 const hero=append(page,'header','','pd-hero'),hello=append(hero,'div','','pd-hello');
 hero.dataset.scene='night';
 const date=append(hello,'p','','pd-date'),title=append(hello,'h1');
 const weatherSummary=append(hello,'p','','pd-hero-weather');
 const tools=append(hero,'div','','pd-tools');
 const customize=button(tools,'+ Add widgets',()=>edit(),'pd-primary');customize.disabled=true;
 const locationButton=button(tools,'Set weather ZIP',()=>editZip(),'pd-secondary');locationButton.disabled=true;
 const status=append(page,'p','Loading your saved dashboard…','pd-status');status.setAttribute('role','status');
 const grid=append(page,'div','','pd-grid');
 const catalog=availableWidgets({links,owner}), ids=catalog.map(([id])=>id);
 let layout=defaultLayout(),etag=null,loaded=false,dialog,clockNodes=[],weatherZip='',weather=null,weatherMessage='',weatherBody=null,weatherRequest=null,weatherFetchedAt=0,weatherLoading=false,saving=false;
 const active=()=>!signal.aborted;
 const hourFormat=(at,timeZone)=>{try{return new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZone}).format(new Date(at))}catch{return ''}};
 function neutralScene(){const h=new Date().getHours();return h>=6&&h<18?'sun':'night'}
 function updateWeatherDisplay(){
  hero.dataset.scene=weather?.scene||neutralScene();
  weatherSummary.hidden=!weatherZip;
  weatherSummary.textContent=weather?weather.location.city+', '+weather.location.state+' · '+weather.temperature+'°F · '+weather.description:weatherZip?(weatherMessage||'Loading local weather…'):'';
  locationButton.textContent=weatherZip?'Change weather ZIP':'Set weather ZIP';
  if(!weatherBody)return;weatherBody.replaceChildren();
  if(!weather){append(weatherBody,'p',weatherZip?(weatherMessage||'Loading local weather…'):'Add your ZIP code for local conditions and a weather-inspired background.','pd-muted');if(!preview)button(weatherBody,weatherZip?'Change ZIP':'Set ZIP code',()=>editZip(),'pd-secondary');if(weatherZip&&weatherMessage&&!preview&&!weatherLoading)button(weatherBody,'Retry weather',()=>void refreshWeather(true),'pd-secondary');return;}
  const top=append(weatherBody,'div','','pd-weather-main');const value=append(top,'div');append(value,'p',weather.location.city+', '+weather.location.state+' '+weather.location.zip,'pd-weather-place');append(value,'strong',weather.temperature+'°F','pd-temperature');append(value,'p',weather.description,'pd-weather-condition');
  const info=append(top,'div','','pd-weather-details');for(const [label,valueText] of [['Wind',weather.wind],['Humidity',weather.humidity],['Chance of rain',weather.rain]])if(valueText){const row=append(info,'div');append(row,'small',label);append(row,'strong',valueText)}
  if(weather.upcoming.length){const strip=append(weatherBody,'div','','pd-forecast');for(const f of weather.upcoming){const cell=append(strip,'div');append(cell,'small',hourFormat(f.at,weather.timeZone));append(cell,'strong',f.temperature+'°');append(cell,'span',f.description)}}
  const bottom=append(weatherBody,'div','','pd-weather-foot');append(bottom,'small',(weather.observed?'Nearby station observation':'Current-hour forecast')+(Number.isFinite(weather.asOf)?' · '+hourFormat(weather.asOf,weather.timeZone):'')+' · National Weather Service');if(!preview)button(bottom,'Change ZIP',()=>editZip(),'pd-secondary');
  if(weatherMessage)append(weatherBody,'small',weatherMessage,'pd-muted');
 }
 async function refreshWeather(force=false,resolved=null){
  if(!weatherZip||preview||!active()||(!force&&Date.now()-weatherFetchedAt<30*60*1000))return;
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
 function shortcuts(card,items){
  const list=append(card,'div','','pd-shortcuts');
  for(const item of items)button(list,item.label,item.open,'pd-shortcut');
  if(!items.length)append(card,'p','No modules are currently assigned.','pd-muted');
 }
 function draw(){
  grid.replaceChildren();clockNodes=[];weatherBody=null;
  const visible=cleanLayout(layout,ids);
  for(const widget of visible){
   const card=append(grid,'article','','pd-widget'+(widget.wide?' pd-wide':''));
   card.dataset.widget=widget.id;
   append(card,'h2',label(widget.id));
   if(widget.id==='quick')shortcuts(card,links);
   if(widget.id==='assets')shortcuts(card,links.filter(x=>x.group==='assets'));
   if(widget.id==='work')shortcuts(card,links.filter(x=>x.group==='work'));
   if(widget.id==='recent'){
    const ordered=recent.filter(x=>links.some(link=>link.route===x.route)).slice(0,5);
    const list=append(card,'ul','','pd-activity');
    for(const item of ordered){const row=append(list,'li');append(row,'span',links.find(link=>link.route===item.route).label);append(row,'small',new Date(item.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))}
    const row=append(list,'li');append(row,'span','Portal session started');append(row,'small',new Date(sessionStart||Date.now()).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}));
    append(card,'small','Activity from this session.','pd-muted');
   }
   if(widget.id==='weather')weatherBody=append(card,'div','','pd-weather-body');
   if(widget.id==='clock'){clockNodes.push([append(card,'strong','','pd-clock'),append(card,'p','','pd-muted')]);}
   if(widget.id==='operations'&&owner)button(card,'Open operations overview',()=>openOperations(),'pd-primary');
  }
  if(!visible.length)append(grid,'p','Your dashboard is empty. Add a widget to get started.','pd-muted');
  time();updateWeatherDisplay();
 }
 async function persist(next,zip){
  const token=await getToken(true);if(!active())return false;
  etag=await writeLayout(token,next,etag,signal,fetch,zip);if(!active())return false;
  layout=next;weatherZip=zip;status.textContent='Layout saved · synced to your Microsoft account.';return true;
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
    const index=draft.findIndex(w=>w.id===id);
    if(index<0)button(actions,'+ Add',()=>{draft.push({id,wide:id==='operations'||id==='weather'});renderEditor()});
    else{
     if(id!=='operations')button(actions,draft[index].wide?'Half width':'Full width',()=>{draft[index].wide=!draft[index].wide;renderEditor()});
     const up=button(actions,'↑',()=>{[draft[index-1],draft[index]]=[draft[index],draft[index-1]];renderEditor()});up.disabled=index===0;up.setAttribute('aria-label','Move '+name+' up');
     const down=button(actions,'↓',()=>{[draft[index],draft[index+1]]=[draft[index+1],draft[index]];renderEditor()});down.disabled=index===draft.length-1;down.setAttribute('aria-label','Move '+name+' down');
     button(actions,'Remove',()=>{draft.splice(index,1);renderEditor()});
    }
   }
  }
  renderEditor();d.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 }
 draw();
 if(preview){status.textContent='Read-only employee preview · default layout';customize.hidden=locationButton.hidden=true;return;}
 async function load(){
  try{
   const token=await getToken(false);if(!active())return;
   const result=await readLayout(token,signal);
   if(!active())return;
   layout=result.layout;etag=result.etag;weatherZip=result.weatherZip;draw();loaded=true;customize.disabled=locationButton.disabled=false;if(weatherZip)void refreshWeather(true);
   status.textContent=etag?'Personal layout · synced to your Microsoft account.':'Default layout · add widgets to personalize it.';
  }catch{if(active()){status.textContent='Your saved layout could not be loaded. Default widgets are shown. ';button(status,'Retry',()=>{status.textContent='Loading your saved dashboard…';void load()});}}
 }
 void load();
}
