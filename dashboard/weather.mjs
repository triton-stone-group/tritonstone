// ZIP-only location lookup. The weather providers receive no portal credentials,
// employee identity, precise device location, or Microsoft access token.
export const normalizeZip=value=>/^\d{5}$/.test(String(value??'').trim())?String(value).trim():'';
export function weatherScene(description,isDay=true){
 const s=String(description||'').toLowerCase();
 if(/thunder|lightning|tornado/.test(s))return 'storm';
 if(/snow|sleet|ice pellet|blizzard|freezing rain|wintry/.test(s))return 'snow';
 if(/rain|shower|drizzle/.test(s))return 'rain';
 if(/cloud|overcast|fog|mist|haze|smoke/.test(s))return 'cloud';
 if(/clear|sunny|fair/.test(s))return isDay?'sun':'night';
 return 'cloud';
}
function weatherURL(value,pattern){
 const url=new URL(String(value));
 if(url.origin!=='https://api.weather.gov'||!pattern.test(url.pathname)||url.username||url.password)throw Error('Unexpected weather service endpoint.');
 return url.href;
}
async function json(url,signal,request){
 const response=await request(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'application/json'}});
 if(!response.ok){const error=Error('Weather service returned '+response.status+'.');error.status=response.status;throw error}
 return response.json();
}
export async function lookupZip(zip,signal,request=fetch){
 zip=normalizeZip(zip);if(!zip)throw Error('Enter a five-digit U.S. ZIP code.');
 let data;
 try{data=await json('https://api.zippopotam.us/us/'+zip,fetchWithTimeout(signal),request)}
 catch(error){if(error?.status===404)throw Error('This ZIP code could not be found. Check the number and try again.');throw error}
 const place=data?.places?.[0];
 const lat=Number(place?.latitude),lon=Number(place?.longitude);
 if(!place||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Location data could not be verified.');
 const city=String(place['place name']||'').trim(),state=String(place['state abbreviation']||'').trim();
 if(!city||!state)throw Error('ZIP code location is unavailable.');
 return {zip,city,state,lat,lon};
}
const asF=(n,unit)=>n==null||!Number.isFinite(Number(n))?null:Math.round(/degC|celsius|^C$/i.test(String(unit))?Number(n)*9/5+32:Number(n));
const valueF=q=>asF(q?.value,q?.unitCode);
function fetchWithTimeout(signal){return AbortSignal.any([signal,AbortSignal.timeout(16000)])}
export async function getWeather(location,signal,request=fetch,now=Date.now()){
 const points=await json('https://api.weather.gov/points/'+location.lat.toFixed(4)+','+location.lon.toFixed(4),fetchWithTimeout(signal),request);
 const p=points?.properties??{};
 const forecastPromise=json(weatherURL(p.forecastHourly,/^\/gridpoints\/[A-Z]+\/[\d,]+\/forecast\/hourly$/),fetchWithTimeout(signal),request);
 const observationPromise=(async()=>{
  const stations=await json(weatherURL(p.observationStations,/^\/gridpoints\/[A-Z]+\/[\d,]+\/stations$/),fetchWithTimeout(signal),request);
  for(const station of (stations?.features||[]).slice(0,3)){
   try{
    const id=String(station?.properties?.stationIdentifier||'');
    if(!/^[A-Z0-9]{3,8}$/.test(id))continue;
    const observation=await json('https://api.weather.gov/stations/'+id+'/observations/latest',fetchWithTimeout(signal),request),o=observation?.properties;
    const observedAt=Date.parse(o?.timestamp);
    if(o&&valueF(o.temperature)!==null&&Number.isFinite(observedAt)&&now-observedAt>=-600000&&now-observedAt<3*3600000&&o.textDescription)return {o,observedAt};
   }catch(error){if(signal.aborted)throw error}
  }
  return null;
 })();
 const [forecast,observation]=await Promise.allSettled([forecastPromise,observationPromise]);
 signal.throwIfAborted();
 const periods=forecast.status==='fulfilled'?forecast.value?.properties?.periods||[]:[];
 const current=periods.find(x=>Date.parse(x.startTime)<=now&&Date.parse(x.endTime)>now)||periods[0];
 const currentTemperature=current?(typeof current.temperature==='object'?valueF(current.temperature):asF(current.temperature,current.temperatureUnit)):null;
 const isDay=typeof current?.isDaytime==='boolean'?current.isDaytime:(()=>{
  if(!p.timeZone)return true;
  try{const h=Number(new Intl.DateTimeFormat('en-US',{timeZone:p.timeZone,hour:'numeric',hourCycle:'h23'}).format(new Date(now)));return h>=6&&h<18}catch{return true}
 })();
 const obs=observation.status==='fulfilled'?observation.value:null;
 const description=obs?.o.textDescription||current?.shortForecast;
 const temperature=obs?valueF(obs.o.temperature):currentTemperature;
 if(temperature===null||!description)throw Error('Local weather is temporarily unavailable.');
 const wind=obs?.o.windSpeed?.value!=null?Math.round(Number(obs.o.windSpeed.value)*(/km_h/.test(obs.o.windSpeed.unitCode)?0.621371:/m_s/.test(obs.o.windSpeed.unitCode)?2.23694:1))+' mph':current?.windSpeed;
 const humidity=obs?.o.relativeHumidity?.value!=null?Math.round(obs.o.relativeHumidity.value)+'%':null;
 const rain=current?.probabilityOfPrecipitation?.value;
 const upcoming=periods.filter(x=>Date.parse(x.startTime)>now).slice(0,8).filter((_,i)=>i%2===0).map(x=>({
  at:x.startTime,temperature:typeof x.temperature==='object'?valueF(x.temperature):asF(x.temperature,x.temperatureUnit),description:x.shortForecast,precip:x.probabilityOfPrecipitation?.value==null?null:Math.round(x.probabilityOfPrecipitation.value),scene:weatherScene(x.shortForecast,x.isDaytime)
 })).filter(x=>x.temperature!==null);
 return {location,temperature,description,wind,humidity,rain:rain==null?null:Math.round(rain)+'%',scene:weatherScene(description,isDay),isDay,observed:!!obs,asOf:obs?.observedAt??Date.parse(current?.startTime),timeZone:p.timeZone,upcoming};
}
