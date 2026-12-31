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
ipadModel('iPad mini (A20 Pro)',['A3595','A3596','A3597'],true,'149482',{usbC:'1 (USB 3 up to 10 Gb/s; charging and DisplayPort)',watts:'20 W USB-C adapter included; 35 W or higher for fast charging',display:'8.5-inch OLED, 2316 × 1512, touch',chip:'Apple A20 Pro',graphics:'Apple 7-core GPU',storageOptions:'128 GB, 256 GB or 512 GB',battery:'18.9 Wh',other:'Magnetic accessory connector',video:'One external display up to 4K at 60 Hz',wireless:'Wi-Fi 7; 5G/LTE on cellular model',sim:'eSIM on cellular model (no physical SIM)'});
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

/* Fleet audit: manufacturer specifications and explicit model-family boundaries.
   Model options are never reported as installed hardware. */
const enrich=(name,props)=>{const p=profiles.find(p=>p.name===name);if(!p)throw Error('Missing profile '+name);Object.assign(p,props)};
const proPhone={usbC:'1 USB-C (USB 3 up to 10 Gb/s, charging, DisplayPort; USB 3 cable required)',video:'DisplayPort over USB-C; compatible adapter required for HDMI',audio:'No 3.5 mm jack',charge:'USB-C, MagSafe, Qi/Qi2 wireless charging',wireless:'5G/LTE; Wi-Fi; Bluetooth (regional and carrier support varies)'};
const phone16={...proPhone,chip:'Apple A18 Pro',graphics:'Apple 6-core GPU',wireless:'5G/LTE; Wi-Fi 7; Bluetooth 5.3',watts:'20 W or higher USB-C adapter for fast charge; MagSafe up to 25 W with compatible 30 W adapter',sim:'US model: eSIM only; other regions vary'};
const phone17={...proPhone,chip:'Apple A19 Pro',graphics:'Apple 6-core GPU',wireless:'5G/LTE; Wi-Fi 7; Bluetooth 6',watts:'40 W or higher USB-C adapter for fastest supported charging',sim:'US model: eSIM only; other regions vary'};
enrich('iPhone 16 Pro',{...phone16,source:apple+'121031',display:'6.3-inch OLED, 2622 × 1206, up to 120 Hz',storageOptions:'128 GB, 256 GB, 512 GB or 1 TB'});
enrich('iPhone 16 Pro Max',{...phone16,source:apple+'121032',display:'6.9-inch OLED, 2868 × 1320, up to 120 Hz',storageOptions:'256 GB, 512 GB or 1 TB'});
enrich('iPhone 17 Pro',{...phone17,source:apple+'125090',display:'6.3-inch OLED, 2622 × 1206, up to 120 Hz',storageOptions:'256 GB, 512 GB or 1 TB'});
enrich('iPhone 17 Pro Max',{...phone17,source:apple+'125091',display:'6.9-inch OLED, 2868 × 1320, up to 120 Hz',storageOptions:'256 GB, 512 GB, 1 TB or 2 TB'});
const phone15={...proPhone,chip:'Apple A17 Pro',graphics:'Apple 6-core GPU',wireless:'5G/LTE; Wi-Fi 6E; Bluetooth 5.3',watts:'20 W or higher USB-C adapter for fast charge; MagSafe up to 15 W',sim:'US model: eSIM only; other regions vary'};
enrich('iPhone 15 Pro',{...phone15,source:apple+'111829',display:'6.1-inch OLED, 2556 × 1179, up to 120 Hz',storageOptions:'128 GB, 256 GB, 512 GB or 1 TB'});
enrich('iPhone 15 Pro Max',{...phone15,source:apple+'111828',display:'6.7-inch OLED, 2796 × 1290, up to 120 Hz',storageOptions:'256 GB, 512 GB or 1 TB'});
const lightningPhone={audio:'No 3.5 mm jack',charge:'Lightning, MagSafe or Qi wireless charging',watts:'20 W or higher USB-C adapter with USB-C to Lightning cable for fast charge',wireless:'5G/LTE; Wi-Fi 6; Bluetooth (carrier support varies)'};
const phone14={...lightningPhone,chip:'Apple A16 Bionic',graphics:'Apple 5-core GPU',sim:'US model: eSIM only; other regions vary',storageOptions:'128 GB, 256 GB, 512 GB or 1 TB'};
enrich('iPhone 14 Pro',{...phone14,source:apple+'111849',display:'6.1-inch OLED, 2556 × 1179, up to 120 Hz'});
enrich('iPhone 14 Pro Max',{...phone14,source:apple+'111846',display:'6.7-inch OLED, 2796 × 1290, up to 120 Hz'});
enrich('iPhone 13 Pro',{...lightningPhone,source:apple+'111871',chip:'Apple A15 Bionic',graphics:'Apple 5-core GPU',display:'6.1-inch OLED, 2532 × 1170, up to 120 Hz',sim:'US model: nano-SIM and eSIM; region varies',storageOptions:'128 GB, 256 GB, 512 GB or 1 TB'});
enrich('iPhone 12',{...lightningPhone,source:apple+'111876',chip:'Apple A14 Bionic',display:'6.1-inch OLED, 2532 × 1170',sim:'US model: nano-SIM and eSIM; region varies',storageOptions:'64 GB, 128 GB or 256 GB'});
enrich('iPhone 12 Pro Max',{...lightningPhone,source:apple+'108044',display:'6.7-inch OLED',sim:'US model: nano-SIM and eSIM; region varies',storageOptions:'128 GB, 256 GB or 512 GB'});
enrich('iPhone 16 Plus',{...phone16,source:apple+'121030',chip:'Apple A18',graphics:'Apple 5-core GPU',usbC:'1 USB-C (USB 2 up to 480 Mb/s, charging and DisplayPort)',display:'6.7-inch OLED',storageOptions:'128 GB, 256 GB or 512 GB'});
enrich('Galaxy Tab A9+ (5G or Wi-Fi variant)',{source:'https://image-us.samsung.com/SamsungUS/samsungbusiness/pdf/spec-sheets/NCM449612_Tab_A9_5G_B2B_Spec_Sheet_r3Lc.pdf',references:[['Wi-Fi variant spec','https://image-us.samsung.com/SamsungUS/samsungbusiness/pdf/spec-sheets/NCM449612_Tab_A9_B2B_Spec_Sheet_r2Lc.pdf']],chip:'Qualcomm SM6375 (Snapdragon 695)',graphics:'Adreno 619',display:'11-inch TFT, 1920 × 1200, up to 90 Hz touchscreen',ramOptions:'4 GB or 8 GB',storageOptions:'64 GB or 128 GB; expandable by microSD',battery:'7,040 mAh typical (manufacturer specification)',wireless:'Wi-Fi 5; SM-X218U supports cellular service; other variants differ'});
const samsung5g=profiles.find(p=>p.name==='Galaxy Tab A9+ (5G or Wi-Fi variant)');
samsung5g.match=/\b(?:SM-X216B|galaxy\s+tab\s+a9(?:\+|\s+plus))(?=$|\s|\()/i;
Object.assign(samsung5g,{source:'https://image-us.samsung.com/SamsungUS/samsungbusiness/pdf/spec-sheets/NCM449612_Tab_A9_B2B_Spec_Sheet_r2Lc.pdf',wireless:'Wi-Fi 5; cellular varies by model'});
add('samsung',/\bSM-X218U\b/i,'Galaxy Tab A9+ 5G (SM-X218U)','https://image-us.samsung.com/SamsungUS/samsungbusiness/pdf/spec-sheets/NCM449612_Tab_A9_5G_B2B_Spec_Sheet_r3Lc.pdf',{...samsung5g,match:/\bSM-X218U\b/i,name:'Galaxy Tab A9+ 5G (SM-X218U)',source:'https://image-us.samsung.com/SamsungUS/samsungbusiness/pdf/spec-sheets/NCM449612_Tab_A9_5G_B2B_Spec_Sheet_r3Lc.pdf',ramOptions:'4 GB (documented US 5G configuration)',storageOptions:'64 GB (documented US 5G configuration); microSD expansion',wireless:'Wi-Fi 5 and carrier-dependent 5G/LTE',references:[],note:'Manufacturer 5G configuration; verify installed memory and storage separately.'});
enrich('Surface Go 2',{source:'https://www.microsoft.com/en-us/d/product/919KXQWQ375S',chip:'Intel Pentium Gold 4425Y or 8th Gen Core m3 (options; individual processor unverified)',graphics:'Intel UHD Graphics 615',ramOptions:'4 GB or 8 GB',storageOptions:'64 GB eMMC or 128 GB SSD',display:'10.5-inch PixelSense touchscreen, 1920 × 1280',wireless:'Wi-Fi; optional LTE Advanced',sim:'Nano-SIM on LTE variant only',expand:'microSD storage expansion; internal RAM not user-upgradable'});
enrich('Surface Laptop Go (1st generation)',{ramOptions:'4 GB or 8 GB',storageOptions:'64 GB eMMC or 128/256 GB SSD'});
enrich('iPad Pro 12.9-inch (4th generation)',{source:apple+'111977',chip:'Apple A12Z Bionic',watts:'18 W USB-C adapter originally supplied',display:'12.9-inch Liquid Retina, 2732 × 2048, touch',storageOptions:'128 GB, 256 GB, 512 GB or 1 TB',other:'Smart Connector; magnetic accessory connector; nano-SIM on cellular variant'});
enrich('MacBook Air (M2, 2022)',{ramOptions:'8 GB, 16 GB or 24 GB unified memory',storageOptions:'256 GB, 512 GB, 1 TB or 2 TB SSD'});
enrich('Dell Pro 14 Plus (PB14250)',{ethernet:'Optional RJ45 on eligible clamshells; not on 2-in-1 or Core Ultra 200V models'});
enrich('Dell Pro Micro (QCM1250)',{match:/\bQCM1250\b/i,video:'Built-in HDMI/DisplayPort; optional rear video module; verify chosen connector'});

const family=(make,match,name,source,props)=>add(make,match,name,source,{family:true,...props});
family('dell',/^pro micro desktop$/i,'Dell Pro Micro Desktop family (SKU pending)','https://www.dell.com/en-us/shop/cty/spd/DellProMicroQCM1250',{usbA:'5 standard on QCM1250; 2 additional optional',usbC:'1 front data port on QCM1250; optional rear USB-C module',charge:'Dedicated adapter; optional module may accept USB-C PD',ethernet:'1 RJ45 on documented QCM1250',audio:'1 headset jack',note:'Manufacturer family reference; verify exact SKU and rear option on factory record.'});
const pro16Common={usbA:'2 USB-A',usbC:'2 USB-C with Power Delivery and display; Thunderbolt version varies by SKU',charge:'USB-C PD; standard Pro models may also have a 4.5 mm barrel jack',watts:'Verify exact factory adapter wattage',video:'HDMI and DisplayPort over USB-C',audio:'1 headset jack',ethernet:'RJ45 availability varies by Pro/Plus variant',dock:'Compatible USB-C / Thunderbolt dock',display:'16-inch; screen options vary',note:'Shared capabilities of Dell Pro 16 and Pro 16 Plus. Use the service-tag factory model for exact variant.'};
family('dell',/^pro 16$/i,'Dell Pro 16 family (SKU pending)','https://www.dell.com/en-us/shop/Laptop/spd/DellPro16LaptopPC16250/pc16250_so_2',{...pro16Common,references:[['Pro 16 Plus specifications','https://www.dell.com/en-us/shop/Laptop/spd/DellProPlus16LaptopPB16250/pb16250_so_28'],['Pro 16 AMD specifications','https://www.delltechnologies.com/asset/en-us/products/laptops-and-2-in-1s/technical-support/dell-pro-14-16-laptop-product-brochure-amd.pdf']]});
family('dell',/^pro 14 2[- ]?in[- ]?1$/i,'Dell Pro 14 convertible family (SKU pending)','https://www.dell.com/en-us/shop/Laptop/spd/DellProPlus14LaptopPB14250/pb14250_so_51',{usbA:'2 USB-A on documented Pro 14 Plus 2-in-1',usbC:'2 USB-C / Thunderbolt on documented Plus 2-in-1',charge:'USB-C Power Delivery on documented Plus model',video:'HDMI 2.1; DisplayPort via USB-C on documented Plus',ethernet:'No built-in RJ45 on documented Plus 2-in-1',audio:'1 headset jack',display:'14-inch touchscreen; exact resolution varies',dock:'Compatible USB-C / Thunderbolt dock',note:'Abbreviated inventory name; these specifications are for the documented Pro 14 Plus convertible. Confirm exact SKU on the factory record.'});
add('dell',/\bPC16255\b/i,'Dell Pro 16 (PC16255)','https://www.delltechnologies.com/asset/en-us/products/laptops-and-2-in-1s/technical-support/dell-pro-14-16-laptop-product-brochure-amd.pdf',{...pro16Common,usbC:'2 USB-C / Thunderbolt 4 with PD and DisplayPort',charge:'USB-C PD or 4.5 mm barrel',watts:'65 W USB-C or barrel; 60 W regional option',ethernet:'1 RJ45',note:'CPU, battery and storage options vary.'});
const aioPro={usbA:'6 (1 side + 5 rear)',usbC:'2 (1 display bottom + 1 rear); data ports',charge:'Dedicated mains power cable; not USB-C input',video:'DisplayPort++, HDMI input and HDMI output',ethernet:'1 gigabit RJ45',audio:'1 headset jack',other:'SD card slot',display:'23.8-inch FHD; touch option varies',expand:'Two M.2 SSD slots; separate WLAN M.2'};
add('dell',/\bQC24250\b/i,'Dell Pro 24 All-in-One (QC24250)','https://www.dell.com/en-us/shop/Desktop/spd/DellPro24AllinOne65WQC24250/qc24250_so_1',{...aioPro,note:'Verify power supply and USB-C speeds for the 35W versus 65W system.'});
add('dell',/\bQB24250\b|^pro (?:24 aio plus|plus 24 aio) desktop$/i,'Dell Pro 24 All-in-One Plus (QB24250)','https://www.dell.com/en-us/shop/desktop-computers/spd/dellpro24allinoneplusqb24250',{...aioPro,usbC:'2 USB-C (USB 3.2 Gen 2x2, 20 Gb/s)',charge:'C13 AC mains cable; internal PSU, no USB-C charging'});
const optiAIO={ethernet:'1 gigabit RJ45',audio:'1 headset jack; rear line-out where equipped',display:'23.8-inch; configuration varies'};
add('dell',/\boptiplex\s*(?:7420\s*(?:aio|all[- ]in[- ]one)\s*plus|all[- ]in[- ]one\s*plus\s*7420)\b/i,'OptiPlex 7420 All-in-One Plus','https://www.delltechnologies.com/asset/en-us/products/desktops-and-all-in-ones/technical-support/optiplex-aio-spec-sheet-7420.pdf.external',{...optiAIO,usbA:'6',usbC:'1 USB-C (20 Gb/s data)',charge:'Dedicated AC mains power cable; no USB-C charging',video:'DisplayPort 1.4a, HDMI 2.1',expand:'Up to 64 GB DDR5; up to two SSDs (model options)'});
add('dell',/\boptiplex\s*7420\s*(?:aio|all[- ]in[- ]one)\s*35w\b/i,'OptiPlex 7420 All-in-One 35W','https://www.dell.com/en-ca/shop/dell-desktops-workstations/optiplex-all-in-one-35-watt-cpu/spd/optiplex-7420-35w-aio',{...optiAIO,usbA:'5',usbC:'1 USB-C (10 Gb/s data)',charge:'7.4 mm barrel AC adapter; no USB-C charging',watts:'130 W AC adapter',video:'DisplayPort 1.4a',expand:'Up to 64 GB DDR5; one SSD (model options)'});
family('dell',/\boptiplex\s*(?:7420|all[- ]in[- ]one\s*7420)\b/i,'OptiPlex 7420 All-in-One family','https://www.delltechnologies.com/asset/en-us/products/desktops-and-all-in-ones/technical-support/optiplex-aio-spec-sheet-7420.pdf.external',{...optiAIO,usbA:'5 (35W) or 6 (65W/Plus)',usbC:'1 USB-C data port',charge:'35W: external barrel adapter; 65W/Plus: internal PSU; verify variant',video:'DisplayPort; HDMI on 65W/Plus variants',note:'Confirm 35W, 65W or Plus before relying on the adapter or port count.'});
add('dell',/\boptiplex\s*(?:micro\s*3000|3000\s*micro)\b/i,'OptiPlex 3000 Micro','https://www.dell.com/support/kbdoc/en-mm/000199823/dell-optiplex-3000-desktops-system-guide',{usbA:'6 USB-A',usbC:'0 standard; verify optional rear connector',charge:'4.5 mm barrel adapter',watts:'65 W or 90 W AC adapter',video:'HDMI, DisplayPort; optional rear module',ethernet:'1 RJ45',audio:'1 headset jack',expand:'M.2 SSD; optional 2.5-inch SATA storage'});
add('dell',/\boptiplex\s*3280\s*(?:aio|all[- ]in[- ]one)\b/i,'OptiPlex 3280 All-in-One','https://www.jarcomputers.com/images/custom/docs/optiplex-3280-aio_owners-manual_en-us-1621427119.pdf',{usbA:'5 USB-A',usbC:'1 USB-C (data)',charge:'Dedicated external power adapter; not USB-C',ethernet:'1 RJ45',audio:'Universal headset jack',other:'SD card slot',display:'21.5-inch',expand:'Two SO-DIMM slots; up to 64 GB DDR4'});
add('dell',/\boptiplex\s*5400\s*(?:aio|all[- ]in[- ]one)\b/i,'OptiPlex 5400 All-in-One','https://doi-product-assets.s3.amazonaws.com/pub/User-Manual/1073775888.pdf',{...optiAIO,usbA:'5 USB-A',usbC:'1 USB-C (data)',charge:'Dedicated AC power; verify 35W/65W configuration',video:'DisplayPort++; HDMI in/out on supported 65W models',expand:'Up to 64 GB DDR4; verify SSD configuration'});
add('dell',/\binspiron\s*3847\b/i,'Inspiron 3847','https://dl.dell.com/manuals/all-products/esuprt_desktop/esuprt_inspiron_desktop/inspiron-3847-desktop_reference%20guide_en-us.pdf',{usbA:'8 total (6 USB 2.0, 2 USB 3.0)',usbC:'0',charge:'AC mains power; no USB-C charging',video:'HDMI output, VGA',ethernet:'1 RJ45',audio:'Front mic/headphone and rear audio in/out',other:'8-in-1 media card reader'});
add('dell',/\bprecision\s*3540\b/i,'Precision 3540 mobile workstation','https://dl.dell.com/topicspdf/precision-15-3540-laptop_Owners-Manual2_en-us.pdf',{usbA:'3 USB-A',usbC:'1 USB-C with DisplayPort/Thunderbolt (configuration varies)',charge:'Dedicated power connector; verify adapter',video:'HDMI, DisplayPort over USB-C',ethernet:'1 RJ45',audio:'1 headset jack',other:'microSD; optional smart card',display:'15.6-inch'});
add('dell',/\blatitude\s*3590\b/i,'Latitude 3590','https://dl.dell.com/topicspdf/latitude-15-3590-laptop_owners-manual3_en-us.pdf',{usbA:'2 (USB 2.0 and USB 3.1 Gen 1)',usbC:'1 USB-C with DisplayPort and Power Delivery',charge:'DC-in or supported USB-C PD',video:'VGA, HDMI 1.4 and DisplayPort over USB-C',ethernet:'1 RJ45',audio:'1 headset jack',other:'SD card slot; optional WWAN SIM',display:'15.6-inch; HD/FHD options'});
add('dell',/\blatitude\s*e5450\b/i,'Latitude E5450','https://dl.dell.com/topicspdf/latitude-e5450-laptop_owners-manual_en-us.pdf',{usbA:'3 USB 3.0 (one PowerShare)',usbC:'0',charge:'Dedicated DC adapter',ethernet:'1 RJ45',audio:'1 headset jack',other:'SD reader; optional dock',display:'14-inch'});
add('dell',/\blatitude\s*7450\b/i,'Latitude 7450 (2024)','https://www.bhphotovideo.com/lit_files/1172752.pdf',{usbA:'2 USB 3.2 Gen 1',usbC:'2 Thunderbolt 4 / USB4, PD, DisplayPort',charge:'USB-C PD',watts:'60 W, 65 W or 100 W USB-C adapters',video:'HDMI 2.1 and DisplayPort over USB-C',audio:'1 headset jack',ethernet:'Adapter or dock required',other:'Optional SIM / smart card',expand:'M.2 2230 SSD; onboard memory, WWAN optional',ramOptions:'16 GB, 32 GB or 64 GB LPDDR5x',display:'14-inch; exact display varies'});
const lat3340Source='https://www.delltechnologies.com/asset/en-us/products/laptops-and-2-in-1s/technical-support/latitude-3340-technical-guidebook.pdf';
const lat3340={usbA:'2 USB 3.2 Gen 1',usbC:'1 USB-C with PD and DisplayPort',charge:'4.5 mm barrel or USB-C PD',watts:'60 W or 65 W USB-C; 65 W barrel option',video:'HDMI 1.4; DisplayPort over USB-C',ethernet:'Adapter or dock required',audio:'1 headset jack',display:'13.3-inch; touch/resolution depends on model',expand:'M.2 SSD and WLAN slots'};
add('dell',/\blatitude\s*3340\b/i,'Latitude 3340 (2023 generation)',lat3340Source,{...lat3340,generation:2023,variant:/\b(?:2n1|2[- ]?in[- ]?1)\b/i});
family('dell',/\blatitude\s*3340\b/i,'Latitude 3340 family (generation pending)',lat3340Source,{usbA:'2 USB-A',usbC:'2014 generation: 0; 2023 generation: 1 with PD and DisplayPort',charge:'Old generation: dedicated barrel; newer: 4.5 mm or USB-C PD. Verify before ordering.',video:'HDMI; mini DisplayPort on old model, USB-C DisplayPort on 2023 model',ethernet:'Older: RJ45; newer: adapter or dock',audio:'1 headset jack',display:'13.3-inch',note:'Dell reused this model number; the factory ship date will disambiguate.',references:[['Earlier generation manual','https://dl.dell.com/topicspdf/latitude-3340-laptop_owners-manual_en-us.pdf']]});
family('dell',/\blatitude\s*3330\b/i,'Latitude 3330 family (generation pending)','https://www.dell.com/support/kbdoc/en-an/000200084/dell-latitude-3330-laptop-system-guide',{usbA:'2 newer model; 3 older model',usbC:'1 newer model with PD/DisplayPort; 0 older model',charge:'Newer USB-C PD; older dedicated adapter',video:'HDMI; other video connectors vary',ethernet:'Newer: no RJ45; older: RJ45',audio:'1 headset jack',display:'13.3-inch',note:'Dell reused the model number. Verify generation before purchase.'});
family('dell',/\blatitude\s*3350\b/i,'Latitude 3350 (generation pending)','https://dl.dell.com/topicspdf/latitude-3350-laptop_owners-manual_en-us.pdf',{display:'13.3-inch on documented older model',note:'Exact generation must be established before using port or charger information; model name was reused.'});
family('dell',/\blatitude\s*3540\b/i,'Latitude 3540 family (generation pending)','https://content.etilize.com/Additional-pdf2/1077187799.pdf',{usbA:'3 on 2023 generation; older generation varies',usbC:'2023: 1 USB-C with PD/DisplayPort; earlier generation: no USB-C',charge:'2023: DC-in or USB-C PD; verify exact generation',display:'15.6-inch; touch/resolution varies',audio:'1 headset jack',note:'Confirm generation from the service-tag factory record.'});
family('apple',/^macbook pro 14(?:"|[- ]inch)?$/i,'MacBook Pro 14-inch family (chip/year pending)',apple+'111902',{usbA:'0',usbC:'2 or 3 Thunderbolt/USB-C ports (generation/chip dependent)',charge:'MagSafe 3 or compatible USB-C PD',video:'HDMI and DisplayPort over USB-C; external display limits vary',ethernet:'0 (adapter or dock needed)',audio:'3.5 mm headphone jack',other:'SDXC card slot',display:'14.2-inch Liquid Retina XDR',expand:'Memory and internal SSD not user-upgradable',note:'Exact year/chip and installed storage still need confirmation.',references:[['2023 M3 model','https://support.apple.com/en-gb/117735']]});

const datedLatitude=[
 {model:'3340',min:2023,name:'Latitude 3340 (2023 generation)',source:lat3340Source,...lat3340},
 {model:'3340',max:2019,name:'Latitude 3340 (earlier generation)',source:'https://dl.dell.com/topicspdf/latitude-3340-laptop_owners-manual_en-us.pdf',usbA:'2 USB 3.0',usbC:'0',charge:'Dedicated AC adapter; not USB-C',watts:'65 W; regional 90 W option',video:'HDMI, mini DisplayPort',ethernet:'1 RJ45',audio:'1 headset jack',other:'SD card reader',display:'13.3-inch'},
 {model:'3330',min:2022,name:'Latitude 3330 (2022 generation)',source:'https://www.dell.com/support/kbdoc/en-an/000200084/dell-latitude-3330-laptop-system-guide',usbA:'2 USB 3.2 Gen 1',usbC:'1 USB-C (20 Gb/s, PD, DisplayPort)',charge:'4.5 mm barrel or USB-C PD',watts:'60 W/65 W USB-C or 65 W barrel',video:'HDMI 1.4 and DisplayPort over USB-C',ethernet:'No native RJ45',audio:'1 headset jack',expand:'M.2 SSD and WLAN slots',display:'13.3-inch',references:[['Power adapter manual','https://doi-product-assets.s3.amazonaws.com/pub/User-Manual/1073764464.pdf']]},
 {model:'3330',max:2019,name:'Latitude 3330 (earlier generation)',source:'https://i.dell.com/sites/csdocuments/Shared-Content_data-Sheets_Documents/en/au/APJ-Dell-Latitude-3330-Technical-Guidebook.pdf',usbA:'3 USB-A (2 USB 3.0, 1 USB 2.0)',usbC:'0',charge:'Dedicated AC adapter; not USB-C',watts:'65 W or 90 W',video:'VGA and HDMI',ethernet:'1 RJ45',audio:'1 headset jack',other:'Media card reader',display:'13.3-inch'},
 {model:'3350',max:2019,name:'Latitude 3350 (earlier generation)',source:'https://dl.dell.com/topicspdf/latitude-3350-laptop_owners-manual_en-us.pdf',usbA:'3 USB 3.0',usbC:'0',charge:'Dedicated AC adapter; not USB-C',watts:'65 W; regional 90 W option',video:'HDMI and mini DisplayPort',ethernet:'1 RJ45',audio:'1 headset jack',other:'SD card reader',display:'13.3-inch'},
 {model:'3540',min:2023,name:'Latitude 3540 (2023 generation)',source:'https://doi-product-assets.s3.amazonaws.com/pub/User-Manual/1077187786.pdf',usbA:'3 USB 3.2 Gen 1',usbC:'1 USB-C with PD and DisplayPort',charge:'4.5 mm DC-in or USB-C PD',video:'HDMI 1.4 and DisplayPort over USB-C',ethernet:'1 RJ45',audio:'1 headset jack',other:'Optional microSIM',display:'15.6-inch',expand:'M.2 SSD, WLAN, optional WWAN'},
];

const clean=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
const shown=v=>{const s=clean(v);return s&&!/^(?:n\/?a|none recorded|unknown|unclassified|unspecified|not recorded|-)$/i.test(s)?s:unknown};
export function findDeviceProfile(record,apiRecord){
 const make=clean(record.manufacturer).toLowerCase();
 const aliases=new Map([['ipad (10.2-inch, 8th generation)','iPad (8th generation)'],['ipad pro (12.9-inch) (4th generation)','iPad Pro 12.9-inch (4th generation)'],['ipad pro 11" 3rd generation','iPad Pro 11-inch (3rd generation)'],['ipad pro with wi-fi + cellular (9.7-inch, 1st generation) (128 gb space gray)','iPad Pro (9.7-inch)']]);
 const identity=value=>clean(value).replace(/\s+/g,' ').replace(new RegExp('^'+make.replace(/[^a-z0-9 ]/g,'')+'\\s+','i'),'');
 const lookup=(id,variant)=>{
  const found=profiles.filter(p=>make.includes(p.make)&&p.match.test(aliases.get(id.toLowerCase())||id)&&(!p.variant||p.variant.test(variant)));
  const precise=found.filter(p=>!p.family);
  return precise.length===1?precise[0]:precise.length===0&&found.length===1?found[0]:null;
 };
 const model=identity(record.model||record.device||record.title),variant=model+' '+clean(record.type);
 const matchingFactory=make==='dell'&&apiRecord&&clean(record.serial)&&clean(apiRecord.serviceTag).toUpperCase()===clean(record.serial).toUpperCase();
 const factoryModel=matchingFactory?identity(apiRecord.productLineDescription):'';
 // Factory ship dates legitimately distinguish reused Latitude model numbers.
 const year=matchingFactory&&/^\d{4}-\d{2}-\d{2}/.test(clean(apiRecord.shipDate))?Number(clean(apiRecord.shipDate).slice(0,4)):0;
 if(factoryModel&&year){
  const generation=datedLatitude.find(p=>new RegExp('\\blatitude\\s*'+p.model+'\\b','i').test(factoryModel)&&(!p.min||year>=p.min)&&(!p.max||year<=p.max));
  if(generation)return generation;
 }
 const exactFactory=factoryModel?lookup(factoryModel,factoryModel+' '+clean(record.type)) :null;
 const current=lookup(model,variant);
 const conflict=Array.isArray(record.conflicts)&&record.conflicts.some(c=>/model differs|conflicting.*model/i.test(c));
 // A serial-verified exact factory model is stronger than an abbreviation or stale carrier model.
 if(exactFactory&&!exactFactory.family)return exactFactory;
 if(conflict){
  // Equivalent Apple names/model numbers do not constitute conflicting hardware.
  // A serial accidentally entered in the Model cell is not an alternate model.
  if(make!=='apple'||!current||current.family)return null;
  const normalized=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,'');
  const sourceModels=(record.sources||[]).flatMap(src=>(src.fields||[]).filter(f=>/^(model|device model)$/i.test(clean(f.label))).map(f=>clean(f.value))).filter(Boolean);
  const credible=sourceModels.filter(v=>normalized(v)!==normalized(record.serial)&&!/^[a-z0-9]{12}$/i.test(v));
  const confirmedModelNumber=(record.sources||[]).some(src=>{
   const fields=src.fields||[],serial=fields.find(f=>/^(serial(?: number| #|\/ service tag)?|service tag)$/i.test(clean(f.label)))?.value;
   const sourceModel=fields.find(f=>/^(model|device model)$/i.test(clean(f.label)))?.value;
   return normalized(serial)&&normalized(serial)===normalized(record.serial)&&/\bA\d{4}\b/i.test(clean(sourceModel))&&lookup(identity(sourceModel),identity(sourceModel)+' '+clean(record.type))===current;
  });
  if(!confirmedModelNumber||!credible.length||credible.some(v=>lookup(identity(v),identity(v)+' '+clean(record.type))!==current))return null;
 }
 return current||exactFactory;
}
// Exact manufacturer destinations independently opened and checked against the named model on 2026-12-31.
// Never expose catalog image-source URLs, unreviewed profile sources, family links or web search fallbacks.
const checkedDocumentation=Object.freeze({
  "OptiPlex 3040 Tower": "https://dl.dell.com/topicspdf/optiplex-3040m-desktop_owners-manual3_en-us.pdf",
  "MacBook Air (M2, 2022)": "https://support.apple.com/en-us/111867",
  "iPhone 13": "https://support.apple.com/en-us/111872",
  "iPad mini (6th generation)": "https://support.apple.com/en-us/111886",
  "iPad mini (A17 Pro)": "https://support.apple.com/en-us/121456",
  "iPad (10th generation)": "https://support.apple.com/en-us/111840",
  "Surface Pro 7+": "https://www.microsoft.com/en-us/d/surface-pro-7-para-empresas/8P43N3K93409/3T65",
  "HP Fortis G1i 14-inch Chromebook Enterprise": "https://www.hp.com/us-en/shop/pdp/hp-fortis-g1i-14-inch-chromebook-enterprise",
  "iPhone 17 Pro Max": "https://support.apple.com/en-us/125091",
  "iPhone 17 Pro": "https://support.apple.com/en-us/125090",
  "iPhone 16 Pro Max": "https://support.apple.com/en-us/121032",
  "iPhone 16 Pro": "https://support.apple.com/en-us/121031",
  "iPhone 16 Plus": "https://support.apple.com/en-us/121030",
  "iPhone 15 Pro Max": "https://support.apple.com/en-us/111828",
  "iPhone 15 Pro": "https://support.apple.com/en-us/111829",
  "iPhone 14 Pro Max": "https://support.apple.com/en-us/111846",
  "iPhone 14 Pro": "https://support.apple.com/en-us/111849",
  "iPhone 13 Pro": "https://support.apple.com/en-us/111871",
  "iPhone 12": "https://support.apple.com/en-us/111876",
  "iPad Pro 12.9-inch (4th generation)": "https://support.apple.com/en-us/111977",
  "iPad Pro 12.9-inch (2nd generation)": "https://support.apple.com/en-us/111964",
  "iPad Pro (9.7-inch)": "https://support.apple.com/en-us/111965",
  "iPad Air (3rd generation)": "https://support.apple.com/en-us/111939",
  "iPad Air 2": "https://support.apple.com/en-us/112017",
  "iPad mini 2": "https://support.apple.com/en-us/112019",
  "iPad (8th generation)": "https://support.apple.com/en-us/118451",
  "Surface Laptop Go 2": "https://support.microsoft.com/en-us/surface/models/surface-laptop-go-2-features",
  "Surface Laptop Go 3": "https://support.microsoft.com/en-us/surface/models/surface-laptop-go-3-features",
  "Surface Go 3": "https://support.microsoft.com/en-us/surface/models/surface-go-3-features",
  "OptiPlex 3040 Small Form Factor": "https://dl.dell.com/topicspdf/optiplex-3040m-desktop_owners-manual_en-us.pdf",
  "Dell Pro 16 Plus (PB16250)": "https://www.dell.com/en-us/shop/Laptop/spd/DellProPlus16LaptopPB16250/pb16250_so_28",
  "Dell Pro 14 Plus (PB14250)": "https://www.dell.com/en-us/shop/laptop-computers/spd/dellproplus14laptoppb14250/pb14250_so_3",
  "Dell Pro 14 (PC14250)": "https://www.dell.com/en-us/shop/laptop-computers/spd/dellpro14laptoppc14250/pc14250_so_51",
  "iPhone 18 Pro": "https://support.apple.com/en-us/148590",
  "iPad mini (A20 Pro)": "https://support.apple.com/en-us/149482",
  "Surface Laptop Go (1st generation)": "https://support.microsoft.com/en-us/surface/models/surface-laptop-go-1st-gen-specs-and-features",
  "Surface Laptop 4": "https://support.microsoft.com/en-us/surface/models/surface-laptop-4-features",
  "Dell Pro 13 Plus (PB13255)": "https://www.dell.com/en-us/shop/Laptop/spd/DellProPlus13LaptopPB13255/pb13255_reg_01",
  "OptiPlex 3020 Small Form Factor": "https://dl.dell.com/topicspdf/optiplex-3020-desktop_owners-manual2_en-us.pdf",
  "OptiPlex 9020 Small Form Factor": "https://dl.dell.com/manuals/all-products/esuprt_desktop/esuprt_optiplex_desktop/optiplex-9020-desktop_setup%20guide_en-us.pdf",
  "Telit LM960A18 LTE module": "https://www.telit.com/wp-content/uploads/2024/10/TC_LM960A18_Product_Brief.pdf",
  "Cisco NIM-4G-LTE-NA": "https://www.cisco.com/c/en/us/products/collateral/routers/4000-series-integrated-services-routers-isr/datasheet-C78-734341.pdf",
  "Galaxy Tab A9+ 5G (SM-X218U)": "https://image-us.samsung.com/SamsungUS/samsungbusiness/pdf/spec-sheets/NCM449612_Tab_A9_5G_B2B_Spec_Sheet_r3Lc.pdf",
  "Dell Pro 24 All-in-One (QC24250)": "https://www.dell.com/en-us/shop/Desktop/spd/DellPro24AllinOne65WQC24250/qc24250_so_1",
  "Dell Pro 24 All-in-One Plus (QB24250)": "https://www.dell.com/en-us/shop/desktop-computers/spd/dellpro24allinoneplusqb24250",
  "Inspiron 3847": "https://dl.dell.com/manuals/all-products/esuprt_desktop/esuprt_inspiron_desktop/inspiron-3847-desktop_reference%20guide_en-us.pdf",
  "Precision 3540 mobile workstation": "https://dl.dell.com/topicspdf/precision-15-3540-laptop_Owners-Manual2_en-us.pdf",
  "Latitude E5450": "https://dl.dell.com/topicspdf/latitude-e5450-laptop_owners-manual_en-us.pdf",
  "Latitude 3340 (earlier generation)": "https://dl.dell.com/topicspdf/latitude-3340-laptop_owners-manual_en-us.pdf",
  "Latitude 3330 (earlier generation)": "https://i.dell.com/sites/csdocuments/Shared-Content_data-Sheets_Documents/en/au/APJ-Dell-Latitude-3330-Technical-Guidebook.pdf",
  "Latitude 3350 (earlier generation)": "https://dl.dell.com/topicspdf/latitude-3350-laptop_owners-manual_en-us.pdf",
  "iPhone 12 Pro Max": "https://support.apple.com/en-us/111874",
  "iPad Pro 11-inch (3rd generation)": "https://support.apple.com/en-us/111897",
  "Surface Go 2": "https://support.microsoft.com/en-us/surface/models/surface-go-2-specs-and-features",
  "Dell Pro Micro (QCM1250)": "https://www.dell.com/en-us/shop/desktop-computers/spd/dellpromicroqcm1250",
  "Dell Pro 16 (PC16255)": "https://www.dell.com/en-us/shop/laptop-computers/spd/dellpro16laptoppc16255",
  "Dell Pro 16 (PC16250)": "https://www.dell.com/en-us/shop/dell-laptops/spd/dellpro16laptoppc16250",
  "OptiPlex Micro 7020": "https://www.dell.com/support/product-details/en-us/product/optiplex-7020-micro/overview",
  "OptiPlex 3280 All-in-One": "https://www.dell.com/support/product-details/en-us/product/optiplex-3280-aio/resources/manuals",
  "OptiPlex 5400 All-in-One": "https://www.dell.com/support/manuals/en-us/optiplex-5400-aio/opti-5400-aio-setupandspecs/memory-matrix?guid=guid-dccdc68a-e27e-458d-9f3a-27e2e619155b",
  "Latitude 5350": "https://www.dell.com/support/product-details/en-us/product/latitude-13-5350-2-in-1-laptop/resources/manuals",
  "Latitude 3520": "https://www.dell.com/support/product-details/en-us/product/latitude-15-3520-laptop/resources/manuals",
  "OptiPlex 3000 Micro": "https://www.dell.com/support/product-details/en-us/product/optiplex-3000-micro/resources/manuals",
  "OptiPlex 3080 Micro": "https://www.dell.com/support/product-details/en-us/product/optiplex-3080-micro/resources/manuals",
  "OptiPlex Micro 7010": "https://www.dell.com/support/product-details/en-us/product/optiplex-7010-micro/",
  "Latitude 3330 (2022 generation)": "https://www.dell.com/support/product-details/en-us/product/latitude-13-3330-laptop/resources/manuals",
  "Latitude 5440": "https://www.dell.com/support/product-details/en-us/product/latitude-14-5440-laptop/manuals",
  "Latitude 7450 (2024)": "https://www.dell.com/support/product-details/en-us/product/latitude-14-7450-2-in-1-laptop/manuals",
  "Latitude 3340 (2023 generation)": "https://www.dell.com/support/product-details/en-us/product/latitude-13-3340-2-in-1-laptop/resources/manuals",
  "Latitude 3540 (2023 generation)": "https://www.dell.com/support/product-details/en-us/product/latitude-15-3540-laptop/resources/manuals",
  "Latitude 5450": "https://www.dell.com/support/product-details/en-vg/product/latitude-14-5450-laptop/resources/manuals",
  "Latitude 5550": "https://www.dell.com/support/product-details/en-ms/product/latitude-15-5550-laptop/resources/manuals",
  "Latitude 5520": "https://www.dell.com/support/product-details/en-us/product/latitude-15-5520-laptop",
  "Cradlepoint W1850 wideband adapter": "https://cradlepoint.ericsson.com/products/endpoints/w1850-series/"
});
export function verifiedModelDocumentation(record,apiRecord){
 const p=findDeviceProfile(record,apiRecord);
 if(!p||p.family||!Object.hasOwn(checkedDocumentation,p.name))return null;
 // An explicit Apple model number must match the same profile, even if the marketing name matches.
 if(clean(record.manufacturer).toLowerCase()==='apple'){
  const ids=clean(record.model).match(/\bA\d{4}\b/gi)||[];
  if(ids.some(id=>!p.match?.test(id)))return null;
 }
 return {name:p.name,url:checkedDocumentation[p.name]};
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
   field('Graphics',hardwareValue('Graphics',['graphics','gpu','video card'],p?.graphics&&p.graphics+' (model specification)')),
   field('Upgrade / expansion options',p?.expand));
 }
 if(p?.ramOptions)hardware.push(field('Supported memory options',p.ramOptions+' (model options; installed RAM may differ)'));
 if(p?.storageOptions)hardware.push(field('Supported storage options',p.storageOptions+' (model options; installed storage may differ)'));
 if(kind==='printer')hardware.push(field('Print technology / color',p?.print),field('Duplex / scanning',p?.scan),field('Paper / media',p?.media),field('Supplies / cartridges',p?.supplies));
 if(kind==='network')hardware.push(field('Network role / standard',p?.network),field('Ethernet speed / port count',p?.ethernet),field('Cellular / SIM',p?.wireless),field('Power over Ethernet',p?.poe));
 if(kind==='dock')hardware.push(field('Supported host devices',p?.dock),field('Power delivery to host',p?.hostPower),field('External display limits',p?.video));
 const display=(['display','laptop','tablet','phone','other'].includes(kind)||(kind==='desktop'&&p?.display))?[
  field('Display size / resolution',factoryValue('Display')||p?.display),
  field('Touchscreen (inventory)',record.touch),
  ...((p&&['tablet','phone'].includes(kind))?[field('Touchscreen (model capability)','Yes — touchscreen')]:[]),
  field('External displays',p?.video)
 ]:[];
 const wireless=['laptop','desktop','tablet','phone','printer','network','other'].includes(kind)?[
  field('Wireless / cellular options',p?.wireless||factoryValue('Wireless')),
  ...(['phone','tablet','network'].includes(kind)?[field('SIM / eSIM support',p?.sim)]:[]),
  ...(['phone','tablet','laptop','network'].includes(kind)?[field('Battery',factoryValue('Battery')||p?.battery)]:[])
 ]:[];
 return {profile:p,kind,identity,ports,power,hardware,display,wireless};
}
export function renderDeviceConfiguration(body,record,apiRecord,node,details,imported){
 const c=deviceConfiguration(record,apiRecord,imported),p=c.profile,documentation=verifiedModelDocumentation(record,apiRecord);
 const heading=node('div');heading.style.cssText='display:grid;gap:5px;padding:12px 0;';
 heading.append(node('h3',p?p.name:'Device capabilities'),node('p',p?(p.family?'Manufacturer family reference — exact variant has not been verified.':(documentation?'Verified manufacturer model reference • options and upgrades may differ on this individual device.':'Model reference • exact manufacturer documentation link not verified.')):'No verified model reference yet. Unknown fields are not assumed absent. Check exact model/SKU or manufacturer documentation.'));
 body.append(heading);
 const cards=node('div');cards.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:10px;margin:0 0 12px;';
 const cardFields=['printer','network'].includes(c.kind)?[c.power[0],c.ports.find(x=>x[0]==='Ethernet'),c.ports[1]]:[c.ports[0],c.ports[1],c.power[0]];
 for(const [label,value] of cardFields.filter(Boolean)){
  const card=node('div');card.style.cssText='border:1px solid currentColor;border-radius:10px;padding:12px;display:grid;gap:8px;min-width:0;overflow-wrap:anywhere;';
  card.append(node('small',label),node('strong',value));cards.append(card);
 }
 body.append(cards);
 if(p?.note)body.append(node('p',p.note));
 if(record.conflicts?.some?.(c=>/model differs|conflicting.*model/i.test(c))){body.append(node('p','Inventory model fields disagree. Where present, the serial-matched Dell factory record or matching Apple model identifiers provide the reference; confirm the current device if records differ.'));}
 details(body,'Ports & connectivity',c.ports);
 details(body,'Power & charging',c.power);
 if(c.hardware.length)details(body,c.kind==='printer'?'Printing & scanning':c.kind==='network'?'Network capabilities':c.kind==='dock'?'Docking capabilities':'Hardware & upgrade options',c.hardware);
 if(c.display.length)details(body,'Display',c.display);
 if(c.wireless.length)details(body,'Wireless & cellular',c.wireless);
 details(body,'Device identity',c.identity);
 if(documentation){const a=node('a','Manufacturer documentation · '+documentation.name);a.href=documentation.url;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
 body.append(node('p','Port totals describe built-in connections, not which ones are physically free today. Factory data is as shipped, not a measurement of current installed hardware.'));
}

