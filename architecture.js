import { boats } from './boats.js';
import { gallerySeats, quayRow } from './scroll-data.js';
import { bridgeHeight } from './navigation.js';

// A study of the Bian river timber bridge and its shophouses. Dimensions are
// estimates in metres. The river runs along X and the near bank ends at Z=-2.
export function buildQuay(THREE, scene, surfaces = {}) {
  const quay = new THREE.Group();
  quay.name = '汴京 · 郊野、汴河与东角子门';
  const obstacles = quay.userData.obstacles = [];
  // Identify each roof before geometry is split across material batches.
  // Yaw points out of the facade. The ridge sits behind that origin.
  const buildings = quay.userData.buildings = [];
  function registerRoof(number,name,x,y,z,yaw=0,depth=0) {
    if (number == null) return; // background scenery
    buildings.push({id:'B'+String(number).padStart(3,'0'),name,yaw,
      world:[x-depth*sin(yaw),y,z-depth*cos(yaw)]});
  }
  const { PI, sin, cos, abs } = Math;
  const V = THREE.Vector3;
  const unitY = new V(0, 1, 0);
  const part = new THREE.Object3D();
  const frame = new THREE.Matrix4();
  const batches = new Map();
  let seed = 973;
  // The original layout shares its PRNG with timber/cloth colour variation.
  // Resume at the measured boundaries so adding parts to a landmark cannot
  // relocate unrelated shopfronts, trees or collision boxes downstream.
  const layoutAfter = {B029:795029365, S017:1814266589, B030:3168308456, B031:1557797518};
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // Mesh colours modulate the supplied albedos. Use a fully coloured palette
  // if texture loading is disabled. Do not change shared texture transforms.
  function paint(map, tint, fallback) {
    return { map, color: surfaces[map] ? tint : fallback };
  }
  const oak = paint('wood', 0xf1dbc0, 0x93613e);
  const beam = paint('wood', 0xac8772, 0x613c2a);
  const aged = paint('wood', 0xa79083, 0x665148);
  const cinnabar = paint('wood', 0xe57457, 0x8b3925);
  const plaster = paint('plaster', 0xf6efda, 0xd6c5a5);
  const tile = paint('tile', 0x858fb0, 0x494b48);
  const stone = paint('plaster', 0x908a80, 0x7a7365);
  const straw = paint('cloth', 0xe6bd83, 0xc3a16d);
  const blue = paint('cloth', 0x4c797a, 0x315856);
  const rust = paint('cloth', 0xc05836, 0x9b3d27);
  const earthwork = paint('earthwork',0xd7c9ad,0xa68969);
  const masonry = paint('brick',0xc9c2b8,0x6b6761);
  const thatch = paint('thatch',0xe9d3af,0xaf854d);
  const grass = paint('grass',0xcddd96,0x838451);
  const shapes = {
    leaf: new THREE.IcosahedronGeometry(.5,0),
    box: new THREE.BoxGeometry(),
    round: new THREE.CylinderGeometry(.5, .5, 1, 10),
    cover: new THREE.CylinderGeometry(.5, .5, 1, 6, 1, true),
    tip: new THREE.CylinderGeometry(.28, .5, 1, 7),
    twig: new THREE.CylinderGeometry(.15, .5, 1, 3, 1, true),
    bud: new THREE.SphereGeometry(.5, 8, 6),
    spray: willowSpray(),
    jar: vessel([[0,0],[.275,0],[.41,.25],[.488,.63],[.475,.75],[.41,.82],
      [.23,.91],[.23,.95],[.27,.97],[.27,1],[.19,1],[.18,.89],[0,.7]]),
    cup: vessel([[0,0],[.22,0],[.22,.15],[.37,.37],[.5,1],[.465,1],[.4,.68],[.23,.38],[0,.32]]),
  };
  function vessel(profile) {
    return new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 18);
  }
  // Fine, alternating leaves catch light on both sides of each hanging twig.
  function willowSpray() {
    const vertices = [];
    for (let i=0; i<16; i++) {
      const t = i/16;
      const a = i*2.4;
      const x = .17*sin(t*3);
      const r = .46-.27*t;
      const dx = cos(a)*r, dz = sin(a)*r;
      const start = [x,-t,0], end = [x+dx,-t-.134,dz];
      const edge = [x+dx*.7-dz*.23,-t-.051,dz*.7+dx*.23];
      const back = [x+dx*.7+dz*.23,-t-.058,dz*.7-dx*.23];
      vertices.push(...start,...edge,...back,...back,...edge,...end);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    return geometry;
  }
  // Wood grain follows the length of the log irrespective of its orientation.
  for (const shape of [shapes.round,shapes.tip]) {
    const uv = shape.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getY(i),1-uv.getX(i));
  }
  function place(shape, material, x,y,z, w,h,d, pitch=0, yaw=0, roll=0) {
    const { map, color } = typeof material === 'number' ? {color: material} : material;
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    if (pitch.isQuaternion) part.quaternion.copy(pitch);
    else part.rotation.set(pitch,yaw,roll,'YXZ');
    part.updateMatrix();
    const matrix = new THREE.Matrix4().multiplyMatrices(frame,part.matrix);
    const cx = matrix.elements[12], cz = matrix.elements[14];
    // Each district has independent instance bounds for camera frustum culling.
    const sector = cz>37 ? (cx<-18 ? 'west' : cx>26 ? 'east' : 'market')
      : cx<-36 ? 'fields' : cx>36 ? 'port' : cz<-24 ? 'north' : 'quay';
    const key = sector+'/'+shape+'/'+(map || 'solid');
    if (!batches.has(key)) batches.set(key, { shape, map, items: [] });
    batches.get(key).items.push({
      matrix,
      color: new THREE.Color(color).multiplyScalar(.86 + random() * .22)
    });
  }
  const box = (...args) => place('box', ...args);
  const drum = (...args) => place('round', ...args);
  // A round timber from one bearing point to another.
  function rod(mat, diameter, a, b, taper=false) {
    const axis = new V(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
    const length = axis.length();
    const shape = taper ? (diameter < .03 ? 'twig' : 'tip') : 'round';
    place(shape, mat, (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,
      diameter,length,diameter, new THREE.Quaternion().setFromUnitVectors(unitY,axis.normalize()));
  }
  function origin(x=0, z=0, yaw=0) {
    frame.makeRotationY(yaw).setPosition(x,0,z);
  }

  // Footprints follow the same local axes as the timber frames. Only solid
  // walls, goods and supports go in this list, never the roof overhang.
  function block(x,z,w,d) {
    const e = frame.elements;
    const u = e[12]+x*e[0]+z*e[8], v = e[14]+x*e[2]+z*e[10];
    const a = (abs(e[0])*w+abs(e[8])*d)/2;
    const b = (abs(e[2])*w+abs(e[10])*d)/2;
    obstacles.push([u-a,u+a,v-b,v+b]);
  }

  // Three bays beneath a two-slope tiled roof. Local +Z is the street.
  function house(x, z, yaw, width, height, number, detailed=false) {
    origin(x,z,yaw);
    const b = width / 3;
    const r = width / 2;
    const d = 3.25;
    if (detailed) {
      block(0,-4.8,width,.45);
      block(0,-2.42,1.44,1.47);
      for (const s of [-1,1]) {
        block(s*r,-2.5,.21,5.1);
        block(s*b,-3.5,b,.7);
        block(s*b,0,b+.2,.35);
      }
      block(b,.77,1.85,1.04);
      block(-b,.7,b,1.08);
    } else block(0,-2.42,width+.21,5.21);
    // 营造法式卷五 · 折屋之法. Starting at the ridge, lower each
    // purlin from the remaining chord by 1/10 then 1/20 of total rise.
    // The overall span and rise are reconstruction choices in metres.
    const rise=1.54, ridge=height+rise;
    const profile=[[0,ridge]];
    for(const [i,run] of [1.08,2.24].entries()) {
      const [a,top]=profile.at(-1);
      profile.push([run,height+(top-height)*(d-run)/(d-a)-rise/(10*2**i)]);
    }
    profile.push([d,height]);
    registerRoof(number,detailed?'桥头酒肆':'北岸铺舍',x,ridge+.265,z,yaw,2.5);
    const roofWidth = width + 1.35;
    const timber = detailed ? beam : aged;
    box(stone,0,.105,-2.45,width+.5,.21,5.5);
    box(plaster,0,height/2,-4.94,width,height,.12);
    if (!detailed) box(0x38251d,0,height/2,-3.9,width-.2,height,.1);
    for (const side of [-1,1]) {
      box(plaster,side*r,height/2,-2.5,.14,height,5);
      // Fill the gable under the purlins, with projecting verge boards.
      for (let i=0;i<13;i++) {
        const distance = abs(i-6)*.38;
        const k=profile.findIndex(([u])=>u>=distance && u>0);
        const [a,top]=profile[k-1], [b,bottom]=profile[k];
        const fill=top+(bottom-top)*(distance-a)/(b-a)-height-.055;
        box(plaster,side*r,height+fill/2-.04,-2.5+(i-6)*.38,.14,fill,.39);
      }
      box(timber,side*r,height,-2.5,.21,.19,5.28);
      box(timber,side*r,height/2,-2.5,.19,height,.21);
      box(timber,0,height-.1, -2.5+side*d,roofWidth,.17,.13);
      for (let section=1; section<profile.length; section++) {
        const [a,top] = profile[section-1], [b,bottom] = profile[section];
        const slope = side*Math.atan((top-bottom)/(b-a));
        const run = (b-a)/cos(slope);
        const roofZ = -2.5+side*(a+b)/2;
        const roofY = (top+bottom)/2;
        box(tile,0,roofY,roofZ,roofWidth,.13,run+.03,slope);
        for (const edge of [-1,1]) {
          box(timber,edge*(roofWidth/2-.04),roofY-.11,roofZ,.1,.18,run+.06,slope);
        }
        const rows = Math.ceil(roofWidth / (detailed ? .175 : .385));
        for (let i=0; i<rows; i++) {
          const u = roofWidth * ((i+.5)/rows-.5);
          place('cover',tile,u,roofY+.07,roofZ,.105,run+.043,.105,PI/2+slope);
          if (!detailed) continue;
          box(oak,u,roofY-.106,roofZ,.075,.102,run+.05,slope);
          if (b===d) drum(0x343835,u,height+.055,-2.5+side*(d+.04),.114,.049,.114,PI/2+slope);
        }
        if (detailed) {
          drum(beam,0,bottom-.214,-2.5+side*b,.14,width+.67,.14,0,0,PI/2);
          for (let i=1; i<5; i++) {
            box(tile,0,top+(bottom-top)*i/5+.071,-2.5+side*(a+(b-a)*i/5),roofWidth,.018,.025,slope);
          }
        }
      }
    }
    box(tile,0,ridge+.115,-2.5,roofWidth+.28,.24,.21);
    drum(tile,0,ridge+.265,-2.5,.158,roofWidth+.35,.158,0,0,PI/2);
    box(timber,0,height-.28,0,width+.48,.22,.21);
    box(timber,0,height-.61,0,width+.23,.09,.15);
    for (let i=0;i<4;i++) {
      const u = b*i-r;
      box(stone,u,.238,0,.397,.077,.397);
      drum(stone,u,.301,0,.346,.055,.346);
      drum(stone,u,.348,0,.286,.041,.286);
      drum(timber,u,height/2+.135,0,.222,height-.24,.222);
      box(timber,u,height-.205,.03,.33,.21,.77);
      box(oak,u,height-.095,.07,.66,.105,.39);
      box(timber,u,height+.066,.1,.22,.19,1.1,.315);
      if (detailed) {
        box(oak,u,height-.37,0,.28,.115,.28);
        for (const side of [-1,1]) {
          box(timber,u+side*.24,height-.265,.085,.42,.116,.165,0,0,side*.39);
        }
      }
    }
    for (const u of [-b,0,b]) {
      const opening = height-.84;
      box(0x392a1c,u,height-.44,-.13,b-.18,.32,.035);
      for (let i=1;i<10;i++) box(oak,u+b*(i/10-.5),height-.44,-.04,.035,.3,.051);
      if (!u) {
        box(stone,u,.062,.54,b-.18,.124,.6);
        continue;
      }
      box(timber,u,.55,-.05,b-.14,.72,.1);
      box(oak,u,.925,0,b-.04,.118,.29);
      if (detailed && u<0) continue;
      box(plaster,u,.96+(opening-.72)/2,-.15,b-.2,opening-.72,.07);
      const count = detailed ? 17 : 8;
      for (let i=0;i<count;i++) box(timber,u+(b-.2)*((i+.5)/count-.5),.96+(opening-.72)/2,-.07,.036,opening-.72,.05);
      for (let i=0;i<6;i++) box(timber,u,.98+i*(opening-.76)/5,-.049,b-.14,.036,.046);
      box(timber,u,.96+(opening-.72)/2,.01,.072,opening-.72,.104);
    }
    if (detailed) tavern(b,height);
    else {
      const shade = [blue,straw,rust][Math.floor(random()*3)];
      box(shade,-b*.5,2.31,.67,b*1.89,.05,1.55,.2);
      box(shade,-b*.5,2.03,1.4,b*1.9,.3,.052);
      for (const u of [-1.4*b,.4*b]) drum(beam,u,1.11,1.39,.078,2.22,.078);
      pennant(.96*b,3.64,shade);
    }
  }

  function pennant(x,h,cloth) {
    rod(aged,.082,[x,.01,.44],[x,h,1.35]);
    rod(oak,.048,[x,h-.06,1.23],[x,h+.1,2.35]);
    for (let j=0;j<7;j++) {
      const u = x+.055*sin(j*1.35);
      const y = h-.674+j*.019;
      box(cloth,u,y,1.48+j*.123,.067,1.296,.138);
      box(straw,u,y-.525,1.48+j*.123,.073,.047,.141);
    }
    place('bud',cinnabar,x,h,1.35,.118,.16,.118);
  }

  function table(u,v,w,d,h,floor=0) {
    h += floor;
    box(oak,u,h-.045,v,w,.09,d);
    for (const a of [-1,1]) {
      for (const c of [-1,1]) box(beam,u+a*(w/2-.09),(h+floor)/2,v+c*(d/2-.06),.068,h-floor,.068);
      box(beam,u,h-.165,v+a*(d/2-.06),w-.14,.125,.061);
    }
  }
  function tavern(b,height) {
    // Timber floor, low wainscot and an internal screen pick up the daylight
    // through the open bay. The doorway is left clear for a line of sight.
    const wall = paint('plaster',0xd4baa0,0xc0a685);
    for (let i=0;i<20;i++) {
      box(aged,0,.219,.145-i*.252,b*3,.027,.248);
    }
    box(beam,0,.251,.284,b-.17,.097,.123);
    box(wall,0,1.822,-4.797,b*3,3.3,.107);
    box(aged,0,.622,-4.703,b*3,.866,.087);
    for (const x of [-b*1.4,-b*.5,b*.5,b*1.4]) {
      box(beam,x,1.794,-4.6,.147,3.24,.167);
      box(beam,x,2.914,-2.448,.157,.243,4.736);
    }
    for (const y of [1.06,2.754]) box(oak,0,y,-4.571,b*3,.094,.118);
    for (const x of [-.58,.58]) {
      box(straw,x,1.895,-4.49,1.125,1.535,.053);
      for (let i=-4;i<=4;i++) box(beam,x+i*.136,1.89,-4.45,.035,1.597,.049);
      for (let i=0;i<5;i++) box(beam,x,1.134+i*.384,-4.428,1.12,.041,.052);
      box(beam,x,2.744,-4.457,1.19,.106,.159);
    }
    table(-.054,-2.714,1.436,.814,.833,.233);
    table(-.054,-2.117,1.293,.265,.42,.233);
    place('jar',0x869780,-.423,1.066,-2.782,.246,.324,.246);
    for (const x of [-.171,.164,.416]) place('cup',0xc1b490,x,1.066,-2.567,.151,.09,.151);
    for (const x of [-.79,.79]) {
      rod(aged,.024,[x,2.88,-2.637],[x,2.562,-2.637]);
      place('bud',straw,x,2.424,-2.637,.248,.384,.248);
      for (const y of [2.269,2.573]) drum(aged,x,y,-2.637,.184,.04,.184);
    }
    // Projecting pole, bound crossbar and dyed wine pennant.
    const u = .5*b;
    rod(oak,.066,[u,height-.66,0],[u,height-.29,1.24]);
    rod(beam,.038,[u,height-.99,0],[u,height-.39,.88]);
    for (const v of [.4,1.08]) {
      drum(0xb49667,u,height-.664+v*.307,v,.086,.085,.086,PI/2-.29);
    }
    for (let i=0; i<16; i++) {
      const t = i/15;
      const p = [u+.042*sin(t*8),height-1.006+t*.195,.405+.045*i];
      box(blue,...p,.026,.947,.057);
      box(straw,p[0],p[1]-.42,p[2],.029,.032,.062);
    }
    // Tied bamboo blind with a rolled hem over the service counter.
    for (let i=0;i<25;i++) drum(straw,-b,height-.64-i*.016,.183,.015,b-.28,.015,0,0,PI/2);
    drum(straw,-b,height-1.052,.179,.125,b-.24,.125,0,0,PI/2);
    for (const f of [-.35,0,.35]) box(aged,-b+b*f,height-.86,.217,.015,.51,.018);
    const ceramics = [0x604132,0x3c3026,0x93623e,0x4e4039];
    for (let i=0;i<6;i++) {
      const w = .35+random()*.14;
      const h = w*(1.04+random()*.39);
      const x = -b*1.36 + i%3*.51;
      const z = i<3 ? .45 : .918;
      place('jar',ceramics[i%4],x,0,z,w,h,w);
      drum(i%3 ? rust : straw,x,h-.016,z,w*.539,.076,w*.539);
      drum(aged,x,h-.031,z,w*.563,.015,w*.563);
    }
    table(b,.694,1.71,.727,.817);
    table(b,1.135,1.442,.22,.43);
    place('jar',0x738274,b-.472,.817,.552,.238,.305,.238);
    for (let i=0;i<5;i++) {
      const x = b-.202+i%3*.235;
      place('cup',0xcccdad,x,.817,i>2?.56:.836,.139,.067,.139);
      place('cup',0xa8b295,-b+.51-i*.241,.987,.055,.166,.08,.166);
    }
    for (const x of [-b,b]) {
      for (const side of [-1,1]) {
        for (const v of [-3.739,-3.225]) box(beam,x+side*(b*.5-.136),1.36,v,.079,2.254,.086);
      }
      box(aged,x,.496,-3.483,b-.183,.519,.544);
      box(oak,x,2.221,-3.48,b-.1,.088,.64);
      for (let j=0;j<3;j++) {
        const y = .759+j*.497;
        box(oak,x,y,-3.48,b-.17,.084,.62);
        for (let i=0;i<5;i++) {
          const u = x-.846+i*.421;
          const h = .255+random()*.14;
          place('jar',j===2 && i%2 ? 0x7c8b7a : ceramics[i%4],u,y+.043,-3.49,.315,h,.315);
          if (j===0 || i===3) drum(i===3 ? rust : straw,u,y+h+.043,-3.49,.177,.046,.177);
        }
      }
    }
  }

  function bridge() {
    registerRoof(29,'上土桥',5.8,2.5,-8.5);
    registerRoof(84,'桥上摊棚',6.95,4.86,-8.5);
    // The scroll’s bridge is usually called Hongqiao. Meng Yuanlao describes
    // similar single spans made from great timbers, with touches of red paint.
    origin(5.8,-8.5);
    // Keep the goods footprint collidable while leaving a narrow west-side
    // service edge for the vendor and customer to meet at the counter.
    block(1.15,0,.7,2.35);
    for (const s of [-1,1]) block(s*1.785,0,.16,19.8);
    const height = z => bridgeHeight(z-8.5);
    // A shaded stall along the downstream rail. Leave the middle clear for carts.
    for (const z of [-1.12,1.12]) {
      for (const x of [.64,1.53]) {
        rod(oak,.057,[x,height(z),z],[x,4.69+.19*x,z]);
        for (let j=0;j<3;j++) {
          drum(straw,x,4.61+.19*x+j*.02,z,.08,.019,.08);
        }
      }
      rod(beam,.056,[.19,4.73,z],[1.83,5.04,z]);
    }
    for (let j=0;j<10;j++) {
      const z = (j-4.5)*.248;
      box(straw,1,4.87-.06*cos(PI*z/2.45),z,1.78,.043,.25,0,0,.18);
      box(j%2 ? rust : straw,.135,4.59,z,.04,.18,.25);
    }
    // B084. A bamboo grid holds down the mat. The shopkeeper can reach
    // the wares from the aisle, and the posts stay inside the stall footprint.
    for (const x of [.21,.64,1.08,1.53,1.84]) {
      for (let i=-2;i<2;i++) {
        const ridge=j=>[x,4.907+.182*(x-1)-.06*cos(PI*j/4),j*.612];
        rod(aged,.028,ridge(i),ridge(i+1));
      }
    }
    for (let j=-4;j<=4;j++) {
      const z=j*.304, h=4.926-.06*cos(PI*z/2.45);
      rod(oak,.027,[.17,h-.151,z],[1.873,h+.159,z]);
    }
    table(1.25,0,.69,2.04,.68,height(.93));
    const counter=height(.93)+.68;
    for (let j=0;j<7;j++) {
      const z = (j-3)*.264;
      place('jar',j%3 ? 0x915430 : 0x636a51,1.4,counter,z,.224,.31,.224);
      drum(rust,1.4,counter+.319,z,.133,.027,.133);
      if(j%2) continue;
      for(let i=0;i<3;i++) place('cup',i===2 ? 0xe3d0a2 : 0x809989,1.075,counter+i*.037,z,.19,.088,.19);
    }
    for(const z of [-.66,.61]) {
      drum(straw,1.19,2.727,z,.42,.44,.42);
      for(const y of [2.57,2.87,2.937]) drum(beam,1.19,y,z,.435,.024,.435);
    }
    for (const end of [-1,1]) {
      box(stone,0,.34,end*7.23,3.81,.72,1.5);
      box(aged,0,.69,end*7.13,3.93,.23,.56);
      box(beam,0,.167,end*8.62,3.7,.32,.33);
    }
    // Alternating three- and four-member arch frames bear on transverse logs.
    for (let i=0; i<10; i++) {
      const x = (i-4.5)*.358;
      const spans = i%2 ? [-7.03,-2.49,2.49,7.03] : [-7.03,-3.8,0,3.8,7.03];
      for (let j=1;j<spans.length;j++) {
        const a = spans[j-1], b = spans[j];
        const rise = height(b)-height(a);
        const grade = rise/(b-a);
        rod(i%4 ? beam : oak,.307,[x,height(a)-.53-.23*grade,a-.23],[x,height(b)-.53+.23*grade,b+.23]);
      }
    }
    for (const z of [-6.5,-3.8,-2.49,0,2.49,3.8,6.5]) {
      const bearing=height(z)-.726;
      rod(beam,.26,[-2.081,bearing,z],[2.081,bearing,z]);
      for (const side of [-1,1]) {
        const x = side*1.733;
        const pitch = Math.atan(z*5/98.01);
        // Bearing blocks sit above the projecting ends of the cross timbers.
        box(oak,x,height(z)-.455,z,.226,.304,.317,pitch);
        for (const offset of [-.082,0,.082]) {
          box(aged,side*1.858,height(z)-.544,z+offset,.036,.482,.039,pitch);
        }
        // Exposed end grain, keys and their lashings under the edge boards.
        drum(oak,side*2.084,bearing,z,.207,.009,.207,0,0,PI/2);
        box(beam,side*1.94,bearing+.177,z,.14,.368,.186,pitch);
        for (const d of [-.064,0,.064]) {
          rod(straw,.027,[side*1.835,bearing-.121,z+d],[side*2.032,bearing+.32,z+d+.03]);
        }
      }
    }
    // Paired longitudinal boards follow the soffit in the side view on
    // tile 06. Keep the transverse beam ends visible below the lower edge.
    const facing=paint('wood',0xffedb1,0xc69256);
    for(const side of [-1,1]) {
      const x=side*1.911;
      for(let i=-18;i<18;i++) {
        const a=i*.55, b=a+.55;
        const y=(height(a)+height(b))/2, z=(a+b)/2;
        const slope=Math.atan((height(a)-height(b))/.55), run=.55/cos(slope);
        box(facing,x,y-.305,z,.137,.397,run+.014,slope);
        for(const d of [.109,.492]) box(beam,x,y-d,z,.167,.053,run+.012,slope);
        if(i%2===0) drum(0x513628,x+side*.074,y-.29,z,.052,.019,.052,0,0,PI/2);
      }
      // Tall crossed staffs at the ends of the span (tiles 05 and 06).
      // The little bird silhouettes and exact height are interpretive.
      for(const end of [-1,1]) {
        const z=end*7.29, foot=height(z), u=side*2.036;
        drum(stone,u,.344,z,.448,.688,.448);
        drum(aged,u,foot+1.804,z,.135,4.54,.135);
        rod(oak,.085,[u,foot+4,z],[u,foot+4.75,z],true);
        for(const k of [-1,1]) {
          rod(aged,.071,[u,foot+3.46-.32*k,z-.535],[u,foot+3.46+.32*k,z+.535]);
        }
        for(const d of [-.035,0,.035]) drum(straw,u,foot+3.46+d,z,.206,.033,.206);
        rod(beam,.054,[u,foot+4.71,z],[u,foot+4.86,z]);
        place('bud',aged,u,foot+4.88,z,.136,.147,.345);
        place('bud',beam,u,foot+4.979,z-end*.119,.09,.106,.109);
        rod(beam,.049,[u,foot+4.966,z-end*.153],[u,foot+4.925,z-end*.286],true);
        box(aged,u,foot+4.921,z+end*.188,.09,.038,.22,-end*.33);
        rod(aged,.064,[u,foot-.22,z],[side*1.785,foot+.77,z-end*.69]);
      }
    }
    for (let i=-9;i<=9;i++) {
      const z = i*.99;
      box(aged,0,height(z)-.263,z,3.98,.206,.184,Math.atan(z*5/98.01));
    }
    for (let i=-45; i<45; i++) {
      const z = (i+.5)*.22;
      const pitch = Math.atan(z*5/98.01);
      box(oak,0,height(z)-.078,z,3.75,.157,.219/cos(pitch),pitch);
    }
    for (const side of [-1,1]) {
      const x = 1.785 * side;
      for (let i=-9; i<=9; i++) {
        const z = i*1.1;
        const y = height(z);
        const tall = !(i%3);
        box(cinnabar,x,y+.418,z,.127,1.166,.127);
        drum(beam,x,y+1.001,z,.17,.083,.17);
        if (tall) place('bud',cinnabar,x,y+1.11,z,.145,.2,.145);
        if (i===9) continue;
        const endY = height(z+1.1);
        const pitch = Math.atan((y-endY)/1.1);
        for (const level of [-.137,.286,.844]) {
          const width = level<0 ? .188 : .084;
          box(level===.286 ? oak : cinnabar,x,(y+endY)/2+level,z+.55,width,width,1.105/cos(pitch),pitch);
        }
        for (const d of [.37,.73]) {
          box(aged,x,y+(endY-y)*d/1.1+.566,z+d,.046,.537,.057);
        }
        // Fine bead under the handrail, set in from the hand contact plane.
        box(oak,x,(y+endY)/2+.752,z+.55,.061,.032,1.1/cos(pitch),pitch);
        // Keep the sloping approaches solid down to the quay.
        if (abs(z+.55)>6.5) {
          const h = height(z+.55);
          box(aged,x*.961,h/2-.21,z+.55,.133,h+.105,1.12,pitch);
        }
      }
    }
  }

  function barrow() {
    // Parked on its two legs. The raised wheel well separates the two bundles.
    origin(2.52,.33,-1.02);
    block(0,-.11,1.15,1.38);
    block(0,1,.46,.88);
    const radius = .426;
    const rim = a => [0, radius+radius*cos(a), radius*sin(a)];
    for (let i=0; i<32; i++) {
      const a = i*PI/16;
      rod(aged,.062,rim(a),rim(a+PI/16));
      if (!(i%2)) rod(oak,.031,[0,radius,0],rim(a));
    }
    drum(beam,0,radius,0,.155,.58,.155,0,0,PI/2);
    for (const side of [-1,1]) {
      box(beam,.17*side,.504,.24,.084,.118,2.01,-.10);
      rod(beam,.068,[.32*side,.004,.73],[.176*side,.594,.694]);
      rod(oak,.052,[.168*side,.581,1.1],[.253*side,.67,1.55]);
      box(oak,.34*side,.567,-.117,.49,.069,1.313);
      for (let i=0;i<3;i++) {
        const x = side*(i===2 ? .342 : .226+i*.235);
        const y = i===2 ? .914 : .703;
        drum(i===1 ? blue : straw,x,y,-.123,.237,1.105,.236,PI/2);
        for (const z of [-.513,.245]) drum(beam,x,y,z,.249,.029,.249,PI/2);
      }
      for (const z of [-.6,.42]) {
        rod(straw,.022,[side*.56,.51,z],[side*.41,1.051,z]);
        rod(straw,.022,[side*.41,1.051,z],[0,1.041,z]);
      }
    }
    box(aged,0,.926,0,.139,.062,.96);
    for (const z of [-.447,.447]) box(aged,0,.73,z,.139,.394,.062);
  }

  function boat({world:[x,y,z],yaw}) {
    origin(x,z,yaw);
    frame.setPosition(x,y,z);
    // S017, tile 06. The open bow (+X), hoops, panelled sides and long
    // lowered spar are visible. Heights and attachment details are inferred.
    const breadth = x => 1.038-.594*(x/4.4)**4;
    const sheer = x => .212+.29*(x/4.4)**4;
    for (let i=-20;i<20;i++) {
      const x = (i+.5)*.22;
      box(oak,x,-.07,0,.219,.14,breadth(x)*2);
      box(aged,x,-.61,0,.22,1.006,breadth(x)*1.62);
    }
    // Follow the rise and taper of each end. Long overlapping strakes
    // cover the edges of the transverse deck boards down past the waterline.
    for (const s of [-1,1]) {
      for (let i=-10;i<10;i++) {
        const a=i*.431, b=(i+1)*.431;
        const za=s*breadth(a), zb=s*breadth(b), ha=sheer(a), hb=sheer(b);
        const run=Math.hypot(b-a,zb-za), angle=Math.atan2(za-zb,b-a);
        const length=Math.hypot(run,hb-ha), roll=Math.atan2(hb-ha,run);
        for (let j=0;j<5;j++) {
          box(j%2 ? aged : beam,(a+b)/2,(ha+hb)/2-.142-j*.278,
            (za+zb)/2-s*.034*j,length+.026,.301,.117,s*.13,angle,roll);
        }
        rod(oak,.112,[a,ha,za],[b,hb,zb]);
        if (!(i%2)) box(beam,a,ha-.108,za-s*.09,.107,.37,.103,0,angle);
      }
      box(beam,s*4.33,-.279,0,.133,1.46,.92);
      box(oak,s*4.33,.463,0,.134,.086,1.028);
    }

    // A raised aft cabin with individual shutter bays. Narrow openings
    // between the sill and rolled screens keep the interior in shadow.
    const mat=paint('cloth',0xc69e6b,0xa47a46);
    for (const s of [-1,1]) {
      box(aged,-1.65,.442,s*.769,2.48,.664,.068);
      for (const h of [.24,.67,1.038]) box(beam,-1.65,h,s*.825,2.59,.078,.073);
      for (let j=0;j<=5;j++) {
        const u=-2.875+j*.49;
        box(oak,u,.63,s*.828,.056,.972,.078);
        if (j===5) continue;
        box(j%2 ? mat : straw,u+.245,.451,s*.808,.427,.364,.032);
        const drop=(j===1 || j===4) ? .092 : .245;
        box(mat,u+.245,1-drop/2,s*.791,.442,drop,.048);
        rod(straw,.072,[u+.024,1-drop,s*.809],[u+.465,1-drop,s*.809]);
      }
      box(mat,-1.65,1.137,s*.461,2.734,.062,.952,s*.193);
      for (let i=0;i<=5;i++) {
        const u=-2.94+i*.516;
        box(aged,u,1.175,s*.461,.047,.028,.968,s*.193);
        rod(straw,.026,[u,1.075,s*.932],[u+.12,.217,s*breadth(u)]);
      }
      // Cargo under the two shelters, visible through their open ends.
      for (let j=0;j<4;j++) {
        const u=-2.44+j*.918;
        place('bud',j%2 ? straw : mat,u,.251,s*.346,.92,.566,.698);
        box(beam,u,.515,s*.346,.039,.026,.32);
      }
    }
    rod(beam,.075,[-3.03,1.25,0],[-.27,1.25,0]);
    // A lower, round-ended woven hood at the bow. The last hoop stops
    // before the mast step, leaving both foredeck workers clear.
    for (let i=0;i<13;i++) {
      const a=(i-6)*PI/13;
      const h=.352+cos(a)*.74, z=sin(a)*.74;
      box(straw,.232,h,z,1.324,.043,.184,a);
      for (const u of [-.368,.219,.83]) {
        box(aged,u,h+.032*cos(a),z+.032*sin(a),.045,.036,.192,a);
      }
    }
    for (const s of [-1,1]) {
      box(beam,.232,.276,s*.741,1.38,.196,.068);
      for (const u of [-.368,.219,.83]) rod(straw,.022,[u,.517,s*.751],[u+.122,.187,s*1.035]);
    }

    // Lowered mast. Its heel pivots between cheeks on the foredeck,
    // the tapered head rests on a lashed fork at the aft cabin frame.
    const mast = u => [u,1.206-.088*u,-.581];
    const step=1.122, fork=-2.771;
    box(beam,step,.073,-.581,.492,.146,.611);
    for (const s of [-1,1]) {
      box(oak,step,.667,-.581+s*.132,.159,1.119,.087);
      rod(aged,.078,[step,.832,-.581+s*.132],[step+.486,.04,-.581+s*.244]);
      rod(oak,.06,[fork,1.116,-.581],[fork,1.52,-.581+s*.152]);
    }
    rod(beam,.195,mast(1.472),mast(-4.119),true);
    drum(0x392e27,step,mast(step)[1],-.581,.084,.444,.084,PI/2);
    for (const u of [1.354,.853,fork,-3.89]) {
      const diameter=.211-(1.472-u)*.015;
      for (let j=-1;j<=1;j++) rod(straw,diameter,mast(u+j*.038-.016),mast(u+j*.038+.016));
    }
    // Slack stays lie along the mast, then fall to the gunwale. The
    // forward lead ends short of the boatman's animated working pole.
    for (const u of [-3.89,-3.75]) {
      const bend=[-.86,1.262,-.69+(u+3.89)*.4];
      rod(straw,.023,mast(u),bend);
      rod(straw,.023,bend,mast(.853));
    }
    rod(straw,.031,mast(.853),[1.481,.618,-.898]);
    rod(straw,.031,[1.481,.618,-.898],[2.187,.233,-1.012]);
    // Steering sweep and its bearing on the raised transom.
    for (const s of [-1,1]) drum(beam,-4.29,.544,.294+s*.096,.072,.32,.072);
    rod(oak,.088,[-3.899,1.152,.368],[-5.439,-1.098,.127]);
    box(aged,-5.226,-.787,.16,.773,.104,.412,0,-.155,.965);
    for (let i=0;i<4;i++) rod(straw,.029,[-4.263,.56+i*.033,.199],[-4.263,.56+i*.033,.389]);

    // Hawser, twin bitts and short crossed turns at the bow.
    for (const s of [-1,1]) drum(oak,4.092,.288,s*.259,.118,.576,.118);
    for (let i=0;i<3;i++) {
      const r=.079+i*.034;
      for (let j=0;j<12;j++) {
        const a=PI*j/6;
        box(straw,3.814+r*sin(a),.017,r*cos(a),r*.55,.034,.035,0,a);
      }
      const h=.259+i*.084;
      rod(straw,.038,[4.036,h,.259],[4.148,h,-.259]);
      rod(straw,.038,[4.036,h+.04,-.259],[4.148,h+.04,.259]);
    }
  }

  function bank(z, side) {
    origin();
    // Leave the bridge and loading platform accessible at both abutments.
    const cuts = side===1 ? [-118,3.82,7.78,118] :
      [-118,-63.55,-60.45,-31.55,-28.45,-4.97,-1.19,3.82,7.78,42.45,45.55,64.45,67.55,118];
    for (let i=0;i<cuts.length;i+=2) {
      block((cuts[i]+cuts[i+1])/2,z+side*.1,cuts[i+1]-cuts[i],.3);
    }
    for (const s of [-1,1]) {
      for (let i=0;i<14;i++) {
        const x=s*(36.53+6.04*i);
        box(s<0 ? earthwork : masonry,x,-.67,z,6.05,1.36,.52);
        box(s<0 ? grass : stone,x,.013,z-side*.22,6.04,.082,.91);
        drum(aged,x,-.33,z+side*.39,.2,1.6,.2);
      }
    }
    for (let row=0;row<5;row++) {
      const shade = row<2 ? 0x555040 : stone;
      for (let i=-41;i<41;i++) {
        const x = (i+(row%2)*.5)*.817;
        box(shade,x,-1.25+row*.277,z+side*random()*.038,.809,.27,.354,0,.04*(random()-.5));
      }
    }
    for (let i=-30;i<=30;i++) {
      const x = i*1.111;
      box(stone,x,.027,z,1.104,.116,.487);
      if (abs(i)%4===1 && !(x>3.55 && x<8)) {
        drum(aged,x,-.425,z+side*.308,.196,1.723,.196);
        for (let j=0;j<4;j++) drum(straw,x,.18+.047*j,z+side*.308,.213,.039,.213);
      }
    }
  }

  function landing() {
    origin(-3.083,-3.413);
    for (let i=0;i<15;i++) {
      box(aged,(i-7)*.25,-.128,0,.238,.121,2.662,0,(random()-.5)*.012);
    }
    for (const x of [-1.729,0,1.729]) {
      box(beam,x,-.26,0,.183,.16,2.675);
      for (const z of [-1.11,1.11]) drum(beam,x,-.53,z,.184,1.82,.184);
    }
    rod(straw,.043,[0,.228,-1.11],[-1.729,.169,-1.11]);
    for (let i=0;i<3;i++) {
      const x = -.357-i*.52;
      drum(oak,x,.221,.076,.432,.592,.432);
      for (const y of [.01,.42]) drum(aged,x,y,.076,.443,.046,.443);
    }
  }

  // Roofs and open galleries further along the river. Face each shop towards
  // its own bank. The silhouette and openings need only a few beams per bay.
  function riversideHouse(x,z,angle,w,h,cloth,number) {
    registerRoof(number,z>15?'街边铺舍':'临河铺舍',x,h+1.52,z,angle,2.19);
    origin(x,z,angle);
    block(0,-2.12,w+.18,4.63);
    for (const u of [-w*.445,w*.245]) block(u,1.551,.11,.11);
    const half = w/2;
    box(stone,0,.138,-2.08,w+.23,.276,4.87);
    box(plaster,0,h*.5,-2.192,w,h,4.372);
    for (const s of [-1,1]) {
      box(tile,0,h+.674,-2.192+s*1.55,w+1.03,.19,3.474,s*.423);
      box(beam,0,h-.11,-2.192+s*3.102,w+1.07,.17,.18);
      for (let i=0;i<7;i++) {
        const rise = (7-i)*.173;
        box(plaster,0,h+rise/2-.03,-2.192+s*(i+.5)*.314,w,rise,.319);
      }
    }
    box(tile,0,h+1.519,-2.19,w+1.237,.211,.193);
    for (let i=0;i<4;i++) {
      const u = -half+w*i/3;
      box(beam,u,h/2,.085,.168,h,.17);
      if (i===3) break;
      const mid = u+w/6;
      box(i===1 ? 0x412e22 : aged,mid,1.396,.045,w/3-.267,2.337,.068);
      if (i!==1) box(oak,mid,.554,.182,w/3-.24,.614,.173);
    }
    if (h>4.6) {
      box(beam,0,2.735,.425,w+.273,.192,1.423);
      box(beam,0,3.568,1.025,w+.241,.116,.115);
      for (let i=0; i<25; i++) {
        const u = (i/24-.5)*w;
        box(beam,u,3.182,1.025,.071,.795,.066);
        box(aged,u,(h+2.8)/2,.149,.074,h-2.8,.071);
      }
      for (const u of [-half,half,-w/6,w/6]) box(beam,u,(h+2.8)/2,.977,.14,h-2.8,.134);
      box(beam,0,h-.38,.74,w+.183,.16,.531);
    }
    box(cloth,-w*.1,2.423,.765,w*.731,.061,1.736,.193);
    box(cloth,-w*.1,2.127,1.592,w*.731,.283,.063);
    for (const u of [-w*.445,w*.245]) drum(aged,u,1.166,1.551,.086,2.329,.086);
    pennant(w*.365,3.697,cloth);
  }

  function mooredBarge({world:[x,y,z],length,width,yaw,kind,crewPositions}) {
    origin(x,z,yaw);
    frame.setPosition(x,y,z);
    const r=width/2, half=length/2;
    const skiff=kind==='skiff';
    const deck=skiff ? aged : oak;
    // A level working deck between two rising ends. The keel sits below
    // y=-1 even on the small skiff. Keep side planks inside the beam.
    const spans=skiff ? 7 : 11;
    const plank=length/spans;
    const beamAt=u=>r*(1-.55*u**4);
    for (let i=0;i<spans;i++) {
      const u=(2*i+1)/spans-1, px=half*u;
      const b=beamAt(u);
      const lift=kind==='oar' && abs(px)<=3.35 ? 0 : (skiff ? .08 : .22)*u**4;
      const keel=-1.33-y+lift*.4;
      box(aged,px,(keel+lift-.09)/2,0,plank+.003,lift-.09-keel,b*1.79);
      box(deck,px,lift-.045,0,plank,.09,b*1.88);
      for (const s of [-1,1]) {
        const azimuth=s*Math.atan(2.2*r*u**3/half);
        const dz=s*(b-.065);
        const top=lift+(skiff ? .19 : .255);
        box(beam,px,(top+keel)/2,dz,plank/cos(azimuth)+.007,top-keel,.096,0,azimuth);
        box(oak,px,top,dz,plank/cos(azimuth)+.01,.071,.117,0,azimuth);
      }
    }
    // Fasten the outermost row to the timber posts generated by bank().
    // Convert the actual post to the deck's local frame, then let the line
    // sag between its two supports without crossing the side planks.
    if(abs(z+8.5)>3.1 && kind!=='oar' && kind!=='mast') {
      const side=z>-8.5 ? 1 : -1;
      const outer=abs(x)>34.75;
      const postX=Math.sign(x)*(outer
        ? 36.53+6.04*Math.round((abs(x)-36.53)/6.04)
        : 1.111*(1+4*Math.round((abs(x)/1.111-1)/4)));
      const dx=postX-x, dz=(side===1 ? -2 : -15)-side*(outer ? .39 : .308)-z;
      const end=[dx*cos(yaw)-dz*sin(yaw),.23-y,dx*sin(yaw)+dz*cos(yaw)];
      const u=Math.sign(end[0])*.28*length, w=side*r*.868;
      const top=skiff ? .37 : .52;
      drum(aged,u,top/2,w,.086,top,.086);
      const start=[u,top-.06,w];
      const middle=[(u+end[0])/2,(start[1]+end[1])/2-.124,(w+end[2])/2];
      rod(straw,.03,start,middle);
      rod(straw,.03,middle,end);
    }
    if(skiff) {
      for(const s of [-1,1]) box(oak,s*.61,.138,0,.23,.05,width*.92);
      rod(beam,.041,[-1,.19,-.34],[1.23,.19,.19]);
      return;
    }

    // Stern steering blade, tiller and the working end of the sweep.
    rod(beam,.079,[-half*.76,.52,0],[-half-.39,-1.21-y,0]);
    box(aged,-half-.26,-1-y,0,.49,.112,.31,0,0,.73);
    const cabin=kind==='window' || kind==='cabin';
    const hoodX=-length*.117, run=length*(cabin ? .64 : .41);
    if (cabin) {
      const eave=1.42;
      for(const s of [-1,1]) {
        const side=s*r*.76;
        box(beam,hoodX,.69,side,run,1.38,.073);
        box(oak,hoodX,.34,side+s*.043,run,.42,.069);
        box(aged,hoodX,eave+.11,side*.6,run+.36,.093,r*.99,s*.22);
        for(let i=0;i<=7;i++) {
          const u=hoodX+run*(i/7-.5);
          box(oak,u,eave/2,side+s*.08,.07,eave,.08);
          if (i===7 || kind!=='window') continue;
          const middle=u+run/14;
          box(0x241a13,middle,.935,side+s*.047,run*.12,.647,.033);
          box(aged,middle,.935,side+s*.076,run*.12,.038,.036);
          box(aged,middle,.935,side+s*.076,.039,.647,.035);
        }
        box(aged,hoodX+s*run*.5,.68,0,.06,1.36,r*1.53);
      }
      for(let i=0;i<3;i++) drum(straw,hoodX+.462*(i-1),1.81,0,.392,width*.69,.392,PI/2);
    } else {
      // Split bamboo hoops under a woven mat. Leave the whole bow open
      // for the crew on the rowing boats.
      for(let j=0;j<9;j++) {
        const a=(j-4)*PI/9;
        const h=.14+cos(a)*r*.9, w=sin(a)*r*.9;
        box(straw,hoodX,h,w,run,.042,r*.332,a);
        for (const s of [-1,0,1]) box(aged,hoodX+s*run*.482,h+.022*cos(a),
          w+.022*sin(a),.046,.045,r*.34,a);
      }
      for(const s of [-1,1]) drum(aged,hoodX,.216,s*.46*r,.56,.45,.56);
    }
    if(kind==='mast') {
      const mast=length*.177, high=length*.59;
      drum(oak,mast,high*.5,0,.134,high,.134);
      for (const s of [-1,1]) {
        for(const end of [-1,1]) rod(aged,.03,[mast,high*.956,0],
          [end*half*.786,.24,s*.72*r]);
        rod(aged,.028,[mast,high*.91,0],[mast-.35,.28,s*.85*r]);
      }
      rod(oak,.081,[mast,high*.81,-r],[mast,high*.86,r]);
      drum(straw,mast,high*.834,0,.204,width,.204,PI/2);
      box(rust,mast+.408,high-.167,0,.834,.276,.042,0,.18,-.07);
    } else if(kind==='oar') {
      for(let j=0;j<6;j++) box(aged,half-.93+j*.16,.19,0,.155,.091,r*1.31);
      const pin=half-.168;
      drum(oak,pin,.58,0,.102,.78,.102);
      // Keep one sweep for compatibility, then add one matching sweep per
      // marked crew position. Their handles share the same reach so the
      // animated rowers' hands have visible wooden tools to follow.
      const rowers=crewPositions?.length ? crewPositions : [[x+3,y,z]];
      const c=Math.cos(yaw),s=Math.sin(yaw);
      for(const [i,[wx,,wz]] of rowers.entries()) {
        const dx=wx-x,dz=wz-z;
        const lx=dx*c+dz*s,lz=-dx*s+dz*c;
        const side=lz===0 ? (i%2 ? 1 : -1) : Math.sign(lz);
        rod(oak,.064,[lx-.37,1.01,lz+side*.16],[lx+1.32,-1.16-y,lz+side*.54]);
        box(beam,lx+1.19,-.97-y,lz+side*.5,.72,.079,.21,0,.57,-.738);
      }
    } else {
      for(const s of [-1,1]) drum(oak,half*.61,.276,s*r*.384,.51,.542,.51);
    }
  }

  // Vessel colours used to consume 53 draws per mooring from the same
  // generator as the buildings. Preserve those historical offsets so that
  // adding a boat or a timber cannot move any house, tree or obstacle.
  function reserveMoorings(count) {
    for (let i=0;i<53*count;i++) random();
  }

  function willow(x,z,h,small=false) {
    origin(x,z,random()*2*PI);
    block(0,0,.067*h,.067*h);
    const trunk = [h*.047,h*.408,0];
    rod(aged,h*.083,[0,-.085,0],trunk,true);
    for (let i=0;i<(small?5:8);i++) {
      const angle = i*2.4;
      const radius = (.126+random()*.205)*h;
      const tip = [radius*cos(angle),h*(.698+random()*.31),radius*sin(angle)];
      const joint = [.47*tip[0],.768*tip[1],.47*tip[2]];
      rod(aged,h*.042,trunk,joint,true);
      rod(aged,h*.021,joint,tip,true);
      const green = [0x7f9343,0x9fa748,0x819547,0x667e37,0x98ad53][i%5];
      for (let j=0;j<(small?3:8);j++) {
        const dx = (random()-.5)*h*.346;
        const dz = (random()-.5)*h*.346;
        const l = h*(.149+random()*.314);
        const start = [tip[0]+dx,tip[1]+random()*.754-.315,tip[2]+dz];
        rod(0x605330,.026,tip,start,true);
        place('spray',green,...start,.692,l,.557,.037,j*.86,.049);
        place('spray',green,...start,.565,l*.79,.578,-.091,j*.9,-.162);
        place('spray',green,...start,.46,l*.415,.388,.248,j*.5,.292);
        rod(green,.013,start,[start[0]+.049,start[1]-l,start[2]-.023],true);
      }
    }
  }

  // Compressed street beyond the quay. The opening is lintelled, with an
  // earthen curtain wall and a tiled timber storey above the passage.
  function cityGate() {
    registerRoof(30,'东角子门',4,10,40,PI);
    origin(4,40,PI);
    for (const s of [-1,1]) {
      block(s*47.1,0,90.3,5.16);
      for (let i=0; i<20; i++) {
        const x = s*(4.5+i*4.5);
        box(earthwork,x,3.02,0,4.5,5.94,4.85);
        box(masonry,x,.55,0,4.53,1.1,5.11);
      }
      box(masonry,s*2.49,2.4,0,.64,4.8,5.16);
      box(beam,s*2.15,2.28,2.41,.23,4.56,.3);
      // Open door leaves with transverse braces and rows of iron studs.
      for (let i=0;i<11;i++) {
        box(aged,s*2.115,2.22,2.26-i*.185,.12,4.44,.18);
      }
      for (let j=0;j<5;j++) {
        box(beam,s*2.01,.34+j*.91,1.34,.1,.142,2.1);
        for (let i=0;i<6;i++) place('bud',0x352b24,s*1.95,.34+j*.91,2.16-i*.33,.076,.078,.078);
      }
    }
    box(earthwork,0,5.29,0,4.51,1.4,4.85);
    for (let i=-2; i<=2; i++) box(beam,0,4.52,i*1.19,5.18,.29,.34);
    // B030, tile 02. The portal is square-headed. The sloping masonry
    // flanks the timber opening without narrowing the original cartway.
    for (const s of [-1,1]) {
      block(s*4.55,0,4.22,5.94);
      box(beam,0,4.55,s*2.51,4.86,.26,.28);
      box(aged,0,4.94,s*2.48,4.46,.57,.15);
      box(oak,0,5.26,s*2.54,4.67,.14,.24);
      for (let i=-12;i<=12;i++) box(oak,i*.17,4.93,s*2.58,.057,.54,.06);
      for (const end of [-1,1]) {
        box(masonry,end*4.55,2.97,s*2.60,4.2,5.96,.22,-s*.079);
        for (const x of [2.56,6.53]) {
          box(masonry,end*x,2.97,s*2.39,.23,5.96,.68,-s*.079);
          box(stone,end*x,2.97,s*2.72,.27,5.96,.19,-s*.079);
        }
        box(beam,end*2.18,4.94,s*2.58,.12,.72,.1);
      }
    }
    box(masonry,0,5.91,0,184.58,.26,5.22);
    for (let i=-71; i<=71; i++) {
      if (abs(i)<5) continue;
      box(earthwork,i*1.29,6.28,2.23,1.29,.52,.53);
      box(earthwork,i*1.29,6.75,2.23,.84,.53,.53);
      box(masonry,i*1.29,7.036,2.23,.91,.12,.62);
    }
    // Raised gallery, with the short stair on the end facing the viewer
    // in the scroll. Its lower landing is the wall walk, not the street.
    box(aged,0,6.35,0,8.61,.67,4.21);
    box(oak,0,6.76,0,9.69,.2,5.07);
    for (let i=0;i<5;i++) box(aged,4.98+i*.29,6.04,0,.293,(5-i)*.328,1.28);
    for (const s of [-1,1]) {
      box(beam,0,6.6,s*2.42,9.78,.14,.21);
      for (let i=-5;i<=5;i++) {
        const x=i*.939;
        box(cinnabar,x,7.21,s*2.44,.11,.87,.11);
        box(oak,x,7.66,s*2.44,.164,.055,.164);
        box(beam,x*.88,6.5,s*2.24,.21,.21,.62);
      }
      for (const y of [7.09,7.51]) {
        box(aged,0,y,s*2.44,9.45,.085,.098);
        box(aged,-4.7,y,s*1.22,.098,.085,2.44);
        box(aged,4.7,y,s*1.54,.098,.085,1.83);
        rod(aged,.094,[4.7,y,s*.64],[6.37,y-.85,s*.64]);
      }
      for (const x of [-4.7,4.7]) box(cinnabar,x,7.21,s*.64,.11,.87,.11);
      box(cinnabar,6.37,6.43,s*.64,.11,.89,.11);

      // Five bays on the long wall, three on the end. Turn the same
      // window and bracket assembly through a quarter turn at the corner.
      for (const end of [false,true]) {
        const bays=end?3:5, span=end?1.08:1.56, depth=end?3.9:1.62;
        const width=bays*span, yaw=end?s*PI/2:s>0?0:PI;
        const timber=(mat,x,y,z,w,h,d)=>box(mat,end?s*z:s*x,y,end?-s*x:s*z,w,h,d,0,yaw);
        timber(cinnabar,0,9.28,depth,width+.39,.22,.27);
        timber(beam,0,9.09,depth,width+.26,.106,.21);
        timber(aged,0,9.65,depth+.91,width+1.82,.22,.17);
        timber(beam,0,9.85,depth+1.16,width+2.35,.19,.25);
        for (let i=0;i<=bays;i++) {
          const x=i*span-width/2;
          if (!end || (i>0 && i<bays)) {
            drum(cinnabar,end?s*depth:s*x,8.16,end?-s*x:s*depth,.205,2.62,.205);
          }
          for (let j=0;j<3;j++) {
            timber(j%2?oak:beam,x,9.45+j*.159,depth+.19+j*.15,
              j%2?.72:.22,.16,j%2?.33:1.02+j*.28);
          }
          if (i===bays) continue;
          const mid=x+span/2;
          if (end && s>0 && i===1) {
            timber(0x291f1a,mid,7.97,depth-.35,span,2.22,.05);
            for (const edge of [-1,1]) timber(aged,edge*.46,7.97,depth-.19,.067,2.22,.44);
            continue;
          }
          timber(aged,mid,7.24,depth-.035,span,.78,.11);
          timber(0x35251d,mid,8.31,depth-.076,span,1.43,.08);
          for (const y of [7.61,8.91]) timber(oak,mid,y,depth+.022,span,.094,.156);
          const bars=end?6:9;
          for (let k=1;k<bars;k++) timber(oak,x+k*span/bars,8.26,depth,.047,1.32,.06);
        }
      }
    }

    // A short main ridge and four hips. All slopes share the same section
    // and corner lift so the long and short roof faces meet along each hip.
    const roof=[[0,11.66],[1.18,10.85],[2.43,10.22],[3.42,9.96]];
    const vertices=[],uv=[];
    for (const s of [-1,1]) {
      for (const end of [false,true]) {
        const half=end?0:2.2;
        function point(u,d,h) {
          const x=s*(half+d)*u, z=s*((end?2.2:0)+d);
          const y=h+.31*(d/3.42)**3*u**6;
          return end?[z,y,-x]:[x,y,z];
        }
        function face(a,b,c) {
          for (const [x,y,z] of [a,b,c,c,b,a]) {
            vertices.push(x,y-10,z);
            uv.push(x/11.24+.5,z/6.84+.5);
          }
        }
        for (let k=1;k<roof.length;k++) {
          const [a,h]=roof[k-1], [b,l]=roof[k];
          for (let i=-8;i<8;i++) {
            const u=i/8, v=(i+1)/8;
            const p=point(u,a,h), q=point(u,b,l), r=point(v,b,l);
            face(p,q,r);
            if (a || half) face(p,r,point(v,a,h));
            if (k===3) rod(beam,.166,point(u,b,l-.071),point(v,b,l-.071));
          }
          // Parallel tile courses terminate at the hip instead of fanning
          // out from it. Clip each one to the current band of the roof.
          const rows=Math.floor((half+b)/.21);
          for (let i=-rows;i<=rows;i++) {
            const x=i*.21, from=Math.max(a,abs(x)-half);
            if (b-from<.018) continue;
            const start=h+(l-h)*(from-a)/(b-a);
            const p=point(x/(half+from||1),from,start+.018);
            const q=point(x/(half+b),b,l+.018);
            const slope=Math.atan((p[1]-q[1])/(b-from)), run=(b-from)/cos(slope);
            const yaw=end?s*PI/2:s>0?0:PI;
            const cx=(p[0]+q[0])/2, cy=(p[1]+q[1])/2, cz=(p[2]+q[2])/2;
            place('cover',tile,cx,cy,cz,.112,run+.03,.112,PI/2+slope,yaw);
            if (k===3) box(beam,cx,cy-.117,cz,.097,.14,run+.04,slope,yaw);
          }
          if (!end) for (const edge of [-1,1]) {
            rod(tile,.215,point(edge,a,h+.079),point(edge,b,l+.079));
          }
        }
      }
      box(tile,s*2.18,11.96,0,.24,.61,.32,0,0,-s*.17);
      box(tile,s*2.14,12.22,0,.41,.13,.37);
    }
    shapes.gateRoof=new THREE.BufferGeometry();
    shapes.gateRoof.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    shapes.gateRoof.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    shapes.gateRoof.computeVertexNormals();
    place('gateRoof',tile,0,10,0,1,1,1);
    box(tile,0,11.79,0,4.46,.29,.3);
  }

  function wayside() {
    registerRoof(10,'柳下茅店',-66,4.3,12,PI/2,1.8);
    origin(-66,12,PI/2);
    block(0,-3.51,6.46,.18);
    block(-1.51,1.1,2.96,1.39);
    block(2.21,.81,1.47,.39);
    for (const side of [-1,1]) {
      block(side*3.16,-1.83,.2,3.6);
      box(earthwork,side*3.16,1.06,-1.83,.139,2.15,3.59);
      for (const x of [-3.15,-1.09,1.09,3.15]) {
        const z = -1.78 + side*1.78;
        drum(aged,x,1.28,z,.181,2.56,.18);
        rod(aged,.108,[x,2.38,z],[x,3.61,-1.78]);
      }
      const slope = side*.538;
      for (let i=0;i<4;i++) {
        const dist = (i+.5)*.64;
        box(thatch,0,3.77-dist*.58,-1.78+dist*side,7.47,.184,.86,slope);
      }
      for (let i=0;i<236;i++) {
        const end = side*(2.47+random()*.228);
        const x = (random()-.5)*7.42;
        rod(i%3===1 ? straw : thatch,.018,[x,2.55,-1.78+side*2.02],[x,2.1+random()*.14,-1.78+end]);
      }
      box(aged,0,2.391,-1.78+side*1.78,6.96,.18,.2);
    }
    box(earthwork,0,1.17,-3.52,6.37,2.36,.16);
    rod(aged,.17,[-3.88,3.83,-1.78],[3.88,3.83,-1.78]);
    for (let i=-1;i<=1;i++) {
      box(aged,i*2.08,1.19,-3.359,.115,2.42,.15);
    }
    table(-1.51,.85,2.92,.73,.83);
    table(2.21,.81,1.47,.39,.42);
    for(let i=0;i<6;i++) {
      place('cup',0xe7daba,-1.39+i*.19,.839,.91,.127,.074,.127);
      place('jar',i%2 ? 0x533429 : 0x925433,-2.72+i%3*.47,i<3?.834:0,i<3?.853:1.558,.39,.53,.39);
    }
    pennant(1.04,3.28,blue);
    willow(-69.9,16.21,7.54);
    willow(-72.01,8.1,7.08);
    willow(-64.1,15.96,5.9);
  }

  // Two storeys, open frontage below the gallery, rolled blinds and a paired
  // bamboo frame. The coloured silk is tied to the frame, not to the roof.
  function wineHall() {
    registerRoof(31,'正店 · 彩楼欢门',10,6,56,-PI/2);
    origin(10,56,-PI/2);
    const silks = [rust,blue,straw];
    const screen = paint('cloth',0xe7d1a6,0xc9ad84);
    block(0,-6.5,13.72,.29);
    box(masonry,0,.13,-3.14,14.24,.26,7.27);
    box(stone,0,.061,.67,4,.122,.63);
    for (const s of [-1,1]) {
      block(s*6.75,-3.22,.18,6.73);
      box(plaster,s*6.75,3.34,-3.22,.18,6.3,6.73);
      box(aged,s*6.75,1.67,-3.22,.206,.22,6.773);
      for (let i=0;i<7;i++) {
        const h = (7-i)*.235;
        box(plaster,s*6.75,6.39+h/2,-3.22+i*.492,.2,h,.523);
        box(plaster,s*6.75,6.39+h/2,-3.22-i*.492,.2,h,.523);
      }
      // Brackets and eaves cast a deep shadow over the upper lattice.
      for (let i=0;i<3;i++) {
        const y=[8.34,7.51,6.92,6.58];
        const slope=s*Math.atan((y[i]-y[i+1])/1.48);
        const z=-3.22+s*(i+.5)*1.48;
        const top=(y[i]+y[i+1])/2;
        box(tile,0,top,z,15.91,.165,1.48/cos(slope)+.06,slope);
        for(let k=-34;k<=34;k++) {
          place('cover',tile,k*.229,top+.087,z,.098,1.48/cos(slope)+.037,.098,PI/2+slope);
          if(i===2) box(aged,k*.229,top-.132,z,.087,.105,1.48/cos(slope),slope);
        }
      }
      box(cinnabar,0,6.43,-3.22+s*4.32,15.78,.184,.19);
    }
    box(tile,0,8.51,-3.22,16.1,.27,.35);
    for (const s of [-1,1]) {
      // Raised ends of the main ridge and short returns at the eaves.
      drum(tile,s*7.91,8.65,-3.22,.32,.44,.32,PI/2);
      for (const z of [-1,1]) {
        rod(tile,.133,[s*7.93,8.42,-3.22],[s*7.93,7.61,-3.22+z*1.48]);
        rod(tile,.133,[s*7.93,7.61,-3.22+z*1.48],[s*7.93,7.01,-3.22+z*2.96]);
        rod(tile,.133,[s*7.93,7.01,-3.22+z*2.96],[s*7.93,6.7,-3.22+z*4.44]);
        rod(tile,.17,[s*7.93,6.7,-3.22+z*4.44],[s*7.93,6.95,-3.22+z*4.73]);
      }
    }
    box(aged,0,3.44,-2.71,14,.28,8.16);
    box(beam,0,3.28,1.34,14.36,.16,.23);
    box(beam,0,6.12,.27,14.51,.31,.24);
    box(plaster,0,3.36,-6.52,13.62,6.14,.19);
    box(aged,0,1.04,-6.39,13.62,1.45,.104);
    box(0x39271e,0,4.89,-.19,13.62,2.63,.17);
    for (let i=0;i<6;i++) {
      const x=-6.75+2.7*i;
      block(x,0,.32,.32);
      drum(cinnabar,x,3.31,0,.29,6.12,.29);
      drum(stone,x,.37,0,.49,.25,.49);
      box(beam,x,3.02,-3.22,.194,.259,6.51);
      for(let j=0;j<3;j++) {
        box(cinnabar,x,6+j*.164,.24+j*.123,.34+j*.313,.18,.58+j*.375);
      }
      if(i===5) continue;
      box(screen,x+1.35,4.97,-.075,2.4,1.85,.05);
      for (let k=1;k<=16;k++) {
        box(aged,x+k*2.7/17,4.95,.007,.044,2.06,.058);
        drum(cinnabar,x+k*2.7/17,4,1.192,.042,.826,.042);
      }
      for(const y of [4.02,4.49,5.55,5.98]) box(beam,x+1.35,y,.042,2.64,.081,.106);
      box(cinnabar,x+1.35,4.44,1.19,2.72,.107,.139);
      box(cinnabar,x,4.038,1.19,.125,1.016,.134);
      if(i===2) continue;
      for (let k=0;k<18;k++) box(straw,x+1.35,3.12-k*.032,.196,2.41,.029,.031);
      drum(oak,x+1.35,2.54,.196,.115,2.41,.115,0,0,PI/2);
      table(x+1.35,-.36,2.38,.754,.83,.26);
      block(x+1.35,-.36,2.38,.754);
      for (let j=0;j<5;j++) {
        place('jar',j%2 ? 0x693a26 : 0x849d88,x+.54+j*.41,1.09,-.24,.284,.373,.284);
      }
      for (const z of [-2.4,-4.86]) {
        table(x+1.35,z,1.68,.84,.79,.26);
        table(x+1.35,z+.61,1.53,.26,.45,.26);
        block(x+1.35,z+.17,1.7,1.19);
        for (const dx of [-.45,0,.45]) place('cup',0xe6dfce,x+1.35+dx,1.053,z,.155,.087,.155);
      }
    }
    for (const s of [-1,1]) {
      block(2.13*s,2.31,.27,.27);
      drum(cinnabar,2.13*s,2.94,2.31,.188,5.88,.188);
      drum(stone,2.13*s,.14,2.31,.41,.28,.41);
      rod(oak,.078,[s*2.13,4.08,2.31],[s*2.13,5.84,0]);
      for (const y of [4.57,5.13,5.75]) {
        for(let j=0;j<4;j++) drum(straw,2.13*s,y+j*.028,2.31,.233,.025,.233);
      }
      for(let i=0;i<15;i++) {
        box(i<13 ? blue : straw,s*2.166+.059*sin(i*.48),3.07-i*.125,2.493,.53,.133,.042);
      }
      // Cantilever both wings from the outer bays. Keep the street and
      // the way to the service counters open below the frame.
      rod(oak,.093,[s*4.05,2.54,.08],[s*4.79,3.32,2]);
      rod(oak,.082,[s*4.05,5.94,.12],[s*4.79,5.28,2]);
      drum(beam,s*4.79,4.3,2,.105,2.03,.105);
      rod(oak,.085,[s*2.13,3.27,2.31],[s*1.69,3.27,2.96]);
      rod(oak,.067,[s*2.13,4.36,2.31],[s*1.69,3.27,2.96]);
    }
    // B031, tile 01. Two tiers of tied bamboo sit in front of the
    // balcony. The lower centre projects into the street in three facets.
    function festoon(y,path) {
      for (let i=1;i<path.length;i++) {
        const [a,b,h]=path[i-1], [x,z,rise]=path[i];
        const dx=x-a, dz=z-b, dy=rise-h;
        const span=Math.hypot(dx,dz), width=Math.hypot(span,dy);
        const yaw=-Math.atan2(dz,dx), roll=Math.atan2(dy,span);
        const at=(t,up)=>[a+t*dx,y+h+t*dy+up,b+t*dz];
        box(rust,...at(.5,0),width+.025,.22,.109,0,yaw,roll);
        for (const up of [-.114,.114,.67]) rod(up===.67?oak:straw,.058,at(0,up),at(1,up));
        const n=Math.ceil(span/.46);
        for (let k=0;k<n;k++) {
          const lo=k/n, hi=(k+1)/n;
          rod(oak,.039,at(lo,.114),at(hi,.67));
          rod(oak,.039,at(lo,.67),at(hi,.114));
          place('bud',k%2?rust:blue,...at((lo+hi)/2,.39),.185,.17,.15);
          for (const t of [.25,.75]) {
            box(k%2?straw:screen,...at((k+t)/n,-.262),span/n*.48,.275,.056,0,yaw);
          }
        }
      }
      for (const [x,z,lift] of path) {
        const top=y+lift+.67;
        drum(oak,x,top-.165,z,.068,1.16,.068);
        for (let j=0;j<3;j++) {
          const w=.23-.041*j;
          place('bud',j===1?straw:rust,x,top+.11+j*.151,z,w,.196,w);
        }
      }
    }
    festoon(3.31,[[-5.38,1.55,.49],[-4.79,2,0],[-2.54,2,0],[-1.69,2.96,0],
      [1.69,2.96,0],[2.54,2,0],[4.79,2,0],[5.38,1.55,.49]]);
    festoon(5.24,[[-5.54,1.37,.57],[-4.79,2,0],[-2.13,2.31,0],[0,2.31,0],
      [2.13,2.31,0],[4.79,2,0],[5.54,1.37,.57]]);
    drum(oak,0,4.65,2.31,.097,4.46,.097,0,0,PI/2);
    for (let i=0;i<3;i++) {
      const x=(i-1)*1.42;
      for(let j=0;j<16;j++) {
        const t=(j+.5)/16;
        const h=4.65-.51*sin(PI*t);
        box(silks[i],x-.71+1.42*t,h,2.39,.128,.337,.08,0,0,-.84*cos(PI*t));
        box(straw,x-.71+1.42*t,h-.103,2.44,.128,.032,.022,0,0,-.84*cos(PI*t));
      }
      place('bud',rust,x-.71,4.71,2.5,.382,.388,.163);
    }
    place('bud',rust,2.13,4.71,2.5,.382,.388,.163);
    // Only the left placard is fully legible (01, 660, 418). Stroke
    // outlines are interpreted in local metres, independent of OS fonts.
    const sign=-3.53;
    block(sign,2.06,.94,.14);
    box(screen,sign,1.98,2.06,.79,1.42,.083);
    for (const side of [-1,1]) {
      box(beam,sign+side*.404,1.98,2.06,.064,1.58,.123);
      box(cinnabar,sign,1.98+side*.72,2.06,.94,.07,.14);
      rod(aged,.026,[sign+side*.29,2.73,2.06],[sign+side*.16,3.26,2]);
    }
    function inscription(y,lines) {
      for (const [u,v,x,w] of lines) {
        const dx=(x-u)*.061, dy=(v-w)*.061;
        box(0x302219,sign+(x+u-10)*.0305,y+(10-w-v)*.0305,2.112,
          Math.hypot(dx,dy)+.022,.043,.012,0,0,Math.atan2(dy,dx));
      }
    }
    inscription(2.32,[[1,1,9,1],[5,1,5,9],[5,4.6,8.7,4.6],[2,4.8,2,9],[.45,9,9.6,9]]);
    inscription(1.65,[[4.7,.2,5.6,1.6],[1.4,1.8,9.5,1.8],[1.55,1.75,1.42,6.4],
      [1.42,6.4,.36,9],[5.6,2.7,5.6,6.1],[5.6,4,9.1,4],[3.3,6.1,8.4,6.1],
      [3.3,6.1,3.3,9.7],[8.4,6.1,8.4,9.7],[3.3,9.22,8.4,9.22]]);
  }

  // A compact sedan chair anchors the carrying poses in G122/G123 in front
  // of the wine hall. The canopy, curtains and paired shafts are deliberately
  // plain because the handscroll only exposes a small procession silhouette.
  function palanquin() {
    origin(2.05,62.2,0);
    quay.userData.palanquin={center:[2.05,62.2],shafts:2,status:'局部姿态锚点'};
    box(aged,0,1.16,0,1.24,1.18,1.02);
    box(rust,0,2.01,0,1.55,.14,1.52);
    for (const side of [-1,1]) {
      box(blue,side*.58,1.58,0,.055,.89,.93);
      rod(beam,.074,[side*.67,.98,-2.12],[side*.67,.98,2.12]);
      drum(oak,side*.67,.98,-2.2,.103,.22,.103,PI/2);
      drum(oak,side*.67,.98,2.2,.103,.22,.103,PI/2);
    }
    for (const z of [-.62,.62]) {
      rod(aged,.026,[0,1.94,z],[0,2.16,z]);
      box(straw,0,1.92,z,1.34,.09,.08);
    }
  }

  // Low courtyard wings and farm buildings use the same pitch on both
  // sides. Vary the bay widths and front setbacks along each lane.
  function dwelling(x,z,yaw,w,d,h,reed=false,number) {
    registerRoof(number,reed?'村舍':'瓦舍',x,h+d*(reed ? .31 : .204)+.105,z,yaw);
    origin(x,z,yaw);
    block(0,0,w+.08,d+.08);
    const wall=reed ? earthwork : plaster;
    const roof=reed ? thatch : tile;
    const rise=d*(reed ? .31 : .204);
    const span=d*.5+.48;
    const pitch=Math.atan(rise/span);
    box(wall,0,h/2,0,w,h,d);
    box(stone,0,.23,0,w+.106,.46,d+.1);
    for(const s of [-1,1]) {
      box(roof,0,h+rise*.5,s*span*.5,w+1.05,.161,span/cos(pitch)+.04,s*pitch);
      box(aged,0,h-.099,s*(span-.08),w+1.04,.156,.137);
      box(aged,s*(w*.5-.054),h*.5,d*.5,.139,h,.147);
      for(let i=0;i<4;i++) {
        box(wall,s*(w*.5-.037),h+rise*(i+.5)/4,0,.086,rise/4,d*(4-i)/4);
      }
    }
    box(roof,0,h+rise+.105,0,w+1.12,.211,.238);
    box(beam,0,1.113,d*.5+.035,1.47,2.22,.088);
    for (const s of [-1,1]) {
      box(aged,s*w*.296,1.57,d*.5+.039,w*.218,1.2,.09);
      for (let j=-2;j<=2;j++) box(oak,s*w*.296+j*w*.041,1.57,d*.5+.096,.055,1.165,.047);
    }
  }

  function courtyard(x,z,w,d,number) {
    const span=w*.5;
    const h=2.82+random()*1.65;
    dwelling(x,z-d*.5+2.75,0,w-1.72,4.66,h,false,number);
    for(const s of [-1,1]) {
      const width=span-1.18;
      const u=x+s*(span-width*.5);
      dwelling(x+s*(span-2.16),z+.99,-s*PI/2,d-9.23,3.39,h*.7+.69,false,number+(s<0?1:2));
      origin(u,z+d*.5-.61);
      block(0,0,width,.32);
      box(plaster,0,1.086,0,width,2.17,.32);
      box(tile,0,2.241,0,width+.1,.14,.59);
      box(stone,0,.198,0,width,.396,.372);
    }
    origin(x,z+d*.5-.61);
    for(const s of [-1,1]) {
      box(beam,s*1.139,1.289,0,.171,2.58,.178);
      box(tile,0,2.824,s*.384,3.26,.15,.914,s*.394);
    }
    box(beam,0,2.503,0,2.74,.276,.29);
    if(random()<.64) willow(x+2.35,z+2.31,h+1.6,true);
    else {
      origin(x,z);
      table(-1.6,1.1,2.3,.9,.77);
      block(-1.6,1.1,2.3,.9);
      for (let i=0;i<4;i++) place('jar',i%2 ? 0x965638 : 0x634329,-2.28+i*.42,.77,1.1,.29,.32,.29);
    }
  }

  function streets() {
    wineHall();
    palanquin();
    seed=layoutAfter.B031;
    const flags = [rust,straw,blue];
    for (const s of [-1,1]) {
      for (const [index,z] of [20.5,30.5,49.41,58.41,75.64,84.54,93.9].entries()) {
        if(s===1 && (index===2 || index===3)) continue;
        const x=4+s*(5.6+random()*.64);
        riversideHouse(x,z,-s*PI/2,7.29+random()*.87,3.07+random()*2.82,flags[(index+(s+1))%3],(s<0?32:39)+index);
      }
      for (let i=0;i<4;i++) {
        const x = 4+s*(25.5+19.78*i);
        const base=(s<0?100:160)+12*i;
        courtyard(x,54.65,15.8+1.85*random(),15.27+2.78*random(),base);
        courtyard(x,80.12,15.65+2.14*random(),15.12+2.57*random(),base+3);
        dwelling(x,98.4,PI,10+random()*5,5.66,3.07+random()*2.01,false,base+6);
        if(i<2 || s===1) {
          courtyard(x,24.64,16.41,17.8,base+7);
          registerRoof(base+10,'横街敞棚',x+4.52,2.43,70.47,PI);
          origin(x+4.52,70.47,PI);
          table(0,0,4.26,.76,.87);
          block(0,0,4.26,.76);
          for (const u of [-2,2]) drum(aged,u,1.221,0,.097,2.442,.097);
          box(flags[i%3],0,2.43,0,4.67,.081,2.16,.14);
          for(let j=0;j<6;j++) drum(j%2 ? blue : straw,j*.516-1.25,1.03,0,.32,.737,.32,PI/2);
        }
        if(i%2===0) willow(x+6.12,64.13,6.32,true);
      }
      for (const z of [16.98,35,45.28,71.55,89.08]) willow(4+s*4.09,z,5.11+random()*1.66,true);
      for (let i=0;i<3;i++) {
        riversideHouse(5.8+s*5.28,-32.16-9.37*i,-s*PI/2,7.32,3.13+random()*1.97,flags[i],(s<0?46:49)+i);
      }
    }
  }

  // A checker of fields, threshing yards and open village lanes. All strips
  // stop short of the cart track leading east to the bridge market.
  function countryside() {
    origin();
    for(const z of [-51,-33,17.6,30.72]) {
      for(let i=0;i<6;i++) {
        const x=-107+i*12.14;
        const depth=z>0 ? 11.41 : 15.62;
        if (z===17.6 && (i===3 || i===4)) continue;
        const crop=i%3===0 ? 0x858a47 : i%3===1 ? 0x70894d : 0xb2ae66;
        for(let j=0;j<9;j++) {
          const u=x+(j-4)*1.235;
          box(grass,u,.017,z,1.22,.074,depth);
          box(crop,u-.47,.059,z,.171,.048,depth-.058);
        }
        for(const s of [-1,1]) box(earthwork,x+s*5.81,.075,z,.41,.15,depth+.482);
      }
    }
    for(const [i,[x,z,a]] of [[-108,13.6,.1],[-92,12.04,PI],[-81,12.24,PI],[-51,12.1,PI],[-42,14.36,-PI/2],
      [-88,-20.32,0],[-65,-20.12,0],[-56,-19.73,0],[-39,-20.75,.07]].entries()) {
      dwelling(x,z,a,6.48+random()*1.05,4.32,2.54+random()*.63,true,1+i);
    }
    for(const x of [-103,-86.4,-60.8,-46.8,-34.3]) {
      origin(x,10.05);
      for(let i=0;i<=8;i++) drum(aged,i*.604-2.42,.475,0,.076,.958,.076);
      for(const y of [.35,.79]) box(oak,0,y,0,4.98,.069,.076);
      block(0,0,4.98,.112);
    }
    for(let i=0;i<9;i++) {
      const x=-108+8.54*i;
      willow(x,-.98,4.24+random()*2.33,true);
      willow(x+1.82,-16.96,5.36+random()*2.45,true);
      if(i%2===0) willow(x-2.97,9.12,5.28+random(),true);
    }
    for(const [i,x] of [-28.07,-19.19,-9.82,20.09,31.12,44.1,57.31,69.9,82.16].entries()) {
      dwelling(x,-39.8,0,8.11+random()*1.6,4.44,3.03+random()*1.52,false,52+i*2);
      dwelling(x,-49.62,PI,6.22+random()*1.84,5.12,3.03+random(),false,53+i*2);
    }
  }

  function wharves() {
    reserveMoorings(8);
    for(const x of [-62,-30,44,66]) {
      origin(x,-1.985);
      for(let j=0;j<11;j++) box(oak,j*.27-1.35,-.072,-1.43,.26,.115,3.24);
      for(const s of [-1,1]) {
        drum(aged,s*1.33,-.406,-2.83,.189,1.72,.189);
        for (let i=0;i<3;i++) {
          const u=s*(1.815+i*.64);
          drum(aged,u,.32,.83,.537,.64,.537);
          drum(beam,u,.56,.83,.555,.052,.555);
        }
        block(s*2.46,.83,1.87,.56);
      }
    }
    for(let i=0;i<7;i++) {
      const x=38.91+i*11.91;
      dwelling(x,-21.23,0,9.3,5.46,3.8+random()*1.1,false,70+i*2);
      dwelling(x,5.82,PI,8.73,5.03,3.4+random()*1.48,false,71+i*2);
      willow(x-4.81,-16.84,5.39+random(),true);
      willow(x+3.71,.22,4.7+random(),true);
    }
  }

  bank(-2,-1);
  bank(-15,1);
  bridge();
  seed=layoutAfter.B029;
  barrow();
  boat(boats.find(vessel=>vessel.kind==='bridge'));
  seed=layoutAfter.S017;
  landing();
  house(-3.35,2.62,PI/2,7.56,3.14,11,true);
  for (const [i,[x,z,w,h]] of [
    [-20,-17.95,8,3.14],[-11.9,-18.18,6.24,4.84],[-4.61,-18.3,7.31,3.22],
    [.03,-24.33,5.82,3.9],[12.54,-21.83,7.7,4.7],[20.43,-17.92,7.14,3.32]
  ].entries()) house(x,z,0,w,h,12+i);
  // The open street ends beyond the landing. Keep both bridge ramps accessible.
  for (const [i,[x,z,angle,w,h,cloth]] of [
    [27.4,-18.14,0,7.742,5.149,blue],[30.12,-24.1,0,7.14,3.18,straw],
    [20.54,-24.56,0,7.668,5.416,rust],[-18.3,-24.86,0,7.961,4.926,blue],
    [13.835,1.884,PI,7.374,3.56,rust],[22.168,2.51,PI,7.747,5.42,straw],
    [29.582,1.696,PI,6.241,3.272,blue],[-15.43,10.87,PI,8.411,4.957,straw],
    [-24.76,10.81,PI,7.66,3.016,blue],[-3.649,12.69,PI/2,6.45,4.721,blue],
    [11.234,12.273,-PI/2,8.564,3.42,straw]
  ].entries()) riversideHouse(x,z,angle,w,h,cloth,18+i);
  const shoreSeed=seed;
  for(const vessel of boats) if(vessel.kind!=='bridge') mooredBarge(vessel);
  seed=shoreSeed;
  reserveMoorings(2);
  for (const [x,z,h] of [
    [-17,-16.87,6.4],[-8.52,-16.95,5.8],[.34,-16.92,5.33],[9.8,-16.91,5.97],
    [16.9,-16.92,7.1],[-3.84,-24,7.7],[3.1,-28,9.81],[16.73,-28,8.64],
    [23.385,-16.89,7.341],[30.685,-16.92,5.913],[10.871,-.914,6.513],
    [18.01,-1.089,7.532],[25.753,-.831,5.768],[-10.16,-.947,6.312],
    [-1.471,9.335,5.585],[9.317,9.188,6.796]
  ]) willow(x,z,h);

  cityGate();
  seed=layoutAfter.B030;
  wayside();
  streets();
  countryside();
  wharves();
  // The camera can rise above the street. Keep the houses and willow belts
  // going beyond the playable district so the horizon is not a cut edge.
  for(let i=-8;i<=8;i++) {
    const x=i*14.9+random()*2.75;
    if(abs(x)>9) {
      dwelling(x,108.5+random()*3.5,PI,8.3+random()*4.3,5.8,3.4+random()*2.84);
      if(i%3) willow(x-6.27,106.75,5.6+random()*2.7,true);
    }
    if(i>=-2) {
      dwelling(x,-64.6+random()*2.5,0,9.35+random()*3.5,5.13,3.2+random()*2.89);
      if(i%2) willow(x+6.2,-60.5,6.7,true);
    }
  }
  for(const side of [-1,1]) {
    for(let i=0;i<5;i++) {
      const x=side*(103.6+random()*3.7);
      dwelling(x,47.2+13.76*i,-side*PI/2,8.4,5.7,3.12+random()*2.27);
      willow(x-side*3.6,50.26+13.72*i,6.4+random()*1.7,true);
    }
  }
  // Keep the distant city and countryside legible from above. The foreground
  // boundaries remain unchanged. These clusters only occupy the horizon.
  function grove(x,z,n) {
    origin(x,z);
    for(let i=0;i<n;i++) {
      const dx=(random()-.5)*15, dz=(random()-.5)*9;
      const h=3.5+random()*5.7;
      drum(aged,dx,h*.32,dz,.28,h*.96,.28);
      const green=[0x717544,0x586a42,0x828544,0x949353][i%4];
      for(let j=0;j<3;j++) {
        const a=2.095*j;
        place('leaf',green,dx+cos(a)*.94,h*(.65+random()*.32),dz+sin(a)*1.14,
          2.35+random(),h*.56,2.34+random(),.2,a);
      }
    }
  }
  for(const side of [-1,1]) {
    for(let i=0;i<18;i++) {
      const x=(i-8.5)*16.75+random()*6;
      const z=side===1 ? 117+random()*9 : -73-random()*8;
      grove(x,z,4+i%6);
      if (i%3!==1 && x> -82) {
        origin(x,z+side*8.8);
        const w=8.3+random()*6;
        const h=3.45+random()*2.3;
        box(plaster,0,h*.42,0,w,h*1.22,6.3);
        for(const s of [-1,1]) box(tile,0,h+.85,s*1.78,w+1.16,.25,4.1,.434*s);
      }
    }
    for(let i=0;i<14;i++) {
      const z=i*13.68-70+random()*7;
      if (z< -20 || z>4) grove(side*(126+random()*6),z,4+i%5);
    }
  }
  // Keep the addition after the seeded backdrop so it cannot move existing
  // courtyards, trees or obstacles. A service lane separates the two rows.
  for (const {number,x,width} of quayRow) {
    riversideHouse(x,-27,0,width,2.52+width*.104,number%2 ? straw : blue,number);
  }
  // A level timber crossing before the gate. Leave the central cartway
  // continuous with the ground, with collidable rails on both edges.
  origin(4,29.8);
  registerRoof(93,'城前栏桥',4,.04,29.8,PI);
  for (let i=-10;i<=10;i++) box(oak,0,.014,i*.317,5.82,.048,.309);
  for (const s of [-1,1]) {
    block(s*2.81,0,.15,6.58);
    for (let j=-3;j<=3;j++) {
      box(beam,s*2.81,.54,j*1.08,.145,1.08,.145);
      box(oak,s*2.81,1.1,j*1.08,.193,.08,.193);
    }
    for (const y of [.31,.58,.92]) box(aged,s*2.81,y,0,.116,.096,6.6);
  }
  // B093. A shallow local channel sits below the front bridge. The handscroll
  // only exposes the crossing and dark water under its rails, so keep the
  // banks narrow and leave the exact downstream course open for later review.
  origin();
  const canalGeometry = new THREE.PlaneGeometry(5.38,16.8,48,24);
  const canalVertices = canalGeometry.attributes.position;
  for (let i=0;i<canalVertices.count;i++) {
    const cx=canalVertices.getX(i), cz=canalVertices.getY(i);
    canalVertices.setZ(i,.012*sin(cx*3.4+cz*.41)+.008*cos(cz*1.7-cx*2.2));
  }
  canalGeometry.computeVertexNormals();
  const canal = new THREE.Mesh(canalGeometry,new THREE.MeshPhysicalMaterial({
    color:0x4e756c,roughness:.33,clearcoat:.55,clearcoatRoughness:.24,
    transparent:true,opacity:.91
  }));
  canal.name='B093-waterway';
  canal.rotation.x=-PI/2;
  // Keep the shallow surface just below the timber deck and above the
  // surrounding ground mesh so it remains visible from the gate approach.
  canal.position.set(4,.008,29.8);
  canal.receiveShadow=true;
  quay.add(canal);
  quay.userData.waterway={id:'B093',center:[4,.008,29.8],size:[5.38,16.8],status:'局部复原'};
  for (const side of [-1,1]) {
    const cx=4+side*2.87;
    box(earthwork,cx,.035,29.8,.38,.35,16.9);
  }
  // Upstairs furnishings never block the path beneath the gallery.
  for(const {x,y,z,yaw} of gallerySeats) {
    origin(x,z,yaw);
    table(0,0,.44,.35,.424,y);
    table(0,.623,.81,.38,.742,y);
    for(const side of [-1,1]) {
      place('cup',0xd6c190,.094*side,y+.743,.58,.092,.057,.092);
    }
    place('jar',0x668d79,-.267,y+.743,.703,.135,.192,.135);
  }
  // Each spatial group shares one draw per geometry and material.
  const materials = new Map();
  for (const [name, {shape,map,items}] of batches) {
    const key = shape==='spray' ? 'foliage' : map;
    if (!materials.has(key)) {
      materials.set(key,new THREE.MeshStandardMaterial({
        map: map ? surfaces[map] ?? null : null,
        roughness: map==='wood' ? .78 : .94,
        side: shape==='spray' ? THREE.DoubleSide : THREE.FrontSide
      }));
    }
    const mesh = new THREE.InstancedMesh(shapes[shape],materials.get(key),items.length);
    mesh.name = name;
    items.forEach(({matrix,color},i) => {
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,color);
    });
    // The opaque roof deck and thick branches already cast the main shade.
    mesh.castShadow = !['cover','spray','twig'].includes(shape);
    mesh.receiveShadow = true;
    quay.add(mesh);
  }
  scene.add(quay);
  return quay;
}
