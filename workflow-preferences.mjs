// Personal settings, never business records. Microsoft identity is the storage boundary.
const FILE='Triton Portal Workflow Preferences.json';
const PATH='https://graph.microsoft.com/v1.0/me/drive/root:/'+encodeURIComponent(FILE);
const valid=(key,value)=>key==='shipmentOutlook'||key==='taskOutlook'?typeof value==='boolean':key==='taskCheckIn'?typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value):key==='constructionMotion'?['play','pause'].includes(value):false;
export async function readPreferences(token,signal,request=fetch){
 const result=await request(PATH,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});
 if(result.status===404)return {values:{},etag:null};
 if(!result.ok)throw Error('Cloud preferences could not be opened ('+result.status+').');
 const file=await result.json(),url=file['@microsoft.graph.downloadUrl'];
 if(file.name!==FILE||!file.file||!file.eTag||!url||new URL(url).protocol!=='https:')throw Error('Cloud preferences file could not be verified.');
 const download=await request(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});
 if(!download.ok)throw Error('Cloud preferences download failed.');
 const data=await download.json();
 if(data.version!==1||!data.values||typeof data.values!=='object'||Array.isArray(data.values))throw Error('Cloud preferences format is invalid.');
 return {values:data.values,etag:file.eTag};
}
export async function savePreference(token,key,value,signal,request=fetch){
 if(!valid(key,value))throw Error('Invalid cloud preference.');
 for(let attempt=0;attempt<3;attempt++){
  const latest=await readPreferences(token,signal,request);
  if(latest.values[key]===value)return;
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json',[latest.etag?'If-Match':'If-None-Match']:latest.etag||'*'};
  const response=await request(PATH+':/content'+(latest.etag?'':'?@microsoft.graph.conflictBehavior=fail'),{method:'PUT',headers,body:JSON.stringify({version:1,values:{...latest.values,[key]:value}}),signal});
  if([409,412].includes(response.status))continue;
  if(!response.ok)throw Error('Cloud preference save failed ('+response.status+'). No local fallback was used.');
  const confirmed=await readPreferences(token,signal,request);
  if(confirmed.values[key]!==value)throw Error('Cloud preference was not confirmed; reload and retry.');
  return;
 }
 throw Error('Cloud preferences changed on another device. Reload and retry.');
}
