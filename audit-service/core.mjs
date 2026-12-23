// Server-side audit append contract. This module has no HTTP or cloud dependencies.
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const modules=new Set(['Portal','Dashboard','Contract Management','Rock-It CRM','Admin Center','Asset Management','Triton Pulse','Daily Work','People & Training','Records & Resources','Files - Todd','Todd Documents','My Certificates','Device Setup Queue','Club Records','KnowBe4','Inventory','Inventory historical audit','Inventory calendar','Outbound Mail','Purchasing','Shipment Tracker','Task Tracker','Device Inventory','Employee Onboarding & Offboarding','Branch Directory','Standard Operating Procedures','Employee Resources','Shipping ETA','Handbook','Onboarding','Triton 360','HR video',...['Overview','Executive Vision','People Directory','Org Chart','ADP','Benefits & Leave','Open Enrollment','Hiring','Onboarding','HR Requests','Payroll & Job Changes','Training & Compliance','Performance & Development','Employee Relations','Offboarding','Employee Reference Guide','Employee Resources','Triton Pulse','Employee Onboarding Resources','Triton 360'].map(x=>'HR: '+x)]);
const actions=new Set(['Open upload session','Append workbook rows','Create worksheet','Create table','Create item','Update workbook cells','Save file','Delete item','Update item','Save item','Upload file content']);
const methods=new Set(['POST','PUT','PATCH','DELETE']);
const phases=new Set(['started','succeeded','failed','unconfirmed']);
const safeFields=new Set(['PO number','Supplier','Status','Due date','Owner','Notes','Container','Carrier','Task','Assigned to','Priority','Asset tag','Device / model','Branch','Employee','Transition','Contact','Email','Phone','Address','Procedure','Category','Review date','Instructions','Tracking / PRO','Last update','Direction','Latitude','Longitude','City','State','Code','Name']);
export class AuditError extends Error{constructor(status,message){super(message);this.status=status}}
export function checkClaims(claims,{tenant,client,scope,role}){
 if(claims?.tid!==tenant||claims?.azp!==client||claims?.ver!=='2.0'||!guid.test(claims?.oid||'')||!String(claims.scp||'').split(' ').includes(scope)||!Array.isArray(claims.roles)||!claims.roles.includes(role))throw new AuditError(403,'Caller is not an approved portal editor.');
 return {oid:claims.oid.toLowerCase(),name:String(claims.name||claims.oid).slice(0,180)};
}
export function validateEvent(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||input.version!==1||!guid.test(input.id||'')||!modules.has(input.module)||!methods.has(input.method)||!actions.has(input.action)||!phases.has(input.phase))throw new AuditError(400,'Invalid audit event.');
 if((input.phase==='succeeded'&&!(Number.isInteger(input.status)&&input.status>=200&&input.status<300))||(input.phase==='failed'&&!(Number.isInteger(input.status)&&input.status>=300&&input.status<=599)))throw new AuditError(400,'Invalid operation status.');
 const normal={id:input.id.toLowerCase(),phase:input.phase,module:input.module,method:input.method,action:input.action};
 if(input.phase==='succeeded'||input.phase==='failed')normal.status=input.status;
 const diff=input.recordChanges;
 if(diff!==undefined){
 if(!diff||typeof diff!=='object'||!['created','updated','deleted'].every(k=>Number.isInteger(diff[k])&&diff[k]>=0&&diff[k]<=1000000)||!Array.isArray(diff.fields)||diff.fields.length>30)throw new AuditError(400,'Invalid record change summary.');
 normal.recordChanges={created:diff.created,updated:diff.updated,deleted:diff.deleted,fields:[...new Set(diff.fields.filter(k=>safeFields.has(k)))].sort()};
 }
 return normal;
}
export async function appendOperation({input,actor,store,clock=()=>new Date().toISOString()}){
 if(!guid.test(actor?.oid||''))throw new AuditError(403,'Missing authenticated actor.');
 const request=validateEvent(input),id=actor.oid.toLowerCase()+'-'+request.id,base={version:1,id,module:request.module,method:request.method,action:request.action,verifiedActor:true,actor:actor.name,actorOid:actor.oid.toLowerCase()};
 if(request.phase==='started'){
 const event={...base,phase:'started',startedAt:clock(),recordChanges:request.recordChanges};
 await store.create(id+'-started.json',event);return;
 }
 const started=await store.get(id+'-started.json');
 if(!started||started.actorOid!==base.actorOid||started.module!==base.module||started.method!==base.method||started.action!==base.action)throw new AuditError(409,'No matching operation intent.');
 const event={...base,phase:request.phase,status:request.status,startedAt:started.startedAt,finishedAt:clock()};
 // A single fixed outcome filename prevents a later success/failure from replacing the first.
 await store.create(id+'-outcome.json',event);
}
export async function handleAppend({method,authorization,readJson,verify,store,clock}){
 if(method!=='POST')return {status:405,jsonBody:{error:'Only append operations are permitted.'}};
 try{
 const match=/^Bearer (\S+)$/i.exec(authorization||'');
 if(!match)throw new AuditError(401,'Authentication required.');
 const actor=await verify(match[1]);let payload;
 try{payload=await readJson()}catch{throw new AuditError(400,'Invalid request JSON.')}
 await appendOperation({input:payload,actor,store,clock});return {status:201,jsonBody:{accepted:true}};
 }catch(error){
 const status=error instanceof AuditError?error.status:503;
 return {status,jsonBody:{error:status===503?'Audit service unavailable.':error.message}};
 }
}
