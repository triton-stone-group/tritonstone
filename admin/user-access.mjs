const GRAPH='https://graph.microsoft.com/v1.0';
const TENANT='55bb229b-0a24-496b-bc7d-cf904d95086a';
const OWNER='thumphrey@tritonstone.com';
const OWNER_DRIVE='b!Ui8AVCnB9UeuKopw8Gsptd3QzsL-1JNBpyeT4L6baUffUGza1QWNRbX7sqOg_047';
const FILE='Triton Portal Access - Asset Operator.json';
const ACCESS_ITEM='01QUAJLDI3J63HEMQF7JCZCZ5YUI34YFBI';
const ownPath='/me/drive/items/'+encodeURIComponent(ACCESS_ITEM);
const accessPath='/drives/'+encodeURIComponent(OWNER_DRIVE)+'/items/'+encodeURIComponent(ACCESS_ITEM);
const workEmail=v=>/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@tritonstone\.com$/i.test(String(v||''));
const fold=v=>String(v||'').trim().toLowerCase();
const guid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v||''));
const ownItem=id=>'/me/drive/items/'+encodeURIComponent(id);
const sharedItem=id=>'/drives/'+encodeURIComponent(OWNER_DRIVE)+'/items/'+encodeURIComponent(id);

async function graph(path,token,signal,init={}){
  const url=path.startsWith('https://')?new URL(path):new URL(GRAPH+path);
  if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith('/v1.0/'))throw Error('Unexpected Microsoft Graph address.');
  const response=await fetch(url.href,{...init,headers:{Authorization:'Bearer '+token,...init.headers},cache:'no-store',signal});
  signal?.throwIfAborted();
  return response;
}
async function json(path,token,signal,init={}){
  const res=await graph(path,token,signal,init);
  if(!res.ok)throw Error('Microsoft Graph returned '+res.status+'.');
  return res.status===204?null:res.json();
}
async function pages(path,token,signal){
  const result=[];let next=path;
  for(let i=0;next&&i<20;i++){
    const data=await json(next,token,signal);if(!Array.isArray(data.value))throw Error('Microsoft permissions response was incomplete.');
    result.push(...data.value);next=data['@odata.nextLink'];
  }
  if(next)throw Error('Permission roster too large to verify safely.');
  return result;
}
export function directNamedRead(p){
  // Do not accept anonymous, organization-wide, group, inherited or write permissions.
  if(!p||(p.inheritedFrom&&Object.keys(p.inheritedFrom).length>0)||p.link||!Array.isArray(p.roles)||p.roles.length!==1||p.roles[0]!=='read')return false;
  if(p.expirationDateTime&&(!Number.isFinite(Date.parse(p.expirationDateTime))||Date.parse(p.expirationDateTime)<=Date.now()))return false;
  const ident=p.grantedToV2||p.grantedTo;
  return !!(ident?.user||ident?.siteUser)&&!ident.group&&!ident.siteGroup;
}
function identity(p){
  const i=p.grantedToV2||p.grantedTo||{};
  const user=i.user||{}, site=i.siteUser||{};
  const login=String(site.loginName||'').split('|').at(-1);
  return {id:guid(user.id)?fold(user.id):'',email:fold(user.email||site.email||(workEmail(login)?login:'')||p.invitation?.email),name:user.displayName||site.displayName||''};
}
export function matchesViewer(p,account){
  if(!directNamedRead(p)||fold(account?.tenantId)!==TENANT||!workEmail(account?.username)||!guid(account?.localAccountId))return false;
  const who=identity(p);
  // An ID disagreement never falls back to a matching email.
  return who.id?who.id===fold(account.localAccountId):!!who.email&&who.email===fold(account.username);
}
// Microsoft protects this file with named read-only grants. Its private roster also
// binds the grant to the immutable directory object ID; readers need no permission
// to enumerate sharing permissions (Graph does not guarantee that to non-owners).
async function readPrivateRoster(item,signal){
  const value=item['@microsoft.graph.downloadUrl'];
  if(!value||new URL(value).protocol!=='https:')throw Error('ROSTER_DOWNLOAD_UNAVAILABLE');
  const download=await fetch(value,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});
  if(!download.ok)throw Error('ROSTER_DOWNLOAD_'+download.status);
  const data=await download.json();
  if(data.schema!==2||data.tenant!==TENANT||!Array.isArray(data.operatorIds)||!data.operatorIds.every(guid))throw Error('ROSTER_FORMAT');
  return new Set(data.operatorIds.map(fold));
}
export async function resolveViewerAccess(account,token,signal){
  if(fold(account?.tenantId)!==TENANT||!workEmail(account?.username)||!guid(account?.localAccountId))return false;
  const response=await graph(accessPath,token,signal);
  if(!response.ok)throw Error('ROSTER_ACCESS_'+response.status);
  const item=await response.json();
  if(item.name!==FILE||!item.file||item.id!==ACCESS_ITEM||item.parentReference?.driveId!==OWNER_DRIVE)throw Error('ROSTER_IDENTITY');
  return (await readPrivateRoster(item,signal)).has(fold(account.localAccountId));
}
async function syncPrivateRoster(token,signal,{item,viewers}){
  ensureOwned(item);
  const ids=viewers.map(v=>v.id);
  if(!ids.every(guid)||!item.eTag)throw Error('The Microsoft roster contains an unverified employee or version.');
  const body=JSON.stringify({schema:2,tenant:TENANT,operatorIds:[...new Set(ids.map(fold))].sort()});
  await json(ownItem(item.id)+'/content',token,signal,{method:'PUT',headers:{'Content-Type':'application/json','If-Match':item.eTag},body});
  const fresh=await readAccess(token,signal), actual=fresh.manifest;
  if(!actual||actual.size!==ids.length||ids.some(id=>!actual.has(fold(id))))throw Error('The private sign-in roster update could not be verified.');
  return fresh;
}
function safeRoster(permissions){
  for(const p of permissions){
    if(p.roles?.includes('owner'))continue;
    if(!directNamedRead(p))throw Error('This access file has an inherited, link-based, group or non-read permission. Review Microsoft sharing settings before adding or removing users.');
  }
  const owners=permissions.filter(p=>p.roles?.includes('owner'));
  if(owners.length!==1||identity(owners[0]).email!==OWNER)throw Error('The Microsoft access file owner could not be verified.');
  const viewers=permissions.filter(directNamedRead).map(p=>({...identity(p),permissionId:p.id}));
  return viewers;
}
function ensureOwned(item){
  if(item.name!==FILE||!item.file||item.id!==ACCESS_ITEM||item.parentReference?.driveId!==OWNER_DRIVE)throw Error('The private access file cannot be verified.');
  return item;
}
async function readAccess(token,signal){
  const response=await graph(ownPath,token,signal);
  if(response.status===404)throw Error('Private access roster unavailable. Contact the portal owner.');
  if(!response.ok)throw Error('Could not read the private access roster ('+response.status+').');
  const item=ensureOwned(await response.json());
  const permissions=await pages(ownItem(item.id)+'/permissions',token,signal);
  let manifest=null;try{manifest=await readPrivateRoster(item,signal)}catch(e){signal?.throwIfAborted();}
  return {item,viewers:safeRoster(permissions),manifest};
}
async function ensureAccess(token,signal){return readAccess(token,signal);}
function ui(parent,tag,value='',cls=''){const n=document.createElement(tag);n.textContent=value;n.className=cls;parent.append(n);return n;}
export async function mountUserAccess(view,{account,signal,getReadToken,getWriteToken,getDirectoryToken,getActivity,isCurrent}){
  if(fold(account?.username)!==OWNER||fold(account?.tenantId)!==TENANT||!isCurrent())return;
  const check=()=>{signal.throwIfAborted();if(!isCurrent())throw Error('Administrator session changed.');};
  const sheet=ui(view,'section','','access-workspace');
  const style=ui(sheet,'style');
  style.textContent=`
  .access-workspace{display:grid;gap:16px;max-width:1300px;margin:0 auto;color:#152f4c;font-size:14px}
  .access-workspace [hidden]{display:none!important}
  .access-workspace h1,.access-workspace h2,.access-workspace h3,.access-workspace p{margin:0;color:inherit}
  .access-workspace .access-header{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;color:#f1f7ff}.access-header p{font-size:15px;color:#c6d9f6!important;margin-top:8px;max-width:720px}
  .access-workspace .access-panel{background:#f7fbff;border:1px solid #d1deed;border-radius:12px;padding:18px 20px;display:grid;gap:12px;min-width:0}
  .access-workspace .access-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
  .access-workspace .access-stat{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #d6e1ee;border-radius:9px;padding:12px 14px;color:#184068;min-width:0}
  .access-workspace .access-stat-copy{display:grid;gap:3px;min-width:0}
  .access-workspace .access-gauge{display:grid;place-items:center;flex-shrink:0;width:58px;height:58px;border-radius:50%;background:conic-gradient(#19845e var(--usage,0%),#dde7f1 0);position:relative}
  .access-workspace .access-gauge::before{content:'';position:absolute;inset:7px;border-radius:50%;background:#fff}
  .access-workspace .access-gauge span{position:relative;font-size:12px;color:#28516f;font-weight:800}
  .access-workspace .access-kicker{font-size:12px;color:#bed6eb}
  .access-workspace .access-live{display:flex;align-items:center;gap:8px;white-space:normal;color:#d4e7fb;font-size:13px}
  .access-workspace .access-live-dot{width:9px;height:9px;border-radius:50%;background:#57c89b;box-shadow:0 0 0 3px #57c89b28;flex:none}
  .access-workspace .access-live-dot.paused{background:#f0c572;box-shadow:none}
  .access-workspace .access-stat strong{font-size:27px;line-height:1.1;color:#123657}.access-stat span{font-size:14px;font-weight:600}
  .access-workspace .access-row{display:grid;grid-template-columns:minmax(170px,1.3fr) minmax(100px,.7fr) minmax(90px,.6fr) minmax(160px,1.1fr) minmax(145px,1fr) auto;gap:10px;align-items:center;padding:14px 4px;border-bottom:1px solid #dbe5ef}
  .access-workspace .access-row.candidate{grid-template-columns:minmax(180px,1.4fr) minmax(100px,1fr) minmax(110px,1fr) auto}
  .access-row:last-child{border-bottom:0}.access-workspace .access-person{display:grid;gap:3px;overflow-wrap:anywhere}
  .access-person small,.access-muted{font-size:13px;color:#526b82!important}.access-cell{font-size:14px;line-height:1.45}
  .access-workspace .access-badge{background:#d9eadd;border:1px solid #b6d6bd;color:#224d2b!important;border-radius:99px;font-weight:700;padding:5px 10px;display:inline-block;width:max-content}
  .access-workspace .access-session{display:grid;gap:5px;justify-items:start;min-width:0}
  .access-workspace .access-session .access-badge{max-width:100%;width:auto;white-space:normal;font-size:13px;line-height:1.35}
  .access-workspace .access-badge.pending{background:#fff0cf;border-color:#ead5a4;color:#76531b!important}
  .access-workspace .access-badge.unknown{background:#e5eaf1;border-color:#ccd7e5;color:#435770!important}
  .access-workspace .access-badge.recent{background:#d7eddf;border-color:#aed7bd;color:#16552f!important}
  .access-workspace .access-session small{font-size:12px;color:#526b82;line-height:1.4}
  .access-workspace button{border:1px solid #c2d1e2;background:#fff;color:#1b4267;border-radius:6px;padding:8px 12px;font-size:13px;font-weight:650;cursor:pointer;white-space:normal}
  .access-workspace button:hover{background:#edf4fc;border-color:#85a9cc}
  .access-workspace button.primary{background:#1e4e80;color:white;border-color:#1e4e80}.access-workspace button.danger{background:white;color:#8d2630;border-color:#e1c3c7}.access-workspace button:disabled{opacity:.55;cursor:not-allowed}
  .access-workspace button.activity-link{border:0;background:transparent;padding:8px 4px;color:#164e81;text-decoration:underline;text-underline-offset:3px}
  .access-workspace .access-row.selected{background:#e9f1fc}
  .access-workspace .access-detail{border-top:3px solid #2f679a}
  .access-workspace .access-title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
  .access-workspace .activity-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
  .access-workspace .activity-stat{background:#eff4fa;border:1px solid #d6e0ec;border-radius:7px;padding:10px;display:grid;gap:4px}
  .access-workspace .activity-stat strong{font-size:20px;color:#123657;overflow-wrap:anywhere}
  .access-workspace .activity-stat span{font-size:12px;color:#526b82}
  .access-workspace .activity-timeline{display:grid;gap:0;border:1px solid #d9e2ec;border-radius:8px;overflow:hidden;max-height:340px;overflow-y:auto}
  .access-workspace .activity-entry{display:grid;grid-template-columns: minmax(130px,1fr) minmax(160px,1fr);align-items:center;padding:10px 12px;border-bottom:1px solid #dce5ef;gap:8px}
  .access-workspace .activity-entry:last-child{border-bottom:0}
  .access-workspace .activity-entry time{font-size:13px;color:#3d5773}
  .access-workspace select{background:white;color:#183758;border:1px solid #b7c9de;border-radius:6px;padding:8px 10px;font-size:13px}
  .access-workspace input{background:white;color:#142e4d;border:1px solid #a5bbd4;border-radius:9px;padding:10px 12px;font-size:15px;min-width:0;width:100%}
  .access-workspace .access-field{display:grid;gap:6px;flex:1 1 260px}.access-field label{font-size:14px;font-weight:700}
  .access-workspace .access-form-row{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}.access-workspace .access-toolbar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .access-workspace .access-status{font-size:14px;line-height:1.5;color:#244660;white-space:pre-wrap}.access-workspace .access-status.error{color:#962e35!important}
  @media(max-width:1100px){.access-workspace .access-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.access-workspace .access-row,.access-workspace .access-row.candidate{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.access-workspace .access-person,.access-workspace .access-session{grid-column:1/-1}.access-workspace .access-row.header{display:none}}
  @media(max-width:560px){.access-workspace .access-panel{padding:12px}.access-workspace .access-stat{padding:9px;gap:6px}.access-workspace .access-gauge{width:44px;height:44px}.access-workspace .activity-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.access-workspace .activity-entry{grid-template-columns:1fr}.access-workspace .access-stat strong{font-size:22px}}
  `;
  const head=ui(sheet,'header','','access-header'),headText=ui(head,'div');
  ui(headText,'h1','User Access');ui(headText,'p','Employee permissions and portal sign-in activity.');
  const live=ui(head,'div','','access-live'),liveDot=ui(live,'span','','access-live-dot'),liveText=ui(live,'span','Connecting…');
  const roleCard=ui(sheet,'section','','access-panel'),stats=ui(roleCard,'div','','access-stats');
  let gauge,gaugeText;
  const tiles=['Active / recently seen','Approved accounts','Sign-ins today','Sign-outs today'].map((t,index)=>{const d=ui(stats,'div','','access-stat');if(index===0){gauge=ui(d,'div','','access-gauge');gaugeText=ui(gauge,'span','—');}
    const copy=ui(d,'div','','access-stat-copy');const v=ui(copy,'strong','—');ui(copy,'span',t);return v;});
  const roster=ui(sheet,'section','','access-panel'),toolbar=ui(roster,'div','','access-toolbar');
  ui(toolbar,'h2','Access roster');const actions=ui(toolbar,'div','','access-toolbar'),refresh=ui(actions,'button','Refresh'),addToggle=ui(actions,'button','Add employee','primary');
  const status=ui(roster,'p','Reading Microsoft access permissions…','access-status');status.setAttribute('role','status');
  const activityStatus=ui(roster,'p','Checking session activity…','access-muted');
  const results=ui(roster,'div');
  const detail=ui(sheet,'section','','access-panel access-detail');detail.hidden=true;
  const add=ui(sheet,'section','','access-panel');add.hidden=true;
  addToggle.onclick=()=>{add.hidden=!add.hidden;addToggle.textContent=add.hidden?'Add employee':'Hide employee form';if(!add.hidden)add.scrollIntoView({behavior:'smooth',block:'nearest'});};ui(add,'h2','Add a person');ui(add,'p','Find a Triton employee by work email. This grants Asset Management assignment, location and stock-return access. It does not grant access to your Admin Center, HR workspace, personal files or SharePoint libraries. Every portal asset update requires a reason and an audit entry.','access-muted');
  const form=ui(add,'div','','access-form-row'),field=ui(form,'div','','access-field'),emailLabel=ui(field,'label','Work email');
  const email=ui(field,'input');email.type='email';email.placeholder='employee@tritonstone.com';email.id='portal-access-email';emailLabel.htmlFor=email.id;email.autocomplete='off';
  const find=ui(form,'button','Find employee','primary'),candidateBox=ui(add,'div'),notice=ui(add,'p','','access-status');notice.setAttribute('role','status');
  let candidate=null,busy=false,snapshot=null,verified=false,activity=null,activityState='loading',activityBusy=false,selectedId='',historyRange='today',historyLimit=40,lastRosterCheck=0;
  const setStatus=(t,error=false)=>{status.textContent=t;status.classList.toggle('error',error);};
  const setNotice=(t,error=false)=>{notice.textContent=t;notice.classList.toggle('error',error);};
  const formatTime=at=>at?new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/New_York'}).format(new Date(at))+' ET':'—';
  const today=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  const profile=person=>activity?.people?.get(fold(person.id||person.localAccountId));
  const ownerPerson=()=>({id:account.localAccountId,name:account.name||'Todd Humphrey',email:OWNER,owner:true});
  const people=()=>[ownerPerson(),...(snapshot?.viewers||[])];
  const approvedPeople=()=>verified&&snapshot?.manifest?people().filter(x=>x.owner||snapshot.manifest.has(fold(x.id))):null;
  const sessionLabel=(person,actual)=>{
    if(person.owner)return ['Signed in · this tab','recent'];
    if(!verified||!snapshot?.manifest?.has(fold(person.id)))return ['Access not verified','unknown'];
    if(activityState!=='ready')return [activityState==='loading'?'Checking activity…':'Activity unavailable','unknown'];
    if(!actual)return [activity?.skipped?'History incomplete':'Not yet confirmed','pending'];
    return actual.status==='active'?['Active session','recent']:actual.status==='signed-out'?['Signed out','unknown']:actual.status==='timed-out'?['Timed out','unknown']:actual.status==='unseen'?['No recent signal','pending']:['Access confirmed',''];
  };
  const drawSession=(row,person)=>{
    const cell=ui(row,'div','','access-session'),actual=profile(person),[label,style]=sessionLabel(person,actual);
    ui(cell,'span',label,'access-badge '+style);
    ui(cell,'small',actual?.at?'Last seen: '+formatTime(actual.at):person.owner?'Current browser session':'No verified activity yet');
  };
  async function removePerson(x){
    if(busy||!verified||x.owner||!x.permissionId||!window.confirm('Remove portal access for '+(x.name||x.email||'this Microsoft user')+'? Existing SharePoint permissions will not be changed.'))return;
    busy=true;
    try{check();const token=await getWriteToken();check();const fresh=await readAccess(token,signal);const match=fresh.viewers.find(z=>z.permissionId===x.permissionId&&z.id===x.id&&z.email===x.email);
      if(!match||!fresh.item)throw Error('The roster changed. Refresh before removing access.');
      await json(ownItem(fresh.item.id)+'/permissions/'+encodeURIComponent(x.permissionId),token,signal,{method:'DELETE'});
      const after=await readAccess(token,signal);if(after.viewers.some(z=>z.permissionId===x.permissionId))throw Error('Removal was not verified. Refresh before retrying.');
      snapshot=await syncPrivateRoster(token,signal,after);verified=true;selectedId='';setStatus('Access removed. Current operator sessions recheck access periodically.');
    }catch(e){setStatus(e.message||'Access removal failed.',true);verified=false;}finally{busy=false;render();}
  }
  const eventsLabel={login:'Signed in',resume:'Existing session confirmed',logout:'Signed out',timeout:'Session timed out',legacy:'Earlier portal access'};
  function renderDetail(){
    const person=people().find(x=>fold(x.id)===selectedId);
    detail.hidden=!person;if(!person){detail.replaceChildren();return;}
    const actual=profile(person),known=activityState==='ready'||!!activity,counts=actual||{};
    detail.replaceChildren();const head=ui(detail,'div','','access-title-row'),copy=ui(head,'div');
    ui(copy,'h2',person.name||person.email);ui(copy,'p',(person.email||'')+' · '+(person.owner?'Portal owner':'Asset operator'),'access-muted');
    const close=ui(head,'button','Close');close.onclick=()=>{selectedId='';render();};
    const grid=ui(detail,'div','','activity-stats');
    const items=[['Recorded logins',known?counts.loginCount||0:'—'],['Recorded logouts',known?counts.logoutCount||0:'—'],['Recorded timeouts',known?counts.timeoutCount||0:'—'],['Last recorded login',formatTime(counts.lastLogin)],['Last recorded logout',formatTime(counts.lastLogout)],['Last confirmed activity',formatTime(counts.at)]];
    for(const [label,value] of items){const box=ui(grid,'div','','activity-stat');ui(box,'strong',String(value));ui(box,'span',label);}
    const controls=ui(detail,'div','','access-toolbar'),summary=ui(controls,'strong',known?(counts.todayLogin||0)+' login'+((counts.todayLogin||0)===1?'':'s')+' · '+(counts.todayLogout||0)+' logout'+((counts.todayLogout||0)===1?'':'s')+' today':'Session history');
    const range=ui(controls,'select');range.setAttribute('aria-label','Activity history range');for(const [value,label] of [['today','Today'],['7','Last 7 days'],['30','Last 30 days'],['all','All recorded']])range.add(new Option(label,value));range.value=historyRange;
    range.onchange=()=>{historyRange=range.value;historyLimit=40;renderDetail();};
    const events=(counts.history||[]).filter(e=>historyRange==='all'||(historyRange==='today'?today.format(new Date(e.at))===today.format(new Date()):Date.parse(e.at)>=Date.now()-Number(historyRange)*86400000));
    const list=ui(detail,'div','','activity-timeline');
    if(!events.length)ui(list,'div',known?'No recorded session events in this period.':'History has not been verified.','activity-entry');
    for(const e of events.slice(0,historyLimit)){const entry=ui(list,'div','','activity-entry');ui(entry,'strong',eventsLabel[e.event]||'Portal access');const time=ui(entry,'time',formatTime(e.at));time.dateTime=e.at;}
    if(events.length>historyLimit){const more=ui(detail,'button','Show more');more.onclick=()=>{historyLimit+=40;renderDetail();};}
    ui(detail,'p','Counts are recorded portal sessions only. Refreshing does not create a new login; browser closures or network loss may end a session without a recorded logout.','access-muted');
    if(!person.owner){const footer=ui(detail,'div','','access-toolbar');ui(footer,'span','Permission management','access-muted');const remove=ui(footer,'button','Remove access','danger');remove.disabled=busy||!verified;remove.onclick=()=>void removePerson(person);}
  }
  const render=()=>{
    results.replaceChildren();const hdr=ui(results,'div','','access-row header');
    for(const label of ['Person','Role','Approval','Session','Last recorded login','History'])ui(hdr,'strong',label);
    for(const person of people()){
      const row=ui(results,'div','','access-row'+(fold(person.id)===selectedId?' selected':''));
      const info=ui(row,'div','','access-person');ui(info,'strong',person.name||person.email||'Microsoft user');ui(info,'small',person.email||'Verified Microsoft identity');
      ui(row,'span',person.owner?'Portal owner':'Asset operator','access-cell');
      const allowed=verified&&snapshot?.manifest?.has(fold(person.id));
      ui(row,'span',person.owner?'Protected':allowed?'Approved':'Not verified','access-badge'+(person.owner||allowed?'':' pending'));
      drawSession(row,person);
      const login=ui(row,'div','','access-session');ui(login,'span',formatTime(profile(person)?.lastLogin),'access-cell');
      const button=ui(row,'button','View activity','activity-link');button.type='button';button.onclick=()=>{selectedId=fold(person.id);historyRange='today';historyLimit=40;render();detail.scrollIntoView({behavior:'smooth',block:'nearest'});};
    }
    const approved=approvedPeople(),fresh=activityState==='ready',allProfiles=[...(activity?.people?.values()||[])];
    const activeCount=fresh&&approved?approved.filter(p=>p.owner||profile(p)?.status==='active').length:null;
    tiles[0].textContent=activeCount===null?'—':String(activeCount);tiles[1].textContent=approved?String(approved.length):'—';
    tiles[2].textContent=fresh?String(allProfiles.reduce((total,p)=>total+p.todayLogin,0)):'—';tiles[3].textContent=fresh?String(allProfiles.reduce((total,p)=>total+p.todayLogout,0)):'—';
    const percent=activeCount!==null&&approved?.length?Math.round(activeCount/approved.length*100):0;gauge.style.setProperty('--usage',percent+'%');gaugeText.textContent=activeCount!==null&&approved?.length?percent+'%':'—';
    renderDetail();
  };
  async function pollActivity({initial=false}={}){
    if(activityBusy||signal.aborted||!isCurrent()||(!initial&&(busy||document.hidden)))return;
    activityBusy=true;
    try{const next=await getActivity(signal);check();activity=next;activityState='ready';liveDot.classList.remove('paused');liveText.textContent='Live · '+(activity.mode==='full'?'60':'30')+'s update';
      activityStatus.textContent=(activity.skipped?'Some records could not be verified. ':'')+'Last checked '+formatTime(activity.updatedAt)+' · sessions are recent if seen within 12 minutes.';
    }catch(e){if(!signal.aborted&&isCurrent()){activityState=activity?'stale':'error';liveDot.classList.add('paused');liveText.textContent='Live update paused';activityStatus.textContent='Activity could not be refreshed. Approval status remains separate'+(activity?.updatedAt?' · last checked '+formatTime(activity.updatedAt):'')+'.';}}
    finally{activityBusy=false;if(!signal.aborted&&isCurrent()&&(!busy||initial))render();}
  }
  async function load(interactive=false){
    if(busy||activityBusy||signal.aborted)return;busy=true;refresh.disabled=true;find.disabled=true;
    try{check();const token=await getReadToken(interactive);check();snapshot=await readAccess(token,signal);verified=true;lastRosterCheck=Date.now();render();
      const matches=!!snapshot.manifest&&snapshot.viewers.every(x=>snapshot.manifest.has(fold(x.id)))&&snapshot.manifest.size===snapshot.viewers.length;
      setStatus(matches?'Microsoft access roster verified.':'Microsoft grants and the private sign-in roster do not match. Review before relying on approval status.',!matches);
      await pollActivity({initial:true});}
    catch(e){if(!signal.aborted){verified=false;render();setStatus(e.message||'Could not verify access roster.',true);}}
    finally{busy=false;refresh.disabled=false;find.disabled=!verified;}
  }
  refresh.onclick=()=>void load(true);
  const auto=()=>{
    if(document.hidden||signal.aborted||busy||activityBusy||!isCurrent())return;
    if(Date.now()-lastRosterCheck>=5*60*1000)void load(false);else void pollActivity();
  };
  const timer=setInterval(auto,30000);document.addEventListener('visibilitychange',auto);
  signal.addEventListener('abort',()=>{clearInterval(timer);document.removeEventListener('visibilitychange',auto);},{once:true});
  email.oninput=()=>{candidate=null;candidateBox.replaceChildren();setNotice('');};
  find.onclick=async()=>{
    if(busy||!verified)return;
    const entered=fold(email.value);
    if(!workEmail(entered)||entered===OWNER){setNotice('Enter a different Triton work email address.',true);return;}
    candidate=null;candidateBox.replaceChildren();busy=true;find.disabled=true;
    try{check();const token=await getDirectoryToken();check();const data=await json('/users/'+encodeURIComponent(entered)+'?$select=id,displayName,userPrincipalName,mail',token,signal);
      if(!guid(data.id)||fold(data.userPrincipalName)!==entered||!workEmail(data.userPrincipalName)||/\badmin account\b/i.test(data.displayName||''))throw Error('No exact Triton directory account was verified.');
      candidate={id:fold(data.id),email:entered,name:data.displayName||entered};const chosen=candidate;
      const card=ui(candidateBox,'div','','access-row candidate');const p=ui(card,'div','','access-person');ui(p,'strong',candidate.name);ui(p,'small',candidate.email);
      ui(card,'span','Asset operator','access-cell');ui(card,'span','Ready to grant','access-muted');const grant=ui(card,'button','Grant access','primary');
      grant.onclick=async()=>{
        if(busy||candidate!==chosen||!verified||!window.confirm('Grant '+chosen.name+' ('+chosen.email+') Asset Management operator access? This uses their own SharePoint permissions; all portal changes require an audit entry.'))return;
        busy=true;grant.disabled=true;find.disabled=true;
        try{check();const writeToken=await getWriteToken();check();const fresh=await ensureAccess(writeToken,signal);
          if(fresh.viewers.some(v=>v.id===chosen.id||v.email===chosen.email)){snapshot=await syncPrivateRoster(writeToken,signal,fresh);render();setNotice('This person already has operator access. Sign-in roster verified.');return;}
          const response=await json(ownItem(fresh.item.id)+'/invite',writeToken,signal,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipients:[{objectId:chosen.id}],roles:['read'],requireSignIn:true,sendInvitation:false,retainInheritedPermissions:true})});
          const after=await readAccess(writeToken,signal);if(!after.viewers.some(v=>v.id===chosen.id||v.email===chosen.email))throw Error('Microsoft did not confirm the named grant. Refresh before retrying.');
          snapshot=await syncPrivateRoster(writeToken,signal,after);verified=true;render();candidate=null;candidateBox.replaceChildren();email.value='';setNotice('Operator permission verified for '+chosen.name+'. They must also have SharePoint inventory and audit permissions before making changes.');
        }catch(e){verified=false;setNotice(e.message||'Grant was not confirmed. Refresh the roster.',true);render();}
        finally{busy=false;grant.disabled=false;find.disabled=!verified;}
      };
    }catch(e){setNotice(e.message||'Directory lookup failed.',true);}
    finally{busy=false;find.disabled=!verified;}
  };
  render();await load();
}
