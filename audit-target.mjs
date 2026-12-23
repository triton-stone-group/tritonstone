// Read-only, authenticated discovery. Never publish a private SharePoint site/list UUID.
const GRAPH='https://graph.microsoft.com/v1.0';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const norm=x=>String(x??'').trim().toLowerCase();
async function uniqueCollection(url,token,fetcher,checkSession){
 const first=new URL(url),path=decodeURIComponent(first.pathname),seen=new Set(),values=[];
 let next=first.href;
 while(next){
  if(!checkSession())throw Error('Portal session changed.');
  const u=new URL(next);
  if(u.origin!=='https://graph.microsoft.com'||u.username||u.password||u.hash||decodeURIComponent(u.pathname)!==path||seen.has(u.href)||seen.size>=25)throw Error('Unexpected SharePoint metadata continuation.');
  seen.add(u.href);
  const response=await fetcher(u,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Audit journal metadata unavailable ('+response.status+').');
  const data=await response.json();
  if(!Array.isArray(data.value))throw Error('Invalid audit journal metadata.');
  values.push(...data.value);
  next=data['@odata.nextLink']||'';
 }
 if(!checkSession())throw Error('Portal session changed.');
 return values;
}
export async function discoverAuditTarget({token,siteName,listName,fetcher=globalThis.fetch.bind(globalThis),checkSession=()=>true}){
 if(!token||!siteName||!listName)throw Error('Missing audit target configuration.');
 const sites=new URL(GRAPH+'/sites');sites.searchParams.set('search',siteName);sites.searchParams.set('$select','id,displayName');
 const foundSites=(await uniqueCollection(sites,token,fetcher,checkSession)).filter(x=>norm(x.displayName)===norm(siteName));
 if(foundSites.length!==1)throw Error('Expected exactly one authorized audit site.');
 const siteId=String(foundSites[0].id??''),parts=siteId.split(',');
 if(parts.length!==3||!/^[a-z0-9-]+\.sharepoint\.com$/i.test(parts[0])||!UUID.test(parts[1])||!UUID.test(parts[2]))throw Error('Invalid audit site identity.');
 const lists=new URL(GRAPH+'/sites/'+encodeURIComponent(siteId)+'/lists');lists.searchParams.set('$select','id,displayName');
 const foundLists=(await uniqueCollection(lists,token,fetcher,checkSession)).filter(x=>norm(x.displayName)===norm(listName));
 if(foundLists.length!==1||!UUID.test(String(foundLists[0].id??'')))throw Error('Expected exactly one authorized audit journal.');
 return Object.freeze({siteId,listId:foundLists[0].id});
}
