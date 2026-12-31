// Shared, model-level public specifications. Never store serials, assigned users or live inventory here.
import {summarize} from './dell-snapshot.mjs';
const unknown='Not verified';
const apple='https://support.apple.com/en-us/';
const dell='https://www.dell.com/support/kbdoc/en-us/';
const profiles=[
 {make:'dell',match:/\boptiplex\s*3040\b/i,variant:/\b(?:mini[ -]?tower|tower|mt)\b/i, name:'OptiPlex 3040 Tower',source:'https://dl.dell.com/topicspdf/optiplex-3040m-desktop_owners-manual3_en-us.pdf',usbA:'6 total (2 front, 4 rear): 4 USB 3.0, 2 USB 2.0',usbC:'0',charge:'AC mains power cable; no USB-C charging',watts:'240 W internal power supply (not a charger)',video:'HDMI ×1, DisplayPort ×1; optional VGA',ethernet:'1 gigabit RJ45',audio:'Front headset jack; rear line out',expand:'2 DDR3L memory slots, up to 16 GB; SATA storage; PCIe expansion',note:'Physical port count is the manufacturer manual specification, not a count of currently unused ports.'},
 {make:'dell',match:/\blatitude\s*5450\b/i,name:'Latitude 5450',source:dell+'000223019/dell-latitude-5450-laptop-system-guide',usbA:'2 (USB 3.2 Gen 1)',usbC:'2 (Thunderbolt 4 / USB4; data, display, charging)',charge:'USB-C Power Delivery',video:'1 HDMI; DisplayPort over USB-C',ethernet:'1 RJ45',audio:'1 headset jack',dock:'Thunderbolt / compatible USB-C dock',expand:'M.2 2230 SSD; separate Wi-Fi slot; WWAN varies'},
 {make:'apple',match:/\bA2681\b|\bmacbook air\s+13\.6[- ]inch\s*\(?M2\b|\bmacbook air\s*\(M2,\s*2022\)/i,name:'MacBook Air (M2, 2022)',source:apple+'111867',usbA:'0 (adapter required)',usbC:'2 (Thunderbolt / USB4, data, video, charging)',charge:'MagSafe 3 or USB-C Power Delivery',watts:'30 W or 35 W supplied; 70 W fast-charge option',audio:'3.5 mm headphone jack',video:'DisplayPort over USB-C; no built-in HDMI',ethernet:'0 (adapter required)',dock:'Compatible USB-C / Thunderbolt dock',expand:'Memory and internal SSD not user-upgradable',chip:'Apple M2',display:'13.6-inch, 2560 × 1664'},
 {make:'apple',match:/\b(?:A2482|A2631|A2633|A2634|A2635|iphone\s+13(?!\s+(?:mini|pro|plus|max)\b))\b/i,name:'iPhone 13',source:apple+'111872',usbA:'0',usbC:'0',other:'1 Lightning port (charging and supported data accessories)',charge:'Lightning cable; MagSafe / Qi wireless charging',watts:'20 W or higher USB-C adapter for fast charging; USB-C-to-Lightning cable',display:'6.1-inch OLED touch display',chip:'Apple A15 Bionic',wireless:'Wi-Fi 6, Bluetooth 5.0, 5G/LTE subject to service',expand:'No memory card slot; built-in storage',note:'A USB-C wall charger does not mean the phone itself has a USB-C port.'},
 {make:'apple',match:/\b(?:A2567|A2568|A2569|ipad\s+mini\s*\(?6th generation\)?|ipad\s+mini\s+6)\b/i,name:'iPad mini (6th generation)',source:apple+'111886',usbA:'0 (adapter required)',usbC:'1 (charging, data, external display)',charge:'USB-C',watts:'20 W USB-C adapter',display:'8.3-inch touch display',chip:'Apple A15 Bionic',expand:'Built-in storage; no memory card slot',note:'The USB-C charging connector also supports compatible drives, cameras, hubs and monitors.'},
 {make:'apple',match:/\b(?:A2993|A2995|A2996|ipad\s+mini\s*\(?A17 Pro\)?)\b/i,name:'iPad mini (A17 Pro)',source:apple+'121456',usbA:'0 (adapter required)',usbC:'1 (charging, data, external display)',charge:'USB-C',watts:'20 W USB-C adapter',display:'8.3-inch touch display',chip:'Apple A17 Pro',expand:'Built-in storage; no memory card slot',note:'The USB-C connector is not charging-only; supported USB accessories can connect.'},
 {make:'apple',match:/\b(?:A2696|A2757|A2777|A3162|ipad\s*\(?10th generation\)?|ipad\s+10)\b/i,name:'iPad (10th generation)',source:apple+'111840',usbA:'0 (adapter required)',usbC:'1 (charging, data, supported displays and accessories)',other:'Smart Connector for compatible keyboard',charge:'USB-C',watts:'20 W USB-C adapter',chip:'Apple A14 Bionic',display:'10.9-inch touch display',expand:'Built-in storage; no memory card slot',note:'USB flash drives can work through USB-C or a compatible adapter.'},
 {make:'samsung',match:/\b(?:SM-X218U|SM-X216B|galaxy\s+tab\s+a9(?:\+|\s+plus))(?=$|\s|\()/i,name:'Galaxy Tab A9+ (5G or Wi-Fi variant)',source:'https://www.samsung.com/us/support/answer/ANS10000693/',usbA:'0 (adapter required)',usbC:'1 (charging and USB data)',other:'microSD card slot',charge:'USB-C wired charging; no wireless charging',watts:'15 W compatible charger',display:'11-inch touch display',wireless:'Wi-Fi 5; cellular capability depends on model/service',expand:'microSD up to 1 TB',note:'Verify external display and specific accessory compatibility; do not assume USB-C supports video.'},
 {make:'microsoft',match:/\bsurface\s+pro\s+7\+(?=$|\s|\()/i,name:'Surface Pro 7+',source:'https://www.microsoft.com/en-us/d/surface-pro-7-para-empresas/8P43N3K93409/3T65',usbA:'1 full-size USB-A',usbC:'1 USB-C',other:'Surface Connect; Type Cover connector',charge:'Surface Connect or compatible USB-C PD',watts:'65 W Surface adapter',audio:'3.5 mm headset jack',display:'12.3-inch touch display',expand:'Removable SSD; RAM is not user-upgradable',note:'microSD on Wi-Fi models; LTE variant differs.'},
 {make:'hp',match:/\b(?:B6AX4UT|fortis\s+g1i\s+14[- ]inch\s+chromebook\s+enterprise)\b/i,name:'HP Fortis G1i 14-inch Chromebook Enterprise',source:'https://www.hp.com/us-en/shop/pdp/hp-fortis-g1i-14-inch-chromebook-enterprise',usbA:'2 (5 Gb/s)',usbC:'2 (5 Gb/s, USB Power Delivery, DisplayPort)',charge:'USB-C PD',watts:'45 W USB-C adapter (B6AX4UT)',video:'1 HDMI 1.4; DisplayPort over USB-C',audio:'1 headset jack',display:'14-inch; display/touch options vary',wireless:'Wi-Fi and Bluetooth; cellular options vary',note:'Verify exact SKU before assuming processor, memory, storage or cellular options.'}
];

const surface='https://support.microsoft.com/en-us/surface/models/';
const add=(make,match,name,source,props)=>profiles.push({make,match,name,source,...props});
const rx=(ids,name)=>new RegExp('(?:\\b(?:'+ids.join('|')+')\\b|^'+name.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')+'(?:$|\\s*\\())','i');
// Match precise model identifiers, including Apple model numbers; no guesses based on brand alone.
const iphoneModel=(name,ids,usbC,props={})=>add('apple',rx(ids,name),name,apple+(usbC?'105099':'102574'),{
 usbA:'0 (adapter required)',usbC:usbC?'1 (charging and data)':'0',other:usbC?'':'1 Lightning connector (charge and supported accessories)',
 charge:usbC?'USB-C; compatible wireless charging':'Lightning cable; compatible wireless charging',
 watts:usbC?'Use compatible USB-C power adapter; wattage depends on model':'20 W USB-C adapter with USB-C-to-Lightning cable for fast charging',
 expand:'Built-in storage; no memory card slot',note:usbC?'USB-C supports data as well as charging; check cable and accessory compatibility.':'USB-C power adapter is not the same as a USB-C port on the phone.',...props
});
iphoneModel('iPhone 17 Pro Max',['A3257','A3525','A3527','A3526'],true,{watts:'40 W or higher adapter for fastest supported charging'});
iphoneModel('iPhone 17 Pro',['A3256','A3522','A3524','A3523'],true,{watts:'40 W or higher adapter for fastest supported charging'});
iphoneModel('iPhone 16 Pro Max',['A3084','A3295','A3297','A3296'],true);
iphoneModel('iPhone 16 Pro',['A3083','A3292','A3294','A3293'],true);
iphoneModel('iPhone 16 Plus',['A3082','A3289','A3291','A3290'],true);
iphoneModel('iPhone 15 Pro Max',['A2849','A3105','A3108','A3106'],true);
iphoneModel('iPhone 15 Pro',['A2848','A3101','A3104','A3102'],true);
iphoneModel('iPhone 14 Pro Max',['A2651','A2893','A2896','A2895','A2894'],false);
iphoneModel('iPhone 14 Pro',['A2650','A2889','A2892','A2891','A2890'],false);
iphoneModel('iPhone 13 Pro',['A2483','A2636','A2639','A2640','A2638'],false);
iphoneModel('iPhone 12 Pro Max',['A2342','A2410','A2412','A2411'],false);
iphoneModel('iPhone 12',['A2172','A2402','A2404','A2403'],false);
const ipadModel=(name,ids,usbC,source,props)=>add('apple',rx(ids,name),name,apple+source,{
 usbA:'0 (adapter required)',usbC:usbC?'1 (charging, USB data, compatible displays and accessories)':'0',other:usbC?'':'1 Lightning port',
 charge:usbC?'USB-C power adapter and cable':'Lightning cable and compatible USB power adapter',
 expand:'Built-in storage; no memory card slot',
 note:usbC?'The same connector supports compatible data accessories, not just charging.':'Compatible Lightning adapters may connect selected accessories; no built-in USB-A or USB-C port.',...props
});
ipadModel('iPad Pro 11-inch (3rd generation)',['A2377'],true,'108894',{usbC:'1 (Thunderbolt / USB4; charging and data)',display:'11-inch touch display'});
ipadModel('iPad Pro 12.9-inch (4th generation)',['A2229','A2232'],true,'108894',{display:'12.9-inch touch display'});
ipadModel('iPad Pro 12.9-inch (2nd generation)',['A1670','A1671','A1821'],false,'111964',{display:'12.9-inch touch display',chip:'A10X Fusion'});
ipadModel('iPad Pro (9.7-inch)',['A1673','A1674','A1675'],false,'111965',{display:'9.7-inch touch display',chip:'A9X'});
ipadModel('iPad Air (3rd generation)',['A2152','A2123','A2153'],false,'111939',{display:'10.5-inch touch display',chip:'A12 Bionic'});
ipadModel('iPad Air 2',['A1566','A1567'],false,'112017',{display:'9.7-inch touch display',chip:'A8X',audio:'3.5 mm headphone jack'});
ipadModel('iPad mini 2',['A1489','A1490','A1491'],false,'112019',{display:'7.9-inch touch display',chip:'A7'});
ipadModel('iPad (8th generation)',['A2270','A2428','A2429','A2430'],false,'118451',{display:'10.2-inch touch display',chip:'A12 Bionic',audio:'3.5 mm headphone jack'});
const surfaceLaptop={usbA:'1 full-size USB-A',usbC:'1 USB-C',other:'Surface Connect',charge:'Surface Connect or compatible USB-C PD',audio:'3.5 mm headset jack',display:'12.4-inch touch display'};
add('microsoft',/\bsurface laptop go 2\b/i,'Surface Laptop Go 2',surface+'surface-laptop-go-2-features',surfaceLaptop);
add('microsoft',/\bsurface laptop go 3\b/i,'Surface Laptop Go 3',surface+'surface-laptop-go-3-features',surfaceLaptop);
const surfaceGo={usbA:'0 (adapter required)',usbC:'1 USB-C',other:'Surface Connect; microSD reader',charge:'Surface Connect or compatible USB-C PD',audio:'3.5 mm headset jack',display:'10.5-inch touch display'};
add('microsoft',/\bsurface go 2\b/i,'Surface Go 2',surface+'surface-go-2-specs-and-features',surfaceGo);
add('microsoft',/\bsurface go 3\b/i,'Surface Go 3',surface+'surface-go-3-features',surfaceGo);
const latitudeTB={usbA:'2 USB 3.2 Gen 1',usbC:'2 (Thunderbolt 4; USB data, video, USB-C PD)',charge:'USB-C Power Delivery',ethernet:'1 RJ45',audio:'1 headset jack',dock:'Thunderbolt or compatible USB-C dock',expand:'M.2 SSD; Wi-Fi and optional WWAN slots'};
add('dell',/\blatitude 5440\b/i,'Latitude 5440',dell+'000211687/dell-latitude-5440-system-guide',{...latitudeTB,video:'HDMI 2.0; DisplayPort over USB-C'});
add('dell',/\blatitude 5550\b/i,'Latitude 5550',dell+'000223024/dell-latitude-5550-laptop-system-guide',{...latitudeTB,video:'HDMI 2.1 TMDS; DisplayPort over USB-C'});


add('dell',/\blatitude 5350\b/i,'Latitude 5350',dell+'000223017/dell-latitude-5350-laptop-system-guide',{...latitudeTB,ethernet:'0 built-in; adapter / dock required',video:'HDMI 2.1 TMDS; DisplayPort over USB-C'});
add('dell',/\blatitude 3520\b/i,'Latitude 3520',dell+'000185282/dell-latitude-3520-notebook-visual-guide-to-your-computer',{usbA:'3 (2 USB 3.2, 1 USB 2.0)',usbC:'1 (DisplayPort and USB Power Delivery)',charge:'DC barrel adapter or USB-C PD',watts:'65 W model options',video:'HDMI 1.4; DisplayPort over USB-C',ethernet:'1 RJ45',audio:'1 headset jack',other:'microSD; optional microSIM'});
add('dell',/\blatitude 5520\b/i,'Latitude 5520',dell+'000182197/dell-latitude-5520-notebook-visual-guide-to-your-computer',{...latitudeTB,usbC:'2 (Thunderbolt 3 or 4 depending on processor; data, video, PD)',video:'HDMI 1.4 or 2.0 depending on CPU; DisplayPort over USB-C',other:'microSD; optional smart card and microSIM'});
profiles.push({make:'dell',match:/\boptiplex\s*(?:micro\s*7010|7010)\b/i,variant:/\b(?:micro|mff)\b/i,name:'OptiPlex Micro 7010',source:dell+'000212010/dell-optiplex-micro-7010-system-guide',usbA:'6 (2 front, 4 rear)',usbC:'0 standard; optional rear USB-C module',charge:'4.5 mm DC barrel; optional USB-C PD input',video:'HDMI 1.4b and DisplayPort 1.4a; optional additional port',ethernet:'1 RJ45',audio:'1 universal audio jack',note:'The optional USB-C module must be confirmed on the individual device before using USB-C power.'});
profiles.push({make:'dell',match:/\boptiplex\s*(?:micro\s*7020|7020)\b/i,variant:/\b(?:micro|mff)\b/i,name:'OptiPlex Micro 7020',source:dell+'000223397/dell-optiplex-micro-7020-desktop-system-guide',usbA:'5 (1 front, 4 rear)',usbC:'1 front (10 Gb/s); second rear port optional',charge:'Optional rear USB-C PD input; verify installed module and power adapter',video:'HDMI 1.4b and DisplayPort 1.4a; optional rear module',ethernet:'1 RJ45',audio:'1 universal audio jack',expand:'Two M.2 2230/2280 SSD slots',note:'The standard front USB-C data port is not the optional power input.'});
profiles.push({make:'dell',match:/\boptiplex\s*(?:micro\s*3080|3080)\b/i,variant:/\b(?:micro|mff)\b/i,name:'OptiPlex 3080 Micro',source:dell+'000180604/dell-optiplex-3080-visual-guide',usbA:'6 (2 front, 4 rear): 4 USB 3.2 and 2 USB 2.0',usbC:'0 built-in',charge:'External power adapter; dedicated power connector',video:'HDMI 1.4 and DisplayPort 1.4; optional additional port',ethernet:'1 RJ45',audio:'Headset jack and line out'});
profiles.push({make:'dell',match:/\boptiplex\s*3040\b/i,variant:/\b(?:small form factor|sff)\b/i,name:'OptiPlex 3040 Small Form Factor',source:'https://dl.dell.com/topicspdf/optiplex-3040m-desktop_owners-manual_en-us.pdf',usbA:'8 (4 USB 2.0, 4 USB 3.0; 4 front and 4 rear)',usbC:'0',charge:'AC mains power; no USB-C charging',video:'HDMI and DisplayPort; VGA optional',ethernet:'1 RJ45',audio:'Front headset and rear line out',expand:'2 DDR3L memory slots; SATA storage and low-profile expansion'});


const proPlus={usbA:'2 (USB 3.2 Gen 1)',usbC:'2 (Thunderbolt 4; USB4, display, charging)',charge:'USB-C Power Delivery',video:'HDMI 2.1; DisplayPort over USB-C',ethernet:'Optional RJ45; not available with Core Ultra 200V CPUs',audio:'1 headset jack',dock:'Thunderbolt / compatible USB-C dock',note:'Ethernet, touch, smart card, cellular and memory options depend on the exact configuration.'};
add('dell',/\bPB16250\b/i,'Dell Pro 16 Plus (PB16250)','https://www.dell.com/en-us/shop/Laptop/spd/DellProPlus16LaptopPB16250/pb16250_so_28',{...proPlus,display:'16-inch; touch and resolution options vary',other:'microSD; optional SIM and smart card'});
add('dell',/\bPB14250\b/i,'Dell Pro 14 Plus (PB14250)','https://www.dell.com/en-us/shop/laptop-computers/spd/dellproplus14laptoppb14250/pb14250_so_3',{...proPlus,display:'14-inch; touch and resolution options vary',other:'Optional SIM and smart card'});
const proStandard={usbA:'2 (USB 3.2 Gen 1)',usbC:'2 (one Thunderbolt 4, one USB-C; Power Delivery and display)',charge:'4.5 mm DC barrel or USB-C PD',video:'HDMI 2.1; DisplayPort over USB-C',ethernet:'1 RJ45',audio:'1 headset jack',dock:'Thunderbolt / compatible USB-C dock'};
add('dell',/\bPC14250\b/i,'Dell Pro 14 (PC14250)','https://www.dell.com/en-us/shop/laptop-computers/spd/dellpro14laptoppc14250/pc14250_so_51',{...proStandard,display:'14-inch; configuration varies'});
add('dell',/\bPC16250\b/i,'Dell Pro 16 (PC16250)','https://www.dell.com/en-us/shop/laptop-computers/spd/dellpro16laptoppc16250/pc16250_so_50',{...proStandard,display:'16-inch; configuration varies'});
add('dell',/\bQCM1250\b/i,'Dell Pro Micro (QCM1250)','https://www.dell.com/en-us/shop/cty/spd/DellProMicroQCM1250',{usbA:'5 standard; 2 extra USB-A optional',usbC:'1 front data port; optional rear USB-C video/PD input',charge:'Dedicated power adapter; optional rear USB-C PD input up to 100 W',video:'Optional rear video module; verify chosen connector',ethernet:'1 gigabit RJ45',audio:'1 headset jack',note:'Optional rear modules vary. Standard front USB-C is a data port, not proof of USB-C charging.'});


iphoneModel('iPhone 18 Pro',['A3472','A3713','A3714','A3715'],true,{source:apple+'148590',usbC:'1 (USB 3 up to 10 Gb/s; charging and DisplayPort)',charge:'USB-C; MagSafe or Qi2 wireless charging',display:'6.3-inch touch display',wireless:'Wi-Fi 7 and cellular where supported',sim:'Dual eSIM (US model; verify regional variant)',watts:'Compatible USB-C power adapter; sold separately'});
ipadModel('iPad mini (A20 Pro)',['A3595','A3596','A3597'],true,'149482',{usbC:'1 (USB 3 up to 10 Gb/s; charging and DisplayPort)',watts:'35 W or higher for fastest supported charging',display:'8.3-inch touch display',chip:'Apple A20 Pro',video:'One external display up to 4K at 60 Hz',wireless:'Wi-Fi 7; 5G/LTE on cellular model',sim:'eSIM on cellular model (no physical SIM)'});
add('microsoft',/^surface laptop go(?:\s*\(1st gen\))?$/i,'Surface Laptop Go (1st generation)',surface+'surface-laptop-go-1st-gen-specs-and-features',{...surfaceLaptop,chip:'Intel Core i5-1035G1',watts:'39 W Surface power supply'});
add('microsoft',/\bsurface laptop 4\b/i,'Surface Laptop 4',surface+'surface-laptop-4-features',{usbA:'1 full-size USB-A',usbC:'1 USB-C',other:'Surface Connect',charge:'Surface Connect or compatible USB-C PD',audio:'3.5 mm headset jack',display:'13.5-inch or 15-inch touch display depending on exact model'});
add('dell',/\bPB13255\b/i,'Dell Pro 13 Plus (PB13255)','https://www.dell.com/en-us/shop/Laptop/spd/DellProPlus13LaptopPB13255/pb13255_reg_01',{usbA:'2 (USB 3.2 Gen 1)',usbC:'2 (Thunderbolt 4; charging, data and display)',charge:'USB-C Power Delivery 3.1',video:'HDMI 2.1; DisplayPort over USB-C',audio:'1 headset jack',dock:'Compatible USB-C / Thunderbolt dock',other:'Optional SIM and smart card',display:'13.3-inch; touch and clamshell/convertible options vary'});
profiles.push({make:'dell',match:/\boptiplex\s*3020\b/i,variant:/\b(?:small form factor|sff)\b/i,name:'OptiPlex 3020 Small Form Factor',source:'https://dl.dell.com/topicspdf/optiplex-3020-desktop_owners-manual2_en-us.pdf',usbA:'8 (6 USB 2.0, 2 USB 3.0)',usbC:'0',charge:'AC mains power; no USB-C charging',video:'VGA and DisplayPort',ethernet:'1 RJ45',audio:'Front headset; rear audio in/out'});
profiles.push({make:'dell',match:/\boptiplex\s*9020\b/i,variant:/\b(?:small form factor|sff)\b/i,name:'OptiPlex 9020 Small Form Factor',source:'https://dl.dell.com/manuals/all-products/esuprt_desktop/esuprt_optiplex_desktop/optiplex-9020-desktop_setup%20guide_en-us.pdf',usbA:'10 (6 USB 2.0, 4 USB 3.0)',usbC:'0',charge:'AC mains power; no USB-C charging',video:'VGA and 2 DisplayPort',ethernet:'1 RJ45',audio:'Front and rear audio in/out'});
add('hp',/\b(?:15-dy1043dx|192L0UA)\b/i,'HP Notebook 15-dy1043dx','https://compbest.com.ua/content/files/hp_15-dy1032dx_specs-19494883.pdf',{usbA:'2 (5 Gb/s)',usbC:'1 (5 Gb/s data only; no charging)',charge:'HP AC Smart Pin; not USB-C charging',watts:'45 W Smart AC adapter',video:'HDMI 1.4b',audio:'1 headset jack',display:'15.6-inch HD touch display',note:'USB-C port does not support power delivery. HP support confirms it is data-only.'});
add('hp',/\b(?:17-ch2747nr|6Y042UA)\b/i,'HP ENVY 17-ch2747nr','https://www.adorama.com/ihp6y042uar.html',{usbA:'3 USB-A',usbC:'1 Thunderbolt 4 (Power Delivery, DisplayPort, data)',display:'17.3-inch FHD touch display',note:'Confirm the AC adapter and USB-C charging requirements for this exact SKU; do not infer charger wattage from port shape.'});
add('cradlepoint',/\bW1850(?:-5GB)?\b/i,'Cradlepoint W1850 wideband adapter','https://docs.cradlepoint.com/r/W1850-Wideband-Adapter-Quick-Start-Guide/STEP-5-Connect-to-a-Power-Source.',{charge:'DC power supply or PoE via LAN2',ethernet:'LAN Ethernet; supported PoE on LAN2',poe:'Supported on LAN2 input',network:'5G wideband cellular adapter',note:'Power via LAN2 PoE is not USB-C charging.'});
add('cradlepoint',/\bLM960A18\b/i,'Telit LM960A18 LTE module','https://www.telit.com/wp-content/uploads/2024/10/TC_LM960A18_Product_Brief.pdf',{usbA:'No external full-size port on module',usbC:'No external USB-C port on module',other:'Mini PCIe host interface; USB 2.0/3.0 electrical interface',charge:'Powered by compatible host equipment',network:'LTE Cat 18 cellular data-only module',wireless:'4G LTE Advanced Pro',note:'This is an internal cellular module, not a standalone hotspot; host connectors vary.'});
add('cisco',/\bNIM-4G-LTE-NA\b/i,'Cisco NIM-4G-LTE-NA','https://www.cisco.com/c/en/us/products/collateral/routers/4000-series-integrated-services-routers-isr/datasheet-C78-734341.pdf',{network:'4G LTE North America router network interface module',charge:'Powered through compatible Cisco router module slot',wireless:'Multimode LTE / WWAN',other:'Router network interface module; antenna connectors',note:'This is a router add-in module. Connector availability depends on the host router, not this asset alone.'});

const clean=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
const shown=v=>{const s=clean(v);return s&&!/^(?:n\/?a|none recorded|unknown|unclassified|unspecified|not recorded|-)$/i.test(s)?s:unknown};
export function findDeviceProfile(record,apiRecord){
 const make=clean(record.manufacturer).toLowerCase();
 const model=clean(record.model),identity=(model||clean(record.device)||clean(record.title)).replace(new RegExp('^'+make.replace(/[^a-z0-9 ]/g,'')+'\\s+','i'),''),variant=[identity,clean(record.type)].join(' ');
 if(Array.isArray(record.conflicts)&&record.conflicts.some(c=>/model differs|conflicting.*model/i.test(c)))return null;
 const aliases=new Map([['ipad (10.2-inch, 8th generation)','iPad (8th generation)'],['ipad pro (12.9-inch) (4th generation)','iPad Pro 12.9-inch (4th generation)'],['ipad pro 11" 3rd generation','iPad Pro 11-inch (3rd generation)'],['ipad pro with wi-fi + cellular (9.7-inch, 1st generation) (128 gb space gray)','iPad Pro (9.7-inch)']]);
 const lookup=(id,v)=>profiles.filter(p=>make.includes(p.make)&&p.match.test(aliases.get(id.toLowerCase())||id)&&(!p.variant||p.variant.test(v)));
 const factoryModel=make==='dell'?clean(apiRecord?.productLineDescription):'';
 const precise=factoryModel?lookup(factoryModel,factoryModel+' '+clean(record.type)):[];
 const matches=lookup(identity,variant);
 if(precise.length===1)return matches.length===1&&matches[0]!==precise[0]?null:precise[0];
 return matches.length===1?matches[0]:null;
}
// Unknown model fields stay unknown. Remove irrelevant fields based on explicit equipment classification.
export function configurationKind(record){
 const type=[record.category,record.type,record.model].map(clean).join(' ').toLowerCase();
 if(/\b(?:monitor|display|projector|television)\b/.test(type)&&!/\b(?:laptop|tablet|notebook|all-in-one)\b/.test(type))return 'display';
 if(/\b(?:printer|scanner|copier|multifunction|mfp)\b/.test(type))return 'printer';
 if(/\b(?:docking|dock|port replicator)\b/.test(type))return 'dock';
 if(/\b(?:router|switch|firewall|access point|modem|mifi|hotspot|networking|network equipment)\b/.test(type))return 'network';
 if(/\b(?:phone|phones|iphone|smartphone|smartphones|iphones)\b/.test(type))return 'phone';
 if(/\b(?:tablet|tablets|ipad|ipads|surface pro|surface go)\b/.test(type))return 'tablet';
 if(/\b(?:desktop|desktops|tower|optiplex|micro pc|all-in-one)\b/.test(type))return 'desktop';
 if(/\b(?:laptop|laptops|notebook|chromebook|macbook|convertible|2-in-1)\b/.test(type))return 'laptop';
 return 'other';
}
function explicitField(record,labels){
 const match=new Set(labels.map(s=>s.toLowerCase()));
 const values=new Set();
 for(const item of [record,...(Array.isArray(record.sources)?record.sources:[])]){
  for(const field of Array.isArray(item?.fields)?item.fields:[]){
   if(match.has(clean(field.label).toLowerCase())&&shown(field.value)!==unknown)values.add(clean(field.value));
  }
 }
 return values.size===1?[...values][0]+' (inventory)':values.size>1?'Conflicting inventory values — verify':'';
}

// Decode only explicit, recognized hardware records. Do not extract numbers
// from firmware, shipping, license, or generic informational component codes.
export function readableDellFactory(apiRecord){
 const out=new Map(summarize(apiRecord)), typed=new Map();
 const add=(k,v)=>{if(!v)return;if(!typed.has(k))typed.set(k,new Set());typed.get(k).add(v)};
 const cap=(s)=>s.match(/(?:^|,)(\d+(?:\.\d+)?)\s*(TB|GB|G)(?=,|$)/i);
 const capacity=m=>m?m[1]+' '+(m[2].toUpperCase()==='G'?'GB':m[2].toUpperCase()):'';
 for(const c of apiRecord.components||[]){
  for(const raw of [c.partDescription,c.itemDescription]){
   const s=clean(raw).toUpperCase().replace(/^MOD(?:ULE)?\s*,/,'');
   let x;
   if(/^(?:PWA,PLN|PWA,U,|PRC,|CPU,|PROCESSOR,)/.test(s)){
    x=s.match(/\bU([3579])[- ](\d{3}[A-Z])\b/);
    if(x)add('Processor','Intel Core Ultra '+x[1]+' '+x[2]);
    else if((x=s.match(/\b(I[3579])[- ](\d{4,5}[A-Z]{0,2})\b/)))add('Processor','Intel Core '+x[1].toLowerCase()+'-'+x[2]);
   }
   if(/^INFO,ONBOARD,MEM,/.test(s)){x=cap(s);if(x)add('Memory',capacity(x)+' onboard');}
   if(/^(?:DIMM|SODIMM|MEM|MEMORY),/.test(s)&&!/^MEM,INFO/.test(s)){x=cap(s);if(x)add('Memory',capacity(x)+' module'+(/DDR[345]L?/.test(s)?' · '+s.match(/DDR[345]L?/)[0]:''));}
   if(/^(?:SSDR|SSD|HDD|HD),/.test(s)){x=cap(s);if(x)add('Storage',capacity(x)+(/^(?:SSDR|SSD),/.test(s)?' SSD':' hard drive'));}
   if(/^ADPT,AC,/.test(s)){x=s.match(/\b(\d{2,3})W\b/);if(x)add('Power adapter',x[1]+' W AC adapter');}
   if(/^BTRY,(?:PRI,)?/.test(s)){x=s.match(/\b(\d{2,3})WHR?\b/);if(x){const cells=s.match(/(?:^|,)(\d)C(?:,|$)/);add('Battery',x[1]+' Wh'+(cells?' · '+cells[1]+' cells':''));}}
   if(/^INFO,SWSI,LCD,/.test(s)){x=s.match(/(?:^|,)(\d{1,2}\.\d)(?:,|$)/);if(x)add('Display',x[1]+'-inch'+(/NON-TCH/.test(s)?' non-touch':''));}
  }
 }
 for(const [k,values] of typed)if(!out.has(k))out.set(k,[...values].join(' · '));
 return out;
}

export function deviceConfiguration(record,apiRecord,imported){
 const p=findDeviceProfile(record,apiRecord),kind=configurationKind(record);
 const factory=apiRecord&&Array.isArray(apiRecord.components)?readableDellFactory(apiRecord):new Map();
 const importedValue=names=>{
  const keys=new Set(names.map(x=>x.toLowerCase()));
  const values=[...new Set(Object.entries(imported?.values||{}).filter(([k,v])=>keys.has(k.toLowerCase().trim())&&shown(v)!==unknown).map(([,v])=>clean(v)))];
  return values.length===1?values[0]+' (factory import)':values.length>1?'Conflicting factory records — verify':'';
 };
 const factoryValue=(k,keys=[k])=>factory.get(k)?factory.get(k)+' (as shipped)':importedValue(keys);
 const field=(label,value)=>[label,shown(value)];
 const modelText=clean(record.model);
 const ramText=modelText.match(/\b(\d+\s*GB)\s+RAM\b/i)?.[1];
 const storageText=modelText.match(/\b(\d+(?:\.\d+)?\s*(?:GB|TB))\s+(?:SSD|HDD|storage)\b/i)?.[0]||(['phone','tablet'].includes(kind)?modelText.match(/\b(?:32|64|128|256|512)\s*GB\b/i)?.[0]:'');
 const hardwareValue=(name,aliases,profile='')=>explicitField(record,aliases)||factoryValue(name,aliases)||(name==='Memory'&&ramText?ramText+' (inventory model text)':name==='Storage'&&storageText?storageText+' (inventory model text)':profile);
 const identity=[field('Manufacturer',record.manufacturer),field('Model',record.model),field('Form factor',record.type)];
 if(clean(apiRecord?.productLineDescription))identity.push(field('Dell verified model / SKU',apiRecord.productLineDescription));
 if(!['display','dock','printer'].includes(kind))identity.push(field('Operating system (inventory)',record.os));
 const ports=[field('USB-A (full-size)',p?.usbA),field('USB-C (small, reversible)',p?.usbC),field('Other connectors',p?.other)];
 if(!['printer','network'].includes(kind))ports.push(field(kind==='display'?'Video inputs':'External display / video',p?.video));
 if(!['phone','tablet'].includes(kind)||p?.ethernet)ports.push(field('Ethernet',p?.ethernet));
 if(!['printer','network'].includes(kind))ports.push(field('Headset / audio',p?.audio));
 if(['desktop','laptop','tablet','dock','other'].includes(kind))ports.push(field(kind==='dock'?'Host connection / docking':'Docking',p?.dock));
 const power=[field('Power / charger connector',p?.charge),field('Adapter wattage / power',factoryValue('Power adapter')||p?.watts)];
 const hardware=[];
 if(!['display','dock','printer','network'].includes(kind)){
  hardware.push(field('Processor',hardwareValue('Processor',['processor','cpu','processor model'],p?.chip&&p.chip+' (model specification)')),
   field('Memory (RAM)',hardwareValue('Memory',['memory','ram','installed ram','installed memory'])),
   field('Storage',hardwareValue('Storage',['storage','storage capacity','hard drive','ssd','disk capacity'])),
   field('Graphics',hardwareValue('Graphics',['graphics','gpu','video card'])),
   field('Upgrade / expansion options',p?.expand));
 }
 if(kind==='printer')hardware.push(field('Print technology / color',p?.print),field('Duplex / scanning',p?.scan),field('Paper / media',p?.media),field('Supplies / cartridges',p?.supplies));
 if(kind==='network')hardware.push(field('Network role / standard',p?.network),field('Ethernet speed / port count',p?.ethernet),field('Cellular / SIM',p?.wireless),field('Power over Ethernet',p?.poe));
 if(kind==='dock')hardware.push(field('Supported host devices',p?.dock),field('Power delivery to host',p?.hostPower),field('External display limits',p?.video));
 const display=['display','laptop','tablet','phone','other'].includes(kind)?[
  field('Display size / resolution',factoryValue('Display')||p?.display),
  field('Touchscreen (inventory)',record.touch),
  field('External displays',p?.video)
 ]:[];
 const wireless=['laptop','desktop','tablet','phone','printer','network','other'].includes(kind)?[
  field('Wireless / cellular options',p?.wireless||factoryValue('Wireless')),
  ...(['phone','tablet','network'].includes(kind)?[field('SIM / eSIM support',p?.sim)]:[]),
  ...(['phone','tablet','laptop','network'].includes(kind)?[field('Battery',factoryValue('Battery'))]:[])
 ]:[];
 return {profile:p,kind,identity,ports,power,hardware,display,wireless};
}
export function renderDeviceConfiguration(body,record,apiRecord,node,details,imported){
 const c=deviceConfiguration(record,apiRecord,imported),p=c.profile;
 const heading=node('div');heading.style.cssText='display:grid;gap:5px;padding:12px 0;';
 heading.append(node('h3',p?p.name:'Device capabilities'),node('p',p?'Verified model reference • options and upgrades may differ on this individual device.':'No verified model reference yet. Unknown fields are not assumed absent. Check exact model/SKU or manufacturer documentation.'));
 body.append(heading);
 const cards=node('div');cards.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:10px;margin:0 0 12px;';
 const cardFields=['printer','network'].includes(c.kind)?[c.power[0],c.ports.find(x=>x[0]==='Ethernet'),c.ports[1]]:[c.ports[0],c.ports[1],c.power[0]];
 for(const [label,value] of cardFields.filter(Boolean)){
  const card=node('div');card.style.cssText='border:1px solid currentColor;border-radius:10px;padding:12px;display:grid;gap:8px;min-width:0;overflow-wrap:anywhere;';
  card.append(node('small',label),node('strong',value));cards.append(card);
 }
 body.append(cards);
 if(p?.note)body.append(node('p',p.note));
 details(body,'Ports & connectivity',c.ports);
 details(body,'Power & charging',c.power);
 if(c.hardware.length)details(body,c.kind==='printer'?'Printing & scanning':c.kind==='network'?'Network capabilities':c.kind==='dock'?'Docking capabilities':'Hardware & upgrade options',c.hardware);
 if(c.display.length)details(body,'Display',c.display);
 if(c.wireless.length)details(body,'Wireless & cellular',c.wireless);
 details(body,'Device identity',c.identity);
 if(p){const a=node('a','Specification source');a.href=p.source;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
 else if(clean(record.model)){const a=node('a','Find manufacturer specifications');a.href='https://www.google.com/search?q='+encodeURIComponent(clean(record.manufacturer)+' '+clean(record.model)+' official specifications ports charging');a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
 body.append(node('p','Port totals describe built-in connections, not which ones are physically free today. Factory data is as shipped, not a measurement of current installed hardware.'));
}
