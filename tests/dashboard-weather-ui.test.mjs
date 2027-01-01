import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPersonalDashboard} from '../dashboard/personal-dashboard.mjs';

// Minimal DOM harness for presentation and account-scoped interactions. Weather
// requests, the OneDrive file and dialogs are exercised without live user data.
class Element {
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attributes={};this.className='';this.disabled=false;this.hidden=false;this._text='';this.classList={add:(...names)=>{this.className+=' '+names.join(' ')}}}
 set textContent(value){this.children=[];this._text=String(value)}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('')}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node)}}
 replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes)}
 setAttribute(name,value){this.attributes[name]=String(value)}
 getAttribute(name){return this.attributes[name]}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.()}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
 focus(){}
 find(predicate){if(predicate(this))return this;for(const x of this.children){const found=x.find(predicate);if(found)return found}}
 findAll(predicate){return [...(predicate(this)?[this]:[]),...this.children.flatMap(x=>x.findAll(predicate))]}
}
const makeDoc=()=>{const doc={hidden:false,createElement(tag){return new Element(tag,doc)},addEventListener(){},removeEventListener(){}};doc.body=doc.createElement('body');return doc};
const cls=(root,name)=>root.find(x=>x.className.split(/\s+/).includes(name));
const until=async fn=>{for(let i=0;i<100;i++){const x=fn();if(x)return x;await new Promise(r=>setTimeout(r,5))}assert.fail('UI did not reach expected state')};
test('location ZIP is the edit control; forecast details expand on demand, without a refresh or preference write',async()=>{
 const doc=makeDoc(),host=doc.createElement('main');doc.body.append(host);
 const controller=new AbortController(),realFetch=globalThis.fetch,calls=[],writes=[];
 let prefs={version:4,weatherZip:'23704',widgets:[],priorities:[],quickPins:null};
 const now=Date.now(),date=t=>new Date(t).toISOString(),hour=Math.floor(now/3600000)*3600000;
 globalThis.fetch=async(url,init={})=>{
  calls.push(url);
  if(url.startsWith('https://graph.microsoft.com/')){
   if(init.method==='PUT'){prefs=JSON.parse(init.body);writes.push({body:prefs,headers:init.headers});return Response.json({eTag:'updated'})}
   return Response.json({name:'Triton Portal Dashboard Preferences.json',file:{},eTag:'original','@microsoft.graph.downloadUrl':'https://fixture.example/prefs'});
  }
  if(url.startsWith('https://fixture.example/'))return Response.json(prefs);
  if(url.includes('zippopotam'))return Response.json({places:[{'place name':url.endsWith('23704')?'Portsmouth':'Virginia Beach','state abbreviation':'VA',latitude:'36.9',longitude:'-76.1'}]});
  if(url.includes('/points/'))return Response.json({properties:{forecastHourly:'https://api.weather.gov/gridpoints/AKQ/42,55/forecast/hourly',observationStations:'https://api.weather.gov/gridpoints/AKQ/42,55/stations',timeZone:'America/New_York'}});
  if(url.endsWith('/stations'))return Response.json({features:[{properties:{stationIdentifier:'KEXA'}}]});
  if(url.endsWith('/observations/latest'))return Response.json({properties:{timestamp:date(now-60000),temperature:{value:2.8,unitCode:'wmoUnit:degC'},textDescription:'Partly Sunny',relativeHumidity:{value:74},windSpeed:{value:3.2,unitCode:'wmoUnit:km_h'}}});
  if(url.endsWith('/hourly'))return Response.json({properties:{periods:Array.from({length:10},(_,i)=>({startTime:date(hour+i*3600000),endTime:date(hour+(i+1)*3600000),temperature:37+i,temperatureUnit:'F',shortForecast:'Partly Sunny',isDaytime:true,windSpeed:'2 mph',probabilityOfPrecipitation:{value:0}}))}});
  assert.fail(url);
 };
 try{
  mountPersonalDashboard(host,{identity:{name:'Test User'},signal:controller.signal,getToken:async()=> 'test-me'});
  const forecast=await until(()=>cls(host,'pd-weather-trigger')),location=cls(host,'pd-location'),hero=cls(host,'pd-hero');
  assert.equal(location.getAttribute('aria-label'),'Edit weather location: Portsmouth, VA · 23704');
  assert.equal(location.disabled,false);assert.equal(forecast.getAttribute('aria-haspopup'),'dialog');
  assert.match(forecast.textContent,/37°Partly SunnyForecast/);
  assert.doesNotMatch(hero.textContent,/Humidity|Change ZIP|Hourly forecast|precip\./);
  const before=calls.length;forecast.onclick();const details=cls(doc.body,'pd-forecast-dialog');
  assert.ok(details.open);assert.match(details.textContent,/Humidity74%/);assert.match(details.textContent,/Wind2 mph/);assert.match(details.textContent,/Precipitation chance0%/);
  assert.equal(details.findAll(x=>x.className==='pd-forecast-row').length,4);assert.equal(calls.length,before);assert.equal(writes.length,0);
  details.find(x=>x.tagName==='button'&&x.textContent==='Close').onclick();assert.equal(details.open,false);
  location.onclick();const dialog=cls(doc.body,'pd-zip-dialog');assert.ok(dialog.open);const input=dialog.find(x=>x.tagName==='input');assert.equal(input.value,'23704');
  input.value='23456';dialog.find(x=>x.tagName==='form').onsubmit({preventDefault(){}});
  await until(()=>location.getAttribute('aria-label')==='Edit weather location: Virginia Beach, VA · 23456');
  assert.equal(writes.length,1);assert.equal(writes[0].body.weatherZip,'23456');assert.equal(writes[0].headers['If-Match'],'original');assert.equal(writes[0].headers.Authorization,'Bearer test-me');
  assert.equal(dialog.open,false);
 }finally{controller.abort();globalThis.fetch=realFetch}
});
