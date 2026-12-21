import { buildQuay } from './architecture.js';
import { makeActor } from './costume.js';
import { makeHead } from './heads.js';

const canvas = document.querySelector('#scene3d-canvas');
const status = document.querySelector('#stage3d-status');
const audioButton = document.querySelector('#enable-3d-audio');
const state = { opened: false, frame: 0, yaw: 0, pitch: 0, zoom: 1, view: 'quay' };

// Aim point and camera displacement, in metres. Shots share the same scene.
const views = {
  field:   [[-20,1.74,10.2], [7.85,.4,1.1], '草苫层层压住屋面，檐下的青布帘招呼着过路人。'],
  gate:    [[3.25,4.44,17], [.55,-1,-19.85], '穿过木梁承托的门洞，能看见城楼下的另一排铺面。'],
  quay:    [[.33,1.1,-1.1], [-.19,1.55,7.26], '酒肆临水，沿岸可见泊船的木桩和卸货的栈台。'],
  bridge:  [[5.35,1.08,-8.5], [-12.8,2.89,5.85], '上土桥以巨木交搭成拱，河中不立桥柱。'],
  shop:    [[-3.32,2.16,2.53], [8.3,.34,2.85], '从檐下看椽子和直棂窗，屋面由檐向脊渐陡。'],
  vendor:  [[-1.29,1.34,.37], [.61,.15,1.31], '赭衣小贩一手提壶，另一手向行人招呼。'],
  boatman: [[2.25,1.06,-8.46], [-.49,.14,1.91], '艄公两手握篙，竹笠下的视线朝向桥孔。'],
  porter:  [[.52,1.25,-.26], [-.39,.18,1.81], '货郎束紧腰带，提着编篮，衣襟掩向右侧。']
};

function pointCamera() {
  if (!state.camera) return;
  const { T, camera, view, yaw, pitch, zoom } = state;
  const [target, offset] = views[view];
  const aim = new T.Vector3(...target);
  const sun = state.sun;
  if (view==='gate' || view==='field') sun.target.position.copy(aim);
  else sun.target.position.set(0,0,-4);
  sun.position.set(8,12,view==='gate' ? -9 : 6).add(sun.target.position);
  state.renderer.shadowMap.needsUpdate = true;
  const orbit = new T.Spherical().setFromVector3(new T.Vector3(...offset));
  orbit.theta += view==='field' ? T.MathUtils.clamp(yaw,-.36,.75) : yaw;
  orbit.phi = T.MathUtils.clamp(orbit.phi + pitch, .47, 1.65);
  const far = ['gate','field','quay','shop','bridge'].includes(view);
  // Use the lens for zoom so a portrait viewport or zooming out never
  // moves the camera behind a tree, through the roof or into the wall.
  camera.zoom = 1 / (zoom * (camera.aspect < 1 ? (far ? 1.45 : 1.18) : 1));
  camera.updateProjectionMatrix();
  camera.position.setFromSpherical(orbit).add(aim);
  camera.position.y = Math.max(camera.position.y, .28);
  camera.lookAt(aim);
  state.reflectionDirty = true;
}

function selectView(key) {
  state.view = views[key] ? key : 'quay';
  state.yaw = state.pitch = 0;
  state.zoom = 1;
  document.querySelectorAll('[data-view]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.view === state.view);
  });
  if (state.camera) status.textContent = views[state.view][2];
  pointCamera();
}

function resize() {
  if (!state.renderer || !state.opened) return;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  state.renderer.setSize(width, height, false);
  state.camera.aspect = width / height;
  state.camera.updateProjectionMatrix();
  pointCamera();
}

function sliceAtlas(T, image, col, row) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 612;
  const size = image.width / 2;
  tile.getContext('2d').drawImage(image, col*size+7, row*size+7, size-14, size-14, 0,0,612,612);
  const texture = new T.CanvasTexture(tile);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

async function loadSurfaces(T) {
  const response = await fetch('./assets/manifest.json');
  if (!response.ok) throw new Error('未能读取素材清单');
  const manifest = await response.json();
  const loader = new T.TextureLoader();
  const atlases = {};
  await Promise.all(['materials','faces','masonry'].map(async id=>{
    const {path,width,height} = manifest.images.find(image=>image.id===id);
    const texture = await loader.loadAsync(path);
    if (texture.image.width!==width || texture.image.height!==height) throw new Error('图集尺寸变化，请核对贴图坐标 '+path);
    atlases[id] = texture;
  }));
  const {faces} = atlases;
  faces.colorSpace = T.SRGBColorSpace;
  const maps = {faces};
  for (const {id,atlas,quadrant} of manifest.materials) {
    maps[id] = sliceAtlas(T,atlases[atlas].image,quadrant%2,quadrant>>1);
  }
  const {earth,cloth,tile,thatch,earthwork,grass} = maps;
  thatch.repeat.set(6,1);
  earthwork.repeat.set(2,2);
  grass.repeat.set(1,7);
  atlases.masonry.dispose();
  earth.repeat.set(25,12);
  tile.repeat.set(5,1);
  cloth.repeat.set(2,2);
  atlases.materials.dispose();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fffcf4';
  ctx.fillRect(0,0,512,512);
  ctx.globalAlpha = .29;
  ctx.drawImage(earth.image,0,0,512,512);
  const plaster = new T.CanvasTexture(canvas);
  plaster.colorSpace = T.SRGBColorSpace;
  return {...maps,plaster};
}

function landscape(T, scene, surfaces) {
  const sky = document.createElement('canvas');
  sky.width = 2;
  sky.height = 256;
  const ctx = sky.getContext('2d');
  const gradient = ctx.createLinearGradient(0,0,0,256);
  gradient.addColorStop(0,'#a8bdc1');
  gradient.addColorStop(.58,'#f4dfbe');
  gradient.addColorStop(1,'#ccb995');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,2,256);
  scene.background = new T.CanvasTexture(sky);
  scene.background.colorSpace = T.SRGBColorSpace;
  scene.fog = new T.FogExp2(0xd8cbb3,.032);
  scene.add(new T.HemisphereLight(0xe7f2fc,0xc4ad98,1.74));
  const sun = new T.DirectionalLight(0xffe3b8,2.45);
  sun.position.set(8,12,2);
  sun.target.position.set(0,0,-4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.2,far:41});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .013;
  sun.shadow.bias = -.00018;
  scene.add(sun,sun.target);
  const floor = new T.MeshStandardMaterial({ color: 0xe5dbcd, map: surfaces.earth,
    bumpMap: surfaces.earth, bumpScale: .029, roughness: .96 });
  for (const z of [17,-34]) {
    const bank = new T.Mesh(new T.PlaneGeometry(68,38),floor);
    bank.rotation.x = -Math.PI / 2;
    bank.position.z = z;
    bank.receiveShadow = true;
    scene.add(bank);
  }
  const ripples = new T.PlaneGeometry(66,13,280,110);
  const points = ripples.attributes.position;
  for (let i=0; i<points.count; i++) {
    const x = points.getX(i), y = points.getY(i);
    points.setZ(i, .016*Math.sin(2*x+13*y)+.009*Math.sin(8*x-21*y)+.006*Math.cos(11*x+y));
  }
  ripples.computeVertexNormals();
  const water = new T.Mesh(ripples,new T.MeshPhysicalMaterial({
    color:0x59756a, roughness:.28, clearcoat:.6, clearcoatRoughness:.22
  }));
  water.rotation.x = -Math.PI/2;
  water.position.set(0,-1,-8.5);
  water.receiveShadow = true;
  scene.add(water);
  buildQuay(T,scene,surfaces);
  return {water,sun};
}

// Reflect the view in y = -1. Cache the half-resolution view between camera
// moves. Surface ripples run in the water shader without another scene pass.
function riverMirror(T, renderer, scene, camera, water) {
  const reflected = camera.clone();
  const target = new T.WebGLRenderTarget(640,360);
  const projection = new T.Matrix4();
  const clock = {value:0};
  water.material.onBeforeCompile = shader => {
    shader.uniforms.riverView = {value:target.texture};
    shader.uniforms.riverMatrix = {value:projection};
    shader.uniforms.riverTime = clock;
    shader.vertexShader = 'uniform mat4 riverMatrix; varying vec4 projected;\n' +
      shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        projected = riverMatrix * modelMatrix * vec4(transformed,1.);
      `);
    shader.fragmentShader = 'uniform sampler2D riverView; uniform float riverTime; varying vec4 projected;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 uvRiver = projected.xy/projected.w*.5+.5;
        float swell = sin(uvRiver.y*300.+riverTime+sin(uvRiver.x*24.));
        vec2 ripple = vec2(.002*swell,.006*swell+.003*sin(uvRiver.x*80.+riverTime));
        vec3 reflection = texture2D(riverView,uvRiver+ripple).rgb;
        float gleam = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        outgoingLight = mix(outgoingLight,reflection, .31+.42*gleam);
        #include <opaque_fragment>
      `);
  };
  return now=>{
    clock.value = now*.0015;
    if (!state.reflectionDirty) return;
    reflected.copy(camera);
    reflected.position.y = -2-camera.position.y;
    const direction = camera.getWorldDirection(new T.Vector3());
    direction.y *= -1;
    reflected.up.set(0,-1,0);
    reflected.lookAt(direction.add(reflected.position));
    reflected.updateMatrixWorld();
    projection.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    water.visible = false;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene,reflected);
      state.reflectionDirty = false;
    } finally {
      renderer.setRenderTarget(null);
      water.visible = true;
    }
  };
}

// Freeze two lower-detail poses, then share their cloth, hands and face
// geometry across the crowd. The plank height is shared with architecture.js.
function makeCrowd(T,scene,surfaces) {
  const colors = [0x5c7672,0x836754,0x87503b,0xa49373,0x40484a,0xb9aa90,0x425962];
  const crowd = [[],[]];
  const dummy = new T.Object3D();
  for (let i=0; i<23; i++) {
    const far = i>=14;
    const z = far ? -15.83 : -16.42+i*1.14;
    const x = far ? (i-18)*3.18 : Math.abs(z+8.5)<1.85 ? 5.12 : 5.8+Math.sin(i*3.75)*1.1;
    const y = far ? 0 : 2.5 * (1-((z+8.5)/9.9)**2);
    const s = .88+(i%5)*.033;
    const yaw = far ? Math.sin(i*3) : i%3===1 ? -1.56 : i%2 ? .13 : 3.11;
    dummy.position.set(x,y,z);
    dummy.rotation.set(0,yaw,0);
    dummy.scale.set(s*(.94+.08*Math.sin(i)),s,s);
    dummy.updateMatrix();
    crowd[i%4===1 ? 1 : 0].push({ matrix:dummy.matrix.clone(), color:new T.Color(colors[i%7]) });
  }
  for (const [x,z,angle,pose] of [[-.6,13.3,1,0],[4.7,15.15,-1.99,1],[2.7,18,3,0],
    [6.1,12.7,-.8,0],[6.72,13.48,-2,0],[1.9,12.83,1,0],[3.45,21.7,.42,0],
    [-19.84,11.43,1.49,1],[-18.15,10.88,-1.23,0]]) {
    dummy.position.set(x,0,z);
    dummy.rotation.set(0,angle,0);
    dummy.updateMatrix();
    crowd[pose].push({matrix:dummy.matrix.clone(),color:new T.Color(colors[Math.floor(Math.abs(x)*5)%7])});
  }
  for (const [pose,people] of crowd.entries()) {
    const role = pose ? 'vendor' : 'porter';
    const actor = makeActor(T,role,makeHead(T,role,surfaces,true),surfaces,true);
    actor.getObjectByName(role+'_neck').rotation.x = pose ? .31 : .06;
    actor.getObjectByName(role+'_leftArm').rotation.x = pose ? .55 : -.25;
    actor.getObjectByName(role+'_rightArm').rotation.x = pose ? -.36 : .21;
    actor.updateMatrixWorld();
    actor.traverse(part=>{
      if (!part.isMesh) return;
      const mesh = new T.InstancedMesh(part.geometry,part.material,people.length);
      mesh.castShadow = mesh.receiveShadow = true;
      people.forEach(({matrix,color},i)=>{
        mesh.setMatrixAt(i,new T.Matrix4().multiplyMatrices(matrix,part.matrixWorld));
        if (part.material.map===surfaces.cloth && part.material.vertexColors) mesh.setColorAt(i,color);
      });
      scene.add(mesh);
    });
  }
}

async function initialize() {
  const T = await import('three');
  const surfaces = await loadSurfaces(T);
  const scene = new T.Scene();
  const {water,sun} = landscape(T,scene,surfaces);
  makeCrowd(T,scene,surfaces);
  const actors = [
    ['vendor',-1.29,0,.37,.36], ['porter',.52,0,-.26,-.22], ['boatman',2.25,-.18,-8.5,-.34]
  ].map(([role,x,y,z,yaw])=>{
    const actor = makeActor(T,role,makeHead(T,role,surfaces),surfaces);
    actor.position.set(x,y,z);
    actor.rotation.y = yaw;
    scene.add(actor);
    return actor;
  });
  const camera = new T.PerspectiveCamera(40,1,.035,85);
  const renderer = new T.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  // Static architecture dominates shadow cost. Refresh the shadow atlas at
  // a lower rate than the camera and close character poses.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  Object.assign(state,{T,scene,actors,camera,renderer,sun,mirror:riverMirror(T,renderer,scene,camera,water)});
  new ResizeObserver(resize).observe(canvas.parentElement);
}

function frame(now) {
  if (!state.opened) return;
  const delta = Math.min((now - state.lastTime) / 1000,.09);
  if (delta >= 1/32) {
    state.lastTime = now;
    state.accumulator += delta;
    const steps = Math.min(3,Math.floor(state.accumulator * 30));
    state.accumulator -= steps / 30;
    for (const actor of state.actors) actor.userData.mixer.update(steps / 30);
    if (now - state.shadowTime > 180) {
      state.shadowTime = now;
      state.renderer.shadowMap.needsUpdate = true;
    }
    state.mirror(now);
    state.renderer.render(state.scene,state.camera);
  }
  state.frame = requestAnimationFrame(frame);
}

async function open(view='quay') {
  state.opened = true;
  selectView(view);
  try {
    state.pending ??= initialize();
    await state.pending;
    if (!state.opened || state.frame) return;
    resize();
    status.textContent = views[state.view][2];
    audioButton.disabled = false;
    state.accumulator = state.shadowTime = state.lastTime = 0;
    state.frame = requestAnimationFrame(frame);
  } catch (error) {
    state.pending = null;
    console.warn('3D scene unavailable',error);
    status.textContent = '无法载入三维场景，请检查 WebGL 2 和本地素材。仍可关闭此页继续看画。';
  }
}

async function toggleAudio() {
  if (!state.audio) {
    const { T, camera, scene } = state;
    const listener = new T.AudioListener();
    camera.add(listener);
    const sound = new T.PositionalAudio(listener);
    const ctx = listener.context;
    const buffer = ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let wave = 0;
    for (let i=0;i<channel.length;i++) {
      wave = wave*.968 + (Math.random()-.5)*.037;
      channel[i] = wave*(.65+.23*Math.sin(i/channel.length*Math.PI*6));
    }
    sound.setBuffer(buffer);
    sound.position.set(0,.6,-4);
    sound.setRefDistance(5);
    sound.setLoop(true);
    scene.add(sound);
    state.audio = sound;
  }
  const sound = state.audio;
  if (sound.isPlaying) sound.pause();
  else {
    await sound.context.resume();
    if (state.opened && !sound.isPlaying) sound.play();
  }
  audioButton.textContent = sound.isPlaying ? '关闭水声' : '开启水声';
}

function close() {
  state.opened = false;
  cancelAnimationFrame(state.frame);
  state.frame = 0;
  if (state.audio?.isPlaying) state.audio.pause();
  audioButton.textContent = '开启水声';
}

canvas.addEventListener('pointerdown',event=>{
  canvas.setPointerCapture(event.pointerId);
  state.drag = [event.clientX,event.clientY,state.yaw,state.pitch];
});
canvas.addEventListener('lostpointercapture',()=>{ state.drag=null; });
canvas.addEventListener('pointermove',event=>{
  if (!state.drag) return;
  const [x,y,yaw,pitch] = state.drag;
  state.yaw = Math.max(-1.22,Math.min(1.22,yaw+(x-event.clientX)*.006));
  state.pitch = pitch+(y-event.clientY)*.005;
  pointCamera();
});
canvas.addEventListener('wheel',event=>{
  event.preventDefault();
  state.zoom = Math.min(1.38,Math.max(.44,state.zoom*Math.exp(event.deltaY*.001)));
  pointCamera();
},{passive:false});
canvas.addEventListener('dblclick',()=>selectView(state.view));
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>selectView(button.dataset.view)));
audioButton.addEventListener('click',()=>toggleAudio().catch(()=>{status.textContent='浏览器未能开启空间音频。';}));
window.QMScroll3D = {open, close, enableAudio:toggleAudio, async loadAuthorisedAsset(url) {
  const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
  return new GLTFLoader().loadAsync(url);
}};
