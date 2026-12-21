const sceneCanvas = document.querySelector('#scene');
const gpuCanvas = document.querySelector('#gpu-layer');
const ctx = sceneCanvas.getContext('2d', { alpha: true, desynchronized: true });
const detailCanvas = document.querySelector('#detail-canvas');
const detailCtx = detailCanvas.getContext('2d', { alpha: false });
const renderStatus = document.querySelector('#render-status');
const dpr = Math.min(window.devicePixelRatio || 1, 2);

const locations = {
  field: { title:'郊野初春', copy:'茅檐下，摊主斟出一碗新酒。驼铃渐近，土路尽头是汴京。', position:'第一景', time:'城郊 · 巳时', x:160, center:.31, actor:'vendor' },
  bridge: { title:'汴河虹桥', copy:'巨木凌空，桥下不见一根桥柱。漕船已放倒桅杆，桥上的人还在探身张望。', position:'第二景', time:'汴河 · 午前', x:640, center:.35, actor:'boatman' },
  city: { title:'城门市肆', copy:'穿过东角子门，绢帛车挤进了街市。酒楼门前，竹木扎成的欢门高过行人。', position:'第三景', time:'城内 · 午时', x:1015, center:.4, actor:'porter' }
};
const state = {
  width: 0, height: 0, time: 0, location: 'field', worldX: 160, worldY: 0, look: 0, jump: 0, jumpVelocity: 0,
  keys: new Set(), lastFrame: performance.now(), toastTimer: 0, selectedActor: null, focusActor: null, interactionActor: null, interactionBehavior: null, photo: true, dirty: true, gpu: false,
  atmosphere: true, zoom: 1
};

const actors = [
  { id: 'vendor', type: 'vendor', name: '青帘小贩', line: '“新沽的米酒，暖胃又解乏——”', icon: '贩', x: 155, y: 0, radius: 95, bob: 0.3, palette: ['#b64e38', '#d8b27e'], detail: { subtitle: '郊野初春 · 人物观察', clothing: '交领短褐 · 绑腿', prop: '青帘 · 陶壶 · 瓷碗', action: '持壶递碗 · 抬臂招呼', era: '北宋城市平民', copy: '一手握壶，一手把酒碗递向路人。袖口翻到肘下，斟酒时就不容易沾湿。' } },
  { id: 'camel', type: 'camel', name: '驮队客商', line: '驼铃从薄雾里来，货袋压出深深的褶。', icon: '驼', x: 330, y: 0, radius: 115, bob: 1.7, palette: ['#9a704f', '#c8a574'], detail: { subtitle: '郊野初春 · 驮队观察', clothing: '窄袖袍 · 软巾 · 皮靴', prop: '峰驼 · 货囊 · 驼铃', action: '牵缰缓行 · 货袋随步晃动', era: '北宋往来商旅', copy: '驮队沿土路向城门去，货囊的结法和骆驼的步态共同提示着长途运输。' } },
  { id: 'boatman', type: 'boatman', name: '船头老艄公', line: '“收篙！收篙！桥洞只容一线——”', icon: '舟', x: 638, y: 0, radius: 110, bob: 2.2, palette: ['#3e5550', '#ba7854'], detail: { subtitle: '汴河虹桥 · 船工观察', clothing: '短褐 · 竹笠 · 赤脚', prop: '长篙 · 木船 · 桥拱', action: '收篙侧身 · 回头看桅杆', era: '北宋汴河船工', copy: '漕船放倒桅杆，才能从木拱下穿过去。船工侧身扶篙，朝桥上的人喊话。' } },
  { id: 'porter', type: 'porter', name: '推车货郎', line: '“新到的绢帛，让一让——”', icon: '货', x: 1015, y: 0, radius: 90, bob: 0.9, palette: ['#485e54', '#b65e45'], detail: { subtitle: '城门市肆 · 货郎观察', clothing: '交领长衫 · 布带', prop: '独轮车 · 绢帛包 · 木轮', action: '压肩推车 · 侧身避让行人', era: '北宋市井商贩', copy: '车轮顺着旧车辙向城里滚去，货郎压住车把，在嘈杂街口给自己让出一线。' } },
  { id: 'guard', type: 'guard', name: '城门巡卒', line: '他抬手示意车队缓行，眼神却落在桥那头。', icon: '卒', x: 1170, y: 0, radius: 90, bob: 3.1, palette: ['#5b5544', '#b99564'], detail: { subtitle: '城门市肆 · 巡卒观察', clothing: '皂色公服 · 软帽 · 靴', prop: '木牌 · 短杖 · 城门', action: '抬手示意 · 视线扫过车队', era: '北宋城市秩序', copy: '巡卒站在城门近旁，以手势让车队缓行。服色和站位共同构成城市秩序的可见边界。' } }
];

function fitCanvas() {
  state.width = window.innerWidth; state.height = window.innerHeight;
  for (const canvas of [sceneCanvas, gpuCanvas]) { canvas.width = Math.floor(state.width * dpr); canvas.height = Math.floor(state.height * dpr); canvas.style.width = `${state.width}px`; canvas.style.height = `${state.height}px`; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function fitDetailCanvas() {
  const rect = detailCanvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  detailCanvas.width = Math.floor(rect.width * dpr); detailCanvas.height = Math.floor(rect.height * dpr);
  detailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();

async function setupWebGPU() {
  if (!('gpu' in navigator)) { setRenderStatus('Canvas 2D 兼容模式', false); return; }
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('adapter unavailable');
    const device = await adapter.requestDevice();
    const gpu = gpuCanvas.getContext('webgpu');
    const format = navigator.gpu.getPreferredCanvasFormat();
    gpu.configure({ device, format, alphaMode: 'opaque' });
    const module = device.createShaderModule({ code: `
      struct Out { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
      @vertex fn vs(@builtin(vertex_index) i: u32) -> Out { var p = array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3)); var o:Out; o.pos=vec4f(p[i],0,1); o.uv=o.pos.xy*.5+.5; o.uv.y=1.-o.uv.y; return o; }
      @fragment fn fs(in:Out) -> @location(0) vec4f { let top=vec3f(.12,.20,.19); let low=vec3f(.44,.49,.39); let haze=smoothstep(.0,1.0,in.uv.y); return vec4f(mix(top,low,haze),1.0); }
    ` });
    const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
    const frame = () => { const encoder = device.createCommandEncoder(); const pass = encoder.beginRenderPass({ colorAttachments: [{ view: gpu.getCurrentTexture().createView(), clearValue: { r: .12, g: .2, b: .19, a: 1 }, loadOp: 'clear', storeOp: 'store' }] }); pass.setPipeline(pipeline); pass.draw(3); pass.end(); device.queue.submit([encoder.finish()]);  };
    state.gpu = true; setRenderStatus('WebGPU 加速已就绪', true); frame();
  } catch (error) { console.info('WebGPU fallback', error); setRenderStatus('Canvas 2D 兼容模式', false); }
}

function setRenderStatus(text, ready) { renderStatus.innerHTML = `<span class="status-dot ${ready ? 'ready' : ''}"></span>${text}`; }

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function worldToScreen(x, y, cameraX, cameraY, scale = 1) { return [(x - cameraX) * scale + state.width * .5 + state.look * 16, (y - cameraY) * scale + state.height * .5]; }
function roundedRect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function fillPath(c, fill, fn) { c.beginPath(); fn(); c.fillStyle = fill; c.fill(); }

function drawSky(c) {
  const gradient = c.createLinearGradient(0, 0, 0, state.height);
  gradient.addColorStop(0, '#536b68'); gradient.addColorStop(.43, '#87968a'); gradient.addColorStop(.69, '#c1b28d'); gradient.addColorStop(1, '#3a5149');
  c.fillStyle = gradient; c.fillRect(0, 0, state.width, state.height);
  const glow = c.createRadialGradient(state.width * .69, state.height * .25, 0, state.width * .69, state.height * .25, state.width * .26);
  glow.addColorStop(0, 'rgba(249,207,141,.72)'); glow.addColorStop(1, 'rgba(249,207,141,0)'); c.fillStyle = glow; c.fillRect(0, 0, state.width, state.height);
  c.fillStyle = 'rgba(231,221,193,.24)'; c.beginPath(); c.ellipse(state.width * .72, state.height * .22, 47, 34, -.2, 0, Math.PI * 2); c.fill();
  const haze = c.createLinearGradient(0, state.height * .23, 0, state.height * .68); haze.addColorStop(0, 'rgba(232,224,201,0)'); haze.addColorStop(1, 'rgba(226,211,177,.35)'); c.fillStyle = haze; c.fillRect(0, 0, state.width, state.height);
}

function drawHills(c, cameraX) {
  c.save(); c.translate(-cameraX * .06 + state.width * .3, 0);
  fillPath(c, 'rgba(76,103,87,.72)', () => { c.moveTo(-400, state.height * .59); c.quadraticCurveTo(-200, state.height * .36, 60, state.height * .56); c.quadraticCurveTo(320, state.height * .27, 660, state.height * .55); c.quadraticCurveTo(950, state.height * .35, 1400, state.height * .57); c.lineTo(1400, state.height); c.lineTo(-400, state.height); });
  c.globalAlpha = .35; fillPath(c, '#ccd0af', () => { c.moveTo(-400, state.height * .60); c.quadraticCurveTo(-150, state.height * .45, 140, state.height * .6); c.quadraticCurveTo(430, state.height * .46, 740, state.height * .58); c.quadraticCurveTo(980, state.height * .47, 1400, state.height * .61); c.lineTo(1400, state.height); c.lineTo(-400, state.height); }); c.restore();
}

function drawRiver(c, cameraX) {
  const y = state.height * .63;
  c.save(); c.translate(-cameraX * .12 + state.width * .18, 0);
  fillPath(c, '#476d6a', () => { c.moveTo(-300, y + 40); c.quadraticCurveTo(180, y - 96, 560, y + 16); c.quadraticCurveTo(950, y + 122, 1450, y - 10); c.lineTo(1450, state.height + 40); c.lineTo(-300, state.height + 40); });
  c.globalAlpha = .38; c.strokeStyle = '#bad0b4'; c.lineWidth = 1.3;
  for (let i=0;i<13;i++) { const yy = y + 33 + i * 17; c.beginPath(); c.moveTo(-200 + i * 21, yy); c.quadraticCurveTo(180, yy - 18, 620, yy + 4); c.quadraticCurveTo(1080, yy + 27, 1480, yy - 11); c.stroke(); }
  c.restore();
}

function drawRoad(c, cameraX) {
  const y = state.height * .76;
  c.save(); c.translate(-cameraX * .74 + state.width * .5, 0);
  fillPath(c, '#a18464', () => { c.moveTo(-500, y - 12); c.quadraticCurveTo(180, y - 83, 700, y - 23); c.quadraticCurveTo(1240, y + 28, 1800, y - 66); c.lineTo(1800, state.height + 40); c.lineTo(-500, state.height + 40); });
  c.globalAlpha = .25; c.strokeStyle = '#e0c99e'; c.lineWidth = 2;
  for (let i=0;i<6;i++) { c.beginPath(); c.moveTo(-300, y + i * 19); c.quadraticCurveTo(650, y - 35 + i * 20, 1650, y - 5 + i * 13); c.stroke(); }
  c.restore();
}

function drawWillow(c, x, y, scale, sway = 0) {
  c.save(); c.translate(x, y); c.scale(scale, scale); c.strokeStyle = 'rgba(55,76,53,.92)'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, 18); c.quadraticCurveTo(4, -55, -14, -120); c.moveTo(2, 5); c.quadraticCurveTo(28, -58, 50, -92); c.moveTo(-2, -6); c.quadraticCurveTo(-38, -63, -48, -98); c.stroke();
  c.strokeStyle = 'rgba(117,139,85,.8)'; c.lineWidth = 2;
  for (let i=0;i<11;i++) { const xx = (i%2 ? 1 : -1) * (20 + (i*11)%35); const top = -36 - (i%4)*19; c.beginPath(); c.moveTo(xx*.3, top); c.quadraticCurveTo(xx + sway * 3, top + 37, xx + sway * 8, top + 72); c.stroke(); }
  c.restore();
}

function drawBuilding(c, x, y, w, h, roof = '#463c34', wall = '#9e7959') {
  c.save(); c.translate(x, y); c.fillStyle = 'rgba(34,42,37,.3)'; c.fillRect(-w*.52, -4, w*1.05, 8);
  c.fillStyle = wall; c.fillRect(-w/2, -h, w, h); c.fillStyle = roof; c.beginPath(); c.moveTo(-w*.58,-h); c.lineTo(0,-h-36); c.lineTo(w*.58,-h); c.closePath(); c.fill();
  c.fillStyle = 'rgba(29,37,34,.8)'; for (let i=0;i<3;i++) { c.fillRect(-w*.34 + i*w*.32, -h*.58, 14, 28); c.fillStyle = 'rgba(211,173,120,.45)'; c.fillRect(-w*.34 + i*w*.32+3, -h*.58+3, 8, 19); c.fillStyle = 'rgba(29,37,34,.8)'; }
  c.fillStyle = 'rgba(244,217,166,.75)'; c.fillRect(-w*.23, -h-10, w*.46, 13); c.fillStyle = 'rgba(102,48,32,.92)'; c.font = '10px Noto Serif SC, serif'; c.textAlign = 'center'; c.fillText(w > 100 ? '孙羊正店' : '茶坊', 0, -h+1); c.restore();
}

function drawBridge(c, cameraX) {
  const x = 640 - cameraX + state.width*.5, base = state.height*.62;
  c.save(); c.translate(x, base);
  c.fillStyle = 'rgba(50,63,56,.9)'; c.beginPath(); c.moveTo(-170, 8); c.quadraticCurveTo(-30, -180, 156, 6); c.lineTo(156, 31); c.quadraticCurveTo(-18,-123,-170,31); c.closePath(); c.fill();
  c.fillStyle = '#b5855e'; c.beginPath(); c.moveTo(-186, 15); c.quadraticCurveTo(-23,-133, 166, 15); c.lineTo(165, 32); c.quadraticCurveTo(-22,-103,-185,32); c.closePath(); c.fill();
  c.strokeStyle = '#e5c493'; c.lineWidth = 2; c.beginPath(); c.moveTo(-178, 13); c.quadraticCurveTo(-18,-115, 158, 13); c.stroke();
  for (let i=-5;i<6;i++) { c.fillStyle = i%2 ? '#43554b' : '#79573f'; c.save(); c.translate(i*28, -28-Math.abs(i)*7); c.rotate(i*.02); c.fillRect(-10,-22,20,24); c.fillStyle = '#cbb080'; c.fillRect(-11,-31,22,8); c.restore(); }
  c.restore();
}

function drawBoat(c, x, y, scale, phase = 0) {
  c.save(); c.translate(x, y + Math.sin(state.time*1.4 + phase)*2); c.scale(scale, scale); c.fillStyle = '#47362e'; c.beginPath(); c.moveTo(-75,0); c.quadraticCurveTo(0,26,77,0); c.lineTo(54,22); c.quadraticCurveTo(0,37,-55,22); c.closePath(); c.fill(); c.fillStyle = '#ba7650'; c.fillRect(-4,-65, 3, 66); c.fillStyle = 'rgba(212,182,134,.78)'; c.beginPath(); c.moveTo(0,-61); c.lineTo(47,-43); c.lineTo(46,-9); c.lineTo(2,-21); c.closePath(); c.fill(); c.fillStyle = '#d4b277'; c.fillRect(-58, 4, 112, 4); c.restore();
}

function drawPerson(c, x, y, scale, palette, pose = 'idle', phase = 0, selected = false) {
  c.save(); c.translate(x, y); c.scale(scale, scale); const walk = Math.sin(state.time*4 + phase) * (pose === 'walk' ? 4 : 1); const talk = Math.sin(state.time*5 + phase) * (pose === 'talk' ? 9 : 2);
  c.lineCap = 'round'; c.strokeStyle = '#2a332e'; c.lineWidth = 3.1; c.fillStyle = palette[0]; c.beginPath(); c.moveTo(-12, -44); c.quadraticCurveTo(0,-54,12,-44); c.lineTo(16,4); c.quadraticCurveTo(0,13,-17,4); c.closePath(); c.fill();
  c.strokeStyle = palette[0]; c.beginPath(); c.moveTo(-9,3); c.lineTo(-12+walk,33); c.moveTo(9,3); c.lineTo(12-walk,33); c.stroke();
  c.strokeStyle = palette[1]; c.beginPath(); c.moveTo(-11,-30); c.lineTo(-22-talk,-7); c.moveTo(11,-30); c.lineTo(22+talk,-12); c.stroke();
  c.fillStyle = '#c58f6c'; c.beginPath(); c.arc(0,-58,10,0,Math.PI*2); c.fill(); c.fillStyle = '#323b35'; c.beginPath(); c.ellipse(0,-66,13,6,0,0,Math.PI*2); c.fill(); c.fillRect(-10,-65,20,6);
  const eyeShift = (selected ? Math.sin(state.time * 2.2 + phase) * 1.25 : Math.sin(state.time * .9 + phase) * .55);
  c.fillStyle = '#1c2420'; c.beginPath(); c.arc(3 + eyeShift,-58,1.6,0,Math.PI*2); c.fill();
  if (pose === 'talk') { c.strokeStyle = 'rgba(74,39,31,.8)'; c.lineWidth = 1.1; c.beginPath(); c.arc(2,-54,3,.15,Math.PI-.15); c.stroke(); }
  if (selected) { c.strokeStyle = 'rgba(239,173,138,.8)'; c.lineWidth = 1.2; c.setLineDash([3,4]); c.beginPath(); c.arc(0,-25,29+Math.sin(state.time*2)*2,0,Math.PI*2); c.stroke(); c.setLineDash([]); }
  c.restore();
}

function drawCamel(c, x, y, scale, phase) { c.save(); c.translate(x, y + Math.sin(state.time*1.4+phase)*2); c.scale(scale, scale); c.fillStyle='#9b704d'; c.beginPath(); c.ellipse(0,-19,35,22,0,0,Math.PI*2); c.fill(); c.beginPath(); c.moveTo(22,-25); c.quadraticCurveTo(37,-47,42,-69); c.quadraticCurveTo(53,-76,58,-65); c.lineTo(47,-20); c.closePath(); c.fill(); c.fillRect(-25,-3,-6,28); c.fillRect(16,-3,6,28); c.strokeStyle='#d2aa77'; c.lineWidth=3; c.beginPath(); c.moveTo(-5,-37); c.lineTo(0,-49); c.moveTo(8,-36); c.lineTo(14,-49); c.stroke(); c.restore(); }

function getBehavior(actor, distance = Infinity) {
  const beat = state.time + actor.bob;
  if (actor.type === 'vendor') return distance < 72 || Math.sin(beat * 1.8) > .32 ? { key: 'call', label: '正在叫卖', pose: 'talk' } : { key: 'rest', label: '整理酒具', pose: 'idle' };
  if (actor.type === 'camel') return { key: 'walk', label: '驮队缓行', pose: 'walk' };
  if (actor.type === 'boatman') return Math.sin(beat * 1.35) > -.25 ? { key: 'warn', label: '收篙提醒', pose: 'talk' } : { key: 'row', label: '调整船位', pose: 'walk' };
  if (actor.type === 'porter') return { key: 'push', label: '推车穿行', pose: 'walk' };
  return Math.sin(beat * .72) > .2 ? { key: 'scan', label: '巡视车队', pose: 'talk' } : { key: 'signal', label: '抬手示意', pose: 'talk' };
}

function drawActor(c, actor, cameraX) {
  const x = actor.x - cameraX + state.width*.5; const roadY = state.height*.76;
  if (x < -180 || x > state.width + 180) return;
  const behavior = getBehavior(actor, Math.abs(actor.x - state.worldX));
  actor.runtime = behavior;
  if (actor.type === 'camel') drawCamel(c, x, roadY-10, 1.03, actor.bob);
  else if (actor.type === 'boatman') { drawBoat(c, x, state.height*.65, .92, actor.bob); drawPerson(c, x+14, state.height*.59, .72, actor.palette, behavior.pose, actor.bob, state.selectedActor===actor.id); }
  else drawPerson(c, x, roadY-4, actor.type==='porter'? .84 : .88, actor.palette, behavior.pose, actor.bob, state.selectedActor===actor.id);
  if (state.selectedActor === actor.id) { c.fillStyle='rgba(29,35,30,.78)'; c.font='11px Noto Serif SC, serif'; c.textAlign='center'; c.fillText(actor.name, x, (actor.type==='boatman'?state.height*.48:roadY-87)); }
}

function drawForeground(c, cameraX) {
  const offset = -cameraX * .88 + state.width*.5;
  for (let i=0;i<9;i++) drawWillow(c, offset - 340 + i*190, state.height*.78 + (i%2)*15, .47 + (i%3)*.1, Math.sin(state.time+i));
  c.save(); c.globalAlpha=.15; c.fillStyle='#e0d3ac'; c.fillRect(0,state.height*.82,state.width,state.height*.18); c.restore();
}

function drawAtmosphere(c) {
  if (!state.atmosphere) return;
  const haze = c.createLinearGradient(0, state.height*.12, 0, state.height*.72);
  haze.addColorStop(0, 'rgba(239,224,188,.02)'); haze.addColorStop(.58, 'rgba(239,224,188,.10)'); haze.addColorStop(1, 'rgba(239,224,188,0)');
  c.fillStyle = haze; c.fillRect(0, 0, state.width, state.height);
  c.save(); c.globalAlpha=.32; c.fillStyle='#ead9ad';
  for (let i=0;i<28;i++) { const x=(i*173 + state.time*(4+i%3)*2)%state.width; const y=(i*67 + state.time*(3+i%5))%state.height; const r=1+(i%3)*.5; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); }
  c.restore();
}

function setZoom(next, announce = false) {
  state.zoom = clamp(Number(next), state.photo ? 1 : .92, state.photo ? 2.5 : 1.28);
  document.querySelector('#zoom-readout').textContent = `${state.zoom.toFixed(2)}×`;
  state.dirty = true;
  if (announce) showToast(`视野倍率 · ${state.zoom.toFixed(2)}×`);
}

function drawInkDetail(actor) {
  const c = detailCtx, rect = detailCanvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const w = rect.width, h = rect.height;
  c.clearRect(0, 0, w, h);
  const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#6b8278'); bg.addColorStop(.66, '#b9ad89'); bg.addColorStop(1, '#4d665b'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(238,220,176,.22)'; c.beginPath(); c.arc(w*.74, h*.22, 49, 0, Math.PI*2); c.fill();
  c.fillStyle = 'rgba(41,59,49,.5)'; c.beginPath(); c.moveTo(0,h*.53); c.quadraticCurveTo(w*.24,h*.32,w*.47,h*.52); c.quadraticCurveTo(w*.76,h*.34,w,h*.51); c.lineTo(w,h); c.lineTo(0,h); c.closePath(); c.fill();
  c.fillStyle = '#ad8d6a'; c.beginPath(); c.moveTo(0,h*.7); c.quadraticCurveTo(w*.5,h*.59,w,h*.69); c.lineTo(w,h); c.lineTo(0,h); c.closePath(); c.fill();
  if (actor.type === 'boatman') { drawBoat(c, w*.5, h*.7, 1.45, actor.bob); drawPerson(c, w*.54, h*.61, 1.58, actor.palette, actor.runtime?.pose || 'talk', actor.bob, true); }
  else if (actor.type === 'camel') { drawCamel(c, w*.47, h*.7, 1.55, actor.bob); drawPerson(c, w*.67, h*.62, 1.15, actor.palette, 'walk', actor.bob, true); }
  else drawPerson(c, w*.5, h*.7, 1.72, actor.palette, actor.runtime?.pose || 'talk', actor.bob, true);
  c.strokeStyle = 'rgba(242,224,187,.72)'; c.lineWidth = 1; c.setLineDash([4,4]); c.beginPath(); c.moveTo(w*.16,h*.25); c.lineTo(w*.33,h*.38); c.moveTo(w*.82,h*.3); c.lineTo(w*.65,h*.45); c.stroke(); c.setLineDash([]);
  c.fillStyle = 'rgba(24,33,29,.78)'; c.font = '10px IBM Plex Mono, monospace'; c.fillText('动作捕捉位 · 眼神方向', w*.05, h*.2); c.fillText('衣着层 · 器物层', w*.7, h*.25);
  c.fillStyle = 'rgba(244,226,190,.82)'; c.font = '12px Noto Serif SC, serif'; c.fillText(actor.detail?.action || actor.line, w*.05, h*.91);
}

function drawInk() {
  const c = ctx, w = state.width, h = state.height; c.clearRect(0,0,w,h); const cameraX = state.worldX + state.look * 100; c.save(); c.translate(w*.5,h*.5); c.scale(state.zoom,state.zoom); c.translate(-w*.5,-h*.5); drawSky(c); drawHills(c,cameraX); drawRiver(c,cameraX); drawRoad(c,cameraX);
  const off = -cameraX + w*.5; drawBuilding(c, off+830, h*.65, 145, 145); drawBuilding(c, off+1040, h*.68, 105, 114); drawBuilding(c, off+1230, h*.66, 170, 147); drawBridge(c,cameraX);
  drawBoat(c, off+450, h*.67, .84, 0.2); drawBoat(c, off+782, h*.66, 1.08, 1.5); drawBoat(c, off+920, h*.7, .67, 2.8);
  for (const actor of actors) drawActor(c,actor,cameraX);
  drawForeground(c,cameraX); drawAtmosphere(c); c.restore();
  const vignette = c.createRadialGradient(w*.5,h*.52,w*.18,w*.5,h*.52,w*.74); vignette.addColorStop(0,'rgba(0,0,0,0)'); vignette.addColorStop(1,'rgba(10,15,13,.58)'); c.fillStyle=vignette;c.fillRect(0,0,w,h);
  if (state.jump > 0) { c.fillStyle=`rgba(238,228,206,${Math.min(.22,state.jump*.2)})`; c.beginPath(); c.ellipse(w*.5,h*.79,28+state.jump*7,4,0,0,Math.PI*2); c.fill(); }
}

const $ = selector => document.querySelector(selector);
const keys = Object.keys(locations);
const images = {};
const subjects = {
  // Fractional coordinates in the final paintings, independent of crop and DPR.
  vendor: ['field',.266,.391,.574], camel: ['field',.741,.531,.446],
  boatman: ['bridge',.28,.45,.534], porter: ['city',.366,.56,.616], guard: ['city',.177,.55,.375]
};
const studies = {
  field: { title:'茅檐与青帘', label:'城郊酒摊', source:'故宫博物院 · 张择端清明上河图卷', url:'https://www.dpm.org.cn/collection/paint/228226.html',
    detail:'故宫以“茅檐低伏，阡陌纵横”概括卷首。这里让草苫伸出木架，檐下悬起布帘，给过路人留出歇脚的阴凉。青帘与酒摊的位置是情境推演。', crop:[.377,.175,.5], tags:['低檐','草苫','木架'], pins:[['茅檐酒摊',.455,.245],['驮队客商',.695,.5,'camel']] },
  bridge: { title:'巨木架起的上土桥', label:'汴河木拱', source:'孟元老 · 东京梦华录卷一', url:'https://zh.wikisource.org/wiki/東京夢華錄/卷一',
    detail:'故宫把画中俗称“虹桥”的木桥定名为上土桥。孟元老写虹桥“其橋無柱，皆以巨木虛架”，又说上下土桥也用这种做法。画里漕船为过桥正放倒桅杆。', crop:[.648,.266,.578], tags:['巨木交搭','桥下无柱','落桅过桥'], pins:[['木拱桥身',.638,.304],['船头老艄公',.327,.52,'boatman']] },
  city: { title:'酒楼前的彩楼欢门', label:'东角子门内', source:'孟元老 · 东京梦华录卷二', url:'https://zh.wikisource.org/wiki/東京夢華錄/卷二',
    detail:'《东京梦华录》记酒店“門首皆縛彩樓歡門”。门前用竹木扎架，悬彩帛招徕客人。檐下的直棂、帘幕与架上绳结可分开细看，配色和开间为推定。', crop:[.741,.238,.46], tags:['彩楼欢门','直棂窗','帘幕'], pins:[['彩楼欢门',.731,.287],['城门巡卒',.169,.523,'guard'],['城楼 · 三维',.227,.199,'gate']] }
};
const actorById = id => actors.find(actor => actor.id === id);
const currentActor = () => actorById(state.selectedActor || locations[state.location].actor);
const loaded = img => img?.naturalWidth > 0;
const hasPhoto = () => state.photo && loaded(images[state.location]);
const overlay = () => $('.overlay:not([hidden])');

function refreshMarkers() {
  const buttons = studies[state.location].pins.map(([title,x,y,id])=>{
    const button = document.createElement('button');
    button.className = 'marker';
    button.innerHTML = '<b></b><span></span>';
    button.lastChild.textContent = title;
    button.addEventListener('click',()=>{
      if (id==='gate') openStage('gate');
      else if (id) openEvidence(actorById(id));
      else openStudy();
    });
    return button;
  });
  $('#landmarks').replaceChildren(...buttons);
}

function drawScene() {
  const art = images[state.location], w = state.width, h = state.height;
  const marks = $('#landmarks');
  marks.hidden = !hasPhoto();
  $('#building-study').hidden = true;
  if (!hasPhoto()) { drawInk(); return; }
  const loc = locations[state.location];
  // Use cover framing with a different focal point on narrow screens.
  const scale = Math.max(w / art.width, h / art.height) * state.zoom * 1.046;
  const width = art.width * scale, height = art.height * scale;
  const travel = clamp((state.worldX - loc.x) / 225,-1,1);
  const focus = lerp(.5, loc.center,clamp((1.42 - w/h) * 1.14,0,1));
  const pan = state.look * (width-w)*.5 + travel * Math.min(width*.18,(width-w)*.5);
  const x = clamp(w*.5-width*focus-pan,w-width,0);
  const y = clamp((h-height)*.37 + state.jump*9 + (state.lift || 0)*(height-h), h-height, 0);
  ctx.drawImage(art,x,y,width,height);
  if (state.atmosphere) {
    const mist = ctx.createLinearGradient(0,0,0,h);
    mist.addColorStop(0,'#ffe9b000');
    mist.addColorStop(.48,'#ffe6b512');
    mist.addColorStop(1,'#ffe6b500');
    ctx.fillStyle = mist;
    ctx.fillRect(0,0,w,h);
  }
  studies[state.location].pins.forEach(([,px,py],i)=>{
    const button = marks.children[i];
    const left = x+px*width, top = y+py*height;
    button.hidden = left<22 || left>w-22 || top<88 || top>h*.66;
    if (i===0) $('#building-study').hidden = !button.hidden && w>880;
    button.classList.toggle('flip',left>w-154);
    button.style.left = left+'px';
    button.style.top = top+'px';
  });
}

function updateInteraction() {
  const nearest = actors.find(actor => Math.abs(actor.x-state.worldX)<actor.radius);
  state.selectedActor = nearest?.id || locations[state.location].actor;
  const actor = currentActor();
  const behavior = getBehavior(actor, Math.abs(actor.x-state.worldX));
  actor.runtime = behavior;
  if (state.interactionActor !== actor.id) {
    state.interactionActor = actor.id;
    $('#person-name').textContent = actor.name;
    const [key] = subjects[actor.id];
    const avatar = $('#person-avatar');
    avatar.style.backgroundImage = 'url(./assets/'+key+'.png)';
    const portrait = { vendor:[.283,.27,8], camel:[.849,.45,11], boatman:[.295,.342,8], porter:[.352,.447,9], guard:[.164,.457,12] }[actor.id];
    const [cx,cy,k] = portrait;
    const ratio = images[key].naturalWidth / images[key].naturalHeight || 2;
    avatar.style.backgroundSize = k*100+'% auto';
    avatar.style.backgroundPosition = ((cx*k-.5)/(k-1)*100)+'% '+((cy*k/ratio-.5)/(k/ratio-1)*100)+'%';
    avatar.textContent = loaded(images[key]) ? '' : actor.icon;
  }
  if (state.interactionBehavior !== behavior.label) {
    state.interactionBehavior = behavior.label;
    $('#behavior-readout').textContent = behavior.label;
  }
}

function showToast(text) {
  const toast = $('#toast');
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(()=>toast.classList.remove('show'),2600);
}

function setLocation(key, reset=true) {
  const loc = locations[key];
  state.location = key;
  if (reset) {
    state.worldX = loc.x;
    state.look = state.lift = 0;
    setZoom(1);
  }
  state.focusActor = null;
  state.dirty = true;
  $('#scene-title').textContent = loc.title;
  $('#scene-copy').textContent = loc.copy;
  $('#position-readout').textContent = loc.position;
  $('#scene-time').textContent = loc.time;
  document.querySelectorAll('.route-stop').forEach(button=>{
    const active = button.dataset.location === key;
    button.classList.toggle('active',active);
    button.setAttribute('aria-current',active ? 'step' : 'false');
  });
  refreshMarkers();
  updateInteraction();
}

function closeOverlays() {
  if (!$('#stage3d-overlay').hidden) window.QMScroll3D?.close();
  document.querySelectorAll('.overlay').forEach(el=>el.hidden=true);
  state.keys.clear();
  state.dirty = true;
}
function openOverlay(id) {
  closeOverlays();
  const panel = $('#'+id);
  panel.hidden = false;
  panel.querySelector('.close-button').focus({preventScroll:true});
}
function openEvidence(actor=currentActor()) {
  state.focusActor = actor;
  const detail = actor.detail;
  $('#evidence-avatar').textContent = actor.icon;
  $('#evidence-title').textContent = actor.name;
  $('#evidence-subtitle').textContent = detail.subtitle;
  $('#evidence-copy').textContent = detail.copy;
  $('#evidence-clothing').textContent = detail.clothing;
  $('#evidence-prop').textContent = detail.prop;
  $('#evidence-action').textContent = detail.action;
  $('#evidence-era').textContent = detail.era;
  openOverlay('evidence-overlay');
}
function renderStudy() {
  const {key, crop, actor} = state.study;
  fitDetailCanvas();
  const rect = detailCanvas.getBoundingClientRect();
  const img = images[key];
  if (!loaded(img) || (!state.photo && actor)) {
    drawInkDetail(actor || currentActor());
    return;
  }
  const [x,y,portion] = crop;
  const w = Math.min(img.width*portion, img.height*rect.width / rect.height);
  const h = w * rect.height / rect.width;
  detailCtx.drawImage(img,clamp(img.width*x-w/2,0,img.width-w),clamp(img.height*y-h/2,0,img.height-h),w,h,0,0,rect.width,rect.height);
}
function openStudy(actor=null) {
  const [key,...crop] = actor ? subjects[actor.id] : [state.location,...studies[state.location].crop];
  const study = studies[key];
  state.study = {key, crop, actor};
  $('#focus-title').textContent = actor?.name || study.title;
  $('#focus-subtitle').textContent = actor?.detail.subtitle || study.label;
  $('#focus-state').textContent = actor ? getBehavior(actor).label : '建筑考据';
  $('#focus-caption').textContent = actor?.detail.copy || study.detail;
  const tags = actor ? [actor.detail.clothing,actor.detail.prop] : study.tags;
  const source = document.createElement('a');
  source.href = actor ? 'https://www.dpm.org.cn/collection/paint/228226.html' : study.url;
  source.textContent = (actor ? '故宫藏品说明' : study.source)+' ↗';
  source.target = '_blank';
  source.rel = 'noreferrer';
  $('#focus-tags').replaceChildren(...tags.map(tag=>{
    const row=document.createElement('span');
    row.textContent=tag;
    return row;
  }),source);
  const view = actor ? ({vendor:'vendor',boatman:'boatman',porter:'porter'})[actor.id]
    : ({field:'field',bridge:'bridge',city:'shop'})[key];
  $('#study-3d').hidden = !view;
  $('#study-3d').textContent = actor ? '三维近观 · '+({vendor:'提壶小贩',boatman:'撑篙艄公',porter:'提篮货郎'})[view]
    : '三维游览 · '+({field:'郊外茅棚',bridge:'上土桥',shop:'临河酒肆'})[view];
  $('#study-3d').onclick = ()=>openStage(view);
  openOverlay('focus-overlay');
  renderStudy();
}

for (const key of keys) {
  const img = new Image();
  images[key] = img;
  img.onload = ()=>{
    state.interactionActor = null;
    state.dirty = true;
    if (!$('#focus-overlay').hidden) renderStudy();
  };
  img.onerror = ()=>showToast(locations[key].title+'画面未载入，已保留线稿');
  img.src = './assets/'+key+'.png';
}
window.addEventListener('resize',()=>{
  fitCanvas();
  state.dirty = true;
  if (!$('#focus-overlay').hidden) renderStudy();
});
document.querySelectorAll('[data-location]').forEach(button=>button.onclick=()=>{
  closeOverlays();
  setLocation(button.dataset.location);
});
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=closeOverlays);
$('#toggle-map').onclick = ()=>openOverlay('map-overlay');
$('#toggle-help').onclick = ()=>openOverlay('help-overlay');
function openStage(view) {
  openOverlay('stage3d-overlay');
  window.QMScroll3D.open(view);
}
$('#toggle-3d').onclick = ()=>openStage(({field:'field',bridge:'aerial',city:'market'})[state.location]);
$('#building-study').onclick = ()=>openStudy();
$('#toggle-mode').onclick = ()=>{
  state.photo = !state.photo;
  $('#toggle-mode span').textContent = state.photo ? '线稿' : '写实';
  setZoom(1);
};
$('#toggle-atmosphere').onclick = ()=>{
  state.atmosphere = !state.atmosphere;
  state.dirty = true;
  $('#toggle-atmosphere').setAttribute('aria-pressed',state.atmosphere);
  showToast(state.atmosphere ? '巳时薄雾' : '薄雾已散');
};
$('#interact-button').onclick = ()=>showToast(currentActor().name+'　'+currentActor().line);
$('#detail-button').onclick = ()=>openEvidence();
$('#focus-button').onclick = ()=>openStudy(state.focusActor);
$('#zoom-readout').onclick = ()=>{ state.look = state.lift = 0; setZoom(1); };
document.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>setZoom(state.zoom+Number(b.dataset.zoom)*.1));
sceneCanvas.addEventListener('wheel',event=>{
  event.preventDefault();
  setZoom(state.zoom-Math.sign(event.deltaY)*.08);
},{passive:false});
sceneCanvas.onpointerdown = event=>{
  sceneCanvas.setPointerCapture(event.pointerId);
  state.drag = [event.clientX,event.clientY,state.look,state.lift];
};
sceneCanvas.onlostpointercapture = ()=>{state.drag=null;};
sceneCanvas.onpointermove = event=>{
  if (!state.drag) return;
  const [x,y,look,lift] = state.drag;
  state.look = clamp(look+(x-event.clientX)*2/state.width,-1.5,1.5);
  state.lift = clamp(lift+(event.clientY-y)/state.height,-1,1);
  state.dirty = true;
};

window.addEventListener('keydown',e=>{
  if (e.defaultPrevented) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key==='escape') { closeOverlays(); return; }
  if (overlay()) {
    if (key==='o' && !$('#evidence-overlay').hidden) openStudy(state.focusActor);
    return;
  }
  if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' '].includes(key)) e.preventDefault();
  state.keys.add(key);
  if (e.repeat) return;
  if (key==='m') $('#toggle-map').click();
  if (key==='?') $('#toggle-help').click();
  if (key==='q') openEvidence();
  if (key==='o') openStudy(currentActor());
  if (key==='v') $('#toggle-atmosphere').click();
  if (key==='r') $('#zoom-readout').click();
  if (key==='e') $('#interact-button').click();
  if (key===' ' && !state.jumpVelocity) state.jumpVelocity=11;
});
window.addEventListener('keyup',e=>state.keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>state.keys.clear());
document.addEventListener('visibilitychange',()=>state.keys.clear());

function tick(now) {
  requestAnimationFrame(tick);
  if (overlay()) return;
  const dt = Math.min((now-state.lastFrame)/1000,.05);
  state.lastFrame = now;
  state.time += dt;
  const held = key=>state.keys.has(key);
  const speed = held('shift') ? 170 : 88;
  if (held('w')||held('arrowup')) state.worldX+=speed*dt;
  if (held('s')||held('arrowdown')) state.worldX-=speed*dt;
  if (held('a')||held('arrowleft')) state.look=clamp(state.look-dt*1.2,-1.5,1.5);
  if (held('d')||held('arrowright')) state.look=clamp(state.look+dt*1.2,-1.5,1.5);
  state.worldX=clamp(state.worldX,40,1230);
  const key = state.worldX<440 ? 'field' : state.worldX<855 ? 'bridge' : 'city';
  if (key!==state.location) setLocation(key,false);
  if (state.jumpVelocity) {
    state.dirty = true;
    state.jump+=state.jumpVelocity*dt;
    state.jumpVelocity-=27*dt;
    if (state.jump<=0) state.jump=state.jumpVelocity=0;
  }
  updateInteraction();
  if (!hasPhoto() || state.dirty || state.keys.size) drawScene();
  state.dirty = false;
}

setupWebGPU();
setLocation('field');
if (location.hash!=='#gallery' && window.QMScroll3D) openStage('aerial');
requestAnimationFrame(tick);
