// World units are metres. Y points up, and heading zero looks towards -Z.
// A pose consists of x, height, z, heading and elevation in radians.
export const bounds = { left:-112, right:112, top:-59, bottom:102 };
export const clamp = (x,min,max)=>Math.max(min,Math.min(max,x));
const eye = 1.62;
const tau = Math.PI*2;
const shortAngle = a=>a-Math.round(a/tau)*tau;

// B029 deck surface. Use world Z for pedestrians, planking and landing.
export const bridgeHeight = z=>Math.max(0,2.5*(1-((z+8.5)/9.9)**2));
export function hallHeight(x,z) {
  if(x>=9.505 && x<=16.775 && Math.abs(z-56)<=7.12) return .26;
  if(x>=9.015 && x<9.505 && Math.abs(z-56)<=2) return .122;
  return 0;
}

export function aim(x,y,z,tx,ty,tz) {
  return [x,y,z,Math.atan2(tx-x,z-tz),Math.atan2(ty-y,Math.hypot(tx-x,tz-z))];
}
export const views = {
  panorama: ['全卷',aim(-4,143,26,-4,0,20),'沿汴河辨认城外田舍、桥市和城内街巷。'],
  field: ['郊野',aim(-58.15,2.14,13.1,-66,1.74,12),'草苫层层压住屋面，檐下的青布帘招呼着过路人。'],
  river: ['汴河',aim(-35,5.3,-9,1,1,-8),'顺水东望，两岸的铺面逐渐密起来。'],
  aerial: ['桥市',aim(-11.8,10.8,-.65,6,1,-7.6),'桥上车马往来，桥下货船正要穿过桥孔。'],
  bridge: ['上土桥',aim(-7.45,3.97,-2.65,5.35,1.08,-8.5),'上土桥以巨木交搭成拱，河中不立桥柱。'],
  quay: ['河岸',aim(.14,2.65,6.16,.33,1.1,-1.1),'酒肆临水，沿岸可见泊船的木桩和卸货的栈台。'],
  shop: ['酒肆',aim(4.98,2.5,5.38,-3.32,2.16,2.53),'从檐下看椽子和直棂窗，屋面由檐向脊渐陡。'],
  gate: ['城楼',aim(4.4,3.63,20.6,4,4.8,40),'抬头看门楼，沿街直行可从门洞进入城内。'],
  market: ['市肆',aim(.45,2.53,57.7,10,3.2,56),'大店门前扎起彩楼欢门，街市在门前交汇。'],
  street: ['十字街',aim(4,4.6,67,28,1,67),'沿横街看看铺面、行旅与路旁院落。'],
  vendor: ['小贩',aim(-.68,1.49,1.68,-1.29,1.34,.37),'赭衣小贩一手提壶，另一手向行人招呼。'],
  boatman: ['艄公',aim(3.51,1.32,-7.17,2.25,1.02,-8.29),'艄公两手握篙，竹笠下的视线朝向桥孔。'],
  porter: ['货郎',aim(.13,1.43,1.55,.52,1.25,-.26),'货郎束紧腰带，提着编篮，衣襟掩向右侧。']
};

export function district(x,z) {
  if (x < -46) return '郊野初春';
  if (z > 48) return z>62 ? '城内十字街' : '彩楼市肆';
  if (z > 27) return '东角子门';
  if (z > 9) return '城外长街';
  if (z < -17) return '汴河北岸';
  if (z < -1 && Math.abs(x-5.8)<6) return '上土桥';
  if (z < -1) return '汴河漕运';
  return '汴河桥市';
}

export function floorAt(x,z,obstacles) {
  if (x<bounds.left || x>bounds.right || z<bounds.top || z>bounds.bottom) return null;
  const onBridge=z>-18.4 && z<1.4 && x>4.22 && x<7.38;
  for(const [l,r,t,b] of obstacles) {
    if (x>l-.19 && x<r+.19 && z>t-.19 && z<b+.19) return null;
  }
  if (onBridge) return bridgeHeight(z);
  // B031 faces west. The central stone step leads onto the raised hall.
  const hall=hallHeight(x,z);
  if(hall) return hall;
  if (z> -15.32 && z< -1.68) {
    if (z>=-4.51 && x>=-4.58 && x<=-1.62) return -.07;
    if (z>=-4.72 && [-62,-30,44,66].some(center=>Math.abs(x-center)<1.27)) return -.014;
    return null;
  }
  return 0;
}

// Find safe ground when descending over a rooftop or canal. Resolve all
// equally close samples in a fixed order, so returning to a view is stable.
export function land(pose,obstacles) {
  const [x,,z,heading,pitch] = pose;
  for (let ring=0;ring<=40;ring++) {
    const r=ring*.5, n=ring===0 ? 1 : 24;
    for(let i=0;i<n;i++) {
      const px=x+Math.sin(i*tau/n)*r, pz=z-Math.cos(i*tau/n)*r;
      const floor=floorAt(px,pz,obstacles);
      if (floor!==null) return [px,eye+floor,pz,heading,clamp(pitch,-.07,.16)];
    }
  }
  return [5.8,eye+2.5,-8.5,0,0];
}

export function move(pose,forward,side,rise,walking,obstacles) {
  const [,,,h]=pose;
  const dx=forward*Math.sin(h)+side*Math.cos(h);
  const dz=-forward*Math.cos(h)+side*Math.sin(h);
  if (!walking) {
    pose[0] = clamp(pose[0]+dx,bounds.left,bounds.right);
    pose[2] = clamp(pose[2]+dz,bounds.top,bounds.bottom);
    pose[1] = clamp(pose[1]+rise,.6,170);
    return;
  }
  // Small, axis-separated steps allow wall sliding and prevent crossing
  // a thin railing when the frame rate drops.
  const n=clamp(Math.ceil(Math.hypot(dx,dz)/.13),1,16);
  for(let i=0;i<n;i++) {
    for (const axis of [0,2]) {
      const x=pose[0]+(axis===0 ? dx/n : 0), z=pose[2]+(axis===2 ? dz/n : 0);
      const floor=floorAt(x,z,obstacles);
      if (floor===null || Math.abs(floor+eye-pose[1])>.28) continue;
      pose[0]=x; pose[2]=z; pose[1]=floor+eye;
    }
  }
}

export function journey(start,end,duration) {
  const distance=Math.hypot(start[0]-end[0], start[2]-end[2]);
  const crest=distance>14 ? 14+Math.min(22,distance*.28) : distance*.28;
  return {duration:duration ?? clamp(.6+distance/64,.65,2.5), time:0,
    sample(t) {
      const f=t*t*(3-2*t);
      const p=start.map((v,i)=>v+f*(i===3 ? shortAngle(end[i]-v) : end[i]-v));
      // Take off before crossing roofs, then settle at the new viewpoint.
      const lift=Math.sin(Math.PI*t);
      p[1]+=crest*lift;
      p[4]-=Math.min(.39,crest*.016)*lift;
      p[4]=clamp(p[4],-1.566,1.5);
      return p;
    }
  };
}

// An uninterrupted pass from the fields to the market. Use a time-indexed
// cubic curve with shared tangents so the camera keeps moving through stops.
const flight = [
  [0,  aim(-100,11,7,-65,1,7)],
  [8,  aim(-71,8,3,-63,1,11)],
  [15, aim(-48,7,1,-29,0,-6)],
  [22, aim(-25,4,-8,5,1,-8)],
  [29, aim(-9,5,-6,6,1,-9)],
  [35, aim(-2,11,-13,6,2,-5)],
  [41, aim(6,9,-9,5,1,8)],
  [48, aim(4,5,10,4,3,34)],
  [55, aim(4,3,29,4,3,44)],
  [60, aim(4,2.2,40,4,2.3,53)],
  [67, aim(3,3.8,55,10,3,57)],
  [73, aim(4,8,66,22,1,67)],
  [82, aim(20,28,80,1,0,54)],
  [94, views.panorama[1]]
];
export const tourDuration = flight.at(-1)[0];
export function tourPose(seconds) {
  seconds=clamp(seconds,0,tourDuration);
  const i=clamp(flight.findIndex(([t])=>t>=seconds),1,flight.length-1);
  const [t0,a]=flight[i-1], [t1,b]=flight[i];
  const [before,prev]=flight[Math.max(0,i-2)], [after,next]=flight[Math.min(flight.length-1,i+1)];
  const f=clamp((seconds-t0)/(t1-t0),0,1);
  return a.map((value,k)=>{
    const delta=(x,y)=>k===3 ? shortAngle(y-x) : y-x;
    const step=delta(value,b[k]);
    const start=(delta(prev[k],value)+step)*(t1-t0)/(t1-before);
    const end=(delta(b[k],next[k])+step)*(t1-t0)/(after-t0);
    return value+step*f*f*(3-2*f)+start*f*(1-f)**2-end*f*f*(1-f);
  });
}
