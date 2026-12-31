import {makeReadinessUI,readinessStore,milestoneStyles} from './milestones.mjs?v=access261231d';
import {categories,classify,vendorLabel,docTitle,topics,queryPlan,searchDocument,highlightPattern,passages,facts,parseContractPage,metadataMatches,answerEvidence} from './intel-research.mjs?v=20261218-answer1';
import {mountContractReader,extractWordSections} from './intel-reader.mjs?v=20261217-intel1';
import {parseCandidateDate,deadlineCandidates,summaryEvidence,computedNoticeDates} from './intelligence.mjs?v=20261217-intel2';

const agreementKinds=new Set(['Contracts & agreements','Amendments & renewals','SLAs & service schedules','Statements of work']);
function isBillingDocument(f){
 return /\b(?:invoice|receipt|bill)(?:s)?\b/i.test(f.name.replace(/[_-]/g,' ')) &&
  !/\b(?:bill of (?:sale|materials|lading)|agreement|contract|amendment)\b/i.test(f.name.replace(/[_-]/g,' '));
}
function isAgreementSource(f){
 return agreementKinds.has(f.kind)&&!isBillingDocument(f);
}
function billingClauses(f){
 return passages(f.pages).filter(hit=>!hit.heading&&
  /\b(?:free months?|months? free|at no (?:charge|cost)|waiv\w+|prorat\w+|billing (?:start|commencement|cycle|frequency)|begin billing|recurring (?:monthly |annual )?(?:charge|fee)|one[- ]time (?:charge|fee)|net\s+\d{1,3})\b/i.test(hit.text));
}
const termCache=new WeakMap();
function reviewTerms(f){
 if(!isAgreementSource(f)||!f.pages?.length)return [];
 if(termCache.has(f.pages))return termCache.get(f.pages);
 const rows=[], all=passages(f.pages), signatures=[], lengths=new Set();
 let lastSignature,fromEffective;
 function record(label,value,hit){if(!rows.some(r=>r.label===label&&r.value===value))rows.push({label,value,hit})}
 for(const hit of all){
  const t=hit.text.replace(/\s+/g,' ').trim();
  if(/effective on the date of the last signature/i.test(t)){lastSignature=hit;record('Effective date rule','Date of last signature',hit)}
  const m=t.match(/\bterm\s*\(months\)\s*:?\s*(\d{1,3})\b/i)||t.match(/\b(?:term length|initial term|service term|term of this agreement)\s*(?:is|of|shall be|:)?\s*(?:[a-z -]{1,32}\()?(\d{1,3})\)?\s*[- ]?months?\b/i);
  if(m&&+m[1]>0){
   lengths.add(+m[1]);record('Term',+m[1]+' months',hit);
   if(/beginning (?:from|on) (?:the )?effective date/i.test(t))fromEffective=hit
  }
  if(/(?:automatic(?:ally)? renew|renew(?:s|ed)? automatically|non[- ]?renewal|notice of (?:intent (?:not )?to renew|cancellation)|notice.{0,95}(?:expir|renew|end of (?:the )?term)|(?:expir|renew).{0,95}notice)/i.test(t))record('Renewal or notice clause',t,hit);
  const recurringTotal=t.match(/\bmonthly recurring total\s*:?\s*(\$[\d,]+\.\d{2})\b/i);
  if(recurringTotal)record('Quoted monthly total',recurringTotal[1]+' per month as quoted',hit);
  const waiver=t.match(/\bwill not be charged\b.{0,100}\brecurring monthly charge\b.{0,100}\bfollowing month\(s\) of the term:\s*((?:month \d{1,2}(?:, and | and |, )?)+)(?=\s*(?:[.;]|$))/i);
  if(waiver){
   const months=[...waiver[1].matchAll(/\bmonth (\d{1,2})\b/gi)].map(m=>Number(m[1]));
   if(months.length>1&&months.every((month,index)=>month===months[0]+index)){
    record('Billing credit','Recurring monthly charge waived in months '+months[0]+'–'+months.at(-1),hit);
   }
  }
  if(/(?:subject to|governed by).{0,85}master service[s]? agreement/i.test(t))record('Governing terms',t,hit);
 }
 for(const page of f.pages){
  const group=all.filter(x=>x.num===page.num),body=group.map(x=>x.text).join(' ');
  if(!/authorized signature|agreed to by|signed by|signature of/i.test(body)||/quote expires/i.test(body))continue;
  for(const hit of group){
   const m=hit.text.trim().match(/^(?:date\s*:?\s*)?(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}|\d{4}-\d\d-\d\d)$/i);
   const d=m&&parseCandidateDate(m[1]);if(!d)continue;
   signatures.push(d.iso);record('Signature page date',d.date,hit)
  }
 }
 if(lastSignature&&fromEffective&&lengths.size===1&&new Set(signatures).size===1){
  const d=new Date(signatures[0]+'T00:00:00Z'),day=d.getUTCDate();
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+[...lengths][0]);
  d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
  const iso=d.toISOString().slice(0,10);
  record('Projected term anniversary',parseCandidateDate(iso).date+' if '+signatures[0]+' was the final signature. Confirm before scheduling notice.',fromEffective)
 }
 termCache.set(f.pages,rows);return rows
}

// Consolidate display groups without altering original SharePoint files or paths.
function canonicalVendor(value){
 const name=vendorLabel(value),key=name.toLowerCase().replace(/[^a-z0-9]/g,'');
 if(['adcom','appdirect','appdirectformerlyadcom'].includes(key))return 'AppDirect (formerly ADCom)';
 if(['fusion','fusionconnect'].includes(key))return 'Fusion Connect';
 if(['ringcentral','ringcentraladcom'].includes(key))return 'RingCentral';
 if(['vector','vectorsecurity'].includes(key))return 'Vector Security';
 if(['olddevicework','zoldageddocs'].includes(key))return 'Archived Documents';
 return name;
}
// Optical sizing compensates for padding inside each source image. Scale the
// centered frame independently of the image hover animation and tile size.
const vendorLogoScale={
 'AppDirect (formerly ADCom)':1.86,'AT&T':1.21,'Fusion Connect':1.43,
 'Nextiva':1.86,'NexusTek':1.05,'Ricoh':1.35,'RingCentral':1.80,'Vector Security':1.66
};
const vendorLogoUrls={
 'AppDirect (formerly ADCom)':'https://images.seeklogo.com/logo-png/48/1/appdirect-logo-png_seeklogo-489695.png',
 'AT&T':'https://i.headtopics.com/images/2026/9/10/thestarphoenix/at-t-announces-new-iphone-18-pro-pro-max-and-folda-at-t-announces-new-iphone-18-pro-pro-max-and-folda-1453914D546A24B86C329F53849482B5-16x9.webp',
 'Fusion Connect':'https://www.fusionconnect.com/hubfs/images/press-releases/default.jpg',
 'Nextiva':'https://images.seeklogo.com/logo-png/33/1/nextiva-logo-png_seeklogo-333421.png',
 'NexusTek':'https://mma.prnewswire.com/media/2611765/Frame_1597879553_Logo.jpg?p=facebook',
 'Ricoh':'https://okhotsk-valley.com/images/wp/ricoh_logo_2x.png',
 'RingCentral':'https://logowik.com/content/uploads/images/ringcentral2048.logowik.com.webp',
 'Vector Security':'https://cdn.brandfetch.io/idscLOqDIe/w/200/h/195/theme/dark/logo.png?c=1bxid64Mup7aczewSAYMX&t=1789861857032'
};
const PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs';
const PDFWORKER='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
const styles='\
.ct-workspace{max-width:1550px;margin:0 auto;color:#eaf4ff;font:15px/1.5 system-ui;min-width:0}\
.ct-workspace *{box-sizing:border-box}\
.ct-workspace [hidden]{display:none!important}\
.ct-workspace .ct-header{display:flex;justify-content:space-between;gap:18px;align-items:center;flex-wrap:wrap;margin:0 0 17px}\
.ct-workspace .ct-header h1{font-size:clamp(24px,3vw,33px);letter-spacing:-.6px;margin:0;color:#fff}\
.ct-workspace .ct-header p{font-size:14px;color:#adc5df;margin:4px 0 0}\
.ct-workspace .ct-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\
.ct-workspace .ct-control,.ct-workspace .ct-actions button,.ct-workspace .ct-actions a,.ct-workspace .ct-search button,.ct-workspace .ct-chip,.ct-workspace .ct-link,.ct-workspace .ct-open{font:600 14px/1.35 system-ui;min-height:40px;border:1px solid #597492;color:#eaf4ff;padding:9px 13px;border-radius:8px;background:#203c5c;text-decoration:none;cursor:pointer;white-space:normal;display:inline-flex;align-items:center;justify-content:center;gap:6px}\
.ct-workspace :is(.ct-control,.ct-actions button,.ct-actions a,.ct-chip,.ct-link,.ct-open):hover{background:#2d537a}\
.ct-workspace .ct-primary,.ct-workspace .ct-search button{background:#3477ba;border-color:#5cabea;color:white}\
.ct-workspace .ct-primary:hover,.ct-workspace .ct-search button:hover{background:#3c8bd3}\
.ct-workspace .ct-search-panel{background:#1c3756;border:1px solid #526e8b;padding:clamp(14px,2.4vw,25px);border-radius:14px;margin:0 0 18px;box-shadow:0 5px 18px #08142022}\
.ct-workspace .ct-search-panel label{display:block;font-weight:700;font-size:15px;color:#e4f2ff;margin:0 0 9px}\
.ct-workspace .ct-search{display:flex;align-items:stretch;gap:9px}\
.ct-workspace .ct-search input{width:100%;min-width:0;flex:1;background:#f7fbff;color:#173653;border:2px solid #9bbadb;border-radius:8px;padding:14px 17px;font:500 17px system-ui;outline-offset:2px}\
.ct-workspace .ct-search button{min-width:99px;font-size:15px}\
.ct-workspace .ct-topics{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:13px 0 0}\
.ct-workspace .ct-topics span{font-size:13px;color:#bad2ea;margin-right:4px}\
.ct-workspace .ct-chip{font-size:12px;padding:6px 11px;min-height:32px;background:#152d49;border-color:#496b91;color:#d6e9fb}\
.ct-workspace .ct-status{font-size:13px;color:#a9c3de;margin:11px 0 0;min-height:20px}\
.ct-workspace .ct-filterbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 10px}\
.ct-workspace .ct-filterbar label{font-size:13px;font-weight:600;color:#b7d0e9}\
.ct-workspace .ct-filterbar select{min-width:180px;max-width:100%;padding:8px 10px;flex:0 1 auto}\
.ct-workspace .ct-filterbar .ct-link{margin-left:auto}\
.ct-workspace .ct-layout{display:grid;grid-template-columns:minmax(260px,0.82fr) minmax(0,1.55fr);gap:14px;align-items:start}\
.ct-workspace .ct-list,.ct-workspace .ct-detail{min-width:0;border:1px solid #4c6b8a;border-radius:12px;overflow:hidden;background:#1b3553}\
.ct-workspace .ct-list-head{padding:15px 16px;background:#1e3d60;border-bottom:1px solid #4c6b8a;display:flex;align-items:center;justify-content:space-between;gap:8px}\
.ct-workspace .ct-list-head h2{font-size:16px;margin:0;color:#fff}\
.ct-workspace .ct-pane{max-height:74vh;overflow:auto;overscroll-behavior:contain}\
.ct-workspace .ct-group{position:sticky;top:0;z-index:1;background:#284768;color:#a9d4f5;padding:9px 14px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.3px}\
.ct-workspace .ct-result{display:block;border:0;border-bottom:1px solid #425e7d;border-left:4px solid transparent;text-align:left;background:#1a3452;color:#eff6fc;padding:13px 16px 13px 12px;width:100%;cursor:pointer;border-radius:0;min-height:85px;box-shadow:none}\
.ct-workspace .ct-result:hover{background:#244b73}\
.ct-workspace .ct-result[aria-current=true]{border-left-color:#77c6ff;background:#284e78}\
.ct-workspace .ct-vendor{font-size:12px;font-weight:700;letter-spacing:.2px;color:#9ed9ff;display:block;margin-bottom:3px}\
.ct-workspace .ct-result strong{font-size:15px;line-height:1.4;display:block;overflow-wrap:anywhere;color:#fff}\
.ct-workspace .ct-result small{display:block;margin-top:5px;color:#b7cde3;font-size:12px;overflow-wrap:anywhere}\
.ct-workspace .ct-snippet{font-size:13px;line-height:1.5;margin:7px 0 0;color:#d7e7f7;overflow-wrap:anywhere}\
.ct-workspace mark{background:#ffe580;color:#17324c;border-radius:2px;padding:0 1px}\
.ct-workspace .ct-detail{background:#f8fbff;color:#183854;min-height:450px;box-shadow:0 6px 18px #07172a24}\
.ct-workspace .ct-detail-head{padding:clamp(16px,2.2vw,25px);border-bottom:1px solid #d5e2ee;background:#fff}\
.ct-workspace .ct-detail-head .ct-vendor{color:#236a9c;font-size:13px;text-transform:uppercase}\
.ct-workspace .ct-detail h2{font-size:clamp(20px,2.1vw,27px);line-height:1.25;color:#163957;margin:5px 0 8px;overflow-wrap:anywhere}\
.ct-workspace .ct-detail h3{font-size:17px;color:#1d4567;margin:0 0 11px}\
.ct-workspace .ct-detail .ct-filename{font-size:12px;color:#5a748e;overflow-wrap:anywhere;margin:0 0 16px}\
.ct-workspace .ct-detail .ct-actions button,.ct-workspace .ct-detail .ct-actions a,.ct-workspace .ct-detail .ct-open{color:#205b90;background:#fff;border-color:#b1c9df}\
.ct-workspace .ct-detail .ct-actions button:hover,.ct-workspace .ct-detail .ct-actions a:hover,.ct-workspace .ct-detail .ct-open:hover{background:#e6f0fa}\
.ct-workspace .ct-detail .ct-actions .ct-primary{background:#226aa7;color:#fff;border-color:#226aa7}\
.ct-workspace .ct-detail-body{padding:clamp(15px,2.2vw,25px)}\
.ct-workspace .ct-details-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px;margin:0 0 20px;border-top:1px solid #dbe5ef}\
.ct-workspace .ct-field{padding:10px 0;border-bottom:1px solid #dbe5ef;min-width:0}\
.ct-workspace .ct-field span{font-size:12px;color:#55738d;display:block;margin-bottom:3px}\
.ct-workspace .ct-field strong{font-size:14px;color:#173b5a;font-weight:650;overflow-wrap:anywhere}\
.ct-workspace .ct-field .ct-textlink{display:block;margin-top:4px}\
.ct-workspace .ct-textlink{border:0;background:transparent;color:#1768a2;text-decoration:underline;padding:0;font:600 12px/1.5 system-ui;cursor:pointer;text-align:left;overflow-wrap:anywhere}\
.ct-workspace .ct-reference{border:1px solid #d9e4ef;border-left:4px solid #5594c4;border-radius:8px;background:#fff;padding:14px 15px;margin:0 0 12px}\
.ct-workspace .ct-reference p{white-space:pre-wrap;margin:8px 0;font-size:15px;line-height:1.65;color:#233c54;overflow-wrap:anywhere}\
.ct-workspace .ct-reference small{font-size:12px;font-weight:700;color:#3b709a;display:block;overflow-wrap:anywhere}\
.ct-workspace .ct-hint{font-size:13px;color:#526d85;margin:0 0 14px}\
.ct-workspace .ct-blank{padding:25px;color:#bdd2e7}\
.ct-workspace .ct-detail .ct-blank{padding:clamp(25px,4vw,54px);color:#57728b;min-height:420px;display:grid;align-content:center;justify-items:start}\
.ct-workspace .ct-blank h2{font-size:22px;color:#1c456a}\
.ct-workspace .ct-reader-host{min-width:0;scroll-margin-top:85px} .ct-workspace .ct-reader-host .cr-selected-block{scroll-margin-top:115px}\
.ct-workspace dialog{width:min(650px,94vw);max-height:85vh;border:0;border-radius:12px;padding:24px;background:#f9fbfd;color:#1e3b56;overflow:auto}\
.ct-workspace dialog::backdrop{background:#071a2bc9}\
.ct-workspace dialog :is(button,input,select){min-height:40px;padding:8px 12px;color:#194971;background:white;border:1px solid #aac0d5;border-radius:7px}\
.ct-workspace .ct-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\
@media(max-width:950px){.ct-workspace .ct-layout{grid-template-columns:minmax(200px,.8fr) minmax(0,1.2fr)}.ct-workspace .ct-detail .ct-actions{gap:5px}.ct-workspace .ct-detail .ct-actions :is(button,a){font-size:12px;padding:8px 9px}}\
@media(max-width:700px){.ct-workspace .ct-header{margin-bottom:12px}.ct-workspace .ct-layout{grid-template-columns:1fr}.ct-workspace .ct-pane{max-height:38vh}.ct-workspace .ct-search input{font-size:16px;padding:11px}.ct-workspace .ct-search button{min-width:70px;padding:8px}.ct-workspace .ct-filterbar select{width:100%;flex:1}.ct-workspace .ct-details-grid{grid-template-columns:1fr 1fr}.ct-workspace .ct-detail{min-height:320px}.ct-workspace .ct-detail .ct-blank{min-height:230px}.ct-workspace .ct-filterbar .ct-link{margin-left:0}.ct-workspace .ct-topics{gap:5px}.ct-workspace .ct-chip{font-size:12px}.ct-workspace .ct-detail-body{padding:15px}}';
const intelligenceStyles = `
.ct-workspace .ci-logo-frame{width:100%;height:78px;display:flex;align-items:center;justify-content:center;background:#fff;border-radius:5px;overflow:hidden;margin-bottom:6px}
.ct-workspace .ci-logo-frame img{display:block;width:100%;height:100%;max-width:180px;object-fit:contain}
.ct-workspace .ci-grid .ci-tile{min-height:176px;width:100%}
.ct-workspace .ci-archive{margin-top:24px;padding-top:18px;border-top:1px solid #d2e0ec}
.ct-workspace .ci-archive .ci-tile{width:100%;max-width:340px}

.ct-workspace .ci-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 16px;border-bottom:1px solid #486683;padding:0 0 10px}
.ct-workspace .ci-tabs button{background:transparent;border:1px solid transparent;color:#bed5ec;min-height:42px;padding:8px 15px}
.ct-workspace .ci-tabs button[aria-pressed=true]{background:#2c5784;border-color:#689dca;color:#fff}
.ct-workspace .ci-surface{color:#1a3650;background:#f8fbfd;border-radius:14px;border:1px solid #b5cde0;padding:clamp(16px,2.4vw,28px);margin-bottom:16px;min-width:0}
.ct-workspace .ci-surface h2{font-size:clamp(20px,2.1vw,26px);color:#183c5c;letter-spacing:-.02em;margin:0 0 8px}
.ct-workspace .ci-surface h3{color:#1b4465;font-size:16px;margin:0 0 8px}
.ct-workspace .ci-surface p{margin:6px 0 13px;color:#45627a;overflow-wrap:anywhere}
.ct-workspace .ci-surface .ct-control,.ct-workspace .ci-surface .ct-open{background:white;color:#185d91;border-color:#abc5dc}
.ct-workspace .ci-surface .ct-open:hover,.ct-workspace .ci-surface .ct-control:hover{background:#e4f1fc}
.ct-workspace .ci-surface .ct-primary{background:#246daf;color:#fff;border-color:#246daf}
.ct-workspace .ci-surface .ci-primary-line{font-size:16px;line-height:1.6;color:#163650;white-space:pre-wrap}
.ct-workspace .ci-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:12px;margin-top:16px}
.ct-workspace .ci-tile{display:flex;flex-direction:column;align-items:flex-start;gap:5px;text-align:left;border:1px solid #c5d5e5;border-radius:10px;background:#fff;color:#173c5c;padding:16px;min-height:94px;overflow-wrap:anywhere}
.ct-workspace .ci-tile:hover{background:#eaf4fc;border-color:#5f9bc9}
.ct-workspace .ci-tile strong{font-size:17px;color:#153b5d}
.ct-workspace .ci-tile small,.ct-workspace .ci-meta{color:#55738c;font-size:12px}
.ct-workspace .ci-evidence{background:white;border:1px solid #cedde9;border-left:4px solid #4388bf;border-radius:9px;padding:15px;margin:12px 0}
.ct-workspace .ci-evidence small{color:#4d6f8f;display:block;overflow-wrap:anywhere}
.ct-workspace .ci-evidence .ct-row{margin-top:10px}
.ct-workspace .ci-attributes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:10px;margin-top:14px}
.ct-workspace .ci-attribute{background:white;border:1px solid #d6e2ed;border-radius:9px;padding:13px;min-width:0}
.ct-workspace .ci-attribute p{font-size:14px;white-space:pre-wrap;color:#213f58}
.ct-workspace .ci-deadline{display:grid;grid-template-columns:minmax(140px,.35fr) minmax(0,1fr) auto;align-items:start;gap:12px;border-top:1px solid #d2e0ec;padding:14px 0}
.ct-workspace .ci-deadline strong{display:block;color:#1c435f;overflow-wrap:anywhere}
.ct-workspace .ci-due{font-weight:700;color:#8c480b;font-size:13px}
.ct-workspace .ci-sectionhead{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ct-workspace .ci-subtle{font-size:13px}
.ct-workspace .ci-search-title{font-size:clamp(20px,3vw,30px);font-weight:750;letter-spacing:-.03em;color:white;margin:0 0 9px}
.ct-workspace .ci-empty{padding:12px 0;color:#516c84}
.ct-workspace .ci-search-form{margin:10px 0 0}
.ct-workspace .ci-status{font-size:13px;color:#b3cde5}
@media(max-width:700px){.ct-workspace .ci-deadline{grid-template-columns:1fr}.ct-workspace .ci-tabs button{flex:1 1 auto;padding:8px}.ct-workspace .ci-surface{padding:16px}.ct-workspace .ci-grid{grid-template-columns:1fr 1fr;gap:8px}.ct-workspace .ci-tile{padding:12px}}
@media(max-width:420px){.ct-workspace .ci-grid{grid-template-columns:1fr}}

/* Vendor directory only: dark, logo-led tiles; document views stay unchanged. */
.ct-workspace .ci-surface.ci-vendor-directory{background:radial-gradient(ellipse at 15% 0%,#1c3852 0%,#111f30 42%,#0c1624 100%);border:1px solid #34516c;color:#e7f1fc;box-shadow:0 16px 48px #060d1866}
.ct-workspace .ci-vendor-directory h2{color:#f2f7ff}
.ct-workspace .ci-vendor-directory h3{color:#d2e5f6}
.ct-workspace .ci-vendor-directory p{color:#9eb6cd}
.ct-workspace .ci-vendor-directory .ci-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:22px}
.ct-workspace .ci-vendor-directory .ci-brand-tile{position:relative;display:grid;place-items:center;isolation:isolate;aspect-ratio:16/9;min-height:0;height:auto;width:100%;min-width:0;overflow:hidden;padding:0;border:1px solid #3c5870;border-radius:12px;background:linear-gradient(135deg,#263d50,#142434 68%,#101c2b);box-shadow:inset 0 1px 0 #d9eeff13,0 8px 20px #02091455;transition:transform 200ms ease,border-color 200ms ease,box-shadow 200ms ease;cursor:pointer}
.ct-workspace .ci-vendor-directory .ci-brand-tile:hover,.ct-workspace .ci-vendor-directory .ci-brand-tile:focus-visible{border-color:#69caff;transform:translateY(-3px);box-shadow:0 0 0 1px #59baff66,0 8px 24px #0a7bc344;outline:none}
.ct-workspace .ci-vendor-directory .ci-brand-tile .ci-logo-frame{position:absolute;inset:0;display:grid;place-items:center;width:100%;height:100%;background:none;margin:0;border-radius:inherit;opacity:0}
.ct-workspace .ci-vendor-directory .ci-logo-ready .ci-logo-frame{opacity:1}
.ct-workspace .ci-vendor-directory .ci-logo-frame img{width:88%;height:86%;max-width:none;object-fit:contain;filter:brightness(.88);transition:transform 200ms ease}
.ct-workspace .ci-vendor-directory .ci-brand-tile:hover img{transform:scale(1.035)}
.ct-workspace .ci-vendor-directory .ci-brand-fallback{display:block;text-align:center;max-width:90%;font-size:clamp(15px,2vw,24px);color:#152d45;letter-spacing:-.02em;font-weight:700;padding:12px}
.ct-workspace .ci-vendor-directory .ci-logo-ready .ci-brand-fallback{visibility:hidden}
.ct-workspace .ci-vendor-directory .ci-archive{border-top:1px solid #344c62}
.ct-workspace .ci-vendor-directory .ci-archive .ci-tile{background:#172a3b;border-color:#3c566e;color:#dceafa;min-height:58px}
.ct-workspace .ci-vendor-directory .ci-archive .ci-tile strong{color:#dceafa}
.ct-workspace .ci-vendor-directory .ci-archive .ci-tile small{display:none}
@media(max-width:1100px){.ct-workspace .ci-vendor-directory .ci-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:760px){.ct-workspace .ci-vendor-directory .ci-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}
@media(max-width:380px){.ct-workspace .ci-vendor-directory .ci-grid{grid-template-columns:1fr}}

.ct-workspace .ci-vendor-directory .ci-brand-tile{aspect-ratio:16/9;background:linear-gradient(135deg,#c3cdd7 0%,#a2b4c5 52%,#8299ad 100%);border-color:#8da6ba;box-shadow:inset 0 1px 0 #edf4ff99,0 6px 16px #02091444}
.ct-workspace .ci-vendor-directory .ci-logo-frame img{width:84%;height:76%;max-width:none;object-fit:contain;filter:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cfilter%20id%3D%22knockout%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeColorMatrix%20in%3D%22SourceGraphic%22%20type%3D%22matrix%22%20values%3D%221%200%200%200%200%20%200%201%200%200%200%20%200%200%201%200%200%20%20-.333%20-.333%20-.333%200%201%22%2F%3E%3CfeComponentTransfer%3E%3CfeFuncA%20type%3D%22linear%22%20slope%3D%225%22%20intercept%3D%220%22%2F%3E%3C%2FfeComponentTransfer%3E%3CfeComposite%20in2%3D%22SourceGraphic%22%20operator%3D%22in%22%2F%3E%3C%2Ffilter%3E%3C%2Fsvg%3E#knockout");}
.ct-workspace .ci-contract-summary{border-top:1px solid #c6d6e5;padding:18px 0;min-width:0}
.ct-workspace .ci-contract-summary details{overflow-wrap:anywhere;font-size:13px;color:#285674}
.ct-workspace .ci-contract-summary summary{cursor:pointer;padding:8px 0;font-weight:600}
.ct-workspace .ci-contract-summary .ct-textlink{display:block;min-height:44px}
@media(max-width:700px){.ct-workspace .ci-attributes{grid-template-columns:minmax(0,1fr)}.ct-workspace .ci-contract-summary .ct-open{min-height:44px}.ct-workspace .ci-deadline .ct-row{flex-wrap:wrap}.ct-workspace .ci-deadline .ct-open{min-height:44px}}
@media(prefers-reduced-motion:reduce){.ct-workspace .ci-vendor-directory .ci-brand-tile,.ct-workspace .ci-vendor-directory .ci-logo-frame img{transition:none}.ct-workspace .ci-vendor-directory .ci-brand-tile:hover{transform:none}}
`;
export async function mountContractWorkspace(view,{signal,account,isCurrent,getSharePointToken,getWorkbookWriteToken,portalRoot,initialQuery='',onRefresh,cache,pdfPageLines,readPdfPage,appendHighlights,interactive=false,readOnly=false}){
 const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
 const add=(p,t,v='',c='')=>{const e=el(t,v,c);p.append(e);return e};
 const button=(p,v,f,c='')=>{const b=add(p,'button',v,c);b.type='button';b.onclick=f;return b};
 const link=(p,v,url,c='')=>{const a=add(p,'a',v,c);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
 const host=el('section','','ct-workspace');view.replaceChildren(host);add(host,'style',styles+intelligenceStyles+milestoneStyles);
 const alive=()=>!signal.aborted&&isCurrent()&&host.isConnected;
 const header=add(host,'header','','ct-header'),title=add(header,'div');add(title,'h1','Contract Management');add(title,'p','Find contractual commitments, compare vendor terms and prepare for renewals.');
 const actions=add(header,'div','','ct-actions');
 const base='https://graph.microsoft.com/v1.0',site='https://tritonstonela.sharepoint.com/sites/IT';
 button(actions,'Refresh',onRefresh);
 const library=add(host,'div'),searchPanel=add(library,'section','','ct-search-panel');
 add(searchPanel,'div','What do you need to know?','ci-search-title');
 const label=add(searchPanel,'label','Ask a question or search by vendor, document or clause');label.htmlFor='ct-research-search';
 const form=add(searchPanel,'form','','ct-search ci-search-form'),q=add(form,'input');q.type='search';q.id='ct-research-search';q.placeholder='e.g. What is Nextiva’s service level commitment?';q.value=initialQuery;q.autocomplete='off';q.setAttribute('aria-label','Search contracts and their contents');
 const searchButton=add(form,'button','Search');searchButton.type='submit';
 const topicRow=add(searchPanel,'div','','ct-topics');add(topicRow,'span','Quick searches:');
 for(const [label,value] of [['Service levels','SLA'],['Renewal','renewal'],['Cancellation','termination notice'],['Pricing','pricing'],['Signatures','signed']]){
  button(topicRow,label,()=>{const old=queryPlan(q.value,docs(),vendor.value);q.value=(old.vendorTerms.join(' ')+' '+value).trim();runQuery(true)},'ct-chip');
 }
 const progress=add(searchPanel,'p','Loading contracts…','ct-status');progress.setAttribute('role','status');
 const tabs=add(library,'nav','','ci-tabs');tabs.setAttribute('aria-label','Contract workspace views');
 const overview=add(library,'section','','ci-surface');const filters=add(library,'div','','ct-filterbar'),kindLabel=add(filters,'label','Document type');kindLabel.htmlFor='ct-document-type';
 const type=add(filters,'select','','ct-control');type.id='ct-document-type';for(const k of ['All document types',...categories]){const o=add(type,'option',k);o.value=k==='All document types'?'':k}
 const vendorLabelEl=add(filters,'label','Vendor');vendorLabelEl.htmlFor='ct-vendor-filter';const vendor=add(filters,'select','','ct-control');vendor.id='ct-vendor-filter';vendor.add(new Option('All vendors',''));
 button(filters,'Clear filters',()=>{type.value='';vendor.value='';q.value='';selectedId=null;runQuery(true)},'ct-link');
 const layout=add(library,'div','','ct-layout'),listPanel=add(layout,'section','','ct-list');
 const listHead=add(listPanel,'div','','ct-list-head');const resultsLabel=add(listHead,'h2','Documents');const pane=add(listPanel,'div','','ct-pane');pane.setAttribute('aria-label','Document results');
 const detail=add(layout,'section','','ct-detail');detail.setAttribute('aria-label','Document research');
 const readerHost=add(host,'div','','ct-reader-host');readerHost.hidden=true;
 const dialog=add(host,'dialog');dialog.onclose=()=>dialog.replaceChildren();
 let mode=initialQuery?'search':'vendors',scanRequested=false;
 const tabButtons=new Map();
 for(const [key,label] of [['vendors','Vendor directory'],['search','Search & documents'],['deadlines','Renewal watch'],['readiness','Readiness calendar']].filter(([key])=>!readOnly||key!=='readiness'))tabButtons.set(key,button(tabs,label,()=>{mode=key;if(key==='readiness'){scanRequested=true;runReady=true}q.value='';type.value='';vendor.value='';selectedId=null;manualSelection=false;draw();pump()},'ct-control'));
 let token,drive,missed=0,loading=true,selectedId=null,viewerController=null,queryTimer=null,drawTimer=null,workerCount=0,pdfLib,runReady=false;
 const files=new Map(),seen=new Set(),queue=[],active=new Set(),attempted=new Set();
 function displayTerms(parent,f){
  for(const row of reviewTerms(f)){
   const box=add(parent,'article','','ci-attribute');box.style.overflowWrap='anywhere';
   add(box,'h3',row.label);add(box,'p',row.value);button(box,'Source · '+row.hit.ref.split(' · ')[0],()=>preview(f,row.hit),'ct-textlink')
  }
 }
 const docs=()=>[...files.values()];
 const agreementDocs=()=>docs().filter(isAgreementSource);
 const cacheKey=f=>JSON.stringify([account.homeAccountId,drive,f.id,f.eTag]);
 const cached=f=>f.eTag?cache.get(cacheKey(f)):null;
 signal.addEventListener('abort',()=>{viewerController?.abort();clearTimeout(queryTimer);clearTimeout(drawTimer);if(dialog.open)dialog.close();files.clear()},{once:true});
 async function get(path){
  if(!alive())throw Error('Session ended');
  const url=new URL(path.startsWith('/')?base+path:path);if(url.origin!=='https://graph.microsoft.com')throw Error('Unexpected source');
  const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});if(!response.ok)throw Error('SharePoint returned '+response.status);return response.json();
 }
 async function list(path,visit){while(path){const data=await get(path);for(const item of data.value)visit(item);path=data['@odata.nextLink']}}
 const fields='?$select=id,name,webUrl,folder,file,size,lastModifiedDateTime,parentReference,eTag&$top=200';
 function collect(f){
  if(!f.webUrl||!f.webUrl.toLowerCase().startsWith(site.toLowerCase()+'/')||seen.has(f.id))return;
  seen.add(f.id);const path=decodeURIComponent(f.parentReference?.path?.split('root:')[1]||new URL(f.webUrl).pathname.split('/').slice(4,-1).join('/')).split('/').filter(Boolean).concat(f.name),n=f.name;
  if(/responsibility|signed cp ra|cp ra ind|computer.replacement|cellphone resp|old user data|hr-temp/i.test(path.join('/')))return;
  if(f.folder){queue.push(f.id);return}
  if(!f.file||!/\.(pdf|docx?|xlsx?|msg|png|jpe?g)$/i.test(n))return;
  const central=/^all contracts$/i.test(path[0]),kind=classify(n);
  const match=(!['Unclassified','Supporting documents'].includes(kind))||/prsch|sched.?a|service order|tritonerba|rental|financ/i.test(n);
  if(!central&&!match&&!/adcom contracts/i.test(path[0]))return;
  let vendorName=path.length===1?'IT library':central&&path.length>2?path[1]:path[0];
  // Brand names in filenames can resolve files stored in generic or reseller folders.
  const brand=n.match(/\b(?:nextiva|agcon|ringcentral|fusion|nexustek|bluenote|compucom|appdirect|adcom|sangoma|rock[- ]it|stone profits|nu technology|at&t)\b/i);
  if(brand){const canonical={'nextiva':'Nextiva','agcon':'AgCon','ringcentral':'RingCentral','fusion':'Fusion','nexustek':'NexusTek','bluenote':'BlueNote','compucom':'CompuCom','appdirect':'AppDirect','adcom':'AdCom','sangoma':'Sangoma','rock-it':'Rock-It','rock it':'Rock-It','stone profits':'Stone Profits','nu technology':'NU Technology','at&t':'AT&T'};vendorName=canonical[brand[0].toLowerCase()]||vendorName}
  const ext=n.split('.').pop().toLowerCase(),obj={...f,vendor:canonicalVendor(vendorName),originalVendor:vendorLabel(vendorName),path:path.slice(0,-1).join(' / '),format:ext,kind,pages:[],state:/^(pdf|docx)$/.test(ext)?'Not indexed':'Unsupported'};
  const prev=cached(obj);if(prev){obj.pages=prev.pages;obj.state=prev.state;obj.kind=classify(obj.name,obj.pages)}
  files.set(f.id,obj);
 }
 async function loadBytes(f,readerSignal=signal){
  if(!alive()||readerSignal.aborted||!files.has(f.id))throw Error('Session ended');
  if(f.size>50000000)throw Error('Use SharePoint for files larger than 50 MB.');
  token=await getSharePointToken(false);readerSignal.throwIfAborted();
  const meta=await get(drive+'/items/'+encodeURIComponent(f.id)),url=meta['@microsoft.graph.downloadUrl'];
  if(!url||new URL(url).protocol!=='https:'||(f.eTag&&meta.eTag!==f.eTag))throw Error('File changed; refresh the library.');
  const response=await fetch(url,{signal:readerSignal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('File could not load.');const bytes=await response.arrayBuffer();readerSignal.throwIfAborted();return bytes;
 }
 function saveIndex(f,pages,state){if(!alive())return;f.pages=pages;f.state=state;f.kind=classify(f.name,pages);if(f.eTag&&state==='Indexed')cache.set(cacheKey(f),{pages,state})}
 async function indexFile(f){
  active.add(f.id);attempted.add(f.id);f.state='Reading';workerCount++;scheduleDraw();
  let task;const pages=[];
  try{
   const bytes=await loadBytes(f);if(!alive())return;
   if(f.format==='docx'){
    const sections=await extractWordSections(bytes);saveIndex(f,sections,sections.length&&sections.some(s=>s.text?.trim())?'Indexed':'Review');
   }else{
    pdfLib ||= import(PDFJS).then(lib=>{lib.GlobalWorkerOptions.workerSrc=PDFWORKER;return lib});
    const lib=await pdfLib;if(!alive())return;
    task=lib.getDocument({data:new Uint8Array(bytes),isEvalSupported:false});task.onPassword=()=>{void task.destroy().catch(()=>{})};
    const pdf=await task.promise;if(!alive())return;
    let review=false;
    for(let num=1;num<=pdf.numPages;num++){
     if(!alive())return;
     const page=await pdf.getPage(num),content=await page.getTextContent(),lines=pdfPageLines(content.items,num);
     const parsed=parseContractPage(num,lines,readPdfPage);pages.push(parsed);
     if(parsed.text.trim().length<30)review=true;page.cleanup();
    }
    saveIndex(f,pages,review?'Review':'Indexed');
   }
  }catch{if(alive())saveIndex(f,pages,'Review')}finally{await task?.destroy().catch(()=>{});active.delete(f.id);workerCount--;if(alive()){scheduleDraw();pump()}}
 }
 function currentPlan(){return queryPlan(q.value,docs(),vendor.value)}
 function candidates(plan=currentPlan()){
  return docs().filter(f=>(!type.value||type.value===f.kind)&&(!plan.scope.size||plan.scope.has(f.vendor)));
 }
 function searchTarget(plan,scope){
  if(!plan.hasQuery||!plan.sets.length)return [];
  if(plan.sets.every(s=>!s.concept)){const named=scope.filter(f=>metadataMatches(f,plan));if(named.length)return named;}
  return scope;
 }
 function pump(){
  if(!alive()||!runReady)return;
  const browsingVendor=mode==='vendors'&&!!vendor.value;
  if(loading&&!browsingVendor)return;
  const plan=currentPlan(),scope=candidates(plan),chosen=files.get(selectedId);
  const target=(mode==='deadlines'||mode==='readiness')?docs():mode==='vendors'&&vendor.value?scope:searchTarget(plan,scope);
  const todo=[...new Map([...(chosen?[chosen]:[]),...target].map(f=>[f.id,f])).values()].filter(f=>f.state==='Not indexed'&&!attempted.has(f.id)&&!active.has(f.id));
  todo.sort((a,b)=>(Number(b.id===selectedId)-Number(a.id===selectedId))+(Number(!!searchDocument(b,plan))-Number(!!searchDocument(a,plan)))*.2||Number(b.kind==='Contracts & agreements')-Number(a.kind==='Contracts & agreements')||a.name.localeCompare(b.name));
  while(workerCount<3&&todo.length){void indexFile(todo.shift())}
 }
 function scheduleDraw(){if(!drawTimer)drawTimer=setTimeout(()=>{drawTimer=null;if(alive())draw()},100)}
 function updateVendors(){
  const current=vendor.value,opts=[...new Set(docs().map(f=>f.vendor))].sort((a,b)=>vendorLabel(a).localeCompare(vendorLabel(b)));
  const existing=[...vendor.options].slice(1).map(o=>o.value);
  if(existing.join('|')!==opts.join('|')){vendor.replaceChildren(new Option('All vendors',''));for(const v of opts)vendor.add(new Option(vendorLabel(v),v));vendor.value=opts.includes(current)?current:''}
 }
 function closeReader(){viewerController?.abort();viewerController=null;readerHost.replaceChildren();readerHost.hidden=true;library.hidden=false;header.hidden=false;draw();host.scrollIntoView({block:'start'})}
 async function preview(f,hit=null,term=''){
  viewerController?.abort();viewerController=new AbortController();const selectedSignal=viewerController.signal;
  library.hidden=true;header.hidden=true;readerHost.hidden=false;readerHost.replaceChildren(el('p','Opening private document…'));host.scrollIntoView({block:'start'});
  try{await mountContractReader(readerHost,{file:f,files:docs(),signal:selectedSignal,onChoose:next=>preview(next),onBack:closeReader,onReminders:reminders,loadBytes,pdfPageLines,readPdfPage,appendHighlights,initialPage:hit?.num||1,initialBlock:hit?.block??-1,initialExcerpt:hit?.text||'',initialQuery:term,onIndexed:(pages,state)=>{if(alive()&&!selectedSignal.aborted)saveIndex(f,pages,state)}})}
  catch{if(alive()&&!selectedSignal.aborted){readerHost.replaceChildren(el('p','The reader could not load this document.'));button(readerHost,'Return to search',closeReader,'ct-open');link(readerHost,'Open original',f.webUrl,'ct-open')}}
 }
 async function download(f,b){
  b.disabled=true;const prior=b.textContent;b.textContent='Downloading…';
  try{const bytes=await loadBytes(f),url=URL.createObjectURL(new Blob([bytes]));const a=el('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);b.textContent=prior}
  catch{b.textContent='Download unavailable — open original';setTimeout(()=>{b.textContent=prior},4000)}finally{b.disabled=false}
 }
 function evidenceCard(parent,f,hit,plan,label=''){
  const card=add(parent,'article','','ci-evidence');
  if(label)add(card,'h3',label);
  add(card,'small',vendorLabel(f.vendor)+' · '+docTitle(f)+' · '+f.kind);
  const quote=add(card,'p','','ci-primary-line');appendHighlights(quote,hit.text,highlightPattern(plan));
  add(card,'small',hit.ref);
  const row=add(card,'div','','ct-row');button(row,'Read source',()=>preview(f,hit,plan.sets.map(x=>x.terms[0]).join(' ')),'ct-open');
  return card;
 }
 function chooseVendor(name){mode='vendors';q.value='';type.value='';vendor.value=name;selectedId=null;manualSelection=false;runReady=true;draw();pump()}
 function showQuestion(question,v=''){mode='search';type.value='';vendor.value=v;q.value=question;runQuery(true)}
 function answerTermSummary(f){
  const rows=reviewTerms(f);
  const terms=rows.filter(r=>r.label==='Term');
  const signatureDates=rows.filter(r=>r.label==='Signature page date');
  const months=terms.length===1?Number(terms[0].value.match(/^(\d+) months$/)?.[1]):0;
  const signed=signatureDates.length===1?parseCandidateDate(signatureDates[0].value):null;
  let anniversary=null;
  if(months>0&&signed){
   const d=new Date(signed.t),day=d.getUTCDate();
   d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);
   d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
   anniversary=parseCandidateDate(d.toISOString().slice(0,10));
  }
  const activation=passages(f.pages).find(h=>!h.heading&&/\b(?:service activation|billing start date|begin billing|service commencement)\b/i.test(h.text)&&/\b(?:install|activation|commenc|start)\w*\b/i.test(h.text));
  return {terms,signatureDates,anniversary,activation};
 }
 function renderDirectAnswer(plan,scope){
  if(!plan.intent)return;
  const label={expiration:'Contract expiration',renewal:'Contract renewal',notice:'Cancellation / notice deadline',effective:'Contract effective date',duration:'Contract duration'}[plan.intent];
  const pending=loading||scope.some(f=>['Not indexed','Reading'].includes(f.state));
  const incomplete=scope.some(f=>['Review','Unsupported'].includes(f.state))||missed>0;
  const box=add(overview,'section','','ci-contract-summary');
  add(box,'h2',label+(plan.scope.size?' · '+[...plan.scope].map(vendorLabel).join(', '):''));
  const seen=new Set();
  const findings=answerEvidence(scope.filter(isAgreementSource),plan.intent).filter(({f})=>{
   // Only collapse fully indexed duplicates with the same filename and extracted content.
   if(f.state!=='Indexed')return true;
   const key=JSON.stringify([f.vendor,f.name,passages(f.pages).map(p=>p.text)]);
   if(seen.has(key))return false;seen.add(key);return true;
  });
  const projections=plan.intent==='expiration'?scope.filter(f=>['Contracts & agreements','Amendments & renewals','SLAs & service schedules'].includes(f.kind)).flatMap(f=>reviewTerms(f).filter(r=>r.label==='Projected term anniversary').map(r=>({f,r}))):[];
  if(pending)add(box,'p','Checking agreements and amendments. Results below are preliminary.','ci-subtle');
  if(!findings.some(x=>x.values.length)&&plan.intent!=='duration'){
   add(box,'h3',pending?'No explicit date located yet':plan.intent==='expiration'?'Current contract end date not verified':'No explicit date located in readable agreements');
   add(box,'p',plan.intent==='expiration'?'The provisions below may describe the initial term or automatic renewal. A service activation date, amendment, or renewal history may be needed to establish the current end date.':'Review the relevant provisions and original agreement before relying on a deadline.');
  }
  if(plan.intent==='expiration'||plan.intent==='duration'){
   const lengths=[...new Set(findings.flatMap(({f})=>answerTermSummary(f).terms.map(t=>t.value)))];
   if(lengths.length)add(box,'h3','Stated term'+(lengths.length>1?'s':'')+': '+lengths.join(' / '));
  }
  if(!findings.length&&!projections.length&&plan.intent==='duration')add(box,'p',pending?'Looking for the term length…':'No contract duration was located in the readable agreements.');
  if(findings.filter(x=>x.values.length).length>1)add(box,'p','Multiple agreements contain dates. These may cover separate services or superseding terms; no single controlling date has been assumed.','ci-subtle');
  for(const {f,values,clauses,renewal} of findings){
   const card=add(box,'article','','ci-evidence');add(card,'h3',docTitle(f));add(card,'small',vendorLabel(f.vendor)+' · '+f.kind);
   for(const {value,passage} of values){const d=parseCandidateDate(value);add(card,'h3',(plan.intent==='expiration'?'Stated end date: ':'Stated date: ')+(d?.date||value));add(card,'p',passage.text);button(card,'Read source · '+passage.ref,()=>preview(f,passage),'ct-open')}
   if(plan.intent==='expiration'||plan.intent==='duration'){
    const summary=answerTermSummary(f);
    for(const t of summary.terms){add(card,'strong','Stated term: '+t.value);button(card,'Term source · '+t.hit.ref,()=>preview(f,t.hit),'ct-open')}
    for(const s of summary.signatureDates){add(card,'p','Date on signature page: '+s.value);button(card,'Signature source · '+s.hit.ref,()=>preview(f,s.hit),'ct-open')}
    if(summary.anniversary&&!values.length){add(card,'h3','Signing anniversary: '+summary.anniversary.date);add(card,'small','Calendar reference only, calculated from signature date and term length. Not the contractual expiration date unless the term began at signing.','ci-meta')}
    if(summary.activation){add(card,'p',summary.activation.text);button(card,'Activation / billing source · '+summary.activation.ref,()=>preview(f,summary.activation),'ct-open')}
   }
   const dates=new Set(values.map(x=>x.passage.text));
   for(const hit of [...new Map([...renewal,...clauses].map(h=>[h.ref,h])).values()].filter(h=>!dates.has(h.text)).slice(0,3)){add(card,'p',hit.text);button(card,'Read provision · '+hit.ref,()=>preview(f,hit),'ct-open')}
   
  }
  for(const {f,r} of projections){const card=add(box,'article','','ci-evidence');add(card,'h3','Conditional initial-term anniversary · '+docTitle(f));add(card,'p',r.value);add(card,'small','This is not a verified current expiration date.');button(card,'Read calculation basis · '+r.hit.ref,()=>preview(f,r.hit),'ct-open')}
  if(plan.intent==='notice')for(const item of computedNoticeDates(scope)){const card=add(box,'article','','ci-evidence');add(card,'h3','Calculated notice deadline: '+item.date);add(card,'p',docTitle(item.f)+' · '+item.noticeDays+' calendar days before stated expiration. Verify the controlling term.');button(card,'Read notice clause',()=>preview(item.f,item.hit),'ct-open');button(card,'Read expiration clause',()=>preview(item.f,item.basis),'ct-open')}
  if(incomplete)add(box,'p','Some originals could not be fully read. Verify the controlling signed agreement and amendments in SharePoint.','ci-subtle');
 }
 function renderOverview(plan,scope,ranked){
  overview.replaceChildren();overview.classList.remove('ci-vendor-directory');
  for(const [key,b] of tabButtons)b.setAttribute('aria-pressed',String(mode===key));
  layout.hidden=mode==='readiness'||mode==='deadlines'||(mode==='vendors'&&!vendor.value);
  filters.hidden=mode==='readiness'||mode==='deadlines'||(mode==='vendors'&&!vendor.value);
  overview.hidden=false;
  if(mode==='vendors'){
   if(!vendor.value){
    add(overview,'h2','Vendor directory');add(overview,'p','Choose a vendor to see related agreements, amendments, schedules and extracted contract terms.');
    const readinessHead=add(overview,'div','','cm-head'),readinessCopy=add(readinessHead,'div');add(readinessCopy,'h3','Readiness calendar');readiness.summary(readinessCopy,{loading});button(readinessHead,'Open readiness calendar',()=>{mode='readiness';scanRequested=true;runReady=true;draw();pump()},'ct-open ct-primary');
    const grid=add(overview,'div','','ci-grid');
    const names=[...new Set(docs().map(f=>f.vendor))].sort((a,b)=>a.localeCompare(b));
    const archived=names.includes('Archived Documents');
    const activeNames=names.filter(n=>n!=='Archived Documents');
    overview.classList.add('ci-vendor-directory');
    for(const name of activeNames){
      const tile=button(grid,'',()=>chooseVendor(name),'ci-tile ci-brand-tile');
      tile.setAttribute('aria-label',name);tile.title=name;
      const label=add(tile,'strong',name,'ci-brand-fallback');
      const logo=vendorLogoUrls[name];
      if(logo){
        const frame=add(tile,'div','','ci-logo-frame'),img=add(frame,'img');
        img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
        img.addEventListener('load',()=>{tile.classList.add('ci-logo-ready')},{once:true});
        img.addEventListener('error',()=>{frame.remove();tile.classList.remove('ci-logo-ready')},{once:true});
        frame.style.transform='scale('+(vendorLogoScale[name]||1)+')';
        img.src=logo;
      }
    }
    if(archived){const archive=add(overview,'div','','ci-archive');add(archive,'h3','Archived documents');const tile=button(archive,'',()=>chooseVendor('Archived Documents'),'ci-tile');add(tile,'strong','Archived Documents');add(tile,'small','Historical device work and aged records');}
    if(!names.length)add(overview,'p',loading?'Loading vendors…':'No accessible vendor documents were located.','ci-empty');
    return;
   }
   const header=add(overview,'div','','ci-sectionhead'),intro=add(header,'div');add(intro,'h2',vendorLabel(vendor.value));add(intro,'p','Contract intelligence · document-by-document findings');button(header,'All vendors',()=>chooseVendor(''),'ct-open');
   const group=docs().filter(f=>f.vendor===vendor.value);
   if(!group.some(isAgreementSource))add(overview,'p','Signed agreement needed to populate contract terms.','ci-subtle');
   const checked=group.filter(f=>!['Reading','Not indexed'].includes(f.state)).length;
   add(overview,'p',checked+' of '+group.length+' documents processed · '+group.filter(f=>['Review','Unsupported'].includes(f.state)).length+' require original review.','ci-subtle');
   add(overview,'p','Each agreement is shown separately so unrelated service orders and conflicting amendments are not combined. Values are extracted from source text, not independently verified.','ci-subtle');
   for(const f of [...group].sort((a,b)=>Number(isAgreementSource(b))-Number(isAgreementSource(a)))){
    const section=add(overview,'article','','ci-contract-summary');
    add(section,'h3',docTitle(f));add(section,'p',f.kind+' · '+f.state,'ci-meta');
    button(section,'Open original in reader',()=>preview(f),'ct-open');
    if(isBillingDocument(f)){
     add(section,'p','Billing record available for invoice reconciliation.','ci-subtle');
     continue;
    }
    if(!isAgreementSource(f)){
     add(section,'p',['Reading','Not indexed'].includes(f.state)?'Checking document type…':'Open the original to verify whether it contains agreement terms.','ci-subtle');
     continue;
    }
    const attr=add(section,'div','','ci-attributes');displayTerms(attr,f);
    const displayedClauses=new Set(reviewTerms(f).map(row=>row.hit.text));
    const billing=billingClauses(f).filter(hit=>!displayedClauses.has(hit.text)).slice(0,5);
    if(billing.length){
     const box=add(attr,'article','','ci-attribute');
     add(box,'h3','Billing schedule & credits');
     for(const hit of billing){add(box,'p',hit.text);button(box,'Read source · '+hit.ref,()=>preview(f,hit),'ct-textlink');}
    }
    for(const item of summaryEvidence([f])){
     const box=add(attr,'article','','ci-attribute');add(box,'h3',item.label);
     if(item.items.length){
      const values=[...new Set(item.items.map(x=>x.value).filter(Boolean))];
      const first=item.items[0];
      add(box,'p',values.length===1?values[0]:values.length>1?'Multiple values found':item.label==='Contract duration'&&reviewTerms(f).some(row=>row.label==='Term')?reviewTerms(f).filter(row=>row.label==='Term').map(row=>row.value).join(' / '):'See source for exact terms');
      button(box,'Source · '+first.hit.ref.split(' · ')[0],()=>preview(first.f,first.hit),'ct-textlink');
      const details=add(box,'details');add(details,'summary','View supporting clauses');
      details.addEventListener('toggle',()=>{
       if(!details.open||details.childElementCount>1)return;
       for(const {f:source,hit} of item.items){add(details,'p',hit.text);button(details,'Read source · '+hit.ref,()=>preview(source,hit),'ct-textlink')}
      });

     }else add(box,'p',f.state==='Not indexed'?'Waiting to read document…':f.state==='Reading'?'Reading document…':f.state==='Unsupported'||f.state==='Review'?'Original review required':'Not found in readable text');
    }
    for(const item of computedNoticeDates([f])){
     const box=add(attr,'article','','ci-attribute');add(box,'h3','Calculated notice deadline');add(box,'p',item.date+' · '+item.noticeDays+' calendar days before stated expiration');add(box,'small','Verify controlling agreement and renewal cycle before relying on this date.','ci-meta');button(box,'Notice clause',()=>preview(f,item.hit),'ct-textlink');button(box,'Expiration clause',()=>preview(f,item.basis),'ct-textlink');
    }
   }
   return;
  }
  if(mode==='readiness'){readiness.render(overview,{loading,unread:docs().filter(f=>['Not indexed','Reading'].includes(f.state)).length,limited:docs().filter(f=>['Review','Unsupported'].includes(f.state)).length});return;}
  if(mode==='deadlines'){
   const head=add(overview,'div','','ci-sectionhead'),intro=add(head,'div');add(intro,'h2','Renewal watch');add(intro,'p','Renewal, expiration and notice dates from every accessible contract document.');
   const scan=button(head,scanRequested?'Scan requested':'Scan contract dates',()=>{scanRequested=true;runReady=true;draw();pump()},'ct-open ct-primary');scan.disabled=scanRequested||loading;
   const relevant=[...deadlineCandidates(agreementDocs()),...computedNoticeDates(agreementDocs())].sort((a,b)=>a.t-b.t),upcoming=relevant.filter(x=>x.days>=0&&x.days<=180),later=relevant.filter(x=>x.days>180),past=relevant.filter(x=>x.days<0);
   const remaining=docs().filter(f=>['Not indexed','Reading'].includes(f.state)).length,limited=docs().filter(f=>['Review','Unsupported'].includes(f.state)).length;
   add(overview,'p',remaining?(scanRequested?'Scanning accessible documents; results will update as they are read.':'Reading all accessible contracts automatically…'):'Available text has been checked.','ci-subtle');
   const known=new Set(relevant.map(x=>x.f.id)),records=docs().sort((a,b)=>vendorLabel(a.vendor).localeCompare(vendorLabel(b.vendor))||a.name.localeCompare(b.name));
   const terms=records.filter(f=>reviewTerms(f).length);
   add(overview,'p',records.length+' documents · '+known.size+' with dated findings · '+terms.length+' with term or signature evidence · '+limited+' requiring original review · '+remaining+' pending · '+missed+' folder errors','ci-meta');
   const groups=[['Terms and signatures',terms],['Originals requiring review',records.filter(f=>['Review','Unsupported'].includes(f.state))],['No deadline identified',records.filter(f=>!known.has(f.id)&&f.state==='Indexed')]];
   for(const [title,list] of groups){
    if(!list.length)continue;
    const panel=add(overview,'details');add(panel,'summary',title+' ('+list.length+')');
    panel.ontoggle=()=>{
     if(!panel.open||panel.children.length>1)return;
     for(const f of list){
      const entry=add(panel,'details','','ci-contract-summary');entry.style.overflowWrap='anywhere';
      add(entry,'summary',vendorLabel(f.vendor)+' · '+f.name);
      add(entry,'p',f.kind+' · '+f.state,'ci-meta');
      displayTerms(entry,f);
      if(!known.has(f.id))add(entry,'p','Deadline unconfirmed. Check the signed original, start date and applicable amendments.');
      if(f.state!=='Unsupported')button(entry,'Read source',()=>preview(f),'ct-open');
      
     }
    }
   }
   add(overview,'p','Dates are document findings, not verified controlling deadlines. Calculated dates use explicit dates and notice language in the same document. Automatic renewal cycles and amendments may require manual review.','ci-subtle');
   for(const [heading,items] of [['Next 180 days',upcoming],['Later dates',later],['Past dates',past]]){
     add(overview,'h3',heading);
     if(!items.length){add(overview,'p',remaining?'No dates identified yet.':'No explicit dates found here. Check undated terms above.','ci-empty');continue}
     for(const item of items){
       const row=add(overview,'div','','ci-deadline'),date=add(row,'div');
       add(date,'strong',item.date);add(date,'span',item.days<0?'Past date — review':item.days===0?'Today':item.days+' days away','ci-due');
       const info=add(row,'div');add(info,'strong',vendorLabel(item.f.vendor)+' · '+item.label);add(info,'small',docTitle(item.f)+' · '+item.hit.ref+(item.calculated?' · Calculated; verify before acting':''),'ci-meta');
       const tools=add(row,'div','','ct-row');button(tools,'Read source',()=>preview(item.f,item.hit),'ct-open');if(item.calculated)button(tools,'Expiration source',()=>preview(item.f,item.basis),'ct-open');if(item.days>=0)button(tools,'Set reminder',()=>reminders(item.f,item),'ct-open');
     }
   }return;
  }
  if(!plan.hasQuery){overview.hidden=true;return}
  if(!plan.sets.length){overview.hidden=true;return}
  renderDirectAnswer(plan,scope);
  add(overview,'h2','Relevant contract language');
  const hits=ranked.filter(r=>r.hits.length);
  if(!hits.length){add(overview,'p',loading||workerCount||searchTarget(plan,scope).some(f=>f.state==='Not indexed')?'Searching accessible contract text…':'No matching extractable clause located. Try another term or review the originals.');return}
  add(overview,'p','Direct excerpts from source documents, ranked by relevance. Confirm the signed agreement and any amendments before relying on them.','ci-subtle');
  for(const r of hits.slice(0,3))evidenceCard(overview,r.f,r.hits[0],plan);
 }
 function detailView(selected,plan){
  detail.replaceChildren();
  if(!selected){const blank=add(detail,'div','','ct-blank');add(blank,'h2','Find the document or clause you need');add(blank,'p','Search for a vendor, a contract term, or choose a document from the list. Matching passages appear here with their exact source page and extracted paragraph reference.');return}
  const {f,hits,match}=selected,head=add(detail,'header','','ct-detail-head');add(head,'span',vendorLabel(f.vendor)+' · '+f.kind,'ct-vendor');add(head,'h2',docTitle(f));add(head,'p',f.name,'ct-filename');
  const tools=add(head,'div','','ct-actions');const term=plan.sets.map(s=>s.terms[0]).join(' ');
  button(tools,'Read full document',()=>preview(f,null,term),'ct-primary');
  const dl=button(tools,'Download',()=>download(f,dl));button(tools,'Deadline reminders',()=>reminders(f));button(tools,'Readiness calendar',()=>{mode='readiness';scanRequested=true;draw();pump()});
  const body=add(detail,'div','','ct-detail-body');add(body,'h3','Document details');
  const grid=add(body,'div','','ct-details-grid'),dateFacts=facts(f),state=f.state;
  const field=(name,value)=>{const box=add(grid,'div','','ct-field');add(box,'span',name);add(box,'strong',value);return box};
  field('Document type',f.kind);field('Vendor',vendorLabel(f.vendor));
  for(const name of ['Effective date','Signed / executed','Expiration / end date','Renewal date','Cancellation notice deadline']){
   const found=dateFacts.find(d=>d.label===name)?.items||[];
   const box=field(name,found.length?found.map(d=>d.value).join(' / '):state==='Reading'||state==='Not indexed'?'Reading source…':state==='Unsupported'?'Review original':'Not located in readable text');
   for(const d of found)button(box,d.passage.ref,()=>preview(f,d.passage),'ct-textlink');
  }
  const format=f.format.toUpperCase();field('Original file',format);field('Source last modified',f.lastModifiedDateTime?new Date(f.lastModifiedDateTime).toLocaleDateString():'Not available');
  if(dateFacts.length)add(body,'p','Date candidates come from labeled text. Confirm dates and execution against the signed original; file dates are not signing dates.','ct-hint');
  if(hits.length){
   add(body,'h3','Matching contract passages');if(plan.labels.length)add(body,'p','Related terms: '+plan.labels.join(' · '),'ct-hint');
   for(const h of hits.slice(0,20)){const card=add(body,'article','','ct-reference');add(card,'small',h.ref);const p=add(card,'p');appendHighlights(p,h.text,highlightPattern(plan));button(card,'Read '+(h.source==='word'?'section ':'page ')+h.num+' in document',()=>preview(f,h,term),'ct-open')}
   if(hits.length>20)add(body,'p','More passages are available in the full document reader.','ct-hint');
  }else if(plan.hasQuery&&plan.sets.length){
   add(body,'h3','Search this document');
   add(body,'p',state==='Reading'||state==='Not indexed'?'Reading the document for matching terms…':state==='Unsupported'?'This format requires the original Microsoft application.':state==='Review'?'No matching passage in extracted text. Some pages may be scanned or unreadable; review the original.':'No matching passage located in the searchable text. This does not establish that the provision is absent.','ct-hint');
  }
  if(!hits.length){
   const intro=passages(f.pages).find(p=>!p.heading&&p.text.length>100&&!/table of contents|certificate of completion/i.test(p.text));
   if(intro){add(body,'h3','From the document');const card=add(body,'article','','ct-reference');add(card,'small',intro.ref);add(card,'p',intro.text.length>950?intro.text.slice(0,950)+'…':intro.text);button(card,'Read in document',()=>preview(f,intro),'ct-open')}
   else if(state==='Review'||state==='Unsupported')add(body,'p','Open the original to read this document. Extractable text is limited or unavailable.','ct-hint');
   else if(state==='Reading'||state==='Not indexed')add(body,'p','Reading the document to identify key dates and opening terms…','ct-hint');
  }
  if(state==='Review')add(body,'p','Text extraction is incomplete. Verify the original PDF or Word document.','ct-hint');
  
 }
 function draw(){
  if(!alive()||!library||library.hidden)return;updateVendors();
  const plan=currentPlan(),scope=candidates(plan),ranked=scope.map(f=>searchDocument(f,plan)).filter(Boolean);
  renderOverview(plan,scope,ranked.sort((a,b)=>b.score-a.score));
  const groups=plan.hasQuery?null:categories;ranked.sort((a,b)=>plan.hasQuery?b.score-a.score||a.f.vendor.localeCompare(b.f.vendor)||a.f.name.localeCompare(b.f.name):categories.indexOf(a.f.kind)-categories.indexOf(b.f.kind)||a.f.vendor.localeCompare(b.f.vendor)||docTitle(a.f).localeCompare(docTitle(b.f)));
  if(!ranked.some(r=>r.f.id===selectedId))selectedId=plan.hasQuery?ranked[0]?.f.id||null:null;
  if(plan.hasQuery&&selectedId&&ranked[0]?.hits.length&&!ranked.find(r=>r.f.id===selectedId)?.hits.length&&!manualSelection)selectedId=ranked[0].f.id;
  resultsLabel.textContent=plan.hasQuery?'Search results':'Documents';
  const scroll=pane.scrollTop;pane.replaceChildren();let prevKind='';
  for(const result of ranked){
   const f=result.f;
   if(groups&&f.kind!==prevKind){add(pane,'div',f.kind,'ct-group');prevKind=f.kind}
   const b=button(pane,'',()=>{selectedId=f.id;manualSelection=true;draw();pump();if(matchMedia('(max-width:700px)').matches)detail.scrollIntoView({block:'start',behavior:'smooth'})},'ct-result');
   b.setAttribute('aria-current',String(f.id===selectedId));add(b,'span',vendorLabel(f.vendor),'ct-vendor');add(b,'strong',docTitle(f));
   const text=f.kind+' · '+f.format.toUpperCase()+(result.hits.length?' · '+result.hits.length+' matching passages':result.match==='pending'?(f.state==='Unsupported'?' · Original only':' · Reading source'):result.match==='not found'?' · No text match located':'');
   add(b,'small',text);if(ranked.some(x=>x.f.id!==f.id&&x.f.name===f.name))add(b,'small',f.path);
   if(result.hits.length){const h=result.hits[0],p=add(b,'p','','ct-snippet');appendHighlights(p,h.text.length>180?h.text.slice(0,177)+'…':h.text,highlightPattern(plan));add(b,'small',h.source==='word'?'Word section '+h.num:'PDF page '+h.num)}
  }
  pane.scrollTop=scroll;
  if(!ranked.length)add(pane,'div',loading?'Loading document library…':workerCount?'Searching document text…':'No matching documents. Try a different vendor or keyword.','ct-blank');
  const chosen=ranked.find(r=>r.f.id===selectedId);if(!layout.hidden)detailView(chosen,plan);
  if(loading)progress.textContent='Loading documents…';
  else{
   const target=searchTarget(plan,scope),unread=target.filter(f=>['Not indexed','Reading'].includes(f.state)).length,review=target.filter(f=>['Review','Unsupported'].includes(f.state)).length;
   const who=plan.scope.size?' · '+[...plan.scope].map(vendorLabel).join(', '):'';
   progress.textContent=workerCount?'Reading relevant documents in the background'+who+'… Results appear as text is extracted.':plan.hasQuery&&plan.sets.length?(unread?'Preparing full-text search'+who+'…':('Search complete'+who+(review?' · Some originals require manual review.':''))):plan.hasQuery?'Documents available'+who+'. Select a document to read it.':'Search by vendor, document name, or a question about a contract.';
   if((mode==='deadlines'||mode==='readiness')&&scanRequested)progress.textContent=(workerCount||docs().some(f=>f.state==='Not indexed'))?'Reading contract dates in the background…':'Date scan complete for accessible readable files.';
   if(mode==='vendors'&&vendor.value)progress.textContent=workerCount?'Reading vendor documents in the background…':'Vendor documents available.';
   if(missed)progress.textContent+=' Some source folders were unavailable.';
  }
 }
 let manualSelection=false,store;
 const readiness=makeReadinessUI({add,button,link,dialog,docs,readCandidates:()=>[...deadlineCandidates(agreementDocs()),...computedNoticeDates(agreementDocs())].sort((a,b)=>a.t-b.t),preview,docTitle,vendorLabel,signal,alive,redraw:draw,getStore:()=>drive&&!loading?(store||=readinessStore({drive,getReadToken:getSharePointToken,getWriteToken:getWorkbookWriteToken,signal})):null});
 function runQuery(immediate=false){if(q.value.trim())mode='search';manualSelection=false;selectedId=null;draw();clearTimeout(queryTimer);queryTimer=setTimeout(()=>{runReady=true;pump()},immediate?0:300)}
 form.onsubmit=e=>{e.preventDefault();mode='search';runQuery(true)};q.oninput=()=>{if(mode==='vendors'){vendor.value='';type.value=''}mode='search';runQuery()};type.onchange=()=>runQuery(true);vendor.onchange=()=>{if(mode==='vendors')chooseVendor(vendor.value);else runQuery(true)};
 draw();
 try{
  token=await getSharePointToken(interactive);const info=await get('/sites/tritonstonela.sharepoint.com:/sites/IT');drive='/drives/'+(await get('/sites/'+info.id+'/drive')).id;
  await list(drive+'/root/children'+fields,f=>{if(!f.folder||/contract|adcom|agcon|at&t|bluenote|camera|compucom|fusion|nexustek|nextiva|appdirect|sangoma|nu technology|old device|ringcentral|rock[- ]it|sps|zold aged|vendor|lease|agreement/i.test(f.name))collect(f)});
  while(queue.length&&alive()){
   const ids=queue.splice(0,4);
   await Promise.all(ids.map(async id=>{
    try{await list(drive+'/items/'+id+'/children'+fields,collect)}catch{missed++}
    if(alive()){scheduleDraw();pump()}
   }));
  }
  if(!alive())return;loading=false;runReady=true;draw();pump();
 }catch(err){
  if(!alive())return;loading=false;overview.hidden=true;layout.hidden=true;filters.hidden=true;progress.textContent='Unable to read the IT library. Connect your authorized Triton Microsoft account.';
  button(searchPanel,'Connect Microsoft',()=>mountContractWorkspace(view,{signal,account,isCurrent,getSharePointToken,getWorkbookWriteToken,portalRoot,initialQuery:q.value,onRefresh,cache,pdfPageLines,readPdfPage,appendHighlights,interactive:true,readOnly}),'ct-open');
 }
 function reminders(f,candidate=null){
   dialog.replaceChildren();button(dialog,'Close',()=>dialog.close());
   add(dialog,'h2','Deadline reminders');add(dialog,'p',f.name);
   add(dialog,'p','Use a deadline confirmed in the signed document. Import the calendar file once into your private work calendar. It includes the deadline and future reminders 180, 90, 60 and 30 days before it.');
   const row=add(dialog,'div','','ct-row'),kind=add(row,'select');
   kind.setAttribute('aria-label','Deadline type');
   for(const type of ['Cancellation notice','Renewal','Expiration'])add(kind,'option',type);
   const date=add(row,'input');date.type='date';date.setAttribute('aria-label','Verified deadline');if(candidate){date.value=candidate.iso;kind.value=candidate.label==='Cancellation notice deadline'?'Cancellation notice':candidate.label==='Renewal date'?'Renewal':'Expiration';}
   const note=add(dialog,'p');
   button(dialog,'Create calendar file',()=>{
     const today=new Date();today.setHours(0,0,0,0);
     if(!date.value||new Date(date.value+'T00:00:00')<today){note.textContent='Choose today or a future date.';return}
     const clean=s=>s.replace(/\\/g,'\\\\').replace(/[\r\n]+/g,' ').replace(/[,;]/g,c=>'\\'+c);
     const entries=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Triton//Contract reminders//EN'];
     for(const days of [180,90,60,30,0]){
       const dt=new Date(date.value+'T00:00:00');dt.setDate(dt.getDate()-days);
       if(dt<today)continue;
       const ymd=[dt.getFullYear(),String(dt.getMonth()+1).padStart(2,'0'),String(dt.getDate()).padStart(2,'0')].join('');
       const title=clean(kind.value+' · '+(days?days+' days left':'due today')+' · '+f.name);
       entries.push('BEGIN:VEVENT','UID:'+f.id+'-'+date.value+'-'+kind.selectedIndex+'-'+days+'@tritonstone.com','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z','DTSTART:'+ymd+'T090000','DTEND:'+ymd+'T091500','SUMMARY:'+title,'DESCRIPTION:'+clean('Deadline '+date.value+' '+f.webUrl),'CLASS:PRIVATE','TRANSP:TRANSPARENT','BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:'+title,'END:VALARM','END:VEVENT')
     }
     entries.push('END:VCALENDAR','');
     const url=URL.createObjectURL(new Blob([entries.join('\r\n')],{type:'text/calendar'}));
     const a=el('a','');a.href=url;a.download='Contract-reminders.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
     note.textContent='Import Contract-reminders.ics into your calendar to activate these reminders. Date changes require a new import and removal of old events.'
   });dialog.showModal()
 }

}


