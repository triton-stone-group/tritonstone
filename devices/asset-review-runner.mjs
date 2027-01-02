// Private-runner entry point. Dry run by default; no Graph mail endpoints or send operations.
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {planAssetDrafts,normalizeReviewAssets} from './asset-review-automation.mjs';
import {monthlyExports} from '../knowbe4/history.mjs';
import {extractRows} from '../knowbe4/report.mjs';
import {outlookDraftPayload,reviewDay,findVerifiedRecipient,safeRecipient,usageFor} from './employee-equipment-summary.mjs';
const base='https://graph.microsoft.com/v1.0',env=process.env,now=Date.now();
const rootFolder=env.ASSET_ROOT_FOLDER_ID,drive=env.DRIVE_ID;
const enc=encodeURIComponent;
const guid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const mode=env.ASSET_REVIEW_MODE==='publish'?'publish':'verify';
let stage='configuration';
async function checked(url,options={},expected=[200]){
  const r=await fetch(url,{...options,signal:AbortSignal.timeout(30000)});
  if(!expected.includes(r.status))throw Object.assign(Error('Request failed'),{status:r.status});return r;
}
function itemPath(folder,name){return '/drives/'+enc(drive)+'/items/'+enc(folder)+':/'+enc(name);}
const limit=25*1024*1024;
async function signedBytes(meta){
  const u=new URL(meta['@microsoft.graph.downloadUrl']||'');
  if(u.protocol!=='https:'||!u.hostname.endsWith('.sharepoint.com')||meta.size>limit)throw Error('Unsafe or oversized source');
  const r=await checked(u,{redirect:'error'});const b=Buffer.from(await r.arrayBuffer());if(!b.length||b.length>limit)throw Error('Invalid source size');return b;
}
async function render(name,items){
  // Reuse approved portal PNG canvas code, isolated from the network.
  const dir=await mkdtemp(join(tmpdir(),'triton-review-')),mod=await readFile(new URL('./employee-equipment-summary.mjs',import.meta.url)),logo=await readFile(new URL('../assets/triton-wordmark.png',import.meta.url));
  const html='<div id="root"></div><pre id="result"></pre><script type="module">import {renderEmployeeSummary} from "/devices/employee-equipment-summary.mjs"; const data=await (await fetch("/input")).json(); const root=document.getElementById("root"); await renderEmployeeSummary(root,data); document.getElementById("result").textContent=root.querySelector("img").src;</script>';
  const server=createServer((req,res)=>{
    const routes={'/':[html,'text/html'],'/devices/employee-equipment-summary.mjs':[mod,'text/javascript'],'/assets/triton-wordmark.png':[logo,'image/png'],'/input':[JSON.stringify({name,items,email:''}),'application/json']};
    const route=routes[req.url];if(!route){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',route[1]);res.setHeader('Cache-Control','no-store');res.end(route[0]);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  try{
    const output=await new Promise((resolve,reject)=>{
      const p=spawn('google-chrome',['--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-sync','--disable-default-apps','--disable-extensions','--no-first-run','--user-data-dir='+dir,'--virtual-time-budget=15000','--dump-dom','http://127.0.0.1:'+server.address().port+'/'],{stdio:['ignore','pipe','ignore']});
      let out='',timer=setTimeout(()=>{p.kill();reject(Error('Renderer timed out'))},45000);
      p.stdout.on('data',c=>{out+=c;if(out.length>12*1024*1024){p.kill();reject(Error('Renderer overflow'));}});
      p.on('error',reject);p.on('exit',code=>{clearTimeout(timer);code===0?resolve(out):reject(Error('Renderer failed'))});
    });
    const png=output.match(/<pre id="result">(data:image\/png;base64,[A-Za-z0-9+/=]+)<\/pre>/)?.[1];
    if(!png)throw Error('Approved inline graphic was not produced');return png;
  }finally{server.close();await rm(dir,{recursive:true,force:true});}
}
try{
  if(!guid.test(env.TENANT_ID||'')||!guid.test(env.APP_ID||'')||!rootFolder||!drive||!env.FOLDER_ID)throw Error('Unexpected identity configuration');
  stage='restricted SharePoint workload identity';
  const oidcUrl=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);oidcUrl.searchParams.set('audience','api://AzureADTokenExchange');
  const assertion=(await (await checked(oidcUrl,{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}})).json()).value;
  const token=(await (await checked('https://login.microsoftonline.com/'+env.TENANT_ID+'/oauth2/v2.0/token',{method:'POST',body:new URLSearchParams({client_id:env.APP_ID,scope:'https://graph.microsoft.com/.default',grant_type:'client_credentials',client_assertion:assertion,client_assertion_type:'urn:ietf:params:oauth:client-assertion-type:jwt-bearer'})})).json()).access_token;
  if(!token)throw Error('No access token');
  async function graph(path,options={},statuses=[200]){
    const url=new URL(path.startsWith('https:')?path:base+path);
    if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith('/v1.0/drives/'+enc(drive))&&!url.pathname.startsWith('/v1.0/drives/'+drive))throw Error('Unexpected Graph route');
    return checked(url,{...options,redirect:'error',headers:{Authorization:'Bearer '+token,...options.headers}},statuses);
  }
  async function get(path){return (await graph(path)).json()}
  async function named(label,fn){try{return await fn()}catch(e){throw Object.assign(Error(label),{status:e.status,source:label})}}
  async function workbook(id,name){const m=await get('/drives/'+enc(drive)+'/items/'+enc(id));if(m.name!==name||m.parentReference?.id!==rootFolder)throw Error('Workbook source mismatch');return signedBytes(m)}
  async function optionalJson(folder,name){try{return JSON.parse(await signedBytes(await get(itemPath(folder,name))))}catch(e){if(e.status===404)return null;throw e}}
  async function sourceJson(id,folder,name){
    if(!id)return optionalJson(folder,name);
    const meta=await get('/drives/'+enc(drive)+'/items/'+enc(id));
    if(meta.name!==name||meta.parentReference?.id!==folder)throw Error('Evidence source mismatch');
    return JSON.parse(await signedBytes(meta));
  }
  async function children(path){
    let next=path,out=[],seen=new Set();
    while(next){if(seen.has(next)||seen.size>100)throw Error('Invalid list pagination');seen.add(next);const page=await get(next);if(!Array.isArray(page.value))throw Error('Invalid directory');out.push(...page.value);next=page['@odata.nextLink'];}
    return out;
  }
  stage='validate destination scope';
  const f=await get('/drives/'+enc(drive)+'/items/'+enc(env.FOLDER_ID)+'?$select=id,name,parentReference,folder');
  if(f.id!==env.FOLDER_ID||f.name!=='Dell Sync'||f.parentReference?.id!==rootFolder||f.parentReference?.driveId!==drive)throw Error('Unexpected private review destination');
  stage='private inventory and activity evidence';
  const [mdlBytes,carrierBytes,checkpoint,report,intune,workspace,recipients,archive,folderFiles]=await Promise.all([
    named('MDL workbook',()=>workbook(env.ASSET_MDL_ITEM_ID,'MDL - Todd Staged.xlsx')),
    named('AT&T workbook',()=>workbook(env.ASSET_CARRIER_ITEM_ID,'AT&T List.xlsx')),
    optionalJson(rootFolder,'asset-utilization-reviews-assets-v2.json'),sourceJson(env.ASSET_USAGE_ITEM_ID,rootFolder,'att-90-day-usage-current.json'),
    optionalJson(env.FOLDER_ID,'intune-snapshot.json'),optionalJson(env.FOLDER_ID,'workspace-one-snapshot.json'),
    sourceJson(env.ASSET_RECIPIENT_ITEM_ID,rootFolder,'employee-recipient-verifications.json'),
    named('employee directory folder',()=>children('/drives/'+enc(drive)+'/items/'+enc(env.ASSET_DIRECTORY_FOLDER_ID)+'/children?$select=id,name,file,size,lastModifiedDateTime')),
    named('private outbox folder',()=>children('/drives/'+enc(drive)+'/items/'+enc(env.FOLDER_ID)+'/children?$select=id,name,file,size'))
  ]);
  const xlsx=await import('../runtime-xlsx.mjs');
  const month=monthlyExports(archive)[0];
  if(!month||now-month.day.getTime()>45*86400000||month.day.getTime()>now)throw Error('Employee directory not current');
  const dirBytes=await signedBytes(await get('/drives/'+enc(drive)+'/items/'+enc(month.file.id)));
  const directoryBook=xlsx.read(dirBytes,{type:'array',raw:true,cellHTML:false});
  const sheets=directoryBook.SheetNames.filter(s=>/^active[ _-]+list/i.test(s)).map(s=>[s,xlsx.utils.sheet_to_json(directoryBook.Sheets[s],{header:1,raw:true,blankrows:true})]);
  const directory=extractRows(sheets,'active').filter(r=>r.name&&String(r.status||'').toLowerCase()!=='terminated').map(({name,email,location})=>({name,email,location}));
  const normalized=normalizeReviewAssets({mdl:xlsx.read(mdlBytes,{type:'array',cellHTML:false}),carrier:xlsx.read(carrierBytes,{type:'array',cellHTML:false}),directory,utils:xlsx.utils});
  if(normalized.records.length<350)throw Error('Unexpected inventory coverage');
  stage='deduplication history';
  const claims=[];
  for(const item of folderFiles.filter(f=>/^utilization-outbox-[a-f0-9]{64}\.json$/.test(f.name))){
    const c=await optionalJson(env.FOLDER_ID,item.name);
    if(c?.schema!=='triton-asset-draft-outbox-v1'||!Array.isArray(c.cycles)||c.cycles.some(x=>!/^[a-f0-9]{64}$/.test(x)))throw Error('Invalid draft outbox history');
    claims.push(...c.cycles);
  }
  stage='compute asset-level review';
  const result=planAssetDrafts({...normalized,checkpoint,report,intune,workspace,recipients,claims,now});
  console.log('Review counts (no identifiers): '+JSON.stringify(result.counts));
  console.log('Evidence gaps (no identifiers): '+JSON.stringify(result.evidenceReasons));
  console.log('Source availability: '+JSON.stringify({checkpoint:!!checkpoint,carrierLines:report?.lines?.length||0,intune:!!intune,workspace:!!workspace,verifiedRecipients:recipients?.entries?.length||0}));
  if(mode==='verify'&&env.ASSET_REVIEW_TEST_EMAIL){
    const email=safeRecipient(env.ASSET_REVIEW_TEST_EMAIL).toLowerCase();
    const entry=recipients?.entries?.find(e=>safeRecipient(e.email).toLowerCase()===email);
    if(!email||!entry||!Array.isArray(entry.serials))throw Error('Test profile verification missing');
    const serials=new Set(entry.serials.map(s=>String(s).trim().toUpperCase()));
    const matches=result.assessments.filter(x=>serials.has(String(x.asset.serial).trim().toUpperCase()));
    const assets=matches.map(x=>x.asset);
    if(matches.length!==serials.size||!findVerifiedRecipient(entry.name,assets,recipients,now))throw Error('Test profile identity mismatch');
    const items=assets.map(a=>({name:a.model||a.device||a.type||'Equipment',tag:a.tag||'',type:a.type||'Equipment',usage:usageFor(a,null,normalized.records,now,report)}));
    const png=await render(entry.name,items);
    const payload=outlookDraftPayload({to:email,subject:'IT equipment review — '+entry.name,body:'Read-only preview test',png});
    if(payload.ccRecipients?.[0]?.emailAddress?.address!=='mthomas@tritonstone.com'||!payload.attachments?.[0]?.isInline)throw Error('Invalid test draft payload');
    console.log('Verified profile: '+JSON.stringify({assets:assets.length,states:matches.map(m=>m.review.state),exactCarrier:items.filter(m=>m.usage.exact90).length,inlineGraphic:true,ccVerified:true,eligiblePlans:result.plans.filter(p=>p.to.toLowerCase()===email).length}));
  }
  if(mode==='verify'){console.log('Read-only verification: no files or drafts written.');process.exit(0);}
  stage='render and queue draft-only requests';
  for(const p of result.plans){
    const png=await render(p.name,p.items),payload=outlookDraftPayload({...p,png});
    const item={schema:'triton-asset-draft-outbox-v1',id:p.id,cycles:p.cycles,reviewDay:reviewDay(now),recipient:p.to,cc:p.cc,subject:p.subject,payload};
    const name='utilization-outbox-'+p.id+'.json',target=itemPath(env.FOLDER_ID,name)+':/content';
    const saved=await graph(target,{method:'PUT',headers:{'Content-Type':'application/json','If-None-Match':'*'},body:JSON.stringify(item)},[200,201,409,412]);
    if([409,412].includes(saved.status)){continue;}
    const verified=await optionalJson(env.FOLDER_ID,name);
    if(JSON.stringify(verified)!==JSON.stringify(item))throw Error('Queue verification failed');
  }
  console.log('Private draft queue created; workflow does not send or create mail directly.');
}catch(e){console.error('Stopped at '+stage+': '+e.name+(e.source?' ('+e.source+')':'')+(e.status?' HTTP '+e.status:''));process.exitCode=1;}
