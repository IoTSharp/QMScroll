import assert from 'node:assert/strict';
import * as T from './vendor/three.module.min.js';
import {makeHead} from './heads.js';

const start=Date.now();
const checkBudget=()=>assert.ok(Date.now()-start<4000,'Face checks exceeded 4 s');
const maps={faces:new T.Texture(),cloth:new T.Texture()};
const camera=new T.PerspectiveCamera();
const samples=[
  // role, pupils, eye line, nostrils, lip seam, width factor
  ['vendor',270,464,300,444,530,.965],
  ['boatman',992,1190,295,435,525,1],
  ['porter',1713,1914,299,437,531,1.025]
];

function checkMesh(geometry,limit) {
  checkBudget();
  const p=geometry.attributes.position;
  assert.ok(p.count<=limit);
  const index=geometry.index.array;
  assert.ok(index.length<6*p.count);
  assert.ok(index.every(i=>i<p.count));
  for (const a of Object.values(geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
  // Every directed triangle edge should be opposed by exactly one other.
  const edges=new Set();
  for(let i=0;i<index.length;i++) {
    if(i%4096===0) checkBudget();
    const a=index[i], b=index[i%3===2 ? i-2 : i+1];
    assert.notEqual(a,b);
    const key=a*p.count+b;
    assert.ok(!edges.has(key),'duplicate oriented edge');
    if(!edges.delete(b*p.count+a)) edges.add(key);
  }
  assert.equal(edges.size,0,'open surface');
}

function checkFace(geometry,column,limit) {
  checkMesh(geometry,limit);
  const {uv}=geometry.attributes;
  for(let i=0;i<uv.count;i++) {
    assert.equal(Math.floor(uv.getX(i)*3),column,'portrait crossing');
    assert.ok(uv.getY(i)>0 && uv.getY(i)<1);
  }
}

for(const [column,[role,left,right,y,nose,mouth,width]] of samples.entries()) {
  const crowd=makeHead(T,role,maps,true);
  checkFace(crowd.children[0].geometry,column,320);
  if(process.argv.includes('--smoke')) break;
  const head=makeHead(T,role,maps);
  const lod=head.getObjectByName(role+'_face');
  const [near,far]=lod.children;
  checkFace(near.geometry,column,20000);
  checkFace(far.geometry,column,1500);
  checkMesh(head.getObjectByName(role+'_ears').geometry,500);
  const {position:p,uv}=near.geometry.attributes;
  // Match the sculpt's physical features to the observed pixels in faces.png.
  for(const [x,height,u,v] of [[-31,0,left,y],[31,0,right,y],
    [0,-46,(left+right)/2,nose],[0,-71,(left+right)/2,mouth]]) {
    let best=Infinity, k=0;
    for(let i=0;i<p.count;i++) {
      if(p.getZ(i)<.04) continue;
      const error=Math.hypot(p.getX(i)*1000-width*x,p.getY(i)*1000-height);
      if(error<best) {best=error;k=i;}
    }
    assert.ok(best<1.5);
    assert.ok(Math.abs(uv.getX(k)*2172-u)<7);
    assert.ok(Math.abs((1-uv.getY(k))*724-v)<4);
  }
  for(const [z,close] of [[.8,true],[5,false],[3.9,false],[3,true]]) {
    camera.position.set(0,0,z);
    camera.updateMatrixWorld();
    lod.update(camera);
    assert.equal(near.visible,close);
    assert.equal(far.visible,!close);
  }
  checkBudget();
  console.log(role,near.geometry.index.count/3,far.geometry.index.count/3,
    crowd.children[0].geometry.index.count/3,'triangles (close, far, crowd)');
}
console.log('OK',Date.now()-start,'ms');
