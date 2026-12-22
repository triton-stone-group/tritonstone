const fileName = 'Triton-HR-Executive-Vision-Demonstration.mp4';
const fileSize = 23296647;
const fileHash = 'ea439c3f843e44b8d2282621e0f57c14a9b835c2647e1608c777d1dee2e12e21';
const endpoint = 'https://graph.microsoft.com/v1.0/me/drive/root:/' +
  ['Triton Management Portal', fileName].map(encodeURIComponent).join('/');
const poster = new URL('./vision-cover.jpg', import.meta.url).href;
const styles = `
.hr-vision{position:relative;color:#f4f8ff;max-width:1220px;margin:18px auto 24px;min-width:0;border:1px solid #466589;border-radius:16px;background:linear-gradient(130deg,#132947,#1c365c);overflow:hidden;box-shadow:0 12px 30px #09192b30}
.hr-insights .ix-hero.ix-hero--vision{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(250px,1fr);align-items:center;gap:clamp(18px,3vw,50px);padding-block:18px!important}
.hr-vision-hero-copy{min-width:0;position:relative;z-index:1}
.hr-insights .ix-hero .hr-vision--overview{width:100%;margin:0;max-width:380px;justify-self:center;padding:0!important;border:0;border-radius:0;background:transparent;box-shadow:none;overflow:visible;z-index:1}
.hr-vision--overview .hr-vision-layout{display:block;padding:0}
.hr-vision--overview .hr-vision-media{box-shadow:0 9px 20px #07162c66;border-color:#76b5de}
.hr-vision--overview .hr-vision-copy{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:0!important;overflow:hidden!important;clip-path:inset(50%);white-space:nowrap}
.hr-vision--overview .hr-vision-meta{margin:0;font-size:.74rem;gap:4px 9px;justify-content:space-between}
.hr-vision--overview .hr-vision-status{margin:0!important;line-height:1.35!important;font-size:.73rem!important}
.hr-vision--overview .hr-vision-action{min-height:36px;padding:7px 11px;font-size:.76rem}
.hr-vision--overview.hr-vision--ready:not(.hr-vision--playing) .hr-vision-actions{display:none}
.hr-vision--overview.hr-vision--playing .hr-vision-layout{display:block}
.hr-vision--overview.hr-vision--ready:not(.hr-vision--playing) .hr-vision-status[data-quiet=true]{display:none}

.hr-vision--full{max-width:1080px;margin:18px auto 28px}
.hr-vision--full .hr-vision-layout{display:flex;flex-direction:column-reverse;padding:24px;gap:18px}
.hr-vision-media{width:100%;min-width:0;overflow:hidden;border-radius:11px;border:1px solid #466589;background:#08172a;position:relative;aspect-ratio:16/9}
.hr-vision-poster{display:block!important;position:relative;width:100%;height:100%;border:0!important;background:transparent!important;padding:0!important;cursor:pointer;overflow:hidden}
.hr-vision-poster img{display:block;width:100%;height:100%;object-fit:contain}
 .hr-vision-poster:not(:disabled):hover img{filter:brightness(1.1)}
.hr-vision-poster{isolation:isolate;background:radial-gradient(ellipse at 96% 10%,#237cbb45 0%,transparent 45%),linear-gradient(135deg,#102642,#0b203a 60%,#183c6b)!important}
.hr-vision-cover-art{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:clamp(16px,5%,28px);text-align:left;overflow:hidden;color:#fff}
.hr-vision-cover-art::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(130deg,transparent 0 34px,#65d9ff12 35px,transparent 36px 58px);mask-image:linear-gradient(90deg,transparent 0%,#000 50%);z-index:-1}
.hr-vision-cover-art::after{content:"";position:absolute;width:84%;aspect-ratio:1;right:-37%;top:-40%;border:1px solid #8ee1ff55;border-radius:50%;box-shadow:0 0 0 17px #5abfff16,0 0 0 43px #6acfff0c,0 0 70px #4d98d83d;z-index:-1}
.hr-vision-cover-text{position:relative;display:flex;flex-direction:column;align-items:flex-start;line-height:1.03;font-family:system-ui,sans-serif;font-weight:800;letter-spacing:-.045em;font-size:clamp(1.5rem,2.3vw,2.12rem);text-shadow:0 2px 12px #03132360}
.hr-vision-cover-text span:first-child{font-size:.86em;letter-spacing:.06em;font-weight:700;color:#f4f8ff}
.hr-vision-cover-text span:last-child{color:#80e3ff}
.hr-vision-cover-play{flex:none;display:grid;place-items:center;position:relative;width:clamp(46px,5vw,66px);aspect-ratio:1;background:linear-gradient(135deg,#81ddff,#439cdf);border-radius:50%;border:1px solid #b6eeff;color:#0a2947;box-shadow:0 0 0 6px #62d2ff27,0 8px 22px #05183180;transition:transform .18s ease,box-shadow .18s ease}
.hr-vision-cover-play::after{content:"";display:block;width:0;height:0;border-top:11px solid transparent;border-bottom:11px solid transparent;border-left:17px solid #103352;margin-left:4px}
.hr-vision-poster:not(:disabled):hover .hr-vision-cover-play,.hr-vision-poster:focus-visible .hr-vision-cover-play{transform:scale(1.08);box-shadow:0 0 0 8px #62d2ff35,0 8px 22px #05183180}
.hr-vision--overview .hr-vision-media{border:1px solid #80bdda;border-radius:14px}
.hr-vision--full .hr-vision-cover-text{font-size:clamp(2.2rem,6vw,5.25rem)}
.hr-vision--full .hr-vision-cover-art{padding:8%}
.hr-vision--full .hr-vision-cover-play{width:clamp(64px,10vw,112px)}
.hr-vision--full .hr-vision-cover-play::after{border-top-width:17px;border-bottom-width:17px;border-left-width:27px}
@media(prefers-reduced-motion:reduce){.hr-vision-cover-play{transition:none}}
.hr-vision-poster:focus-visible,.hr-vision-action:focus-visible{outline:3px solid #7edaff;outline-offset:3px}
.hr-vision video{display:block;width:100%;height:100%;aspect-ratio:16/9;object-fit:contain;background:#000}
.hr-vision [hidden]{display:none!important}
.hr-vision-copy{min-width:0}
.hr-vision-copy .hr-vision-kicker{margin:0 0 8px;color:#83d6ff;font-size:.75rem;font-weight:750;letter-spacing:.075em;text-transform:uppercase}
.hr-vision .hr-vision-heading{font-family:system-ui,sans-serif;font-size:clamp(1.25rem,2.2vw,1.9rem);line-height:1.22;margin:0 0 9px;color:#f4f8ff;letter-spacing:-.025em}
.hr-vision .hr-vision-copy p{color:#cae0f7;line-height:1.5;font-size:.91rem;margin:0 0 10px}
.hr-vision-meta{font-size:.78rem;color:#b8d4ed;display:flex;flex-wrap:wrap;gap:5px 13px;margin:10px 0 14px}
.hr-vision-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.hr-vision .hr-vision-action{font:inherit;font-weight:700;font-size:.86rem;min-height:44px;color:#fff;background:#2b5e9d;border:1px solid #77b9e8;border-radius:9px;padding:10px 15px;cursor:pointer}
.hr-vision .hr-vision-action:not(:disabled):hover{background:#3576bd}
.hr-vision .hr-vision-action:disabled{opacity:.65;cursor:wait}
.hr-vision .hr-vision-status{font-size:.78rem!important;color:#c4dcf1;margin-top:11px!important;overflow-wrap:anywhere}
.hr-vision--playing .hr-vision-layout{display:flex;flex-direction:column-reverse;align-items:stretch}
.hr-vision--full .hr-vision-copy{width:100%}
@media(max-width:1050px){.hr-insights .ix-hero.ix-hero--vision{grid-template-columns:minmax(0,1fr) minmax(230px,290px);gap:18px}}
@media(max-width:820px){.hr-insights .ix-hero.ix-hero--vision{grid-template-columns:minmax(0,1fr);gap:15px;padding:22px}.hr-vision--overview{max-width:500px;margin:0 auto}.hr-vision--full .hr-vision-layout{padding:14px}.hr-vision .hr-vision-heading{font-size:1.25rem}}
`;
const make = (tag, name='', text='') => {
  const element = document.createElement(tag);
  element.className = name;
  if(text) element.textContent = text;
  return element;
};
function sha256Hex(bytes) {
  return Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('');
}
export function mountHRVision(view, {signal, getToken, overview = false}) {
  if (signal.aborted) return;
  const panel = make('section', 'hr-vision ' + (overview?'hr-vision--overview':'hr-vision--full'));
  panel.setAttribute('aria-label','Triton HR executive vision demonstration');
  const style = make('style');style.textContent=styles;panel.append(style);
  const layout = make('div','hr-vision-layout');
  const media = make('div','hr-vision-media');
  const cover = make('button','hr-vision-poster');cover.type='button';cover.disabled=true;
  cover.setAttribute('aria-label','Play HR Possibilities — executive vision demonstration');
  const artwork=make('span','hr-vision-cover-art');artwork.setAttribute('aria-hidden','true');const title=make('span','hr-vision-cover-text');title.append(make('span','','HR'),make('span','','Possibilities'));artwork.append(title,make('span','hr-vision-cover-play'));cover.append(artwork);
  const video=make('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.poster=poster;video.hidden=true;
  video.setAttribute('aria-label','Triton HR executive vision demonstration narrated by Andrew');
  media.append(cover,video);
  const copy=make('div','hr-vision-copy');
  if(!overview) copy.append(make('h1','hr-vision-heading','HR Possibilities'),
    make('p','','Explore the HR portal, follow the simulated ADP Active Roster transfer, and see how equipment and employee transitions could work together.'));
  const meta=make('div','hr-vision-meta');
  meta.append(make('span','',overview?'Executive vision · 9:29':'9:29'),make('span','','1080p HD')); if(!overview)meta.append(make('span','','Proposed integration · Fictional data'));
  const actions=make('div','hr-vision-actions');
  const primary=make('button','hr-vision-action','Checking video…');primary.type='button';primary.disabled=true;
  const secondary=make('button','hr-vision-action','Full screen');secondary.type='button';secondary.hidden=true;
  const pick=make('input');pick.type='file';pick.accept='video/mp4,.mp4';pick.hidden=true;
  const status=make('p','hr-vision-status','Looking for the approved recording in your work OneDrive.');status.setAttribute('role','status');
  actions.append(primary,secondary,pick);
  copy.append(meta,actions,status);
  layout.append(media,copy);panel.append(layout);
  const hero=overview?view.querySelector('.ix-hero'):null;
  if(hero){const intro=make('div','hr-vision-hero-copy');intro.append(...hero.childNodes);hero.classList.add('ix-hero--vision');hero.append(intro,panel);}else view.append(panel);
  let objectUrl=null, ready=false;
  function showPoster(){
    video.pause();video.hidden=true;cover.hidden=false;panel.classList.remove('hr-vision--playing');secondary.hidden=true;
  }
  function play(){
    if(!ready||signal.aborted){pick.click();return;}
    cover.hidden=true;video.hidden=false;panel.classList.add('hr-vision--playing');secondary.hidden=false;
    primary.textContent='Back to cover';primary.onclick=showPosterAndReset;
    if(overview){if(video.requestFullscreen)video.requestFullscreen().catch(()=>{});else if(video.webkitEnterFullscreen)try{video.webkitEnterFullscreen()}catch{}}
    video.play().catch(()=>{if(!video.error) status.textContent='Press Play in the video controls to begin.';});
  }
  function showPosterAndReset(){showPoster();primary.textContent='Watch demonstration';primary.onclick=play;}
  function setReady(src,message){
    if(signal.aborted)return;
    ready=true;cover.title='Play HR Possibilities';panel.classList.add('hr-vision--ready');video.src=src;cover.disabled=false;cover.onclick=play;primary.disabled=false;primary.textContent='Watch demonstration';primary.onclick=play;status.textContent=message;status.dataset.quiet=message.startsWith('Ready to watch ·')?'true':'false';
  }
  function missing(message){
    if(signal.aborted)return;
    ready=false;cover.title='Choose the approved 9:29 MP4 once to enable playback';panel.classList.remove('hr-vision--ready');showPoster();cover.disabled=false;cover.onclick=()=>pick.click();primary.disabled=false;primary.textContent='Choose review video';primary.onclick=()=>pick.click();status.textContent=message;
  }
  secondary.onclick=()=>{
    if(video.requestFullscreen)video.requestFullscreen().catch(()=>{});
    else if(video.webkitEnterFullscreen)try{video.webkitEnterFullscreen();}catch{}
  };
  video.addEventListener('ended',()=>{if(document.fullscreenElement===video)document.exitFullscreen().catch(()=>{});video.currentTime=0;showPosterAndReset();cover.focus({preventScroll:true});});
  video.addEventListener('error',()=>{if(ready&&!signal.aborted)missing('Playback unavailable. Choose the approved Andrew MP4 again, or return to this page to retry OneDrive.');});
  signal.addEventListener('abort',()=>{
    video.pause();video.removeAttribute('src');video.load();if(objectUrl)URL.revokeObjectURL(objectUrl);
  },{once:true});
  pick.addEventListener('change',async()=>{
    const file=pick.files?.[0];pick.value='';if(!file||signal.aborted)return;
    primary.disabled=true;cover.disabled=true;status.textContent='Verifying the Andrew review video…';
    try{
      if(file.size!==fileSize||sha256Hex(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))!==fileHash){
        missing('Select the final Andrew-narrated Triton-HR-Executive-Vision-Demonstration.mp4 (9:29).');if(overview)window.alert('Select the final Andrew-narrated Triton-HR-Executive-Vision-Demonstration.mp4 (9:29).');return;
      }
    }catch{missing('Unable to verify that file. Choose the approved video again.');return;}
    if(signal.aborted)return;
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=URL.createObjectURL(file);setReady(objectUrl,'Ready to watch. Saving a private copy in your work OneDrive…');
    try{
      const token=await getToken(true);
      if(signal.aborted)return;
      const res=await fetch(endpoint+':/content?@microsoft.graph.conflictBehavior=fail',{method:'PUT',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'video/mp4','If-None-Match':'*'},body:file});
      if(!res.ok)throw Error('Private save was not accepted');
      if(!signal.aborted)status.textContent='Saved in your private work OneDrive. Available when you return to this page.';
    }catch{if(!signal.aborted)status.textContent='Ready for this session. Your private OneDrive copy could not be saved; select the approved file again when needed.';}
  });
  void (async()=>{
    try{
      const token=await getToken(false,false);
      if(signal.aborted)return;
      const response=await fetch(endpoint,{signal,cache:'no-store',headers:{Authorization:'Bearer '+token}});
      if(response.status===404){missing(overview?'Choose the final 9:29 MP4 once to save it privately in your work OneDrive.':'Choose the approved Andrew video once. It will be saved in your private work OneDrive, not in the public website.');return;}
      if(!response.ok)throw Error();
      const item=await response.json();const url=item['@microsoft.graph.downloadUrl'];
      if(item.size!==fileSize||!url||new URL(url).protocol!=='https:')throw Error();
      setReady(url,'Ready to watch · Private work OneDrive.');
    }catch{missing('OneDrive is unavailable or does not have the approved video. Choose the final Andrew MP4 to play it in the portal.');}
  })();
  return panel;
}
