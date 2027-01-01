const FILE='Triton Portal Dashboard Preferences.json';
const PATH='https://graph.microsoft.com/v1.0/me/drive/root:/'+encodeURIComponent(FILE);
const catalog=[
 ['quick','Quick Access','Open your assigned portal modules.'],
 ['recent','Recent Activity','See which modules you opened in this session.'],
 ['clock','Local Time','Your local time, date and time zone.'],
 ['assets','Equipment & Locations','Shortcuts to assigned asset management views.'],
 ['work','Work & Resources','Shortcuts to the work modules you can access.'],
 ['operations','Operations Overview','The existing IT metrics and operational alerts (owner only).']
];
export const defaultLayout=()=>[{id:'quick',wide:false},{id:'recent',wide:false}];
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
 if(res.status===404)return {layout:defaultLayout(),etag:null};
 if(!res.ok)throw Error('OneDrive returned '+res.status);
 const file=await res.json(),url=file['@microsoft.graph.downloadUrl'];
 if(file.name!==FILE||!file.file||!file.eTag||!url||new URL(url).protocol!=='https:')throw Error('Unrecognized preferences file');
 const response=await request(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});
 if(!response.ok)throw Error('Preferences download failed');
 const data=await response.json();
 if(data.version!==1||!Array.isArray(data.widgets))throw Error('Unrecognized preferences format');
 return {layout:cleanLayout(data.widgets),etag:file.eTag};
}
export async function writeLayout(token,widgets,etag,signal,request=fetch){
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 if(etag)headers['If-Match']=etag;else headers['If-None-Match']='*';
 const res=await request(PATH+':/content'+(etag?'':'?@microsoft.graph.conflictBehavior=fail'),{
  method:'PUT',headers,body:JSON.stringify({version:1,widgets:cleanLayout(widgets)}),signal
 });
 if([409,412].includes(res.status))throw Error('Your dashboard changed on another device. Reload the dashboard before saving again.');
 if(!res.ok)throw Error('Microsoft could not save your layout ('+res.status+'). Try again.');
 const item=await res.json();
 if(!item.eTag)throw Error('OneDrive did not confirm the save. Reload to check your layout.');
 return item.eTag;
}
export function mountPersonalDashboard(host,{identity,owner=false,preview=false,links=[],recent=[],sessionStart,getToken,signal,openOperations}){
 const d=host.ownerDocument;
 const el=(tag,value='',cls='')=>{const x=d.createElement(tag);x.textContent=value;if(cls)x.className=cls;return x};
 const append=(parent,tag,value='',cls='')=>{const x=el(tag,value,cls);parent.append(x);return x};
 const button=(parent,label,action,cls='')=>{const x=append(parent,'button',label,cls);x.type='button';x.onclick=action;return x};
 const page=append(host,'div','','pd-page');
 const hero=append(page,'header','','pd-hero'),hello=append(hero,'div');
 const date=append(hello,'p','','pd-date'),title=append(hello,'h1');
 const tools=append(hero,'div','','pd-tools');
 const customize=button(tools,'+ Add widgets',()=>edit(),'pd-primary');customize.disabled=true;
 const status=append(page,'p','Loading your saved dashboard…','pd-status');status.setAttribute('role','status');
 const grid=append(page,'div','','pd-grid');
 const catalog=availableWidgets({links,owner}), ids=catalog.map(([id])=>id);
 let layout=defaultLayout(),etag=null,loaded=false,dialog,clockNodes=[];
 const active=()=>!signal.aborted;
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
 signal.addEventListener('abort',()=>{clearInterval(timer);if(dialog?.open)dialog.close()},{once:true});
 const label=id=>catalog.find(x=>x[0]===id)?.[1]||id;
 function shortcuts(card,items){
  const list=append(card,'div','','pd-shortcuts');
  for(const item of items)button(list,item.label,item.open,'pd-shortcut');
  if(!items.length)append(card,'p','No modules are currently assigned.','pd-muted');
 }
 function draw(){
  grid.replaceChildren();clockNodes=[];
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
   if(widget.id==='clock'){clockNodes.push([append(card,'strong','','pd-clock'),append(card,'p','','pd-muted')]);}
   if(widget.id==='operations'&&owner)button(card,'Open operations overview',()=>openOperations(),'pd-primary');
  }
  if(!visible.length)append(grid,'p','Your dashboard is empty. Add a widget to get started.','pd-muted');
  time();
 }
 function edit(){
  if(!loaded||preview||dialog?.open)return;
  let draft=structuredClone(cleanLayout(layout,ids));
  dialog=el('dialog','','pd-dialog');dialog.setAttribute('aria-label','Customize dashboard');
  const header=append(dialog,'header','','pd-dialog-head');append(header,'h2','Customize dashboard');button(header,'Close',()=>dialog.close());
  const list=append(dialog,'div','','pd-edit-list');
  const feedback=append(dialog,'p','','pd-muted');feedback.setAttribute('role','status');
  const foot=append(dialog,'footer','','pd-dialog-foot');button(foot,'Reset to default',()=>{draft=defaultLayout();renderEditor()});
  const save=button(foot,'Save layout',async()=>{
   save.disabled=true;feedback.textContent='Saving to your work OneDrive…';
   try{
    // Write only this user's preferences; never write company records.
    const token=await getToken(true);if(!active())return;
    const next=cleanLayout(draft,ids);
    // Keep temporarily unavailable saved widgets without exposing them.
    const persisted=[...next,...layout.filter(w=>!ids.includes(w.id))];
    etag=await writeLayout(token,persisted,etag,signal);
    if(!active())return;
    layout=persisted;draw();status.textContent='Layout saved · synced to your Microsoft account.';dialog.close();
   }catch(error){if(active())feedback.textContent=error.message||'Unable to save your layout.';}
   finally{save.disabled=false;}
  },'pd-primary');
  function renderEditor(){
   list.replaceChildren();
   const ordered=[...draft.map(w=>catalog.find(x=>x[0]===w.id)),...catalog.filter(([id])=>!draft.some(w=>w.id===id))].filter(Boolean);
   for(const [id,name,description] of ordered){
    const row=append(list,'div','','pd-edit-row');
    const copy=append(row,'div');append(copy,'strong',name);append(copy,'small',description);
    const actions=append(row,'div','','pd-edit-actions');
    const index=draft.findIndex(w=>w.id===id);
    if(index<0)button(actions,'+ Add',()=>{draft.push({id,wide:id==='operations'});renderEditor()});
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
 if(preview){status.textContent='Read-only employee preview · default layout';customize.hidden=true;return;}
 async function load(){
  try{
   const token=await getToken(false);if(!active())return;
   const result=await readLayout(token,signal);
   if(!active())return;
   layout=result.layout;etag=result.etag;draw();loaded=true;customize.disabled=false;
   status.textContent=etag?'Personal layout · synced to your Microsoft account.':'Default layout · add widgets to personalize it.';
  }catch{if(active()){status.textContent='Your saved layout could not be loaded. Default widgets are shown. ';button(status,'Retry',()=>{status.textContent='Loading your saved dashboard…';void load()});}}
 }
 void load();
}
