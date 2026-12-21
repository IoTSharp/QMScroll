import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from './vendor/three.module.min.js';
import { buildQuay } from './architecture.js';
import { buildCitizens } from './citizens.js';
import { bounds, floorAt } from './navigation.js';
import { source, tileURL, roofMarks, quayRow } from './scroll-data.js';
import { makeAtlas, nearest, targetPose, snapshot } from './atlas.js';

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
const {buildings,obstacles}=buildQuay(T,scene).userData;
const crowd=buildCitizens(T,scene,{women:new T.Texture(),travellers:new T.Texture()});
const entries=makeAtlas(buildings,crowd.people);
const ids=new Set(entries.map(r=>r.id));
assert.equal(entries.length,ids.size);
assert.ok(entries.length>300 && entries.length<2000);
const mapped=entries.filter(e=>e.pixel);
assert.equal(mapped.filter(e=>e.type==='B').length,roofMarks.length);
assert.equal(mapped.filter(e=>e.type==='P').length,crowd.people.filter(p=>!p.route).length+3);
assert.deepEqual(mapped.filter(e=>e.uncertain).map(e=>e.id),['S002','S007','S010']);
assert.equal(new Set(mapped.map(e=>Math.floor(e.pixel[0]/source.tile))).size,12);
assert.equal(nearest(mapped,5.8,-8.5).id,'B029');
const indexed=new Map(entries.map(e=>[e.id,e]));
const exported=JSON.parse(JSON.stringify(snapshot(entries)));
assert.equal(exported.entries.length,entries.length);
assert.ok(exported.entries.every(e=>e.members?.every(id=>ids.has(id))??true));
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
  if(e.type==='P'&&!e.aboard&&e.view!=='boatman') {
    const height=floorAt(x,z,obstacles);
    assert.ok(height!==null&&Math.abs(y-height)<.05,id+' footing');
  }
  if(e.group) assert.ok(indexed.get(e.group)?.members.includes(e),id);
  if(e.aboard) assert.deepEqual(e.world,indexed.get(e.aboard).crew,id);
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
crowd.update(2,new T.PerspectiveCamera());
assert.notDeepEqual(start,moving.world);
console.log('Atlas',entries.length,'IDs,',mapped.length,'with source pixels,',
  Object.entries(Object.groupBy(mapped,e=>e.type)).map(([k,group])=>k+' '+group.length).join(', '));
