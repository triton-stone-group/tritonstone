// Shared, model-level public specifications. Never store serials, assigned users or live inventory here.
import {summarize} from './dell-snapshot.mjs';
const unknown='Not verified';
const apple='https://support.apple.com/en-us/';
const dell='https://www.dell.com/support/kbdoc/en-us/';
const profiles=[
 {make:'dell',match:/\boptiplex\s*3040\b/i,variant:/\b(?:mini[ -]?tower|tower|mt)\b/i, name:'OptiPlex 3040 Tower',source:'https://dl.dell.com/topicspdf/optiplex-3040m-desktop_owners-manual3_en-us.pdf',usbA:'6 total (2 front, 4 rear): 4 USB 3.0, 2 USB 2.0',usbC:'0',charge:'AC mains power cable; no USB-C charging',watts:'240 W internal power supply (not a charger)',video:'HDMI ×1, DisplayPort ×1; optional VGA',ethernet:'1 gigabit RJ45',audio:'Front headset jack; rear line out',expand:'2 DDR3L memory slots, up to 16 GB; SATA storage; PCIe expansion',note:'Physical port count is the manufacturer manual specification, not a count of currently unused ports.'},
 {make:'dell',match:/\blatitude\s*5450\b/i,name:'Latitude 5450',source:dell+'000223019/dell-latitude-5450-laptop-system-guide',usbA:'2 (USB 3.2 Gen 1)',usbC:'2 (Thunderbolt 4 / USB4; data, display, charging)',charge:'USB-C Power Delivery',video:'1 HDMI; DisplayPort over USB-C',ethernet:'1 RJ45',audio:'1 headset jack',dock:'Thunderbolt / compatible USB-C dock',expand:'M.2 2230 SSD; separate Wi-Fi slot; WWAN varies'},
 {make:'apple',match:/\b(?:A2681|macbook air(?:\s+13\.6[- ]inch)?\s*\(?M2\)?)\b/i,name:'MacBook Air (M2, 2022)',source:apple+'111867',usbA:'0 (adapter required)',usbC:'2 (Thunderbolt / USB4, data, video, charging)',charge:'MagSafe 3 or USB-C Power Delivery',watts:'30 W or 35 W supplied; 70 W fast-charge option',audio:'3.5 mm headphone jack',video:'DisplayPort over USB-C; no built-in HDMI',ethernet:'0 (adapter required)',dock:'Compatible USB-C / Thunderbolt dock',expand:'Memory and internal SSD not user-upgradable',chip:'Apple M2',display:'13.6-inch, 2560 × 1664'},
 {make:'apple',match:/\b(?:A2482|A2631|A2633|A2634|A2635|iphone\s+13(?!\s+(?:mini|pro|plus|max)\b))\b/i,name:'iPhone 13',source:apple+'111872',usbA:'0',usbC:'0',other:'1 Lightning port (charging and supported data accessories)',charge:'Lightning cable; MagSafe / Qi wireless charging',watts:'20 W or higher USB-C adapter for fast charging; USB-C-to-Lightning cable',display:'6.1-inch OLED touch display',chip:'Apple A15 Bionic',wireless:'Wi-Fi 6, Bluetooth 5.0, 5G/LTE subject to service',expand:'No memory card slot; built-in storage',note:'A USB-C wall charger does not mean the phone itself has a USB-C port.'},
 {make:'apple',match:/\b(?:A2567|A2568|A2569|ipad\s+mini\s*\(?6th generation\)?|ipad\s+mini\s+6)\b/i,name:'iPad mini (6th generation)',source:apple+'111886',usbA:'0 (adapter required)',usbC:'1 (charging, data, external display)',charge:'USB-C',watts:'20 W USB-C adapter',display:'8.3-inch touch display',chip:'Apple A15 Bionic',expand:'Built-in storage; no memory card slot',note:'The USB-C charging connector also supports compatible drives, cameras, hubs and monitors.'},
 {make:'apple',match:/\b(?:A2993|A2995|A2996|ipad\s+mini\s*\(?A17 Pro\)?)\b/i,name:'iPad mini (A17 Pro)',source:apple+'121456',usbA:'0 (adapter required)',usbC:'1 (charging, data, external display)',charge:'USB-C',watts:'20 W USB-C adapter',display:'8.3-inch touch display',chip:'Apple A17 Pro',expand:'Built-in storage; no memory card slot',note:'The USB-C connector is not charging-only; supported USB accessories can connect.'},
 {make:'apple',match:/\b(?:A2696|A2757|A2777|A3162|ipad\s*\(?10th generation\)?|ipad\s+10)\b/i,name:'iPad (10th generation)',source:apple+'111840',usbA:'0 (adapter required)',usbC:'1 (charging, data, supported displays and accessories)',other:'Smart Connector for compatible keyboard',charge:'USB-C',watts:'20 W USB-C adapter',chip:'Apple A14 Bionic',display:'10.9-inch touch display',expand:'Built-in storage; no memory card slot',note:'USB flash drives can work through USB-C or a compatible adapter.'},
 {make:'samsung',match:/\b(?:SM-X218U|SM-X216B|galaxy\s+tab\s+a9(?:\+|\s+plus))(?=$|\s|\()/i,name:'Galaxy Tab A9+ (5G or Wi-Fi variant)',source:'https://www.samsung.com/us/support/answer/ANS10000693/',usbA:'0 (adapter required)',usbC:'1 (charging and USB data)',other:'microSD card slot',charge:'USB-C wired charging; no wireless charging',watts:'15 W compatible charger',display:'11-inch touch display',wireless:'Wi-Fi 5; cellular capability depends on model/service',expand:'microSD up to 1 TB',note:'Verify external display and specific accessory compatibility; do not assume USB-C supports video.'},
 {make:'microsoft',match:/\bsurface\s+pro\s+7\+(?=$|\s|\()/i,name:'Surface Pro 7+',source:'https://www.microsoft.com/en-us/d/surface-pro-7-para-empresas/8P43N3K93409/3T65',usbA:'1 full-size USB-A',usbC:'1 USB-C',other:'Surface Connect; Type Cover connector',charge:'Surface Connect or compatible USB-C PD',watts:'65 W Surface adapter',audio:'3.5 mm headset jack',display:'12.3-inch touch display',expand:'Removable SSD; RAM is not user-upgradable',note:'microSD on Wi-Fi models; LTE variant differs.'},
 {make:'hp',match:/\b(?:B6AX4UT|fortis\s+g1i\s+14[- ]inch\s+chromebook\s+enterprise)\b/i,name:'HP Fortis G1i 14-inch Chromebook Enterprise',source:'https://www.hp.com/us-en/shop/pdp/hp-fortis-g1i-14-inch-chromebook-enterprise',usbA:'2 (5 Gb/s)',usbC:'2 (5 Gb/s, USB Power Delivery, DisplayPort)',charge:'USB-C PD',watts:'45 W USB-C adapter (B6AX4UT)',video:'1 HDMI 1.4; DisplayPort over USB-C',audio:'1 headset jack',display:'14-inch; display/touch options vary',wireless:'Wi-Fi and Bluetooth; cellular options vary',note:'Verify exact SKU before assuming processor, memory, storage or cellular options.'}
];
const clean=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
const shown=v=>{const s=clean(v);return s&&!/^(?:n\/?a|none recorded|unknown|unclassified|not recorded|-)$/i.test(s)?s:unknown};
export function findDeviceProfile(record){
 const make=clean(record.manufacturer).toLowerCase();
 const model=clean(record.model),identity=model||clean(record.device)||clean(record.title),variant=[identity,clean(record.type)].join(' ');
 return profiles.find(p=>make.includes(p.make)&&p.match.test(identity)&&(!p.variant||p.variant.test(variant)))||null;
}
export function deviceConfiguration(record,apiRecord){
 const p=findDeviceProfile(record);
 const factory=apiRecord&&Array.isArray(apiRecord.components)?new Map(summarize(apiRecord)):new Map();
 const factoryValue=k=>factory.get(k)?factory.get(k)+' (as shipped)':unknown;
 const field=(label,value)=>[label,shown(value)];
 return {profile:p,identity:[field('Manufacturer',record.manufacturer),field('Model',record.model),field('Form factor',record.type),field('Operating system (inventory)',record.os)],
 ports:[field('USB-A (full-size)',p?.usbA),field('USB-C (small, reversible)',p?.usbC),field('Other connectors',p?.other),field('External display / video',p?.video),field('Ethernet',p?.ethernet),field('Headset / audio',p?.audio),field('Docking',p?.dock)],
 power:[field('Power / charger connector',p?.charge),field('Adapter wattage / power',p?.watts||(factory.get('Power adapter')?factoryValue('Power adapter'):''))],
 hardware:[field('Processor',factory.get('Processor')?factoryValue('Processor'):p?.chip&&p.chip+' (model specification)'),field('Memory (RAM)',factoryValue('Memory')),field('Storage',factoryValue('Storage')),field('Graphics',factoryValue('Graphics')),field('Display',p?.display||factoryValue('Display')),field('Touchscreen (inventory)',record.touch),field('Wireless / cellular',p?.wireless||factoryValue('Wireless')),field('Battery',factoryValue('Battery')),field('Upgrade / expansion options',p?.expand)]};
}
export function renderDeviceConfiguration(body,record,apiRecord,node,details){
 const c=deviceConfiguration(record,apiRecord), p=c.profile;
 const heading=node('div');heading.style.cssText='display:grid;gap:5px;padding:12px 0;';
 heading.append(node('h3',p?p.name:'Device capabilities'),node('p',p?'Manufacturer model reference • options and upgrades may differ on this individual device.':'No verified model reference yet. Unknown fields are not assumed absent. Check exact model/SKU or manufacturer documentation.'));
 body.append(heading);
 const cards=node('div');cards.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:10px;margin:0 0 12px;';
 for(const [label,value] of [c.ports[0],c.ports[1],c.power[0]]){
  const card=node('div');card.style.cssText='border:1px solid currentColor;border-radius:10px;padding:12px;display:grid;gap:8px;min-width:0;overflow-wrap:anywhere;';
  card.append(node('small',label),node('strong',value));cards.append(card);
 }
 body.append(cards);
 if(p?.note)body.append(node('p',p.note));
 details(body,'Ports & connectivity',c.ports);
 details(body,'Power & charging',c.power);
 details(body,'Hardware & upgrade options',c.hardware);
 details(body,'Device identity',c.identity);
 if(p){const a=node('a','Manufacturer specifications');a.href=p.source;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
 else if(clean(record.model)){const a=node('a','Find manufacturer specifications');a.href='https://www.google.com/search?q='+encodeURIComponent(clean(record.manufacturer)+' '+clean(record.model)+' official specifications ports charging');a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
 body.append(node('p','Port totals describe the built-in connections, not which ones are physically free today. Dell factory values are as shipped, not measurements of current installed hardware.'));
}
