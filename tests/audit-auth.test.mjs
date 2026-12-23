import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyAuditAuth,createAuditAuthentication} from '../audit-auth.mjs';
const tenant='11111111-1111-4111-8111-111111111111',portal={tenantId:tenant,localAccountId:'22222222-2222-4222-8222-222222222222',homeAccountId:'fictional.home',username:'qa@example.invalid'};
const accepted={account:portal,scopes:['Lists.SelectedOperations.Selected','openid','profile'],accessToken:'fictional-token'};
test('accept only selected list scope and the same authenticated AD identity',()=>{
 assert.equal(verifyAuditAuth(accepted,portal,tenant),'fictional-token');
 for(const scope of ['Sites.Read.All','Files.ReadWrite.All','Sites.FullControl.All','Mail.Read'])assert.throws(()=>verifyAuditAuth({...accepted,scopes:[...accepted.scopes,scope]},portal,tenant),/not restricted/);
 assert.throws(()=>verifyAuditAuth({...accepted,account:{...portal,localAccountId:'different'}},portal,tenant),/same Triton/);
 assert.throws(()=>verifyAuditAuth({...accepted,scopes:['User.Read']},portal,tenant),/not restricted/);
});
test('isolated client retries only expected interaction, and signs out with portal',async()=>{
 let current=portal,cleared=0,configuration;
 class Fake{constructor(config){configuration=config}async initialize(){}getAllAccounts(){return []}async ssoSilent(){const e=Error();e.name='InteractionRequiredAuthError';throw e}async loginPopup(options){assert.equal(options.loginHint,portal.username);return accepted}async clearCache(){cleared++}}
 const auth=createAuditAuthentication({clientId:'fictional-audit-only-application',tenantId:tenant,redirectUri:'https://example.invalid/callback',getClient:async()=>Fake,currentPortalAccount:()=>current});
 assert.equal(await auth.getToken(),'fictional-token');assert.equal(configuration.auth.clientId,'fictional-audit-only-application');assert.equal(configuration.cache.cacheLocation,'sessionStorage');
 await auth.clear();assert.equal(cleared,1);current=null;await assert.rejects(auth.getToken(),/approved Triton/);
});
