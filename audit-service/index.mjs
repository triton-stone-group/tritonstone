import {app} from '@azure/functions';
import {ManagedIdentityCredential} from '@azure/identity';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {AuditError,checkClaims,handleAppend} from './core.mjs';
function requireEnv(name){const value=process.env[name];if(!value)throw new Error('Required audit configuration is missing.');return value}
const tenant=requireEnv('AUDIT_TENANT_ID'),audience=requireEnv('AUDIT_API_CLIENT_ID'),client=requireEnv('AUDIT_PORTAL_CLIENT_ID'),scope=requireEnv('AUDIT_APPEND_SCOPE'),role=requireEnv('AUDIT_EDITOR_ROLE');
const drive=requireEnv('AUDIT_DRIVE_ID'),folder=requireEnv('AUDIT_FOLDER_ID');
const guid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
if(![tenant,audience,client].every(x=>guid.test(x)))throw Error('Invalid identity configuration.');
const jwks=createRemoteJWKSet(new URL('https://login.microsoftonline.com/'+tenant+'/discovery/v2.0/keys'));
const credential=new ManagedIdentityCredential();
const root='https://graph.microsoft.com/v1.0/drives/'+encodeURIComponent(drive)+'/items/'+encodeURIComponent(folder);
async function verify(token){
 try{
 const {payload}=await jwtVerify(token,jwks,{issuer:'https://login.microsoftonline.com/'+tenant+'/v2.0',audience,algorithms:['RS256'],requiredClaims:['exp','nbf','iat','oid','tid','azp','scp']});
 return checkClaims(payload,{tenant,client,scope,role});
 }catch(error){if(error instanceof AuditError)throw error;throw new AuditError(401,'Invalid or expired user token.');}
}
async function graph(path,opts={}){
 const token=await credential.getToken('https://graph.microsoft.com/.default');
 if(!token?.token)throw new Error('Managed identity token unavailable.');
 return fetch(root+path,{...opts,headers:{Authorization:'Bearer '+token.token,...opts.headers},redirect:'manual'});
}
const store={
 async get(name){
 const r=await graph(':/'+encodeURIComponent(name)+':/content');
 if(r.status===404)return null;
 // Microsoft Graph redirects file downloads to an authenticated, short-lived SharePoint URL.
 if(r.status===302||r.status===307){
  const url=new URL(r.headers.get('Location'));
  if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com'))throw Error('Unexpected download host.');
  const file=await fetch(url,{redirect:'error'});if(!file.ok)throw Error('Cannot read intent.');return file.json();
 }
 if(!r.ok)throw Error('Cannot read intent.');return r.json();
 },
 async create(name,event){
 const bytes=Buffer.from(JSON.stringify(event),'utf8');
 const r=await graph(':/'+encodeURIComponent(name)+':/createUploadSession',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:{name,'@microsoft.graph.conflictBehavior':'fail'}})});
 if(r.status===409||r.status===412)throw new AuditError(409,'Audit event already exists.');
 if(!r.ok)throw Error('Cannot open append session.');
 const {uploadUrl}=await r.json(),url=new URL(uploadUrl);
 if(url.protocol!=='https:'||!url.hostname.endsWith('.sharepoint.com'))throw Error('Unexpected upload host.');
 const result=await fetch(url,{method:'PUT',redirect:'error',headers:{'Content-Length':String(bytes.length),'Content-Range':'bytes 0-'+(bytes.length-1)+'/'+bytes.length,'Content-Type':'application/octet-stream'},body:bytes});
 if(result.status===409||result.status===412)throw new AuditError(409,'Audit event already exists.');
 if(result.status!==201)throw Error('Audit append was not confirmed as a new file.');
 }
};
app.http('portalAuditAppend',{route:'audit/append',methods:['POST'],authLevel:'anonymous',handler:request=>handleAppend({method:request.method,authorization:request.headers.get('Authorization'),readJson:async()=>{
 const raw=await request.text();if(Buffer.byteLength(raw)>10000)throw Error('Body too large.');return JSON.parse(raw);
},verify,store})});
