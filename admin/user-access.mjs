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
  .access-workspace{display:grid;gap:18px;max-width:1150px;margin:0 auto;color:#152f4c}
  .access-workspace h1,.access-workspace h2,.access-workspace h3,.access-workspace p{margin:0;color:inherit}
  .access-workspace .access-header{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;color:#f1f7ff}.access-header p{font-size:15px;color:#c6d9f6!important;margin-top:8px;max-width:720px}
  .access-workspace .access-panel{background:#f7fbff;border:1px solid #d1deed;border-radius:15px;padding:20px;display:grid;gap:14px;min-width:0}
  .access-workspace .access-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
  .access-workspace .access-stat{display:grid;gap:5px;background:#e7effa;border:1px solid #c5d7e9;border-radius:12px;padding:14px;color:#184068}
  .access-workspace .access-stat strong{font-size:27px;line-height:1.1;color:#123657}.access-stat span{font-size:14px;font-weight:600}
  .access-workspace .access-row{display:grid;grid-template-columns:minmax(180px,1.3fr) minmax(100px,.75fr) minmax(100px,.7fr) minmax(180px,1.25fr) auto;gap:10px;align-items:center;padding:14px 4px;border-bottom:1px solid #dbe5ef}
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
  .access-workspace button{border:1px solid #a5bbd4;background:#e5effa;color:#164875;border-radius:9px;padding:10px 14px;font-size:14px;font-weight:700;cursor:pointer}
  .access-workspace button.primary{background:#1d58a0;color:white;border-color:#1d58a0}.access-workspace button.danger{background:#fff0f0;color:#8c252d;border-color:#e2babd}.access-workspace button:disabled{opacity:.5;cursor:not-allowed}
  .access-workspace input{background:white;color:#142e4d;border:1px solid #a5bbd4;border-radius:9px;padding:10px 12px;font-size:15px;min-width:0;width:100%}
  .access-workspace .access-field{display:grid;gap:6px;flex:1 1 260px}.access-field label{font-size:14px;font-weight:700}
  .access-workspace .access-form-row{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}.access-workspace .access-toolbar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .access-workspace .access-status{font-size:14px;line-height:1.5;color:#244660;white-space:pre-wrap}.access-workspace .access-status.error{color:#962e35!important}
  @media(max-width:900px){.access-workspace .access-panel{padding:14px}.access-workspace .access-stats{grid-template-columns:1fr}.access-workspace .access-row,.access-workspace .access-row.candidate{grid-template-columns:1fr 1fr}.access-workspace .access-person,.access-workspace .access-session{grid-column:1/-1}.access-workspace .access-row.header{display:none}}
  `;
  const head=ui(sheet,'header','','access-header'),headText=ui(head,'div');
  ui(headText,'h1','User Access');ui(headText,'p','Manage approved Microsoft accounts and their portal access. Your owner permissions remain protected.');
  const roleCard=ui(sheet,'section','','access-panel'),stats=ui(roleCard,'div','','access-stats');
  const tiles=['Portal owner','Asset operators','Total approved accounts','Confirmed access'].map(t=>{const d=ui(stats,'div','','access-stat');const v=ui(d,'strong','—');ui(d,'span',t);return v;});
  tiles[0].textContent='1';
  const roster=ui(sheet,'section','','access-panel'),toolbar=ui(roster,'div','','access-toolbar');
  ui(toolbar,'h2','Access roster');const refresh=ui(toolbar,'button','Refresh roster');
  const status=ui(roster,'p','Reading Microsoft access permissions…','access-status');status.setAttribute('role','status');
  const activityStatus=ui(roster,'p','Checking last confirmed portal activity…','access-muted');
  const results=ui(roster,'div');
  const add=ui(sheet,'section','','access-panel');ui(add,'h2','Add a person');ui(add,'p','Find a Triton employee by work email. This grants Asset Management assignment, location and stock-return access. It does not grant access to your Admin Center, HR workspace, personal files or SharePoint libraries. Every portal asset update requires a reason and an audit entry.','access-muted');
  const form=ui(add,'div','','access-form-row'),field=ui(form,'div','','access-field'),emailLabel=ui(field,'label','Work email');
  const email=ui(field,'input');email.type='email';email.placeholder='employee@tritonstone.com';email.id='portal-access-email';emailLabel.htmlFor=email.id;email.autocomplete='off';
  const find=ui(form,'button','Find employee','primary'),candidateBox=ui(add,'div'),notice=ui(add,'p','','access-status');notice.setAttribute('role','status');
  let candidate=null, busy=false, snapshot=null, verified=false,activity=null,activityState='loading';
  const setStatus=(t,error=false)=>{status.textContent=t;status.classList.toggle('error',error);};
  const setNotice=(t,error=false)=>{notice.textContent=t;notice.classList.toggle('error',error);};
  const formatTime=at=>new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/New_York'}).format(new Date(at))+' ET';
  const drawSession=(row,person,isOwner=false)=>{
    const cell=ui(row,'div','','access-session');
    if(isOwner){ui(cell,'span','Signed in · this session','access-badge recent');return;}
    const allowed=verified&&snapshot?.manifest?.has(fold(person.id));
    if(!allowed){ui(cell,'span','Access not verified','access-badge unknown');return;}
    const actual=activity?.people?.get(fold(person.id));
    if(actual){
      const age=Date.now()-Date.parse(actual.at),recent=age>=0&&age<=20*60*1000;
      ui(cell,'span',recent?'Active recently':'Access confirmed','access-badge '+(recent?'recent':''));
      ui(cell,'small',formatTime(actual.at));ui(cell,'small',actual.source);
    }else if(activityState==='ready'&&!activity?.skipped){ui(cell,'span','Not yet confirmed','access-badge pending');ui(cell,'small','No successful portal activity recorded');}
    else{ui(cell,'span',activityState==='loading'?'Checking…':'Activity unavailable','access-badge unknown');}
  };
  const render=()=>{
    results.replaceChildren();
    const hdr=ui(results,'div','','access-row header');for(const label of ['Person','Access level','Approval','Last confirmed access','Action'])ui(hdr,'strong',label);
    const row=ui(results,'div','','access-row');const person=ui(row,'div','','access-person');ui(person,'strong',account.name||'Todd Humphrey');ui(person,'small',OWNER);ui(row,'span','Portal owner','access-cell');ui(row,'span','Protected','access-badge');drawSession(row,account,true);ui(row,'span','Cannot remove','access-muted');
    for(const x of snapshot?.viewers||[]){
      const row=ui(results,'div','','access-row');const p=ui(row,'div','','access-person');ui(p,'strong',x.name||x.email||'Microsoft user');ui(p,'small',x.email||'Verified identity is managed by Microsoft');
      ui(row,'span','Asset operator','access-cell');const allowed=verified&&snapshot?.manifest?.has(fold(x.id));ui(row,'span',allowed?'Approved':'Roster mismatch','access-badge'+(allowed?'':' pending'));drawSession(row,x);const b=ui(row,'button','Remove access','danger');
      b.onclick=async()=>{
        if(busy||!verified||!x.permissionId||!window.confirm('Remove portal operator access for '+(x.name||x.email||'this Microsoft user')+'? Existing SharePoint permissions will not be changed.'))return;
        busy=true;b.disabled=true;
        try{check();const token=await getWriteToken();check();const fresh=await readAccess(token,signal);const match=fresh.viewers.find(z=>z.permissionId===x.permissionId&&z.id===x.id&&z.email===x.email);
          if(!match||!fresh.item)throw Error('The roster changed. Refresh before removing access.');
          await json(ownItem(fresh.item.id)+'/permissions/'+encodeURIComponent(x.permissionId),token,signal,{method:'DELETE'});
          const after=await readAccess(token,signal);if(after.viewers.some(z=>z.permissionId===x.permissionId))throw Error('Removal was not verified. Refresh before retrying.');
          snapshot=await syncPrivateRoster(token,signal,after);verified=true;render();setStatus('Access removed. Current operator sessions recheck access periodically.');
        }catch(e){setStatus(e.message||'Access removal failed.',true);verified=false;}finally{busy=false;b.disabled=false;}
      };
    }
    const approved=verified&&snapshot?.manifest?(snapshot.viewers||[]).filter(x=>snapshot.manifest.has(fold(x.id))):null;
    tiles[1].textContent=approved?String(approved.length):'—';tiles[2].textContent=approved?String(1+approved.length):'—';
    tiles[3].textContent=activityState==='ready'&&approved?String(1+approved.filter(x=>activity?.people?.has(fold(x.id))).length)+(activity?.skipped?'+':''):'—';
  };
  async function load(interactive=false){
    if(busy)return;busy=true;refresh.disabled=true;find.disabled=true;
    try{check();const token=await getReadToken(interactive);check();snapshot=await readAccess(token,signal);verified=true;activityState='loading';activity=null;render();
      const matches=!!snapshot.manifest&&snapshot.viewers.every(x=>snapshot.manifest.has(fold(x.id)))&&snapshot.manifest.size===snapshot.viewers.length;
      setStatus(matches?'Microsoft access roster verified.':'Microsoft grants and the private sign-in roster do not match. Review before relying on approval status.',!matches);
      activityStatus.textContent='Checking last confirmed portal activity…';
      try{activity=await getActivity(signal);check();activityState='ready';activityStatus.textContent=(activity.skipped?'Some journal records could not be verified. ':'')+'Active recently means confirmed portal activity within the last 20 minutes; it does not guarantee the user is still online. Refresh roster to update.';}
      catch(e){check();activityState='error';activityStatus.textContent='Portal activity could not be verified from the shared journal. Approval status is separate.';}
      render();}
    catch(e){verified=false;render();setStatus(e.message||'Could not verify access roster.',true);}
    finally{busy=false;refresh.disabled=false;find.disabled=!verified;}
  }
  refresh.onclick=()=>void load(true);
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
