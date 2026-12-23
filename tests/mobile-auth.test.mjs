import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const callback = readFileSync(new URL('../microsoft-auth.html',import.meta.url),'utf8');
const portal = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const pendingKey = 'triton.microsoft.redirect.pending';
const script = callback.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
async function runCallback({pending=true,popup=false,frame=false,result=null,error}={}) {
  const storage = new Map(pending?[[pendingKey,'1']]:[]);
  const status={textContent:'Returning…'}, retry={hidden:true,addEventListener(){}};
  const window={opener:popup?{}:null};window.top=frame?{}:window;
  let config, calls=0;
  class PublicClientApplication {
    constructor(options){config=options}
    async initialize(){}
    async handleRedirectPromise(){calls++;if(error)throw error;return result}
  }
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  await new AsyncFunction('window','document','sessionStorage','location','PublicClientApplication',
    script.replace(/const \{PublicClientApplication\} = await import\([^\n]+\);/,'')
  )(window,{getElementById:id=>id==='status'?status:retry},
    {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    {href:'https://example.com/tritonstone/microsoft-auth.html'},PublicClientApplication);
  return {storage,status,retry,config,calls};
}
test('mobile return delegates navigation and leaves the pending flag for the portal',async()=>{
  const r=await runCallback();
  assert.equal(r.config.auth.navigateToLoginRequestUrl,true);
  assert.equal(r.config.cache.cacheLocation,'sessionStorage');
  assert.equal(r.calls,1);
  assert.deepEqual([...r.storage],[[pendingKey,'1']]);
  assert.equal(r.retry.hidden,false);
});
test('no callback-created session on an unexpected redirect result or failure',async()=>{
  for(const options of [{result:{account:{homeAccountId:'test'},accessToken:'test'}},{error:{errorCode:'interaction_required'}}]){
    const r=await runCallback(options);
    assert.deepEqual([...r.storage],[[pendingKey,'1']]);
    assert.equal(r.retry.hidden,false);
  }
});
test('desktop popup and silent iframe are left to the originating client',async()=>{
  assert.equal((await runCallback({pending:false,popup:true})).calls,0);
  assert.equal((await runCallback({frame:true})).calls,0);
});
test('portal handles the redirect using its validated current session policy',()=>{
  assert.match(portal,/completeMicrosoftSignIn\(await client\.handleRedirectPromise\(\)\)/);
  assert.match(portal,/if \(!\(await approvedAccount\(result\.account\)\)\)/);
  assert.match(portal,/startSession\(result\.account,expires,absoluteExpires\)/);
  assert.match(portal,/const sessionKey = 'triton\.microsoft\.session\.v2'/);
});
