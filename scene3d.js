import { buildCitizens } from './citizens.js';
import { begin, end, updateCamera, position, setupAtlas, updateAtlas } from './roam.js';
import { buildQuay } from './architecture.js';
import { makeActor } from './costume.js';
import { makeHead } from './heads.js';
import { actors as cast } from './figures.js';

const canvas = document.querySelector('#scene3d-canvas');
const status = document.querySelector('#stage3d-status');
const audioButton = document.querySelector('#enable-3d-audio');
const state = {opened:false,frame:0,seconds:0};

function resize() {
  if (!state.renderer || !state.opened) return;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  state.renderer.setSize(width, height, false);
  state.camera.aspect = width / height;
  state.camera.updateProjectionMatrix();
  if (state.opened) state.reflectionDirty = updateCamera(0,performance.now(),true);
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
  await Promise.all(['materials','faces','women','travellers','masonry'].map(async id=>{
    const {path,width,height} = manifest.images.find(image=>image.id===id);
    const texture = await loader.loadAsync(path);
    if (texture.image.width!==width || texture.image.height!==height) throw new Error('图集尺寸变化，请核对贴图坐标 '+path);
    atlases[id] = texture;
  }));
  const {faces,women,travellers} = atlases;
  faces.colorSpace = women.colorSpace = travellers.colorSpace = T.SRGBColorSpace;
  const maps = {faces,women,travellers};
  for (const {id,atlas,quadrant} of manifest.materials) {
    maps[id] = sliceAtlas(T,atlases[atlas].image,quadrant%2,quadrant>>1);
  }
  const {earth,cloth,tile,thatch,earthwork,grass} = maps;
  thatch.repeat.set(6,1);
  earthwork.repeat.set(2,2);
  grass.repeat.set(1,7);
  atlases.masonry.dispose();
  earth.repeat.set(84,38);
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

// Soil, trampled paths and vegetation share the same world coordinates as
// the architecture. Vertex weights feather the roadside rather than placing
// a second flat road or grass plane on top of the pavement.
// Preserve 2 m sampling in town, but stretch the low relief off the map.
function landscapeX(x) {
  const d=Math.abs(x);
  return Math.sign(x)*(d<=112 ? d : 112+(d-112)*208/32);
}
function buildBanks(T, scene, surfaces) {
  const material=new T.MeshStandardMaterial({map:surfaces.earth,roughness:.96});
  material.onBeforeCompile=shader=>{
    shader.uniforms.meadow={value:surfaces.grass};
    shader.vertexShader='attribute float growth; varying float verge; varying vec2 landUV;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        verge=growth;
        landUV=position.xy;
      `);
    shader.fragmentShader='uniform sampler2D meadow; varying float verge; varying vec2 landUV;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 soil=texture2D(map,landUV*.34).rgb;
        vec3 grass=texture2D(meadow,landUV*.43).rgb;
        float noise=sin(landUV.x*.58+landUV.y*.33)+sin(landUV.y*1.13);
        float patchiness=texture2D(map,landUV*.009).g-.33;
        float cover=smoothstep(.12,.96,verge+noise*.035+(grass.g-.32)*.26);
        diffuseColor.rgb *= mix(soil*vec3(.83,.81,.78),grass*vec3(.74,.68,.56),cover);
        diffuseColor.rgb *= .98+.54*patchiness;
      `);
  };
  for (const sign of [-1,1]) {
    const g=new T.PlaneGeometry(288,320,144,72);
    const coords=g.attributes.position;
    const weights=new Float32Array(coords.count);
    const centre=sign===1?158:-175;
    for(let i=0;i<coords.count;i++) {
      const x=landscapeX(coords.getX(i));
      const d=sign===1 ? 160-coords.getY(i) : 160+coords.getY(i);
      const span=d<=240 ? d*.45 : 108+(d-240)*2.65;
      const z=(sign===1?-2:-15)+sign*span;
      coords.setX(i,x);
      coords.setY(i,centre-z);
      const road=Math.min(Math.abs(x-(sign===1?4:5.8)),
        Math.abs(z-5),Math.abs(z-67),Math.abs(z+16),Math.abs(z-1));
      const border=Math.max(Math.abs(x)-102,z-99,-z-54);
      const meadow=(x< -33 && z<37) || border>1;
      const garden=(z>17 && Math.abs(x-4)>14 && Math.abs(z-40)>3.2) || z< -27;
      const broken=.16*Math.sin(x*.64+z*.35)+.13*Math.cos(x*.32-z*.4);
      const base=meadow ? .93 : garden ? .52 : .1;
      weights[i]=Math.min(1,Math.max(0,Math.min(base+broken,(road-1.3)*.36)+Math.max(0,border)*.05));
      if(border>14) {
        const hill=Math.sin(x*.063+z*.037)*.47+Math.cos(z*.109-x*.024)*.29;
        coords.setZ(i,-.18+Math.min(10,(border-14)*.082)*(.96+hill));
      }
    }
    g.setAttribute('growth',new T.BufferAttribute(weights,1));
    g.computeVertexNormals();
    const bank=new T.Mesh(g,material);
    bank.position.z=centre;
    bank.rotation.x=-Math.PI/2;
    bank.receiveShadow=true;
    scene.add(bank);
  }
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
  scene.fog = new T.FogExp2(0xdbcdb4,.014);
  scene.add(new T.HemisphereLight(0xf0f6ff,0xc4ad98,1.94));
  const sun = new T.DirectionalLight(0xffe3b8,2.45);
  sun.position.set(8,12,2);
  sun.target.position.set(0,0,-4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:.2,far:84});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .013;
  sun.shadow.bias = -.00018;
  scene.add(sun,sun.target);
  buildBanks(T,scene,surfaces);
  const ripples = new T.PlaneGeometry(288,13,360,54);
  const points = ripples.attributes.position;
  for (let i=0; i<points.count; i++) {
    const x = landscapeX(points.getX(i)), y = points.getY(i);
    points.setX(i,x);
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
  const town=buildQuay(T,scene,surfaces);
  return {water,sun,town};
}

// Reflect the view in y = -1. Cache the half-resolution view between camera
// moves. Surface ripples run in the water shader without another scene pass.
function riverMirror(T, renderer, scene, camera, water) {
  const reflected = camera.clone();
  const target = new T.WebGLRenderTarget(512,288);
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
  let lastMirror=0;
  return now=>{
    clock.value = now*.0015;
    if ((!state.reflectionDirty && now-lastMirror<670) || now-lastMirror<112) return;
    if (Math.abs(camera.position.z+8.5)>44 && camera.position.y<15) return;
    lastMirror=now;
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

async function initialize() {
  const T = await import('three');
  const surfaces = await loadSurfaces(T);
  const scene = new T.Scene();
  const {water,sun,town} = landscape(T,scene,surfaces);
  const citizens=buildCitizens(T,scene,surfaces);
  const actors = cast.map(([role,x,y,z,yaw])=>{
    const actor = makeActor(T,role,makeHead(T,role,surfaces),surfaces);
    actor.position.set(x,y,z);
    actor.rotation.y = yaw;
    scene.add(actor);
    return actor;
  });
  const camera = new T.PerspectiveCamera(53,1,.055,480);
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
  setupAtlas(T,camera,town.userData.buildings,citizens.people);
  Object.assign(state,{T,scene,actors,camera,renderer,sun,town,citizens,mirror:riverMirror(T,renderer,scene,camera,water)});
  new ResizeObserver(resize).observe(canvas.parentElement);
}


function updateLighting() {
  const {scene,camera,sun,renderer}=state;
  const height=camera.position.y;
  scene.fog.density=.018/(1+height*.067);
  const reach=Math.min(130,20+height*.81);
  const lightCam=sun.shadow.camera;
  Object.assign(lightCam,{left:-reach,right:reach,top:reach,bottom:-reach,far:reach*4.8});
  lightCam.updateProjectionMatrix();
  const dir=camera.getWorldDirection(sun.target.position);
  dir.multiplyScalar(Math.min(30,8+height*.46)).add(camera.position);
  dir.y=0;
  sun.position.set(-reach*.95,reach*1.5,-reach*.72).add(dir);
  sun.shadow.normalBias=.013+reach*.0004;
  renderer.shadowMap.needsUpdate=true;
}

function frame(now) {
  if (!state.opened) return;
  const delta=Math.min((now-state.lastTime)*.001,.15);
  if(delta>=1/40) {
    state.lastTime=now;
    state.seconds+=delta;
    state.accumulator+=delta;
    const steps=Math.min(5,Math.floor(state.accumulator*30));
    state.accumulator-=steps/30;
    state.reflectionDirty=updateCamera(delta,now)||state.reflectionDirty;
    const wind=.45+.24*Math.sin(state.seconds*1.46);
    for (const actor of state.actors) {
      const distance2=actor.position.distanceToSquared(state.camera.position);
      actor.visible=distance2<55**2;
      if (!actor.visible) continue;
      actor.userData.mixer.update(steps/30);
      if(distance2<16**2) actor.userData.updateCloth(delta,state.seconds,wind);
    }
    state.citizens.update(state.seconds,state.camera);
    if (now-state.shadowTime>240 || state.shadowTime===0) {
      state.shadowTime=now;
      updateLighting();
    }
    state.mirror(now);
    state.renderer.render(state.scene,state.camera);
    updateAtlas(now);
    state.drawn=(state.drawn??0)+1;
  }
  state.frame=requestAnimationFrame(frame);
}

async function open(view='aerial') {
  state.opened=true;
  const shell=canvas.closest('.stage3d-shell');
  shell.classList.add('loading');
  try {
    state.pending ??= initialize();
    await state.pending;
    if (!state.opened) return;
    begin(state.camera,state.town.userData.obstacles,view);
    resize();
    audioButton.disabled=false;
    state.shadowTime=state.accumulator=0;
    state.lastTime=performance.now()-34;
    if(!state.frame) frame(performance.now());
    shell.classList.remove('loading');
  } catch(error) {
    state.pending=null;
    console.warn('3D scene unavailable',error);
    status.style.opacity=1;
    status.textContent='无法载入三维场景，请检查 WebGL 2 和本地素材。可打开画卷图鉴继续看画。';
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
  audioButton.setAttribute('aria-pressed',sound.isPlaying);
  audioButton.setAttribute('aria-label',sound.isPlaying ? '关闭水声' : '开启水声');
}

function close() {
  state.opened = false;
  cancelAnimationFrame(state.frame);
  state.frame = 0;
  if (state.audio?.isPlaying) state.audio.pause();
  audioButton.setAttribute('aria-pressed',false);
  audioButton.setAttribute('aria-label','开启水声');
  end();
}

audioButton.addEventListener('click',()=>toggleAudio().catch(()=>{status.textContent='浏览器未能开启空间音频。';}));
function rendering() {
  const info=state.renderer?.info.render;
  return {frames:state.drawn??0,calls:info?.calls,triangles:info?.triangles,
    width:canvas.width,height:canvas.height};
}
window.QMScroll3D = {open, close, position, rendering, enableAudio:toggleAudio, async loadAuthorisedAsset(url) {
  const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
  return new GLTFLoader().loadAsync(url);
}};
