const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.181.1/build/three.module.js';
const GLTF_LOADER_URL = 'https://cdn.jsdelivr.net/npm/three@0.181.1/examples/jsm/loaders/GLTFLoader.js';

const canvas = document.querySelector('#scene3d-canvas');
const stageStatus = document.querySelector('#stage3d-status');
const assetCount = document.querySelector('#asset-count');
const npcCount = document.querySelector('#npc-count');
const pipelineReadout = document.querySelector('#pipeline-readout');
const animationReadout = document.querySelector('#animation-readout');
const audioButton = document.querySelector('#enable-3d-audio');

const state = { opened: false, initialized: false, failed: false, animating: false, modules: null, renderer: null, scene: null, camera: null, clock: null, mixers: [], scheduler: null, audio: null, manifest: null, resizeObserver: null };

function setStatus(text, tone = 'normal') {
  stageStatus.textContent = text;
  stageStatus.style.borderColor = tone === 'ready' ? 'rgba(157,187,133,.55)' : tone === 'error' ? 'rgba(229,117,82,.65)' : 'rgba(235,224,195,.16)';
  stageStatus.style.color = tone === 'ready' ? '#b6d3a5' : tone === 'error' ? '#efb098' : 'rgba(242,227,199,.7)';
}

function fallbackCanvas(message) {
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth || 900;
  const height = canvas.clientHeight || 520;
  canvas.width = width * Math.min(window.devicePixelRatio || 1, 2);
  canvas.height = height * Math.min(window.devicePixelRatio || 1, 2);
  context.setTransform(Math.min(window.devicePixelRatio || 1, 2), 0, 0, Math.min(window.devicePixelRatio || 1, 2), 0, 0);
  const gradient = context.createLinearGradient(0, 0, 0, height); gradient.addColorStop(0, '#192b29'); gradient.addColorStop(1, '#8d765d'); context.fillStyle = gradient; context.fillRect(0, 0, width, height);
  context.fillStyle = 'rgba(244,223,191,.86)'; context.font = '500 22px Noto Serif SC, serif'; context.fillText('三维资产试验场', 34, 54);
  context.fillStyle = 'rgba(244,223,191,.55)'; context.font = '12px IBM Plex Mono, monospace'; context.fillText(message, 36, 82); context.fillText('运行链路已保留：GLB / 骨骼 / PBR / 空间音频 / LOD 调度', 36, 107);
  context.strokeStyle = 'rgba(229,160,131,.45)'; context.lineWidth = 1; context.strokeRect(36, 144, width - 72, height - 190);
}

async function loadRuntimeModules() {
  if (state.modules) return state.modules;
  try {
    const [THREE, loaderModule] = await Promise.all([import(THREE_URL), import(GLTF_LOADER_URL)]);
    state.modules = { THREE, GLTFLoader: loaderModule.GLTFLoader };
    return state.modules;
  } catch (error) {
    state.failed = true;
    console.warn('Three.js runtime unavailable', error);
    throw error;
  }
}

function makeMaterial(THREE, color, roughness = .62, metalness = .04) {
  return new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat: .18, clearcoatRoughness: .32, sheen: .12, sheenColor: new THREE.Color(0x8a6f5d) });
}

function makeBone(name, THREE) { const bone = new THREE.Bone(); bone.name = name; return bone; }

function createHumanoid(THREE, id, palette, actionName = 'observe') {
  const group = new THREE.Group(); group.name = `npc_${id}`; group.userData.role = id;
  const root = makeBone(`${id}_root`, THREE); const hip = makeBone(`${id}_hip`, THREE); const spine = makeBone(`${id}_spine`, THREE); const chest = makeBone(`${id}_chest`, THREE); const neck = makeBone(`${id}_neck`, THREE); const head = makeBone(`${id}_head`, THREE);
  const upperArmL = makeBone(`${id}_upperArmL`, THREE); const forearmL = makeBone(`${id}_forearmL`, THREE); const upperArmR = makeBone(`${id}_upperArmR`, THREE); const forearmR = makeBone(`${id}_forearmR`, THREE); const thighL = makeBone(`${id}_thighL`, THREE); const shinL = makeBone(`${id}_shinL`, THREE); const thighR = makeBone(`${id}_thighR`, THREE); const shinR = makeBone(`${id}_shinR`, THREE);
  root.add(hip); hip.position.y = .88; hip.add(spine); spine.position.y = .38; spine.add(chest); chest.position.y = .42; chest.add(neck); neck.position.y = .34; neck.add(head); head.position.y = .16;
  chest.add(upperArmL); upperArmL.position.set(-.32, .27, 0); upperArmL.add(forearmL); forearmL.position.y = -.35; chest.add(upperArmR); upperArmR.position.set(.32, .27, 0); upperArmR.add(forearmR); forearmR.position.y = -.35;
  hip.add(thighL); thighL.position.set(-.16, -.1, 0); thighL.add(shinL); shinL.position.y = -.42; hip.add(thighR); thighR.position.set(.16, -.1, 0); thighR.add(shinR); shinR.position.y = -.42;
  const cloth = makeMaterial(THREE, palette.cloth, .72, .02); const trim = makeMaterial(THREE, palette.trim, .54, .02); const skin = makeMaterial(THREE, 0xc68b6c, .68, .01); const hair = makeMaterial(THREE, 0x252b27, .9, .01); const prop = makeMaterial(THREE, palette.prop, .46, .06);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.27, .52, 8, 16), cloth); torso.position.y = -.14; chest.add(torso);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(.245, .028, 8, 24), trim); belt.rotation.x = Math.PI / 2; belt.position.y = -.37; chest.add(belt);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(.145, 16, 12), skin); headMesh.position.y = .02; head.add(headMesh);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.16, .17, .045, 16), hair); cap.position.y = .13; head.add(cap);
  const armGeo = new THREE.CapsuleGeometry(.07, .28, 6, 10); const legGeo = new THREE.CapsuleGeometry(.09, .32, 6, 10);
  const armL = new THREE.Mesh(armGeo, cloth); armL.position.y = -.18; upperArmL.add(armL); const armR = new THREE.Mesh(armGeo, cloth); armR.position.y = -.18; upperArmR.add(armR);
  const foreL = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .24, 6, 10), trim); foreL.position.y = -.18; forearmL.add(foreL); const foreR = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .24, 6, 10), trim); foreR.position.y = -.18; forearmR.add(foreR);
  const legL = new THREE.Mesh(legGeo, cloth); legL.position.y = -.21; thighL.add(legL); const legR = new THREE.Mesh(legGeo, cloth); legR.position.y = -.21; thighR.add(legR);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(.12, .08, .22), prop); boot.position.set(0, -.42, .035); shinL.add(boot); const bootR = boot.clone(); shinR.add(bootR);
  for (const node of [torso,belt,headMesh,cap,armL,armR,foreL,foreR,legL,legR,boot,bootR]) { node.castShadow = true; node.receiveShadow = true; }
  group.add(root);
  const skeleton = new THREE.Skeleton([root, hip, spine, chest, neck, head, upperArmL, forearmL, upperArmR, forearmR, thighL, shinL, thighR, shinR]); group.userData.skeleton = skeleton; group.userData.bones = { root, hip, spine, chest, neck, head, upperArmL, forearmL, upperArmR, forearmR, thighL, shinL, thighR, shinR };
  group.userData.mixer = new THREE.AnimationMixer(group);
  const times = [0, .35, .7, 1.05, 1.4]; const tracks = [new THREE.NumberKeyframeTrack(`${upperArmL.name}.rotation[z]`, times, [.12, .55, .12, -.2, .12]), new THREE.NumberKeyframeTrack(`${upperArmR.name}.rotation[z]`, times, [-.12, -.2, -.12, .5, -.12]), new THREE.NumberKeyframeTrack(`${forearmL.name}.rotation[x]`, times, [.15, -.1, .18, -.1, .15]), new THREE.NumberKeyframeTrack(`${head.name}.rotation[y]`, times, [0, .14, 0, -.13, 0]), new THREE.NumberKeyframeTrack(`${thighL.name}.rotation[x]`, times, [0, .1, 0, -.1, 0]), new THREE.NumberKeyframeTrack(`${thighR.name}.rotation[x]`, times, [0, -.1, 0, .1, 0])];
  const clip = new THREE.AnimationClip(`${actionName}_gesture`, 1.4, tracks); const action = group.userData.mixer.clipAction(clip); action.play(); group.userData.action = action; group.userData.actionName = actionName; return group;
}

class NPCScheduler {
  constructor(THREE, scene) { this.THREE = THREE; this.scene = scene; this.agents = []; this.nearActors = []; this.farMesh = null; this.fixedStep = 1 / 30; this.accumulator = 0; this.cursor = 0; this.maxUpdatesPerStep = 18; this.clockTick = 0; }
  build() {
    const { THREE } = this; const farGeometry = new THREE.CapsuleGeometry(.08, .28, 4, 8); const farMaterial = new THREE.MeshStandardMaterial({ color: 0x6c8474, roughness: .96, metalness: 0 }); this.farMesh = new THREE.InstancedMesh(farGeometry, farMaterial, 120); this.farMesh.castShadow = true; this.scene.add(this.farMesh);
    const dummy = new THREE.Object3D(); for (let i = 0; i < 120; i++) { const angle = (i / 120) * Math.PI * 2; const radius = 2.4 + (i % 9) * .62; const agent = { id: i, zone: i % 3, phase: i * .37, position: new THREE.Vector3(Math.cos(angle) * radius, .3, Math.sin(angle) * radius), speed: .12 + (i % 5) * .025, near: i < 6 }; this.agents.push(agent); dummy.position.copy(agent.position); dummy.scale.setScalar(i < 6 ? .2 : .55); dummy.updateMatrix(); this.farMesh.setMatrixAt(i, dummy.matrix); }
    this.farMesh.instanceMatrix.needsUpdate = true;
    const palettes = [{ cloth:0xa9513c, trim:0xd4ad75, prop:0x5e3f2d }, { cloth:0x425f57, trim:0xc8916b, prop:0x3f4b41 }, { cloth:0x5b5544, trim:0xb89b67, prop:0x3b3e38 }];
    for (let i = 0; i < 6; i++) { const actor = createHumanoid(THREE, `near_${i}`, palettes[i % palettes.length], i % 2 ? 'call' : 'observe'); actor.position.copy(this.agents[i].position); actor.position.y = 0; actor.scale.setScalar(.95 + (i % 3) * .06); this.scene.add(actor); this.nearActors.push(actor); }
  }
  update(delta, camera) {
    this.accumulator += Math.min(delta, .08); while (this.accumulator >= this.fixedStep) { this.accumulator -= this.fixedStep; this.step(camera); }
    for (const actor of this.nearActors) actor.userData.mixer.update(delta); this.clockTick += delta;
  }
  step(camera) {
    const { THREE } = this; const dummy = new THREE.Object3D(); for (let n = 0; n < this.maxUpdatesPerStep; n++) { const agent = this.agents[this.cursor]; this.cursor = (this.cursor + 1) % this.agents.length; const dist = agent.position.distanceTo(camera.position); const isNear = dist < 4.5; agent.position.x += Math.cos(this.clockTick * agent.speed + agent.phase) * .004; agent.position.z += Math.sin(this.clockTick * agent.speed * 1.3 + agent.phase) * .004; dummy.position.copy(agent.position); dummy.scale.setScalar(isNear ? .2 : dist < 9 ? .55 : .85); dummy.rotation.y = Math.sin(this.clockTick + agent.phase) * .2; dummy.updateMatrix(); this.farMesh.setMatrixAt(agent.id, dummy.matrix); }
    this.farMesh.instanceMatrix.needsUpdate = true; const nearCount = this.nearActors.length; npcCount.textContent = `${nearCount} / ${this.agents.length} 活跃 · 固定步长 30Hz`;
  }
}

function setupScene(THREE, manifest) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x172521); scene.fog = new THREE.FogExp2(0x263b34, .045); const camera = new THREE.PerspectiveCamera(45, 1, .1, 80); camera.position.set(4.8, 3.0, 6.4); camera.lookAt(0, 1.1, 0);
  scene.add(new THREE.HemisphereLight(0xd9d6bd, 0x24362f, 2.2)); const sun = new THREE.DirectionalLight(0xffd9a6, 3.4); sun.position.set(-4, 8, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); scene.add(sun);
  const groundMaterial = new THREE.MeshPhysicalMaterial({ color: 0x8f795f, roughness: .91, metalness: .02, clearcoat: .08 }); const ground = new THREE.Mesh(new THREE.PlaneGeometry(32, 32, 48, 48), groundMaterial); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const riverMaterial = new THREE.MeshPhysicalMaterial({ color: 0x426b69, roughness: .24, metalness: .08, transmission: .08, clearcoat: .42, clearcoatRoughness: .22 }); const river = new THREE.Mesh(new THREE.PlaneGeometry(16, 4, 32, 16), riverMaterial); river.rotation.x = -Math.PI / 2; river.position.set(0, .01, -3.2); scene.add(river);
  const bridgeMaterial = new THREE.MeshStandardMaterial({ color: 0xb0805e, roughness: .72, metalness: .01 }); const bridge = new THREE.Mesh(new THREE.TorusGeometry(2.5, .22, 12, 64, Math.PI), bridgeMaterial); bridge.rotation.z = Math.PI; bridge.rotation.x = Math.PI / 2; bridge.position.set(0, 1.08, -1.4); bridge.castShadow = true; scene.add(bridge);
  const scheduler = new NPCScheduler(THREE, scene); scheduler.build();
  const audioAnchor = new THREE.Object3D(); audioAnchor.position.set(0, 1.2, -1.4); scene.add(audioAnchor);
  return { renderer, scene, camera, scheduler, audioAnchor, manifest, mixers: scheduler.nearActors.map(actor => actor.userData.mixer) };
}

async function readManifest() { try { const response = await fetch('./assets/manifest.json', { cache: 'no-store' }); if (!response.ok) throw new Error(`manifest ${response.status}`); return await response.json(); } catch (error) { console.warn('Asset manifest unavailable', error); return { characters: [], materials: [], animations: [], audio: [] }; } }

function updateAssetReadout(manifest) { const count = key => Array.isArray(manifest[key]) ? manifest[key].length : 0; assetCount.textContent = `${count('characters')} 个角色 · ${count('materials')} 套材质 · ${count('audio')} 条声音`; }

async function enableAudio() {
  if (state.audio) { await state.audio.context.resume(); return; }
  if (!state.scene || !state.camera || !state.modules) return;
  const { THREE } = state.modules; const listener = new THREE.AudioListener(); state.camera.add(listener); const context = listener.context; await context.resume(); const sampleRate = context.sampleRate; const buffer = context.createBuffer(1, sampleRate * 2, sampleRate); const data = buffer.getChannelData(0); for (let i = 0; i < data.length; i++) { const t = i / sampleRate; data[i] = (Math.random() * 2 - 1) * .018 * (1 - t / 2) + Math.sin(t * 2 * Math.PI * 220) * .004; }
  const positional = new THREE.PositionalAudio(listener); positional.setBuffer(buffer); positional.setRefDistance(3.2); positional.setRolloffFactor(1.6); positional.setDistanceModel('inverse'); positional.setLoop(true); positional.setVolume(.34); positional.play(); state.audio = { listener, context, positional }; state.audioAnchor.add(positional); audioButton.textContent = '空间音频已开启'; audioButton.style.borderColor = 'rgba(157,187,133,.75)'; setStatus('WebGL PBR · 空间声场已开启', 'ready');
}

function resize() { if (!state.renderer || !state.camera) return; const width = canvas.clientWidth || 800; const height = canvas.clientHeight || 500; state.renderer.setSize(width, height, false); state.camera.aspect = width / height; state.camera.updateProjectionMatrix(); }

function frame() { if (!state.opened || !state.renderer) { state.animating = false; return; } const delta = state.clock.getDelta(); state.scheduler.update(delta, state.camera); for (const mixer of state.mixers) mixer.update(delta); state.renderer.render(state.scene, state.camera); requestAnimationFrame(frame); }

async function open() {
  state.opened = true;
  if (state.initialized) { resize(); if (!state.animating) { state.animating = true; state.clock.start(); requestAnimationFrame(frame); } return; }
  setStatus('正在加载 Three.js、GLTFLoader 和资产清单…');
  try {
    state.modules = await loadRuntimeModules(); const manifest = await readManifest(); state.manifest = manifest; const runtime = setupScene(state.modules.THREE, manifest); Object.assign(state, runtime); state.clock = new state.modules.THREE.Clock(); state.initialized = true; updateAssetReadout(manifest); pipelineReadout.textContent = 'WebGL PBR · GLTFLoader · LOD'; animationReadout.textContent = '近景骨骼 · 呼吸与手势'; setStatus('3D 运行时已就绪 · 6 个近景骨骼角色', 'ready'); resize(); state.resizeObserver = new ResizeObserver(resize); state.resizeObserver.observe(canvas.parentElement); state.animating = true; requestAnimationFrame(frame);
  } catch (error) { setStatus('3D 依赖未加载 · 保留资产接口', 'error'); fallbackCanvas('Three.js CDN 或 GLTFLoader 未能加载。请联网后重试，或把依赖放入本地 vendor/。'); }
}

function close() { state.opened = false; if (state.audio?.context?.state === 'running') state.audio.context.suspend(); }

window.QMScroll3D = { open, close, enableAudio, loadAuthorisedAsset: async url => { if (!state.modules) await loadRuntimeModules(); const loader = new state.modules.GLTFLoader(); return loader.loadAsync(url); } };
audioButton.addEventListener('click', () => { enableAudio().catch(error => { console.warn('Spatial audio unavailable', error); setStatus('空间音频不可用 · 需要用户手势或浏览器权限', 'error'); }); });
