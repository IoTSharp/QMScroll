import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from './vendor/three.module.min.js';
import { makeActor } from './costume.js';
import { makeHead } from './heads.js';
import { buildQuay } from './architecture.js';

const read = file => readFileSync(new URL(file,import.meta.url));
const manifest = JSON.parse(read('assets/manifest.json'));
const html = read('index.html').toString();
const sceneModule = read('scene3d.js').toString();
const deadline = Date.now()+8000;
function checkBudget() {
  assert.ok(Date.now()<deadline, 'Scene checks exceeded 8 seconds');
}

assert.equal(manifest.images.length,6);
for (const asset of manifest.images) {
  checkBudget();
  const bytes = read(asset.path);
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),asset.width,asset.id);
  assert.equal(bytes.readUInt32BE(20),asset.height,asset.id);
  assert.ok(read(asset.prompt).length>100,asset.prompt);
}
assert.equal(manifest.materials.length,8);
const textures = {faces:new T.Texture()};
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
assert.ok(quay.children.length>0 && quay.children.length<64);
let total = 0;
for (const mesh of quay.children) {
  checkBudget();
  assert.ok(mesh.isInstancedMesh);
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite),mesh.name);
  total += mesh.count;
  geometry(mesh);
}
assert.equal(manifest.characters.length,3);
for (const {id} of manifest.characters) {
  checkBudget();
  const head = makeHead(T,id,textures);
  const actor = makeActor(T,id,head,textures);
  const initial = head.getWorldPosition(new T.Vector3());
  assert.ok(initial.y>1.5 && initial.y<1.7);
  actor.userData.mixer.update(.75);
  const neck = actor.getObjectByName(id+'_neck');
  assert.ok(neck.isBone && Math.abs(neck.rotation.y)>.001,id+' gesture');
  actor.traverse(part=>{ if (part.isMesh) geometry(part); });
  const extent = new T.Box3().setFromObject(actor,true);
  assert.ok(extent.max.y>1.6 && extent.max.y<2.15,id+' height including props');
}
const views = [...manifest.architecture.views,...manifest.characters.map(c=>c.id)];
for (const view of views) {
  assert.ok(html.includes('data-view="'+view+'"'),view);
  assert.ok(sceneModule.includes(view+':'),view);
}
console.log('OK',manifest.images.length,'images,',views.length,'views,',manifest.characters.length,'animated actors,',total,'instances in',quay.children.length,'batches.');
