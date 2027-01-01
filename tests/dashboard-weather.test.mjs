import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeZip,weatherScene,lookupZip,getWeather} from '../dashboard/weather.mjs';
test('weather theme follows conditions without guessing location',()=>{
 for(const [condition,day,scene] of [['Sunny',true,'sun'],['Clear',false,'night'],['Cloudy',true,'cloud'],['Partly Cloudy',false,'cloud'],['Light Rain',true,'rain'],['Heavy Snow',true,'snow'],['Thunderstorms',false,'storm']])assert.equal(weatherScene(condition,day),scene);
 assert.equal(normalizeZip(' 01234 '),'01234');assert.equal(normalizeZip('bad'),'');assert.equal(normalizeZip('123456'),'');
});
test('weather uses ZIP centroid, fresh nearby observation, forecast and no authenticated requests',async()=>{
 const now=Date.parse('2027-01-01T15:00:00Z'),calls=[];
 const place={places:[{'place name':'Exampleville','state abbreviation':'VA',latitude:'36.9',longitude:'-76.1'}]};
 const periods=[{startTime:'2027-01-01T14:00:00Z',endTime:'2027-01-01T16:00:00Z',temperature:44,temperatureUnit:'F',shortForecast:'Cloudy',isDaytime:true,windSpeed:'8 mph',probabilityOfPrecipitation:{value:20}},{startTime:'2027-01-01T16:00:00Z',endTime:'2027-01-01T17:00:00Z',temperature:45,temperatureUnit:'F',shortForecast:'Rain',isDaytime:true}];
 const request=async(url,options)=>{
  calls.push(url);assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.ok(!options.headers.Authorization);
  if(url.includes('zippopotam'))return Response.json(place);
  if(url.includes('/points/'))return Response.json({properties:{forecastHourly:'https://api.weather.gov/gridpoints/AKQ/42,55/forecast/hourly',observationStations:'https://api.weather.gov/gridpoints/AKQ/42,55/stations',timeZone:'America/New_York'}});
  if(url.endsWith('/hourly'))return Response.json({properties:{periods}});
  if(url.endsWith('/stations'))return Response.json({features:[{properties:{stationIdentifier:'KEXA'}}]});
  if(url.endsWith('/observations/latest'))return Response.json({properties:{timestamp:'2027-01-01T14:50:00Z',textDescription:'Light Rain',temperature:{unitCode:'wmoUnit:degC',value:7},relativeHumidity:{value:88},windSpeed:{value:12.9,unitCode:'wmoUnit:km_h'}}});
  assert.fail(url);
 };
 const signal=new AbortController().signal,location=await lookupZip('01234',signal,request);
 const forecast=await getWeather(location,signal,request,now);
 assert.equal(location.zip,'01234');assert.equal(forecast.temperature,45);assert.equal(forecast.scene,'rain');assert.equal(forecast.observed,true);assert.equal(forecast.wind,'8 mph');assert.equal(forecast.upcoming.length,1);assert.ok(calls[1].includes('36.9000,-76.1000'));
 await assert.rejects(lookupZip('abc',signal,request),/five-digit/);
});
test('falls back to a labeled hourly forecast if observation unavailable; refuses off-origin linked URLs',async()=>{
 const now=Date.parse('2027-01-01T03:00:00Z'),signal=new AbortController().signal,p={zip:'00001',city:'Exampleville',state:'VA',lat:36.9,lon:-76.1};
 const request=async url=>{
  if(url.includes('/points/'))return Response.json({properties:{forecastHourly:'https://api.weather.gov/gridpoints/AKQ/42,55/forecast/hourly',observationStations:'https://api.weather.gov/gridpoints/AKQ/42,55/stations',timeZone:'America/New_York'}});
  if(url.endsWith('/stations'))return new Response(null,{status:503});
  if(url.endsWith('/hourly'))return Response.json({properties:{periods:[{startTime:'2027-01-01T02:00:00Z',endTime:'2027-01-01T04:00:00Z',temperature:32,temperatureUnit:'F',shortForecast:'Clear',isDaytime:false}]}});
  assert.fail(url);
 };
 const w=await getWeather(p,signal,request,now);assert.equal(w.observed,false);assert.equal(w.scene,'night');assert.equal(w.temperature,32);
 await assert.rejects(getWeather(p,signal,async()=>Response.json({properties:{forecastHourly:'https://untrusted.example/forecast'}}),now),/Unexpected weather service endpoint/);
});
