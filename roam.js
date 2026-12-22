import { bounds, clamp, district, journey, land, move, tourDuration, tourPose, views } from './navigation.js';
import { atlasPanel } from './atlas-panel.js';
import { makeAtlas, targetPose } from './atlas.js';

const $ = selector => document.querySelector(selector);
const shell = $('.stage3d-shell');
const canvas = $('#scene3d-canvas');
const status = $('#stage3d-status');
const help = $('#flight-help');
const chart = $('#world-map');
const map = $('#world-map canvas');
const pad = $('.joystick');
const keys = new Set();
const heldButtons = new Map();
const destinations = [...document.querySelectorAll('[data-view]')];
let pose = [...views.aerial[1]], focus = 'aerial', walking = false, zoom = 1;
let camera, walls=[], active=false, drag, stick=[0,0], motion, tour, hideAt=0, stamp=0;
let moved = true, changedMode = true;
let atlas;

export function setupAtlas(T,cam,buildings,people) {
  atlas=atlasPanel(T,makeAtlas(buildings,people),cam,visit,release);
}
export function updateAtlas(now) { atlas?.update(now); }
function visit(entry,walk) {
  if(!active||!entry) return;
  release();
  tour=focus=null;
  zoom=!walk && entry.id==='B031' ? 1.28 : 1;
  walking=walk;
  motion=journey(pose.slice(),targetPose(entry,walk,walls));
  chart.hidden=help.hidden=true;
  $('#world-map-toggle').setAttribute('aria-expanded',false);
  sync();
  canvas.focus({preventScroll:true});
  announce(entry.id+' · '+entry.name+(walk?' · 就近落脚':''));
}
function toggleAtlas() {
  if(!atlas || !active) return;
  if(!atlas.open) {
    if(tour) interrupt();
    chart.hidden=help.hidden=true;
    $('#world-map-toggle').setAttribute('aria-expanded',false);
  }
  atlas.toggle();
}
$('#atlas-toggle').onclick=toggleAtlas;

function announce(text) {
  status.style.opacity=1;
  status.textContent=text;
  hideAt=performance.now()+3800;
}

function sync() {
  moved=true;
  const touring=!!tour;
  $('#tour').setAttribute('aria-pressed',touring);
  $('#tour span').textContent=touring ? '停止飞览' : '飞览全卷';
  $('#tour-progress').hidden=!touring;
  $('#fly').setAttribute('aria-pressed',!walking);
  $('#walk').setAttribute('aria-pressed',walking);
  for (const button of destinations) button.setAttribute('aria-pressed',button.dataset.view===focus);
  if (focus) {
    const button=destinations.find(b=>b.dataset.view===focus);
    if (button) button.scrollIntoView({block:'nearest',inline:'nearest'});
  }
}

function interrupt() {
  if (!motion && !tour && !focus) return;
  // Taking control mid-descent must not leave a walking camera in the air.
  if(motion && walking) pose=land(pose,walls);
  focus=null;
  motion=tour=null;
  status.style.opacity=0;
  sync();
}

export function gotoView(key, immediate=false) {
  const target=views[key] || views.aerial;
  tour=null;
  walking=false;
  zoom=1;
  focus=key;
  if(immediate || !camera) {
    motion=null;
    pose=[...target[1]];
  } else motion=journey(pose.slice(),target[1]);
  chart.hidden=help.hidden=true;
  $('#world-map-toggle').setAttribute('aria-expanded',false);
  sync();
  announce(target[2]);
}

function setWalking(enable) {
  interrupt();
  if(enable) pose=land(pose,walls);
  walking=enable;
  zoom=1;
  changedMode=true;
  sync();
  announce(enable ? '沿街行走 · 靠近桥头可随桥面登高' : '自由飞行 · E 上升，Q 下降');
}

function toggleTour() {
  atlas?.toggle(false);
  if(tour) { interrupt(); return; }
  walking=false;
  zoom=1;
  focus=null;
  chart.hidden=help.hidden=true;
  $('#world-map-toggle').setAttribute('aria-expanded',false);
  tour={time:0,paused:false};
  motion=journey(pose.slice(),tourPose(0),2.3);
  setTourTime(0);
  pauseTour(false);
  sync();
  announce('从郊野到城中 · 移动或拖动即可接管镜头');
}

function pauseTour(paused) {
  tour.paused=paused;
  $('#tour-pause').textContent=paused ? '继续' : '暂停';
  $('#tour-pause').setAttribute('aria-label',paused ? '继续飞览' : '暂停飞览');
}
function setTourTime(t) {
  tour.time=clamp(t,0,tourDuration);
  $('#tour-time').value=tour.time;
  $('#tour-progress output').textContent=Math.floor(tour.time)+' / '+tourDuration+' s';
}
$('#tour-time').max=tourDuration;
$('#tour-pause').onclick=()=>{
  if (!tour) return;
  if (motion) { motion=null; pose=tourPose(0); moved=true; }
  pauseTour(!tour.paused);
};
$('#tour-time').oninput=event=>{
  if (!tour) return;
  motion=null;
  setTourTime(Number(event.target.value));
  pose=tourPose(tour.time);
  moved=true;
};

function toggleMap() {
  chart.hidden=!chart.hidden;
  $('#world-map-toggle').setAttribute('aria-expanded',!chart.hidden);
  help.hidden=true;
  if (!chart.hidden) drawMap();
}

function drawMap() {
  const ctx=map.getContext('2d');
  ctx.setTransform(2,0,0,2,0,0);
  const x=v=>(v-bounds.left)*1.25;
  const y=v=>(v-bounds.top)*1.25;
  ctx.fillStyle='#c5b693';
  ctx.fillRect(0,0,280,201);
  ctx.fillStyle='#a0a06b';
  ctx.fillRect(0,0,98,112);
  ctx.fillStyle='#577d7a';
  ctx.fillRect(0,y(-15),280,16.25);
  ctx.fillStyle='#675443';
  for(const [l,r,t,b] of walls) ctx.fillRect(x(l),y(t),Math.max(1,(r-l)*1.25),Math.max(1,(b-t)*1.25));
  ctx.fillStyle='#f9d591';
  ctx.fillRect(x(3.9),y(-18.4),5,25);
  ctx.lineWidth=1.2;
  ctx.strokeStyle='#e7d5a9';
  ctx.beginPath();
  ctx.moveTo(x(-107),y(5));ctx.lineTo(x(4),y(5));ctx.lineTo(x(4),y(97));
  ctx.moveTo(x(-84),y(67));ctx.lineTo(x(96),y(67));ctx.stroke();
  ctx.font='bold 12px serif';
  ctx.lineWidth=2.5;
  ctx.strokeStyle='#f0dfb2';ctx.fillStyle='#392c1b';
  for (const [name,u,v] of [['郊野',-79,18],['虹桥',12,-6],['东角子门',9,39],['市肆',7,65],['汴河',-65,-8]]) {
    ctx.strokeText(name,x(u),y(v));ctx.fillText(name,x(u),y(v));
  }
  const target=atlas?.selected;
  if(target) {
    ctx.strokeStyle='#942f18';ctx.lineWidth=2;
    if(target.path) {
      ctx.beginPath();
      for(const [u,v] of target.path) ctx.lineTo(x(u),y(v));
      ctx.stroke();
    }
    const [u,,v]=target.world;
    ctx.beginPath();ctx.arc(x(u),y(v),5,0,Math.PI*2);ctx.stroke();
  }
  ctx.translate(x(pose[0]),y(pose[2]));ctx.rotate(pose[3]);
  ctx.fillStyle='#a32e14';ctx.strokeStyle='#fff0cc';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();
  ctx.fill();ctx.stroke();
}
map.onclick=event=>{
  const box=map.getBoundingClientRect();
  const x=bounds.left+(event.clientX-box.left)/box.width*(bounds.right-bounds.left);
  const z=bounds.top+(event.clientY-box.top)/box.height*(bounds.bottom-bounds.top);
  interrupt();
  walking=false;
  zoom=1;
  motion=journey(pose.slice(),[x,18,z,pose[3],-1.12]);
  sync();
  toggleMap();
  announce('飞往'+district(x,z)+' · 按 F 可落到附近街面');
};

function toggleHud() {
  $('#show-hud').hidden=!shell.classList.toggle('clean');
}
function release() {
  keys.clear();heldButtons.clear();drag=null;stick=[0,0];
  pad.firstElementChild.style.transform='';
}
function toggleHelp() {
  release();
  help.hidden=!help.hidden;
  if (!help.hidden) {
    chart.hidden=true;
    $('#world-map-toggle').setAttribute('aria-expanded',false);
  }
}

$('#world-help').onclick=$('#dismiss-flight-help').onclick=toggleHelp;
$('#world-map-toggle').onclick=toggleMap;
$('#tour').onclick=toggleTour;
$('#fly').onclick=()=>setWalking(false);
$('#walk').onclick=()=>setWalking(true);
$('#show-hud').onclick=toggleHud;
for (const button of destinations) button.onclick=()=>gotoView(button.dataset.view);
for (const button of document.querySelectorAll('[data-motion]')) {
  button.onpointerdown=event=>{
    if(walking) setWalking(false);
    button.setPointerCapture(event.pointerId);
    heldButtons.set(event.pointerId,button.dataset.motion);
  };
  button.onlostpointercapture=event=>heldButtons.delete(event.pointerId);
}
function movePad(event) {
  const rect=pad.getBoundingClientRect();
  const x=(event.clientX-rect.left-rect.width/2)/31;
  const y=(event.clientY-rect.top-rect.height/2)/31;
  const len=Math.max(1,Math.hypot(x,y));
  stick=[x/len,-y/len];
  pad.firstElementChild.style.transform='translate('+stick[0]*30+'px,'+(-stick[1]*30)+'px)';
}
pad.onpointerdown=event=>{pad.setPointerCapture(event.pointerId);movePad(event);};
pad.onpointermove=event=>{if(pad.hasPointerCapture(event.pointerId)) movePad(event);};
pad.onlostpointercapture=()=>{stick=[0,0];pad.firstElementChild.style.transform='';};
canvas.onpointerdown=event=>{
  canvas.focus({preventScroll:true});
  canvas.setPointerCapture(event.pointerId);
  drag=[event.clientX,event.clientY,pose[3],pose[4],event.pointerId];
};
canvas.onlostpointercapture=()=>{drag=null;};
canvas.onpointermove=event=>{
  if (!drag || drag[4]!==event.pointerId) return;
  const [x,y,h,p]=drag;
  interrupt();
  pose[3]=h+(event.clientX-x)*.004;
  pose[4]=clamp(p+(y-event.clientY)*.004,-1.566,1.52);
  moved=true;
};
canvas.onwheel=event=>{
  event.preventDefault();
  zoom=clamp(zoom*Math.exp(event.deltaY*.001),.44,1.6);
  moved=true;
};
canvas.ondblclick=()=>gotoView(focus||'aerial');
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',release);
const movement=['w','a','s','d','q','e','arrowup','arrowdown','arrowleft','arrowright','shift',' ','control'];
window.addEventListener('keydown',event=>{
  if (!active || event.altKey || event.metaKey) return;
  const key=event.key.toLowerCase();
  if(key!=='escape' && event.target.closest?.('#scroll-atlas') &&
      (event.target.matches('input,select')||key===' '||key==='enter')) return;
  if (key==='escape') {
    if (!help.hidden) toggleHelp();
    else if (!chart.hidden) toggleMap();
    else if (shell.classList.contains('clean')) toggleHud();
    else if(atlas?.open) toggleAtlas();
    else if(tour) interrupt();
    else return;
  } else if (key==='?') toggleHelp();
  else if (event.target.id==='tour-time' && key.startsWith('arrow')) return;
  else if (!help.hidden || event.ctrlKey && key!=='control') return;
  else if (movement.includes(key)) {
    if (key===' ' && event.target.tagName==='BUTTON') return;
    keys.add(key);
  } else if (!event.repeat) {
    if(key==='h') toggleHud();
    else if(key==='r') gotoView('aerial');
    else if(key==='m') toggleMap();
    else if(key==='g') toggleAtlas();
    else if(key==='f') setWalking(!walking);
    else if(key==='t') toggleTour();
    else return;
  } else return;
  event.preventDefault();
});
window.addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));

function steer(dt) {
  const down=key=>Number(keys.has(key)||[...heldButtons.values()].includes(key));
  const forward=down('w')-down('s')+stick[1];
  const side=down('d')-down('a')+stick[0];
  const lift=Math.max(down('e'),down(' '))-Math.max(down('q'),down('control'));
  const turn=down('arrowright')-down('arrowleft'), tilt=down('arrowup')-down('arrowdown');
  if(!(forward||side||lift||turn||tilt)) return;
  if (lift>0 && walking) setWalking(false);
  interrupt();
  pose[3]+=turn*dt*1.6;
  pose[4]=clamp(pose[4]+tilt*dt*1.25,-1.566,1.52);
  const distance=dt*(walking ? (down('shift')?6:2.6) : (down('shift')?29:7)+pose[1]*.18);
  const step=distance/Math.max(1,Math.hypot(side,forward));
  move(pose,forward*step,side*step,lift*distance,walking,walls);
  moved=true;
}

export function begin(cam,obstacles,key) {
  camera=cam;walls=obstacles;active=true;
  release();
  gotoView(key,true);
  canvas.focus({preventScroll:true});
}
export function end() {
  atlas?.toggle(false);
  release(); active=false;
  shell.classList.remove('clean');
  $('#show-hud').hidden=true;
}
export function updateCamera(dt,now,force=false) {
  if (help.hidden) {
    steer(dt);
    if (motion) {
      motion.time=Math.min(motion.time+dt,motion.duration);
      pose=motion.sample(motion.time/motion.duration);
      if (motion.time>=motion.duration) motion=null;
      moved=true;
    } else if (tour && !tour.paused) {
      setTourTime(tour.time+dt);
      pose=tourPose(tour.time);
      if (tour.time>=tourDuration) gotoView('panorama',true);
      moved=true;
    }
  }
  if (now>hideAt) status.style.opacity=0;
  if (now-stamp>100 || force || (moved && !motion)) {
    stamp=now;
    $('#world-position').textContent=(focus && !motion ? views[focus][0] : district(pose[0],pose[2]))+' · 北宋汴京';
    $('#altitude').textContent=pose[1].toFixed(1)+' m';
    if(!chart.hidden) drawMap();
  }
  if (!(force||moved||changedMode)) return false;
  moved=changedMode=false;
  camera.position.set(...pose.slice(0,3));
  camera.rotation.set(pose[4],-pose[3],0,'YXZ');
  const portrait=camera.aspect<1;
  const close=['vendor','boatman','porter'].includes(focus);
  // The entire 224 m x 161 m navigable area must fit between the HUD bars.
  // Apply this framing by altitude, including when leaving the panorama.
  const overview=clamp((pose[1]-60)/80,0,1);
  const wide=1+overview*(Math.max(1.52,1.73/camera.aspect)-1);
  camera.fov=close ? 42 : walking ? 66 : 53;
  camera.zoom=1/(zoom*wide*(portrait ? 1+(close ? .25 : .32)*(1-overview) : 1));
  camera.updateProjectionMatrix();
  return true;
}
export function position() {
  return {pose:pose.slice(),view:focus,walking,touring:!!tour,transition:!!motion};
}
