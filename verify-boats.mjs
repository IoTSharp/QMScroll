import assert from 'node:assert/strict';
import * as T from './vendor/three.module.min.js';
import { buildQuay } from './architecture.js';
import { boats } from './boats.js';
import { figures, actors } from './figures.js';
import { makeActor } from './costume.js';
import { bounds } from './navigation.js';

const deadline=Date.now()+5000;
const budget=()=>assert.ok(Date.now()<deadline,'Boat checks exceeded 5 seconds');
const vessels=process.argv.includes('--sample') ? boats.slice(0,1) : boats;
assert.ok(vessels.length>0 && vessels.length<=128);
const quay=buildQuay(T,new T.Scene());
const ids=new Set(), boxes=[];
const fixtures=[
  ...[-62,-30,44,66].map(x=>[x-1.51,x+1.51,-4.92,-2]),
  [-5,-1.18,-4.88,-2],
  // Open water beneath the single span. Only the stone ends obstruct boats.
  [3.8,7.8,-15,-14.32],[3.8,7.8,-2.68,-2]
];
const overlaps=([l,r,t,b],[ll,rr,tt,bb])=>l<rr && r>ll && t<bb && b>tt;
const matrix=new T.Matrix4();
const decks=quay.children.filter(mesh=>mesh.name.endsWith('/box/wood'));
function hasDeck(x,y,z,footing=false,plank=false) {
  for(const mesh of decks) {
    budget();
    assert.ok(mesh.count<=60000);
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,matrix);
      const e=matrix.elements;
      if(plank) {
        if(Math.abs(e[5]-.14)<.001 && Math.abs(e[0]-.219)<.001 &&
          Math.abs(e[12]-x)<.11 && Math.abs(e[14]-z)<e[10]/2 &&
          Math.abs(e[13]+e[5]/2-y)<.001) return true;
        continue;
      }
      const reach=footing && Math.abs(e[5]-.09)<.001 ? Math.abs(e[0])/2 : .001;
      if(Math.abs(e[12]-x)<reach && Math.abs(e[14]-z)<.001 &&
        Math.abs(e[13]+e[5]/2-y)<.001) return true;
    }
  }
  return false;
}

// Check the rendered bamboo, including its moving parent bone. The end
// below the waterline must remain outside the near gunwale throughout a stroke.
function checkPole(frames) {
  const [role,x,y,footZ,yaw]=actors.find(([role])=>role==='boatman');
  const {world:[cx,,z],length,width}=boats.find(b=>b.id==='S017');
  const wood=new T.Texture();
  const actor=makeActor(T,role,new T.Group(),{wood,cloth:new T.Texture()});
  actor.position.set(x,y,footZ);
  actor.rotation.y=yaw;
  const pole=actor.getObjectByName('boatman_spine').children.find(m=>m.material?.map===wood);
  const attr=pole.geometry.attributes.position;
  assert.ok(attr.count>0 && attr.count<2048);
  const vertex=new T.Vector3(),tip=new T.Vector3(),top=new T.Vector3();
  let clearance=Infinity;
  for(let frame=0;frame<frames;frame++) {
    budget();
    actor.userData.mixer.update(5.6/frames);
    actor.updateMatrixWorld(true);
    tip.y=Infinity;
    top.y=-Infinity;
    for(let i=0;i<attr.count;i++) {
      vertex.fromBufferAttribute(attr,i).applyMatrix4(pole.matrixWorld);
      if(vertex.y<tip.y) tip.copy(vertex);
      if(vertex.y>top.y) top.copy(vertex);
    }
    assert.ok(tip.y< -1 && tip.z>z+width/2 && top.z<z,'P003 working end');
    // Sample the pole where it crosses the rising cap rail on the bow.
    const point=vertex;
    for(let i=0;i<=32;i++) {
      point.copy(top).lerp(tip,i/32);
      const fraction=((point.x-cx)/(length/2))**4;
      if(Math.abs(point.z-z-(1.038-.594*fraction))<.141) {
        clearance=Math.min(clearance,point.y-(y+.212+.29*fraction+.056));
      }
    }
  }
  assert.ok(Number.isFinite(clearance)&&clearance>.02,'P003 pole clearance '+clearance);
  console.log('P003',frames,'pole positions, sampled minimum vertical margin',clearance.toFixed(3),'m');
}
checkPole(process.argv.includes('--sample')?1:56);

let previous=Infinity;
for(const vessel of vessels) {
  budget();
  const {id,pixel:[u,v],world:[x,y,z],yaw,length,width,kind,crew}=vessel;
  assert.ok(/^S\d{3}$/.test(id) && !ids.has(id),id);
  ids.add(id);
  assert.ok(u>=0 && u<38414 && v>=0 && v<1800 && u<previous,id+' pixel');
  previous=u;
  assert.ok(y>-1 && y<0 && length>width && width>0,id+' dimensions');
  const bridge=kind==='bridge';
  if(bridge) {
    assert.equal(id,'S017');
    assert.deepEqual(vessel.world,[-.6,-.18,-8.5]);
    assert.ok(x+length/2<=3.801 && width<=2.24,id+' bridge approach');
    assert.ok(hasDeck(x-.11,y,z) && hasDeck(x+.11,y,z),id+' planks');
    const [,px,py,pz]=actors.find(([role])=>role==='boatman');
    const workers=figures.filter(p=>p.aboard===id);
    assert.equal(workers.length,2);
    for(const p of [...workers,{id:'P003',x:px,y:py,z:pz}]) {
      budget();
      assert.ok(hasDeck(p.x,p.y,p.z,false,true),p.id+' over exposed planking');
    }
  } else assert.ok(hasDeck(x,y,z),id+' deck');
  if(crew) {
    assert.equal(kind,'oar');
    assert.deepEqual(crew,[x+3,y,z]);
    assert.ok(length/2-3>.98 && yaw===0,id+' crew');
    assert.ok(hasDeck(...crew,true),id+' crew footing');
    assert.ok(Array.isArray(vessel.crewPositions) && vessel.crewPositions.length===3,
      id+' three rowers');
    assert.deepEqual(vessel.crewPositions[1],crew,id+' center rower');
    for(const [i,position] of vessel.crewPositions.entries()) {
      budget();
      assert.equal(position.length,3,id+' rower '+i+' coordinates');
      assert.ok(Math.abs(position[0]-x)<length/2 && Math.abs(position[2]-z)<width/2,
        id+' rower '+i+' within deck');
      assert.ok(hasDeck(...position,true),id+' rower '+i+' footing');
      for(const other of vessel.crewPositions.slice(0,i)) {
        assert.ok(Math.hypot(position[0]-other[0],position[2]-other[2])>.5,
          id+' rower spacing');
      }
    }
  }

  // Conservative horizontal rectangles include the projecting steering
  // blade and long sweep. Nothing may touch a bank, jetty or another boat.
  const stern=bridge ? 1.16 : kind==='skiff' ? 0 : .58;
  const bow=kind==='oar' ? 1.54 : 0;
  const offset=(bow-stern)/2, half=(length+stern+bow)/2;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const dx=half*Math.abs(c)+width/2*Math.abs(s);
  const dz=half*Math.abs(s)+width/2*Math.abs(c);
  const box=[x+c*offset-dx,x+c*offset+dx,z-s*offset-dz,z-s*offset+dz];
  assert.ok(box[0]>=bounds.left && box[1]<=bounds.right &&
    box[2]>-14.48 && box[3]<-2.52,id+' bank');
  assert.ok(!fixtures.some(obstacle=>overlaps(box,obstacle)),id+' pier or bridge');
  for(const other of boxes) assert.ok(!overlaps(box,other.box),id+' vs '+other.id);
  boxes.push({id,box});
}
if(vessels===boats) {
  assert.equal(boats.filter(v=>v.kind==='bridge').length,1);
  assert.equal(boats.filter(v=>v.crew).length,3);
}
console.log('OK',ids.size,'boat deck positions, hull envelopes and source pixels,',
  vessels.filter(v=>v.uncertain).length,'uncertain identifications');
