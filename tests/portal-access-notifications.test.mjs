import test from 'node:test';
import assert from 'node:assert/strict';
import {requestMessage,welcomeMessage,composeLink,PORTAL_URL,PORTAL_OWNER} from '../admin/portal-access-notifications.mjs';
test('request draft routes to owner and does not approve or transmit access',()=>{
 const msg=requestMessage({name:'Taylor Example',username:'taylor@tritonstone.com'});
 assert.equal(msg.to,PORTAL_OWNER);
 assert.match(msg.text,/not granted until approved/);
 const link=new URL(composeLink(msg));
 assert.equal(link.origin,'https://outlook.office.com');
 assert.equal(link.searchParams.get('to'),PORTAL_OWNER);
 assert.throws(()=>requestMessage({email:'outside@example.com'}));
});
test('welcome draft is branded, uses only a verified work recipient and escapes names',()=>{
 const msg=welcomeMessage({name:'<Taylor> Example',email:'taylor@tritonstone.com'});
 assert.equal(msg.to,'taylor@tritonstone.com');assert.match(msg.html,/ACCESS APPROVED/);
 assert.ok(msg.html.includes(PORTAL_URL));assert.ok(msg.html.includes('&lt;Taylor&gt;'));assert.ok(!msg.html.includes('<Taylor>'));
 assert.equal(new URL(composeLink(msg,{rich:true})).searchParams.get('body'),'');
 assert.throws(()=>welcomeMessage({email:'wrong@example.com'}));
});
