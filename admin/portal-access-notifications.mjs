// This module generates drafts only. It does not send email or grant access.
export const PORTAL_URL='https://triton-stone-group.github.io/tritonstone/';
export const PORTAL_OWNER='thumphrey@tritonstone.com';
const clean=v=>String(v||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,200);
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const email=v=>{const s=clean(v).toLowerCase();if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@tritonstone\.com$/.test(s))throw Error('A verified Triton work email is required.');return s;};
function personInfo(person){const address=email(person.email||person.username);return {address,name:clean(person.name)||address};}
export function requestMessage(person){
 const {name,address}=personInfo(person);
 return {to:PORTAL_OWNER,subject:'Triton Management Portal | Access request – '+name,
 text:'Hello Todd,\n\nI am requesting access to the Triton Management Portal using my Triton work account.\n\nName: '+name+'\nWork account: '+address+'\n\nPlease review my request in the portal’s Admin Center > User Access. I understand that access is not granted until approved.\n\nThank you,\n'+name};
}
export function welcomeMessage(person){
 const {name,address}=personInfo(person);
 const first=clean(name.includes(',')?name.split(',').at(-1):name).split(' ')[0];
 const subject='Triton Management Portal | Your access is approved';
 const text='Hello '+first+',\n\nYour access to the Triton Management Portal has been approved. You may now sign in with your Triton Microsoft 365 work account ('+address+').\n\nOpen the portal: '+PORTAL_URL+'\n\nYour personalized dashboard will open when you sign in. You can customize your dashboard and save your preferences across your devices. You will see only the modules and data assigned to your account.\n\nIf you need assistance, contact Triton IT.\n\nTriton Stone Group | IT Operations';
 const html='<div style="background:#eef2f6;padding:24px 10px;font-family:Arial,Helvetica,sans-serif;color:#17283a"><table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #dce4ed;border-collapse:separate;border-spacing:0;border-radius:12px;overflow:hidden"><tr><td style="background:#102c4b;color:#fff;padding:24px 30px"><div style="font-size:11px;letter-spacing:2px;color:#b8cfe8;font-weight:bold">TRITON STONE GROUP</div><div style="font-size:23px;font-weight:bold;margin-top:7px">Management Portal</div></td></tr><tr><td style="padding:30px"><div style="font-size:16px;font-weight:bold;color:#166041">✓ &nbsp; ACCESS APPROVED</div><h1 style="font-size:24px;margin:14px 0;color:#102c4b">Welcome to the portal</h1><p style="line-height:1.6">Hello '+escape(first)+',</p><p style="line-height:1.6">Your access to the Triton Management Portal has been approved. Sign in using your Triton Microsoft 365 work account:</p><p style="font-weight:bold;color:#102c4b">'+escape(address)+'</p><p style="margin:26px 0"><a href="'+PORTAL_URL+'" style="display:inline-block;background:#174c83;color:#fff;text-decoration:none;font-weight:bold;padding:14px 23px;border-radius:7px">Open Management Portal &nbsp; →</a></p><p style="font-size:12px;line-height:1.6;color:#4a627a;word-break:break-all">If the button does not open, visit <a href="'+PORTAL_URL+'" style="color:#174c83">'+PORTAL_URL+'</a>.</p><p style="line-height:1.6">Your personalized dashboard will open when you sign in. Customize your dashboard and save your preferences across devices. Only the modules and data assigned to your account will be visible.</p><p style="line-height:1.6">If you need assistance, contact Triton IT.</p><p style="font-weight:bold;color:#102c4b">Triton IT Operations</p></td></tr><tr><td style="padding:15px 30px;background:#eef3f8;color:#4a627a;font-size:11px">Internal access notification &nbsp;•&nbsp; Triton Stone Group</td></tr></table></div>';
 return {to:address,subject,text,html};
}
export function composeLink(message,{rich=false}={}){
 const params=new URLSearchParams({to:email(message.to),subject:message.subject,body:rich?'':message.text});
 return 'https://outlook.office.com/mail/deeplink/compose?'+params;
}
export function showWelcomeDraft(person,document){
 const message=welcomeMessage(person);
 const dialog=document.createElement('dialog');dialog.setAttribute('aria-label','Welcome email draft');
 dialog.style.cssText='width:min(650px,calc(100% - 24px));max-height:90vh;padding:0;border:1px solid #cad7e3;border-radius:12px;color:#17283a;background:#fff;overflow:auto';
 const head=document.createElement('div');head.style.cssText='padding:17px 22px;border-bottom:1px solid #dce4ed';
 const title=document.createElement('h2');title.textContent='Welcome email';title.style.cssText='margin:0 0 8px;font-size:18px';head.append(title);
 const desc=document.createElement('p');desc.textContent='Access is verified. Review the notification and send it from your work Outlook account.';desc.style.cssText='font-size:13px;margin:0;line-height:1.5';head.append(desc);dialog.append(head);
 const preview=document.createElement('div');preview.innerHTML=message.html;dialog.append(preview);
 const foot=document.createElement('div');foot.style.cssText='display:flex;flex-wrap:wrap;gap:9px;padding:16px;align-items:center;border-top:1px solid #dce4ed';
 const copy=document.createElement('button');copy.type='button';copy.textContent='Copy formatted email';
 const rich=document.createElement('a');rich.textContent='Open Outlook (paste formatted email)';rich.href=composeLink(message,{rich:true});rich.target='_blank';rich.rel='noopener noreferrer';
 const plain=document.createElement('a');plain.textContent='Open plain-text draft';plain.href=composeLink(message);plain.target='_blank';plain.rel='noopener noreferrer';
 const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();
 const status=document.createElement('p');status.setAttribute('role','status');status.style.cssText='font-size:12px;padding:0 16px;margin:0 0 15px';
 copy.onclick=async()=>{try{if(!navigator.clipboard?.write||!globalThis.ClipboardItem)throw Error();await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([message.html],{type:'text/html'}),'text/plain':new Blob([message.text],{type:'text/plain'})})]);status.textContent='Formatted email copied. Open Outlook, paste into the message body, review, and send.';}catch{status.textContent='Formatted clipboard is not available on this device. Open the plain-text draft instead.';}};
 for(const el of [copy,rich,plain,close]){el.style.cssText='display:inline-block;padding:9px 12px;border-radius:6px;border:1px solid #b7c9dc;background:#f3f7fb;color:#143c64;font-size:12px;font-weight:bold;text-decoration:none;cursor:pointer';foot.append(el);}
 dialog.append(foot,status);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}
