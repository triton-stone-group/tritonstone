// Owner-only caller supplies a delegated, read-only Microsoft Graph token.
// The response never leaves the authenticated browser and is not persisted.
const root='https://graph.microsoft.com/v1.0/users';
const email=v=>String(v??'').trim().toLowerCase();
export async function readDirectory(token,signal,fetcher=fetch){
 const selected='id,displayName,mail,userPrincipalName';
 let next=root+'?$select='+selected+'&$top=100',pages=0;
 const seen=new Set(),accounts=new Map();
 while(next){
  signal.throwIfAborted();
  const url=new URL(next);
  if(url.origin!=='https://graph.microsoft.com'||url.pathname!=='/v1.0/users'||seen.has(url.href)||++pages>100)throw Error('Directory pagination incomplete');
  seen.add(url.href);
  const response=await fetcher(url.href,{headers:{Authorization:'Bearer '+token},signal,cache:'no-store',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Directory unavailable');
  const data=await response.json();
  if(!Array.isArray(data.value))throw Error('Invalid directory response');
  for(const account of data.value){
   const upn=email(account.userPrincipalName);
   if(!account.id||!account.displayName||!upn||upn.includes('#ext#'))continue;
   accounts.set(account.id,{id:String(account.id),name:String(account.displayName),mail:email(account.mail),upn});
  }
  next=data['@odata.nextLink']||'';
 }
 return [...accounts.values()];
}
