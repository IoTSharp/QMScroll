import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from './vendor/three.module.min.js';
import { makeActor } from './costume.js';
import { makeHead } from './heads.js';
import { buildQuay } from './architecture.js';
import { buildCitizens } from './citizens.js';
import { floorAt, journey, land, move, tourDuration, tourPose, views as stops } from './navigation.js';

const read = file => readFileSync(new URL(file,import.meta.url));
const manifest = JSON.parse(read('assets/manifest.json'));
const html = read('index.html').toString();
const deadline = Date.now()+8000;
function checkBudget() {
  assert.ok(Date.now()<deadline, 'Scene checks exceeded 8 seconds');
}

assert.equal(manifest.images.length,8);
for (const asset of manifest.images) {
  checkBudget();
  const bytes = read(asset.path);
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),asset.width,asset.id);
  assert.equal(bytes.readUInt32BE(20),asset.height,asset.id);
  assert.ok(read(asset.prompt).length>100,asset.prompt);
}
assert.equal(manifest.materials.length,8);
const textures = {faces:new T.Texture(),women:new T.Texture(),travellers:new T.Texture()};
for (const mat of manifest.materials) {
  const image = manifest.images.find(item=>item.id===mat.atlas);
  assert.equal(image.width,image.height);
  assert.ok(image.width>=1252);
  assert.ok([0,1,2,3].includes(mat.quadrant));
  textures[mat.id] = new T.Texture();
}
assert.equal(new Set(manifest.materials.map(m=>m.atlas+m.quadrant)).size,8);

function geometry(mesh) {
  const g = mesh.geometry;
  for (const name of ['position','normal','uv']) {
    const attr = g.getAttribute(name);
    if (attr) assert.ok(attr.array.every(Number.isFinite),mesh.name+' '+name);
  }
  if (g.index) assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
}

const quay = buildQuay(T,new T.Scene(),textures);
assert.ok(quay.children.length>0 && quay.children.length<160);
let total = 0;
for (const mesh of quay.children) {
  checkBudget();
  if (mesh.name==='B093-waterway') {
    assert.ok(mesh.isMesh && mesh.geometry.attributes.position.count>0,mesh.name);
    assert.ok(mesh.position.y>0 && mesh.position.y<.02,mesh.name+' level');
    geometry(mesh);
    continue;
  }
  assert.ok(mesh.isInstancedMesh);
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite),mesh.name);
  total += mesh.count;
  geometry(mesh);
}
assert.deepEqual(quay.userData.waterway?.id,'B093');
assert.equal(quay.userData.waterway?.status,'局部复原');
assert.equal(manifest.characters.length,3);
for (const {id} of manifest.characters) {
  checkBudget();
  const head = makeHead(T,id,textures);
  const actor = makeActor(T,id,head,textures);
  const initial = head.getWorldPosition(new T.Vector3());
  assert.ok(initial.y>1.5 && initial.y<1.7);
  actor.userData.mixer.update(.75);
  actor.userData.updateCloth(.033,.75,.9);
  const neck = actor.getObjectByName(id+'_neck');
  assert.ok(neck.isBone && Math.abs(neck.rotation.y)>.001,id+' gesture');
  actor.traverse(part=>{ if (part.isMesh) geometry(part); });
  const extent = new T.Box3().setFromObject(actor,true);
  assert.ok(extent.max.y>1.6 && extent.max.y<2.15,id+' height including props');
}
const views = [...manifest.architecture.views,...manifest.characters.map(c=>c.id)];
for (const view of views) {
  assert.ok(html.includes('data-view="'+view+'"'),view);
  assert.ok(stops[view],view);
  const grounded=land(stops[view][1],quay.userData.obstacles);
  assert.notEqual(floorAt(grounded[0],grounded[2],quay.userData.obstacles),null);
}
assert.deepEqual(Object.keys(stops).sort(),views.slice().sort());
const obstacles=quay.userData.obstacles;
const routes=[
  [[-102,5],[-12,5],[-10,8.3],[-2,8.3],[1,5],[4,5],[4,97]],
  [[5.8,5],[5.8,-35]],[[-78,67],[93,67]],
  [[4,56],[9.22,56],[15,56]]
];
let walked=0;
for (const route of routes) {
  const [[x,z]]=route;
  const p=[x,1.62,z,0,0];
  for(const [tx,tz] of route.slice(1)) {
    const dist=Math.hypot(tx-p[0],tz-p[2]);
    p[3]=Math.atan2(tx-p[0],p[2]-tz);
    const n=Math.ceil(dist/.2);
    assert.ok(n<1000);
    for (let i=0;i<n;i++) {
      checkBudget();
      move(p,dist/n,0,0,true,obstacles);
    }
    assert.ok(Math.hypot(tx-p[0],tz-p[2])<.01,'Blocked near '+p+' going to '+[tx,tz]);
    assert.ok(Math.abs(p[1]-floorAt(tx,tz,obstacles)-1.62)<.001,'walk height near '+p);
    walked+=dist;
  }
}
assert.equal(floorAt(-15,-8,obstacles),null);
assert.equal(floorAt(5.8,-8.5,obstacles),2.5);
assert.equal(floorAt(14,40,obstacles),null);
assert.equal(floorAt(4,40,obstacles),0);
assert.equal(floorAt(9.22,56,obstacles),.122);
assert.equal(floorAt(12,56,obstacles),.26);
const flight=journey(stops.field[1],stops.gate[1]);
assert.ok(flight.sample(.5)[1]>10);
assert.deepEqual(tourPose(0),tourPose(-1));
assert.deepEqual(tourPose(tourDuration),tourPose(tourDuration+1));
const crowdScene=new T.Scene();
const crowd=buildCitizens(T,crowdScene,textures);
assert.ok(crowd.count>=100);
const camera=new T.PerspectiveCamera();
for(let frame=0;frame<=tourDuration*10;frame++) {
  checkBudget();
  const pose=tourPose(frame*.1);
  assert.ok(pose.every(Number.isFinite));
  if(pose[2]>37.4 && pose[2]<42.6 && pose[1]<6) {
    assert.ok(Math.abs(pose[0]-4)<1.82 && pose[1]<4.3,'Gate passage');
  }
  if(frame%30===0) {
    camera.position.set(...pose.slice(0,3));
    crowd.update(frame*.1,camera);
    crowdScene.traverse(obj=>{
      if(!obj.isInstancedMesh) return;
      assert.ok(obj.count<=obj.instanceMatrix.count);
      assert.ok(obj.instanceMatrix.array.every(Number.isFinite),obj.name);
    });
  }
}
console.log('OK',crowd.count,'citizens,',Math.round(walked),'m of walking,',tourDuration,'s flight path,',obstacles.length,'obstacles');
console.log('OK',manifest.images.length,'images,',views.length,'views,',manifest.characters.length,'animated actors,',total,'instances in',quay.children.length,'batches.');
