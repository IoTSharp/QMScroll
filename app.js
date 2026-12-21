const sceneCanvas = document.querySelector('#scene');
const gpuCanvas = document.querySelector('#gpu-layer');
const ctx = sceneCanvas.getContext('2d', { alpha: true, desynchronized: true });
const detailCanvas = document.querySelector('#detail-canvas');
const detailCtx = detailCanvas.getContext('2d', { alpha: false });
const renderStatus = document.querySelector('#render-status');
const dpr = Math.min(window.devicePixelRatio || 1, 2);

const locations = {
  field: { title: '郊野初春', copy: '柳色未深，驮队从城外归来。向河湾走近，能听见远处的橹声。', position: '01 / 03', x: 160, character: ['青帘小贩', '“新沽的米酒，暖胃又解乏——”', '贩'] },
  bridge: { title: '汴河虹桥', copy: '桥下的桅杆险险擦过拱顶，桥上每个人都在替船工喊一声。', position: '02 / 03', x: 640, character: ['船头老艄公', '“收篙！收篙！桥洞只容一线——”', '舟'] },
  city: { title: '城门市肆', copy: '酒旗压着风，车辙和叫卖声把城门口织成一片热闹的网。', position: '03 / 03', x: 1110, character: ['推车货郎', '“新到的绢帛，让一让——”', '货'] }
};

const state = {
  width: 0, height: 0, time: 0, location: 'field', worldX: 160, worldY: 0, look: 0, jump: 0, jumpVelocity: 0,
  keys: new Set(), lastFrame: performance.now(), toastTimer: 0, selectedActor: null, focusActor: null, interactionActor: null, interactionBehavior: null, pointerLocked: false, gpu: false,
  atmosphere: true, zoom: 1
};

const actors = [
  { id: 'vendor', type: 'vendor', name: '青帘小贩', line: '“新沽的米酒，暖胃又解乏——”', icon: '贩', x: 155, y: 0, radius: 95, bob: 0.3, palette: ['#b64e38', '#d8b27e'], detail: { subtitle: '郊野初春 · 人物观察', clothing: '圆领短褐 · 绑腿', prop: '青帘 · 酒提 · 竹篮', action: '抬臂招呼 · 眼神追随行人', era: '北宋城市平民', copy: '他把声音送到河风里，短褐袖口卷到手肘，方便提篮和招呼路人。' } },
  { id: 'camel', type: 'camel', name: '驮队客商', line: '驼铃从薄雾里来，货袋压出深深的褶。', icon: '驼', x: 330, y: 0, radius: 115, bob: 1.7, palette: ['#9a704f', '#c8a574'], detail: { subtitle: '郊野初春 · 驮队观察', clothing: '窄袖袍 · 软巾 · 皮靴', prop: '峰驼 · 货囊 · 驼铃', action: '牵缰缓行 · 货袋随步晃动', era: '北宋往来商旅', copy: '驮队沿土路向城门去，货囊的结法和骆驼的步态共同提示着长途运输。' } },
  { id: 'boatman', type: 'boatman', name: '船头老艄公', line: '“收篙！收篙！桥洞只容一线——”', icon: '舟', x: 638, y: 0, radius: 110, bob: 2.2, palette: ['#3e5550', '#ba7854'], detail: { subtitle: '汴河虹桥 · 船工观察', clothing: '短褐 · 竹笠 · 赤脚', prop: '长篙 · 木船 · 桥拱', action: '收篙侧身 · 回头看桅杆', era: '北宋汴河船工', copy: '桥洞上方的桅杆几乎擦过拱顶，船工必须收篙、侧身，再用喊声和手势配合桥上人群。' } },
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
window.addEventListener('resize', () => { fitCanvas(); fitDetailCanvas(); }); fitCanvas();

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
    const frame = () => { const encoder = device.createCommandEncoder(); const pass = encoder.beginRenderPass({ colorAttachments: [{ view: gpu.getCurrentTexture().createView(), clearValue: { r: .12, g: .2, b: .19, a: 1 }, loadOp: 'clear', storeOp: 'store' }] }); pass.setPipeline(pipeline); pass.draw(3); pass.end(); device.queue.submit([encoder.finish()]); if (state.gpu) requestAnimationFrame(frame); };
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
  state.zoom = clamp(Number(next), .92, 1.28);
  document.querySelector('#zoom-readout').textContent = `${state.zoom.toFixed(2)}×`;
  if (announce) showToast(`视野倍率 · ${state.zoom.toFixed(2)}×`);
}

function drawDetailStudy(actor) {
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

function drawScene() {
  const c = ctx, w = state.width, h = state.height; c.clearRect(0,0,w,h); const cameraX = state.worldX; c.save(); c.translate(w*.5,h*.5); c.scale(state.zoom,state.zoom); c.translate(-w*.5,-h*.5); drawSky(c); drawHills(c,cameraX); drawRiver(c,cameraX); drawRoad(c,cameraX);
  const off = -cameraX + w*.5; drawBuilding(c, off+830, h*.65, 145, 145); drawBuilding(c, off+1040, h*.68, 105, 114); drawBuilding(c, off+1230, h*.66, 170, 147); drawBridge(c,cameraX);
  drawBoat(c, off+450, h*.67, .84, 0.2); drawBoat(c, off+782, h*.66, 1.08, 1.5); drawBoat(c, off+920, h*.7, .67, 2.8);
  for (const actor of actors) drawActor(c,actor,cameraX);
  drawForeground(c,cameraX); drawAtmosphere(c); c.restore();
  const vignette = c.createRadialGradient(w*.5,h*.52,w*.18,w*.5,h*.52,w*.74); vignette.addColorStop(0,'rgba(0,0,0,0)'); vignette.addColorStop(1,'rgba(10,15,13,.58)'); c.fillStyle=vignette;c.fillRect(0,0,w,h);
  if (state.jump > 0) { c.fillStyle=`rgba(238,228,206,${Math.min(.22,state.jump*.2)})`; c.beginPath(); c.ellipse(w*.5,h*.79,28+state.jump*7,4,0,0,Math.PI*2); c.fill(); }
}

function findNearestActor() { let nearest=null, distance=Infinity; for (const actor of actors) { const d=Math.abs(actor.x-state.worldX); if(d<actor.radius && d<distance){nearest=actor;distance=d;} } return nearest; }
function updateInteraction() { const actor=findNearestActor(); if(actor){ state.selectedActor=actor.id; const behavior = actor.runtime || getBehavior(actor, Math.abs(actor.x - state.worldX)); if(state.interactionActor !== actor.id || state.interactionBehavior !== behavior.label){ state.interactionActor=actor.id; state.interactionBehavior=behavior.label; updateInteractionCard(actor); } } else { state.selectedActor=null; const fallback={name: locations[state.location].character[0], line: locations[state.location].character[1], icon: locations[state.location].character[2], detail: { action: '远处观察 · 等待靠近' }}; if(state.interactionActor !== `scene:${state.location}`){ state.interactionActor=`scene:${state.location}`; state.interactionBehavior='远处观察 · 等待靠近'; updateInteractionCard(fallback); } } }
function updateInteractionCard(actor) { document.querySelector('#person-name').textContent=actor.name; document.querySelector('#person-line').textContent=actor.line; document.querySelector('#person-avatar').textContent=actor.icon; const behavior = actor.runtime || (actor.type ? getBehavior(actor, Math.abs((actor.x ?? state.worldX) - state.worldX)) : null); document.querySelector('#behavior-readout').textContent=behavior?.label || actor.detail?.action || '远处观察'; }
function showToast(text) { const toast=document.querySelector('#toast'); toast.textContent=text; toast.classList.add('show'); clearTimeout(state.toastTimer); state.toastTimer=setTimeout(()=>toast.classList.remove('show'),2800); }
function setLocation(key) { const target=locations[key]; state.location=key; state.worldX=target.x; state.focusActor=null; state.interactionActor=null; document.querySelector('#scene-title').textContent=target.title; document.querySelector('#scene-copy').textContent=target.copy; document.querySelector('#position-readout').textContent=target.position; document.querySelectorAll('.route-stop').forEach(el=>el.classList.toggle('active',el.dataset.location===key)); document.querySelector('.route-progress').style.height=`${(Object.keys(locations).indexOf(key)+1)/3*100}%`; updateInteractionCard({name:target.character[0],line:target.character[1],icon:target.character[2]}); showToast(`已抵达 · ${target.title}`); }
function openOverlay(id) { document.querySelectorAll('.overlay').forEach(el=>el.hidden=true); document.querySelector(`#${id}`).hidden=false; }
function closeOverlays() { document.querySelectorAll('.overlay').forEach(el=>el.hidden=true); }
function openEvidence() { const actor=findNearestActor() || actors.find(item=>item.name===locations[state.location].character[0]) || actors[0]; state.focusActor=actor; const detail=actor.detail || {}; document.querySelector('#evidence-avatar').textContent=actor.icon; document.querySelector('#evidence-title').textContent=actor.name; document.querySelector('#evidence-subtitle').textContent=detail.subtitle || `${locations[state.location].title} · 细节观察`; document.querySelector('#evidence-copy').textContent=detail.copy || actor.line; document.querySelector('#evidence-clothing').textContent=detail.clothing || '北宋日常服饰'; document.querySelector('#evidence-prop').textContent=detail.prop || '画中器物'; document.querySelector('#evidence-action').textContent=detail.action || actor.line; document.querySelector('#evidence-era').textContent=detail.era || '北宋城市生活'; openOverlay('evidence-overlay'); }
function openFocus() { const actor=state.focusActor || findNearestActor() || actors[0]; state.focusActor=actor; const detail=actor.detail || {}; document.querySelector('#focus-title').textContent=actor.name; document.querySelector('#focus-subtitle').textContent=detail.subtitle || `${locations[state.location].title} · 动作拆解`; document.querySelector('#focus-state').textContent=actor.runtime?.label || detail.action || '局部观察'; document.querySelector('#focus-caption').textContent=detail.copy || actor.line; document.querySelector('#focus-tags').innerHTML=[detail.action || '动作层', detail.clothing || '衣着层', detail.prop || '器物层'].map(tag=>`<span>${tag}</span>`).join(''); openOverlay('focus-overlay'); requestAnimationFrame(()=>{ fitDetailCanvas(); drawDetailStudy(actor); }); }
function toggleAtmosphere() { state.atmosphere=!state.atmosphere; document.querySelector('#toggle-atmosphere').classList.toggle('active',state.atmosphere); showToast(state.atmosphere?'氛围层已开启 · 巳时薄雾':'氛围层已收起 · 便于辨认线稿'); }

document.querySelectorAll('[data-location]').forEach(el=>el.addEventListener('click',()=>{setLocation(el.dataset.location);closeOverlays();}));
document.querySelector('#toggle-map').addEventListener('click',()=>openOverlay('map-overlay')); document.querySelector('#toggle-help').addEventListener('click',()=>openOverlay('help-overlay')); document.querySelector('#toggle-atmosphere').addEventListener('click',toggleAtmosphere);
document.querySelector('#toggle-3d').addEventListener('click',()=>{ openOverlay('stage3d-overlay'); if(window.QMScroll3D?.open) window.QMScroll3D.open(); else showToast('3D 运行时正在加载，请稍后再试。'); });
document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>{ document.querySelector(`#${el.dataset.close}`).hidden=true; if(el.dataset.close==='stage3d-overlay') window.QMScroll3D?.close?.(); }));
document.querySelectorAll('.hud-pill').forEach(el=>el.addEventListener('click',()=>{if(el.dataset.mode==='map')openOverlay('map-overlay');if(el.dataset.mode==='help')openOverlay('help-overlay');}));
document.querySelector('#interact-button').addEventListener('click',()=>{const actor=findNearestActor(); if(actor){showToast(`${actor.name}：${actor.line}`); state.selectedActor=actor.id;} else showToast('再向前几步，听清河岸的声音。');});
document.querySelector('#detail-button').addEventListener('click',openEvidence);
document.querySelector('#focus-button').addEventListener('click',openFocus);
window.addEventListener('keydown',(e)=>{ if(['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)) return; const key=e.key.toLowerCase(); state.keys.add(key); if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' '].includes(key)) e.preventDefault(); if(key==='m')openOverlay('map-overlay'); if(key==='?')openOverlay('help-overlay'); if(key==='q')openEvidence(); if(key==='o')openFocus(); if(key==='v')toggleAtmosphere(); if(key==='r')setZoom(1,true); if(key==='escape')closeOverlays(); if(key==='e')document.querySelector('#interact-button').click(); if(key===' '&&state.jump<=0)state.jumpVelocity=11; });
sceneCanvas.addEventListener('wheel',(e)=>{ e.preventDefault(); setZoom(state.zoom + (e.deltaY < 0 ? .04 : -.04), true); }, { passive: false });
window.addEventListener('keyup',(e)=>state.keys.delete(e.key.toLowerCase()));
sceneCanvas.addEventListener('click',()=>{sceneCanvas.focus(); if(sceneCanvas.requestPointerLock && !state.pointerLocked)sceneCanvas.requestPointerLock();});
document.addEventListener('pointerlockchange',()=>state.pointerLocked=document.pointerLockElement===sceneCanvas);
document.addEventListener('mousemove',(e)=>{if(state.pointerLocked)state.look=clamp(state.look+e.movementX*.004,-1,1);});
window.addEventListener('blur',()=>state.keys.clear()); document.addEventListener('visibilitychange',()=>{if(document.hidden)state.keys.clear();});

function tick(now) { const dt=Math.min((now-state.lastFrame)/1000,.05); state.lastFrame=now; state.time+=dt; let speed=state.keys.has('shift')?145:78; if(state.keys.has('w')||state.keys.has('arrowup'))state.worldX+=speed*dt; if(state.keys.has('s')||state.keys.has('arrowdown'))state.worldX-=speed*dt; if(state.keys.has('a')||state.keys.has('arrowleft'))state.look=clamp(state.look-dt*1.2,-1,1); if(state.keys.has('d')||state.keys.has('arrowright'))state.look=clamp(state.look+dt*1.2,-1,1); state.worldX=clamp(state.worldX,40,1230); if(state.jumpVelocity){state.jump+=state.jumpVelocity*dt;state.jumpVelocity-=27*dt;if(state.jump<=0){state.jump=0;state.jumpVelocity=0;}} updateInteraction(); drawScene(); requestAnimationFrame(tick); }

setupWebGPU(); setLocation('field'); requestAnimationFrame(tick);
