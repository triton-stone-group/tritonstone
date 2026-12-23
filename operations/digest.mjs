// A daily email digest is a private, timestamped aggregate. Never include
// employee names, email addresses, device identifiers or raw source records.
export function digestSnapshot(model,date,portalURL){
 const stamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'full',timeStyle:'short'}).format(date);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
 const count=(arr,ok)=>ok?String(arr.length):'Unavailable';
 const breakdown=new Map();
 for(const a of model.alerts||[])breakdown.set(a.kind,(breakdown.get(a.kind)||0)+1);
 const lines=[
  'Triton IT Operations — latest saved digest',
  'Snapshot generated: '+stamp+' Eastern Time',
  'This is the latest saved portal snapshot, not an independently refreshed 8 AM inventory. If the snapshot is from a prior day, it may be stale. Open IT Operations Center and refresh sources before acting.',
  '', 'Summary',
  'Equipment records: '+count(model.assets,model.assetsOK),
  'Inventory data-review records: '+count(model.quality,model.assetsOK),
  'Open employee transitions: '+(model.transitionsOK?model.transitions.filter(r=>! /^(?:completed|closed|delivered|cancelled|canceled|received)$/i.test(String(r.values?.Status??'').trim())).length:'Unavailable'),
  'Due or overdue items in available sources: '+model.alerts.length+(model.sources.some(s=>!s.ok)?' (incomplete source coverage)':''),
  'Overdue items: '+model.alerts.filter(a=>a.date<today).length,
  ...[...breakdown].sort((a,b)=>a[0].localeCompare(b[0])).map(([kind,n])=>kind+': '+n),
  '', 'Source status',...model.sources.map(s=>s.name+': '+(s.detail||(s.ok?'Available':'Unavailable'))),
  '', 'Open your authenticated IT Operations Center for current records:',portalURL
 ];
 return lines.join('\n');
}

export const digestFilePath='/Triton Management Portal/_System Administration/it-operations-weekday-digest.html';
const endpoint='https://graph.microsoft.com/v1.0/me/drive/root:'+digestFilePath.split('/').map(encodeURIComponent).join('/');
const marker='<!-- triton-operations-digest:v1 -->';
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function digestHtml(model,date,portalURL){
 const url=new URL(portalURL);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Digest requires a secure portal link');
 const lines=digestSnapshot(model,date,url.href).split('\n');
 const output=lines.slice(1,-2).map(line=>!line?'<br>':line==='Summary'||line==='Source status'?'<h2 style="font-size:17px;margin:12px 0 6px">'+line+'</h2>':'<p style="margin:4px 0">'+escape(line)+'</p>').join('');
 return marker+'<!-- Generated: '+date.toISOString()+' -->'+
 '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:15px;color:#152238;max-width:680px"><h1 style="font-size:22px;color:#153b60;margin-bottom:12px">Triton IT Operations — latest saved digest</h1>'+output+'<p><a href="'+escape(url.href)+'">Open authenticated IT Operations Center to refresh live records</a></p><p style="font-size:12px;color:#59677a">Private operational summary for the portal owner. No personal or device identifiers are included.</p></div>';
}
// One dedicated private, derived-report file; never write source inventory records.
export async function publishDigest({model,date,portalURL,token,signal,stillCurrent=()=>false,fetcher=fetch}){
 const check=()=>{signal.throwIfAborted();if(!stillCurrent())throw Error('Portal session changed');};
 check();
 const body=digestHtml(model,date,portalURL);
 const headers={Authorization:'Bearer '+token};
 const response=await fetcher(endpoint,{headers,signal,cache:'no-store',referrerPolicy:'no-referrer'});
 check();
 let etag;
 if(response.ok){
  const metadata=await response.json();
  if(!metadata.file||!metadata.eTag||!metadata['@microsoft.graph.downloadUrl'])throw Error('Existing snapshot could not be verified');
  const download=new URL(metadata['@microsoft.graph.downloadUrl']);
  if(download.protocol!=='https:')throw Error('Insecure download address');
  const previous=await fetcher(download.href,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!previous.ok)throw Error('Existing snapshot could not be read');
  const text=await previous.text();
  if(!text.startsWith(marker))throw Error('Existing file is not a portal digest; not overwritten');
  const old=text.match(/<!-- Generated: ([^ ]+) -->/);
  if(old&&Date.parse(old[1])>date.getTime())return {date:old[1],existing:true};
  etag=metadata.eTag;
 }else if(response.status!==404)throw Error('Private digest storage unavailable');
 check();
 const write=await fetcher(endpoint+':/content'+(etag?'':'?@microsoft.graph.conflictBehavior=fail'),{method:'PUT',headers:{...headers,'Content-Type':'text/html; charset=utf-8',...(etag?{'If-Match':etag}:{})},body,signal,referrerPolicy:'no-referrer'});
 if(!write.ok)throw Error('Private digest could not be saved');
 check();
 return {date:date.toISOString(),existing:false};
}
