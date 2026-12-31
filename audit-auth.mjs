// A separate delegated Microsoft application keeps audit tokens outside the existing portal's broader grants.
const normalize=(value)=>String(value??'').toLowerCase();
const scopeName=(value)=>normalize(value).split('/').at(-1);
const selected='lists.selectedoperations.selected';
const harmless=new Set(['openid','profile','email','offline_access','user.read']);
export function verifyAuditAuth(result,portalAccount,tenantId){
 const actual=result?.account,scopes=Array.isArray(result?.scopes)?result.scopes.map(scopeName):[];
 if(!actual||!portalAccount||normalize(actual.tenantId)!==normalize(tenantId)||normalize(portalAccount.tenantId)!==normalize(tenantId)||!actual.localAccountId||normalize(actual.localAccountId)!==normalize(portalAccount.localAccountId)||!actual.homeAccountId||normalize(actual.homeAccountId)!==normalize(portalAccount.homeAccountId))throw Error('Audit sign-in must use the same Triton AD account.');
 if(!scopes.includes(selected)||scopes.some(scope=>scope!==selected&&!harmless.has(scope)))throw Error('Audit token is not restricted to selected lists. No operation was started.');
 if(typeof result.accessToken!=='string'||!result.accessToken)throw Error('Audit token unavailable.');
 return result.accessToken;
}
export function createAuditAuthentication({clientId,tenantId,redirectUri,getClient,currentPortalAccount}){
 if(!clientId||!tenantId||typeof getClient!=='function'||typeof currentPortalAccount!=='function')throw Error('Audit identity configuration unavailable.');
 let instancePromise=null,generation=0;
 const same=(a,b)=>a&&b&&normalize(a.localAccountId)===normalize(b.localAccountId)&&normalize(a.homeAccountId)===normalize(b.homeAccountId)&&normalize(a.tenantId)===normalize(b.tenantId);
 const client=()=>instancePromise??=(async()=>{
  const Ctor=await getClient();
  const app=new Ctor({auth:{clientId,authority:'https://login.microsoftonline.com/'+tenantId,redirectUri},cache:{cacheLocation:'sessionStorage'}});
  await app.initialize();return app;
 })();
 return {
  async getToken({interactive=true,forceRefresh=true}={}){
   const expected=currentPortalAccount(),epoch=generation;
   if(!expected||normalize(expected.tenantId)!==normalize(tenantId))throw Error('Sign in with your approved Triton account.');
   const app=await client();const scopes=['Lists.SelectedOperations.Selected'];let result;
   const matching=app.getAllAccounts().find(a=>same(a,expected));
   try{
    result=matching?await app.acquireTokenSilent({scopes,account:matching,forceRefresh}):await app.ssoSilent({scopes,loginHint:expected.username});
   }catch(error){
    // Microsoft requires interactive SSO when its silent frame is unavailable or consent is needed.
    const code=String(error?.errorCode||'').toLowerCase();
    if(error?.name!=='InteractionRequiredAuthError'&&!['interaction_required','login_required','consent_required','monitor_window_timeout','no_account_error','silent_sso_error','block_iframe_reload','interaction_in_progress'].includes(code))throw error;
    if(!interactive)throw error;
    if(!same(expected,currentPortalAccount())||epoch!==generation)throw Error('Portal session changed.');
    result=await app.loginPopup({scopes,loginHint:expected.username});
   }
   if(!same(expected,currentPortalAccount())||epoch!==generation)throw Error('Portal session changed.');
   return verifyAuditAuth(result,expected,tenantId);
  },
  async clear(){generation++;const old=instancePromise;instancePromise=null;if(old){try{await(await old).clearCache();}catch{}}}
 };
}
