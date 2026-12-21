import { boats } from './boats.js';
import { quayRow } from './scroll-data.js';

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
    block(1.15,0,1.09,2.35);
    for (const s of [-1,1]) block(s*1.785,0,.16,19.8);
    const height = z => 2.5 * (1-(z/9.9)**2);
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
    table(1.25,0,.69,2.04,.68,height(.93));
    for (let j=0;j<7;j++) {
      const z = (j-3)*.264;
      place('jar',j%3 ? 0x915430 : 0x636a51,1.23,3.16,z,.224,.31,.224);
      drum(rust,1.23,3.473,z,.133,.027,.133);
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
      rod(beam,.26,[-2,height(z)-.726,z],[2,height(z)-.726,z]);
      for (const side of [-1,1]) {
        const x = side*1.733;
        const pitch = Math.atan(z*5/98.01);
        // Bearing blocks sit above the projecting ends of the cross timbers.
        box(oak,x,height(z)-.455,z,.226,.304,.317,pitch);
        for (const offset of [-.082,0,.082]) {
          box(aged,side*1.858,height(z)-.544,z+offset,.036,.482,.039,pitch);
        }
        drum(oak,side*2.002,height(z)-.726,z,.207,.009,.207,0,0,PI/2);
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
        box(beam,x,(y+endY)/2+.544,z+.55,.06,.57,.06);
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
    frame.setPosition(x,y+.18,z);
    const breadth = x => 1.12-.66*(x/4.4)**4;
    const sheer = x => .29*(x/4.4)**4;
    for (let i=-20;i<20;i++) {
      const x = (i+.5)*.22;
      box(oak,x,-.25,0,.219,.14,breadth(x)*2);
      box(aged,x,-.779,0,.225,.983,breadth(x)*1.59);
      for (const side of [-1,1]) {
        const yaw = side*Math.atan(2.64*(x/4.4)**3/4.4);
        const lift = sheer(x);
        const offset = breadth(x)*side;
        box(beam,x,-.64+lift,offset-.11*side,.241/cos(yaw),1.17,.13,side*.198,yaw);
        box(oak,x,-.04+lift,offset,.237/cos(yaw),.117,.113,0,yaw);
        if (!(i%3)) box(beam,x,-.15+lift,offset-.1*side,.12,.51,.127,0,yaw);
      }
    }
    for (const end of [-1,1]) box(beam,end*4.356,-.322,0,.124,1.21,1.021);
    // Woven awning over arched bamboo hoops.
    for (let i=0; i<15; i++) {
      const angle = ((i+.5)/15-.5)*PI;
      box(straw,-.84,.064+cos(angle)*1.032,sin(angle)*1.032,4.568,.041,.224,angle);
      for (let j=0;j<6;j++) {
        box(aged,-3.125+j*.915,.064+cos(angle)*1.055,sin(angle)*1.055,.048,.045,.23,angle);
      }
    }
    for (let i=0;i<4;i++) {
      const x = -1.12+(i%2)*1.63;
      place('bud',straw,x,.008,i>1?.56:-.55,1.54,.48,.74);
    }
    rod(beam,.161,[-4.16,.146,-.79],[3.91,.287,-.748]);
    rod(oak,.064,[-3.67,.125,.925],[3.56,.14,.951]);
    for (let i=0;i<7;i++) drum(straw,2.088+i*.06,.271,-.762,.186,.042,.186,0,0,PI/2);
    rod(aged,.082,[-3.66,.46,0],[-5.46,-1.245,.38]);
    box(beam,-5.12,-.932,.312,.78,.104,.39,0,.21,.755);
    for (const side of [-1,1]) {
      for (let i=0;i<3;i++) {
        box(aged,-.63,-.266-.211*i,side*(1.107-.046*i),4.95,.041,.056);
      }
      for (let i=0;i<5;i++) {
        const x = -2.89+i*.944;
        rod(straw,.016,[x,.114,side*1.042],[x+.152,-.286,side*1.102]);
      }
    }
    // A hawser coiled flat beside the bow, clear of the boatman's footing.
    for (let i=0;i<4;i++) {
      const r = .094+i*.033;
      for (let j=0;j<14;j++) {
        const a = PI*2*j/14;
        box(straw,1.851+r*sin(a),-.16,.426+r*cos(a),r*.476,.03,.032,0,a);
      }
    }
    for (const x of [-3.474,-3.981]) {
      drum(oak,x,.042,.211,.379,.451,.379);
      for (const y of [-.075,.211]) drum(aged,x,y,.211,.393,.036,.393);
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

  function mooredBarge({world:[x,y,z],length,width,yaw,kind}) {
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
      rod(oak,.079,[half-.37,1.01,.48],[half+1.32,-1.16-y,-.61]);
      box(beam,half+1.19,-.97-y,-.51,.72,.079,.245,0,.57,-.738);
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
    box(masonry,0,5.91,0,184.58,.26,5.22);
    for (let i=-71; i<=71; i++) {
      if (abs(i)<4) continue;
      box(earthwork,i*1.29,6.28,2.23,1.29,.52,.53);
      box(earthwork,i*1.29,6.75,2.23,.84,.53,.53);
      box(masonry,i*1.29,7.036,2.23,.91,.12,.62);
    }
    const roof = [[0,10.72],[1.3,9.95],[2.37,9.52],[3.42,9.28]];
    for (const s of [-1,1]) {
      box(cinnabar,0,8.92,s*2.14,10.08,.27,.29);
      box(beam,0,8.58,s*2.14,9.86,.13,.23);
      box(aged,0,6.58,s*1.83,9.1,1.13,.13);
      box(0x35251d,0,7.77,s*1.75,9.1,1.68,.15);
      box(beam,0,7.16,s*1.87,9.24,.15,.22);
      for (let i=-28;i<=28;i++) box(oak,i*.161,7.84,s*1.89,.049,1.38,.068);
      for (let i=0;i<=5;i++) {
        const x = (i-2.5)*1.84;
        drum(cinnabar,x,7.61,s*2.056,.28,3.15,.28);
        box(stone,x,6.1,s*2.056,.46,.23,.46);
        for (let j=0;j<3;j++) {
          box(beam,x,8.91+j*.13,s*(2.12+j*.16),.42+j*.18,.14,.54+j*.33);
        }
      }
      box(aged,s*4.59,7.58,0,.17,3.1,4.14);
      for (let k=1;k<roof.length;k++) {
        const [a,h]=roof[k-1], [b,l]=roof[k];
        const angle = s*Math.atan((h-l)/(b-a));
        const run = (b-a)/cos(angle);
        box(tile,0,(h+l)/2,s*(a+b)/2,11.2,.17,run+.05,angle);
        for(let i=-28;i<=28;i++) {
          const x=i*.197;
          place('cover',tile,x,(h+l)/2+.081,s*(a+b)/2,.125,run+.04,.125,PI/2+angle);
          box(beam,x,(h+l)/2-.153,s*(a+b)/2,.104,.134,run+.04,angle);
        }
      }
    }
    box(tile,0,10.83,0,11.59,.31,.31);
    for(let i=-6;i<=6;i++) {
      const rise = 1.63-abs(i)*.189;
      for (const s of [-1,1]) box(aged,s*4.59,9.084+rise*.5,i*.32,.17,rise,.32);
    }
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
    registerRoof(31,'彩楼欢门',10,6,56,-PI/2);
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
      for(let i=0;i<26;i++) {
        box(i<23 ? blue : straw,s*2.166+.059*sin(i*.48),4.46-i*.125,2.493,.53,.133,.042);
      }
    }
    for(const y of [4.65,5.24,5.82]) drum(oak,0,y,2.31,.097,5.23,.097,0,0,PI/2);
    for(let i=0;i<12;i++) {
      const x=-2.13+i*.355;
      rod(oak,.045,[x,5.24,2.31],[x+.355,5.82,2.31]);
      rod(oak,.045,[x,5.82,2.31],[x+.355,5.24,2.31]);
    }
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
  barrow();
  boat(boats.find(vessel=>vessel.kind==='bridge'));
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
