import assert from 'node:assert/strict';
import * as T from './vendor/three.module.min.js';
import { makeActor } from './costume.js';

const short = process.argv.includes('--smoke');
const budget = Date.now()+10000;
const roles = short ? ['vendor'] : ['vendor','boatman','porter'];
const frames = short ? 1 : 180;
const maps = {cloth:new T.Texture(),wood:new T.Texture()};
const runs = [];
for (const role of roles) {
  const actor = makeActor(T,role,new T.Group(),maps);
  const hips = actor.getObjectByName(role+'_hips');
  const leg = actor.getObjectByName(role+'_leftLeg');
  const cloth = hips.children.find(obj=>obj.material?.map===maps.cloth).geometry;
  const pos = cloth.attributes.position;
  const before = pos.array.slice();
  const pinned = (2*3*33+41)*3; // Two wraps of the belt plus the waist seam.
  const ties = pos.count-54;
  const skirt = 2*3*33;
  let maxOffset = 0;
  let maxStretch = 1, minLegGap = Infinity, maxSkirt = 0;
  const probe = new T.Vector3();
  const boat = role==='boatman';
  const legCentre = new T.Vector3(.001,-.268,(boat ? .136 : -.064)*.46);
  actor.userData.updateCloth(NaN,0);
  actor.userData.updateCloth(0,0);
  assert.deepEqual(pos.array,before);
  for (let frame=0;frame<frames;frame++) {
    assert.ok(Date.now()<budget,'cloth test exceeded 10 seconds');
    const time = (frame+1)/30, dt = frame===121 ? 10 : 1/30;
    actor.userData.mixer.update(dt);
    leg.rotation.x=-.22*Math.sin(time*1.5);
    const start = performance.now();
    actor.userData.updateCloth(dt,time,frame<60 ? .95 : .27);
    runs.push(performance.now()-start);
    assert.deepEqual(pos.array.subarray(0,pinned),before.subarray(0,pinned));
    assert.ok(cloth.attributes.normal.array.every(Number.isFinite));
    const testLeg = legCentre.clone().applyQuaternion(leg.quaternion).add(leg.position);
    for (let i=skirt+41;i<ties;i++) {
      probe.fromBufferAttribute(pos,i);
      minLegGap=Math.min(minLegGap,probe.distanceTo(testLeg)-.108);
      const j=i*3;
      maxSkirt=Math.max(maxSkirt,Math.hypot(probe.x-before[j],probe.y-before[j+1],probe.z-before[j+2]));
      if ((i-skirt)%41===0) continue;
      const original=Math.hypot(before[j]-before[j-3],before[j+1]-before[j-2],before[j+2]-before[j-1]);
      maxStretch=Math.max(maxStretch,Math.hypot(probe.x-pos.getX(i-1),probe.y-pos.getY(i-1),probe.z-pos.getZ(i-1))/original);
    }
    for (let i=skirt;i<ties;i+=41) {
      for (let axis=0;axis<3;axis++) {
        const k=i*3+axis;
        assert.equal(pos.array[k],pos.array[k+120],'open seam');
        assert.equal(cloth.attributes.normal.array[k],cloth.attributes.normal.array[k+120]);
      }
    }
    for (let i=pinned;i<pos.array.length;i++) {
      maxOffset=Math.max(maxOffset,Math.abs(before[i]-pos.array[i]));
    }
    assert.ok(maxOffset<.21,role+' unstable '+maxOffset);
  }
  assert.ok(maxOffset>.0001);
  assert.ok(maxStretch<1.10,role+' weft stretch '+maxStretch);
  // The embroidered strip interpolates between two collision particles.
  // Allow a 3 mm chord error, still inside the capsule's 10 mm padding.
  assert.ok(minLegGap>-.003,role+' thigh clearance '+minLegGap);
  if (!short) {
    // Deliberately lower the hips far enough to force a floor contact.
    hips.position.y=.20;
    actor.userData.updateCloth(1/60,7,.5);
    let minHeight=Infinity;
    for (let i=skirt;i<pos.count;i++) minHeight=Math.min(minHeight,pos.getY(i)+hips.position.y);
    assert.ok(minHeight>=.00399 && minHeight<.03,role+' ground contact '+minHeight);
  }
  console.log(role,frames,'frames, max skirt displacement',maxSkirt.toFixed(4),
    'm, peak weft stretch',maxStretch.toFixed(3),'min thigh clearance',minLegGap.toFixed(4),'m');
}
runs.sort((a,b)=>a-b);
console.log('CPU ms / actor, median',runs[Math.floor(runs.length*.5)].toFixed(3),
  'p95',runs[Math.floor(runs.length*.95)].toFixed(3));
