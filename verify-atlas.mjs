import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from './vendor/three.module.min.js';
import { buildQuay } from './architecture.js';
import { buildCitizens } from './citizens.js';
import { bounds, floorAt, bridgeHeight } from './navigation.js';
import { source, tileURL, roofMarks, quayRow, pendingBuildingReview, pendingBuildingIds } from './scroll-data.js';
import { highlights, makeAtlas, nearest, targetPose, snapshot } from './atlas.js';

const deadline=Date.now()+6000;
const budget=()=>assert.ok(Date.now()<deadline,'Atlas checks timed out');
const sample=process.argv.includes('--smoke');
const read=p=>readFileSync(new URL(p,import.meta.url));
const meta=JSON.parse(read('./assets/manifest.json')).scroll;
assert.equal(source.sha256,meta.sha256);
assert.equal(source.url,meta.source);
assert.equal(source.width,meta.width);
assert.equal(source.height,meta.height);
assert.ok(source.count<=24);
let width=0;
for(let i=0;i<(sample?1:source.count);i++){
  budget();
  const bytes=read(tileURL(i));
  assert.equal(bytes.toString('ascii',8,16),'WEBPVP8 ');
  const w=bytes.readUInt16LE(26)&16383,h=bytes.readUInt16LE(28)&16383;
  assert.equal(w/meta.scale,i===source.count-1?source.width-width:source.tile);
  assert.equal(h/meta.scale,source.height);
  width+=w/meta.scale;
}
if(!sample) assert.equal(width,source.width);
const scene=new T.Scene();
const quay=buildQuay(T,scene);
const {buildings,obstacles}=quay.userData;
const crowd=buildCitizens(T,scene,{women:new T.Texture(),travellers:new T.Texture()});
const rowers=crowd.people.filter(p=>p.activity==='row');
assert.equal(rowers.length,9,'three synchronized rowers per marked oar boat');
for(const id of ['S013','S018','S022']) {
  const crew=rowers.filter(p=>p.aboard===id);
  assert.equal(crew.length,3,id+' rower count');
  assert.equal(new Set(crew.map(p=>p.rowGroup)).size,1,id+' shared row group');
  assert.equal(new Set(crew.map(p=>p.rowPhase)).size,1,id+' synchronized row phase');
}
const activityCount=crowd.people.filter(p=>p.activity).length;
const entries=makeAtlas(buildings,crowd.people);
const ids=new Set(entries.map(r=>r.id));
assert.equal(entries.length,ids.size);
assert.ok(entries.length>300 && entries.length<2000);
const mapped=entries.filter(e=>e.pixel);
assert.equal(mapped.filter(e=>e.type==='B').length,roofMarks.length);
assert.equal(new Set(roofMarks.map(([n])=>n)).size,roofMarks.length);
assert.equal(new Set(mapped.filter(e=>e.type==='B').map(e=>e.pixel.join(','))).size,roofMarks.length);
assert.equal(mapped.filter(e=>e.evidence==='partial'&&e.note).length,6);
assert.equal(pendingBuildingIds.length,67,'67 buildings remain in review');
assert.equal(new Set(pendingBuildingIds).size,67,'pending building IDs are unique');
assert.deepEqual(entries.filter(e=>e.type==='B'&&!e.pixel).map(e=>e.id).sort(),[...pendingBuildingIds].sort());
assert.equal(pendingBuildingReview.flatMap(segment=>segment.ids).length,67,'review segments cover all pending buildings');
const riverReview=pendingBuildingReview.find(segment=>segment.id==='river-west');
assert.deepEqual(riverReview?.sourceTiles,[5]);
assert.equal(riverReview?.decision,'retain-pending');
assert.ok(riverReview?.next.includes('屋脊'));
const marketReview=pendingBuildingReview.find(segment=>segment.id==='market-rear');
assert.deepEqual(marketReview?.sourceTiles,[4,5]);
assert.equal(marketReview?.decision,'retain-pending');
assert.equal(mapped.filter(e=>e.type==='P').length,crowd.people.filter(p=>!p.route).length+3);
assert.deepEqual(mapped.filter(e=>e.uncertain).map(e=>e.id),['S002','S007','S010']);
assert.equal(new Set(mapped.map(e=>Math.floor(e.pixel[0]/source.tile))).size,12);
assert.equal(nearest(mapped,5.8,-8.5).id,'B029');
const indexed=new Map(entries.map(e=>[e.id,e]));
const exported=JSON.parse(JSON.stringify(snapshot(entries)));
// Verify upper-storey seats against the physical planks. The walkable
// street under those planks has a separate collision and height map.
const galleryBoards=quay.children.filter(m=>m.name.endsWith('/box/wood'));
function galleryBelow(x,y,z) {
  const matrix=new T.Matrix4();
  for(const mesh of galleryBoards) {
    budget();
    assert.ok(mesh.count<=60000);
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,matrix);
      const e=matrix.elements;
      if(Math.abs(e[13]+e[5]/2-y)>.001) continue;
      const dx=x-e[12], dz=z-e[14];
      if(Math.abs(dx*e[0]+dz*e[2])<.5*(e[0]**2+e[2]**2) &&
         Math.abs(dx*e[8]+dz*e[10])<.5*(e[8]**2+e[10]**2)) return true;
    }
  }
  return false;
}
assert.ok(galleryBelow(...indexed.get('G046').world));
assert.equal(exported.entries.length,entries.length);
assert.ok(exported.entries.every(e=>e.members?.every(id=>ids.has(id))??true));
assert.ok(exported.entries.every(e=>e.related?.every(id=>id!==e.id && ids.has(id))??true));
assert.deepEqual(quay.userData.waterway?.id,'B093');
assert.equal(indexed.get('B084').related.includes('G193'),true);
assert.equal(indexed.get('G193').members.length,3);
assert.deepEqual(indexed.get('G193').members.map(e=>e.activity),['exchange','receive','wait']);
assert.deepEqual(indexed.get('B046').review.sourceTiles,[5]);
assert.equal(indexed.get('B046').review.decision,'retain-pending');
assert.ok(quay.userData.palanquin?.shafts===2);
for(const id of ['G107','G113','G115','G122','G123']) {
  const members=indexed.get(id).members;
  assert.ok(members.some(member=>['carry','lead','load','escort'].includes(member.activity)),id+' procession activity');
}
assert.ok(highlights.every(id=>indexed.get(id).related.length>0));
assert.deepEqual(indexed.get('G014').pixel,[19478,202]);
assert.equal(indexed.get('G014').members.length,5);
assert.equal(indexed.get('G015').members.length,6);
assert.deepEqual(indexed.get('G045').members.map(e=>e.activity),['signal','brace']);
assert.deepEqual(entries.filter(e=>e.type==='P'&&e.aboard==='S017').map(e=>e.id).sort(),
  ['G045-1','G045-2','P003']);
assert.deepEqual(indexed.get('B032').world.map(x=>+x.toFixed(3)),[-4.075,4.659,20.5]);
assert.deepEqual(indexed.get('B163').world.map(x=>+x.toFixed(3)),[29.5,4.135,74.206]);
const markedPeople=mapped.filter(e=>e.type==='P');
for(const [i,a] of markedPeople.slice(0,sample?2:markedPeople.length).entries()){
  budget();
  for(const b of markedPeople.slice(0,i)) {
    const distance=Math.hypot(...a.world.map((v,k)=>v-b.world[k]));
    assert.ok(distance>=.5,a.id+' overlaps '+b.id);
    assert.notDeepEqual(a.pixel,b.pixel);
  }
}
assert.deepEqual(indexed.get('B030').pixel,[7012,334]);
assert.deepEqual(indexed.get('S017').pixel,[19980,564]);
assert.deepEqual(indexed.get('B031').pixel,[4870,556]);
for (let i=1;i<quayRow.length;i++) {
  const a=quayRow[i-1],b=quayRow[i];
  assert.ok(b.x-a.x>(b.width+a.width)/2+1);
}
for(const e of (sample?entries.slice(0,1):entries)) {
  budget();
  const {id,pixel,world:[x,y,z]}=e;
  assert.ok(x>=bounds.left&&x<=bounds.right&&z>=bounds.top&&z<=bounds.bottom&&Number.isFinite(y),id);
  if(pixel) {
    assert.ok(pixel[0]>=0&&pixel[0]<source.width&&pixel[1]>=0&&pixel[1]<source.height,id);
  } else assert.ok(e.type==='B'||e.type==='C',id);
  const flight=targetPose(e,false,obstacles);
  assert.ok(flight.every(Number.isFinite),id);
  const ground=targetPose(e,true,obstacles);
  const floor=floorAt(ground[0],ground[2],obstacles);
  assert.ok(floor!==null&&Math.abs(ground[1]-floor-1.62)<1e-6,id+' landing');
  if(e.building) {
    assert.equal(indexed.get(e.building).type,'B');
    assert.ok(galleryBelow(x,y,z),id+' gallery floor');
    assert.equal(ground[1],1.62,id+' lands on the street');
  } else if(e.type==='P'&&!e.aboard) {
    const height=floorAt(x,z,obstacles);
    assert.ok(height!==null&&Math.abs(y-height)<.05,id+' footing');
  }
  if(e.group) assert.ok(indexed.get(e.group)?.members.includes(e),id);
  if(e.aboard) {
    const ship=indexed.get(e.aboard);
    if(ship.id==='S017') {
      assert.equal(y,ship.world[1],id+' deck height');
      assert.ok(Math.abs(x-ship.world[0])<ship.length/2 && Math.abs(z-ship.world[2])<ship.width/2,id+' deck bounds');
    } else {
      assert.ok(ship.crewPositions?.some(position=>position.every((value,i)=>value===e.world[i])),
        id+' deck rower position');
    }
  }
  if(e.path) {
    assert.ok(e.path.length<=16);
    e.path.slice(1).forEach(([u,v],i)=>{
      const [a,b]=e.path[i];
      const n=Math.ceil(Math.hypot(u-a,v-b)*5);
      assert.ok(n>0&&n<1024);
      for(let j=0;j<=n;j++) {
        budget();
        assert.notEqual(floorAt(a+(u-a)*j/n,b+(v-b)*j/n,obstacles),null,id+' blocked');
      }
    });
  }
}
const moving=indexed.get('C1-01'), start=moving.world;
const palm=scene.getObjectByName('palm'),pointer=scene.getObjectByName('pointer');
const wrist=new T.Matrix4();
const heights=[];
for(const t of (sample?[0]:[0,.6,1.2,1.8,2.4,3])) {
  budget();
  crowd.update(t);
  assert.equal(scene.getObjectByName('lap').count,2);
  assert.equal(pointer.count,1);
  pointer.getMatrixAt(0,wrist);
  heights.push(wrist.elements[13]);
  let hands=0;
  assert.ok(palm.count<=activityCount*2);
  for(let i=0;i<palm.count;i++) {
    palm.getMatrixAt(i,wrist);
    const [x,y,z]=wrist.elements.slice(12,15);
    if(x<3.8 || z>0 || Math.abs(x-4.068)>.003) continue; // S017 rail hands only
    assert.ok(Math.abs(x-4.068)<.003 && Math.abs(y-bridgeHeight(z)-.913)<.003,'handrail');
    hands++;
  }
  assert.equal(hands,21);
}
if(!sample) assert.ok(Math.max(...heights)-Math.min(...heights)>.04,'pointing motion');
crowd.update(2,new T.PerspectiveCamera());
assert.notDeepEqual(start,moving.world);
console.log('Atlas',entries.length,'IDs,',mapped.length,'with source pixels,',
  Object.entries(Object.groupBy(mapped,e=>e.type)).map(([k,group])=>k+' '+group.length).join(', '));
