import { makeHead, travellerGeometry } from './heads.js';
import { figures } from './figures.js';
import { bridgeHeight } from './navigation.js';

const { sin, cos, PI, abs, atan2, max, min } = Math;
const TAU = PI * 2;
const dyes = [0x647675,0xada088,0x956454,0x596455,0x9f835c,0xa69179,0x605460,
  0x484e57,0x996052,0x496461,0x725439,0xb0ab93,0x89695d,0x947450];
const skin = 0xc48861, hair = 0x221c1b, reed = 0xb38950, oak = 0x69442b;
const waistAngles={lean:.63,rest:.27,point:.36,signal:.1,brace:.47,seated:.19,welcome:.16,talk:.08,row:.34,exchange:.24,receive:.2,wait:.16,carry:.46,lead:.28,load:.54,escort:.18};
const seatDrop=.377;

// Closed street paths with semicircular ends, parameterised by distance in
// metres. The turn does not teleport a pedestrian or reverse a cart in place.
function street(x,z,u,v,r,count,speed,phase,bridge=false) {
  const length = Math.hypot(u-x,v-z), heading = atan2(u-x,v-z);
  const lap = 2*(length+PI*r), dx = sin(heading), dz = cos(heading);
  function sample(distance,out) {
    const d = (distance%lap+lap)%lap;
    const back = d>=lap*.5;
    const p = back ? d-lap*.5 : d;
    const a = max(0,p-length)/r, lateral = r*cos(a)*(back ? -1 : 1);
    const forward = min(length,p)+r*sin(a);
    const l = back ? length-forward : forward;
    out.x = x+dx*l+dz*lateral;
    out.z = z+dz*l-dx*lateral;
    out.yaw = heading-(back ? PI : 0)-a;
    out.y = bridge ? bridgeHeight(out.z) : 0;
    return out;
  }
  return {sample,lap,count,speed,phase,bridge};
}

// Each part is swept once, then instanced for all wearers. Rows run from the
// bottom to the top: height, radii, centre X and Z. The hems have uneven folds.
function model(T,build) {
  const positions=[], colors=[], uv=[], triangles=[];
  const color = new T.Color();
  function section(dye,rows,n=10,pleat=0) {
    color.setHex(dye);
    const start = positions.length/3;
    rows.forEach(([y,w,d=w,x=0,z=0],i)=>{
      for(let j=0;j<=n;j++) {
        const a = j*TAU/n;
        const fold = pleat*(.64*sin(5*a+y*4)+.36*cos(8*a-y*13));
        positions.push(x+w*sin(a)*(1+fold),y,z+d*cos(a)*(1+fold));
        const light = .93+fold*1.65;
        colors.push(light*color.r,light*color.g,light*color.b);
        uv.push(j/n,y*2);
        const k = start+i*(n+1)+j;
        if(i && j) triangles.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
      }
    });
  }
  function oval(dye,x,y,z,w,h,d,n=8) {
    section(dye,[-1,-.72,0,.72,1].map(t=>{
      const r = Math.sqrt(1-t*t);
      return [y+h*t,w*r,d*r,x,z];
    }),n);
  }
  function pole(dye,r,from,to) {
    const a = new T.Vector3(...from), b = new T.Vector3(...to);
    const axis = b.clone().sub(a).normalize();
    const cross = axis.clone().cross(abs(axis.y)>.9 ? new T.Vector3(1,0,0) : new T.Vector3(0,1,0)).normalize();
    const other = axis.clone().cross(cross);
    color.setHex(dye);
    for (let i=0;i<=6;i++) {
      const angle = i*PI/3;
      const delta = cross.clone().multiplyScalar(cos(angle)*r).addScaledVector(other,sin(angle)*r);
      const k = positions.length/3;
      positions.push(...delta.clone().add(a).toArray(),...delta.add(b).toArray());
      colors.push(...color.toArray(),...color.toArray());
      uv.push(0,i/6,1,i/6);
      if(i) triangles.push(k-2,k,k+1,k-2,k+1,k-1);
    }
  }
  build(section,oval,pole);
  const g = new T.BufferGeometry();
  for (const [name,values,size] of [['position',positions,3],['color',colors,3],['uv',uv,2]]) {
    g.setAttribute(name,new T.Float32BufferAttribute(values,size));
  }
  g.setIndex(triangles);
  g.computeVertexNormals();
  return g;
}

// Clothes, head coverings and tools are chosen independently of the route.
function wardrobe(part,detail) {
  for(const woman of [false,true]) {
    const hem = woman ? .19 : .51;
    const rows=[[hem,woman?.294:.251,.205],[hem+.05,woman?.293:.248,.203],
      [.89,.211,.159],[1.07,.17,.126],[1.15,.19,.139],[1.28,.207,.141],
      [1.355,.216,.127],[1.398,.169,.109],[1.434,.07,.064]];
    function dress(s,full) {
      s(0xf7efe3,full?rows:rows.slice(0,4),18,.064);
      s(0x645749,[[hem,.258+(woman?.047:0),.21],[hem+.024,.256+(woman?.047:0),.21]],18,.063);
    }
    part(woman ? 'skirt' : 'robe',s=>dress(s,true),'cloth');
    // With a deep forward bend the hem must stay over the legs. The top
    // overlaps the lower garment under the belt at the waist joint.
    detail(woman ? 'longHem' : 'shortHem',s=>dress(s,false),'cloth');
    if(!woman) detail('jacket',s=>s(0xf7efe3,rows.slice(2),18,.064),'cloth');
  }
  // Drape the cloth over bent knees and leave space beneath the stool.
  detail('lap',s=>{
    s(0xf7efe3,[[.254,.23,.066,0,.446],[.435,.232,.119,0,.407],
      [.515,.235,.359,0,.196],[.588,.218,.314,0,.164],[.627,.204,.162],[.67,.193,.14]],18,.052);
    s(0x645749,[[.253,.235,.069,0,.446],[.276,.236,.074,0,.441]],18,.04);
  },'cloth');
  part('collar',(s,o,p)=>{
    s(skin,[[1.394,.069],[1.544,.059]]);
    s(0x3c322c,[[.991,.207,.158],[1.046,.197,.152],[1.065,.179,.14]],14);
    // Keep the two facings over the convex chest, through the crossover.
    for(const side of [-1,1]) {
      const p1=[side*.065,1.419,.078],p2=[side*.057,1.369,.126];
      const p3=[side*.024,1.3,.151], end=[.002,1.258,side>0?.166:.15];
      const col=side>0?0x43372a:0xe0c69d, r=side>0?.023:.018;
      p(col,r,p1,p2); p(col,r,p2,p3); p(col,r,p3,end);
    }
    p(0x443931,.025,[.002,1.258,.166],[-.135,1.074,.111]);
    p(0x635038,.012,[-.093,1.046,.139],[-.133,.804,.186]);
    o(0x997248,-.09,1.03,.151,.028,.028,.022);
  });
  part('sleeve',s=>s(0xfff9ef,[[-.55,.059,.061,0,.094],[-.537,.082,.083,0,.09],
    [-.31,.097,.087,0,.013],[-.21,.092,.084],[-.056,.094,.098],[.033,.065],[.066,.016]],12,.049),'cloth');
  part('hand',(s,o)=>{
    s(0x493f36,[[-.571,.062,.066,0,.101],[-.527,.087,.084,0,.091]]);
    o(skin,0,-.614,.119,.039,.077,.036);
    o(skin,.022,-.6,.146,.022,.047,.017,6);
  });
  part('trousers',s=>s(0x423c32,[[-.485,.069],[-.444,.088],[-.248,.09],[-.04,.091],[.036,.076]],9,.069));
  part('shin',s=>{
    s(0x917959,[[-.448,.043],[-.331,.049],[-.166,.069],[.048,.069]],8);
    for(const y of [-.301,-.18,-.078]) {
      const r = y<-.2 ? .061 : .073;
      s(0x554233,[[y,r],[y+.022,r]],8);
    }
  });
  part('shoe',(s,o)=>o(0x322a27,0,.051,.054,.064,.053,.148));
  part('hair',(s,o)=>{
    o(hair,0,.02,-.033,.087,.106,.085);
    for(const side of [-1,1]) o(skin,side*.078,-.023,0,.014,.029,.017,6);
  });
  part('wrap',(s,o)=>{
    s(0x2a2524,[[.04,.091,.108],[.086,.095,.106],[.138,.065,.069],[.147,.005]]);
    o(hair,0,.134,-.056,.041,.049,.047);
    o(hair,-.035,.051,-.108,.036,.077,.019);
  });
  part('knot',(s,o,p)=>{
    o(hair,0,.084,-.022,.094,.06,.112);
    o(hair,.004,.149,-.033,.064,.049,.058);
    p(0xcca571,.006,[-.082,.126,-.047],[.103,.163,-.039]);
    o(0x9e4226,.073,.156,-.042,.027,.027,.02);
  });
  part('hat',s=>{
    s(0xb28c56,[[.067,.241],[.076,.244],[.177,.055],[.181,.001]],16);
    s(0x57442d,[[.068,.245],[.077,.245]],16);
  },'cloth');
  detail('headcloth',(s,o,p)=>{
    s(0xd8c5a1,[[.036,.096,.111],[.078,.099,.108],[.127,.071,.084],[.14,.006]]);
    s(0x8b755a,[[.043,.097,.112],[.055,.102,.114]]);
    o(0xc5b397,.014,.065,-.102,.048,.026,.038);
    p(0xb29a79,.019,[.012,.065,-.11],[-.042,-.069,-.115]);
    p(0xb29a79,.016,[.012,.065,-.11],[.069,-.029,-.113]);
  },'cloth');
  detail('upperSleeve',s=>s(0xf9f5e7,[[-.355,.061],[-.3,.098],[-.19,.103],
    [-.048,.097],[.036,.069],[.063,.01]],12,.05),'cloth');
  detail('foreSleeve',s=>{
    s(0xf9f5e7,[[-.293,.054],[-.271,.072],[-.227,.079],[-.096,.093],
      [.004,.097],[.058,.048]],12,.055);
    s(0x594e3e,[[-.306,.054],[-.274,.073],[-.259,.077]],12);
    s(0xe8d3ad,[[-.287,.071],[-.28,.074]],12);
  },'cloth');
  for(const pointing of [false,true]) {
    detail(pointing?'pointer':'palm',(s,o,p)=>{
      o(skin,0,0,.05,.046,.029,.073);
      o(skin,.039,.008,.061,.019,.017,.041,6);
      for(let i=0;i<4;i++) {
        const x=.025-i*.018, extended=pointing&&i===0;
        p(skin,.009,[x,0,.094],[x,extended?0:-.024,extended?.184:.139-i*.004]);
      }
    });
  }
  part('guard',s=>s(hair,[[.035,.093,.111],[.117,.094,.092],[.14,.081,.084],[.144,.004]]));
  part('staff',(s,o,p)=>p(oak,.022,[.164,.331,-.128],[.173,1.09,.072]));
  part('basket',(s,o,p)=>{
    s(0x976537,[[-.301,.01],[-.298,.128],[-.112,.169],[-.091,.174]]);
    s(0x684629,[[-.13,.175],[-.105,.176]]);
    o(0xbc9a6d,0,-.105,0,.164,.064,.164);
    for(const sign of [-1,1]) p(reed,.012,[0,-.112,sign*.16],[0,.012,0]);
  },'cloth');
  part('pack',(s,o,p)=>{
    o(0xb7996c,0,1.188,-.225,.209,.23,.172);
    for(const sign of [-1,1]) {
      p(oak,.015,[sign*.126,1.41,-.139],[sign*.143,1.317,.129]);
      p(oak,.012,[sign*.143,1.317,.129],[sign*.14,1.035,.107]);
    }
  },'cloth');
}

function freight(part) {
  part('cart',(s,o,p)=>{
    p(oak,.055,[-.33,.356,1.32],[.33,.356,1.32]);
    for(const sign of [-1,1]) {
      p(oak,.039,[.233*sign,.827,.461],[.19*sign,.424,1.72]);
      p(oak,.04,[.2*sign,.39,1.32],[.2*sign,.61,1.32]);
      p(oak,.034,[.2*sign,.59,.93],[.2*sign,.59,1.8]);
      for(const y of [.728,.938]) {
        o(y>.8 ? 0xa9936e : 0x807256,.243*sign,y,1.36,.177,.144,.53);
      }
      for(const z of [1.13,1.62]) p(0x533822,.016,[.371*sign,.581,z],[.225*sign,1.082,z]);
    }
  });
  part('wheel',(s,o,p)=>{
    for(let j=0;j<16;j++) {
      const at = i=>[0,.335*sin(i*PI/8),.335*cos(i*PI/8)];
      p(oak,.022,at(j),at(j+1));
      if(j%2===0) p(reed,.014,[0,0,0],at(j));
    }
  });
  part('camel',(s,o,p)=>{
    const fur=0xae8051;
    o(fur,0,1.206,0,.389,.448,.94,14);
    for(const sign of [-1,1]) {
      o(fur,0,1.572,.353*sign,.263,.398,.314);
      o(0x8f6545,.206*sign,1.207,.609,.156,.321,.225);
      o(reed,.406*sign,1.322,0,.195,.31,.501);
      for(const z of [-.27,.27]) {
        p(oak,.023,[.58*sign,1.096,z],[.571*sign,1.571,z]);
        p(oak,.024,[.571*sign,1.571,z],[.1*sign,1.78,z]);
      }
    }
    s(fur,[[1.006,.15,.185,0,.674],[1.099,.21,.216,0,.768],
      [1.32,.172,.235,0,.998],[1.58,.143,.17,0,1.053],[1.97,.102,.113,0,1.115]]);
    o(fur,0,1.957,1.181,.121,.158,.238);
    o(0x785136,0,1.883,1.354,.102,.083,.136);
    for(const sign of [-1,1]) {
      o(fur,.075*sign,2.086,1.065,.032,.085,.054);
      o(hair,.105*sign,1.991,1.238,.014,.023,.023);
      p(oak,.018,[.094*sign,1.854,1.316],[.114*sign,2.028,1.109]);
    }
    p(oak,.022,[0,1.397,-.793],[.11,.711,-.983]);
  });
  part('hoof',s=>{
    s(0x98683f,[[-1.078,.044],[-.94,.04],[-.572,.059],[-.549,.076],[-.485,.058],[-.22,.117],[.029,.139]],8);
    s(0x352924,[[-1.124,.077,.102,0,.033],[-1.05,.068,.071],[-1.013,.056]],8);
  });
}

export function buildCitizens(T,scene,surfaces={}) {
  const routes = [
    street(-96,5.48,-14,5.48,.77,16,.89,23),
    street(5.5,-20.12,5.5,2.98,.38,14,.81,1,true),
    street(4,5.4,4,88,.91,42,.92,11),
    street(-72,67,87,67,1.03,48,1.02,7),
    street(-40,-15.88,2,-15.88,.293,10,.69,4),
    street(9,-15.88,44,-15.88,.293,9,.74,12)
  ];
  const people=[];
  function person(job,opts) {
    const i=people.length, female=job==='woman', old=job==='elder';
    const dye=opts.robe??(job==='guard' ? 0x393e45 : dyes[i*5%dyes.length]);
    const portrait=job==='guard'?0:old?1:job==='carrier'||opts.aboard?2:null;
    const face=surfaces.travellers && portrait!==null ? 'traveller'+portrait :
      (female && surfaces.women ? 'woman' : 'man')+(old ? 1 : (i*13+1)%3);
    people.push({...opts,job,face,
      cap:opts.headwear??(female ? 'knot' : job==='guard' ? 'guard' : job==='camel' || i%6===1 ? 'hat' : 'wrap'),
      dye:new T.Color(dye).multiplyScalar(1.32),
      scale:opts.activity==='seated'?1:(female?.91:old?.94:1)+.043*sin(i*4),seed:i*2.4});
  }
  routes.forEach((route,ri)=>{
    for(let j=0;j<route.count;j++) {
      const job=ri===0 && (j===0 || j===9) ? 'camel'
        : (ri===2 || ri===3) && j%13===3 ? 'cart'
        : ['worker','woman','carrier','elder','woman','worker','vendor'][people.length%7];
      const offset=route.phase+(j+.178*sin(j*7.81))*route.lap/route.count;
      person(job,{route,offset,ri,id:'C'+(ri+1)+'-'+String(j+1).padStart(2,'0')});
    }
  });
  for(const figure of figures) person(figure.job,figure);
  const group = new T.Group();
  group.name='汴京行旅';
  const batches=new Map();
  function batch(id,geometry,map,capacity=people.length*2) {
    const material=new T.MeshStandardMaterial({map:map||null,vertexColors:true,roughness:.88,side:T.DoubleSide});
    const mesh=new T.InstancedMesh(geometry,material,capacity);
    mesh.name=id;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.count=0;
    group.add(mesh);
    batches.set(id,mesh);
  }
  const part=(id,build,map)=>batch(id,model(T,build),surfaces[map]);
  const hands=2*people.filter(p=>p.activity).length;
  wardrobe(part,(id,build,map)=>batch(id,model(T,build),surfaces[map],hands));
  freight(part);
  // Beyond street distance draw a single tinted silhouette per pedestrian.
  part('distant',(s,o)=>{
    s(0xfff9eb,[[.18,.23,.16],[1,.205,.16],[1.32,.303,.16],[1.46,.095,.09]],7);
    o(0xffdec3,0,1.55,0,.104,.15,.118,6);
    o(0x463931,0,1.67,0,.117,.08,.131,6);
    for(const side of [-1,1]) s(0x514942,[[0,.066,.095,side*.1],[.32,.08,.09,side*.1]],5);
  });
  for(const [i,role] of ['vendor','boatman','porter'].entries()) {
    if(surfaces.travellers) batch('traveller'+i,travellerGeometry(T,i),surfaces.travellers);
    const face=makeHead(T,role,surfaces,true).children[0].geometry;
    batch('man'+i,face,surfaces.faces);
    if(surfaces.women) {
      const g=face.clone();
      const [cx,eye,chin]=[[366,300,666],[1090,295,684],[1813,298,681]][i];
      const [u,v,end]=[[374,315,670],[1090,310,674],[1816,310,671]][i];
      const uv=g.attributes.uv;
      for(let k=0;k<uv.count;k++) {
        const delta=(1-uv.getY(k))*724-eye;
        uv.setXY(k,(u+(uv.getX(k)*2172-cx)*.95)/2172,1-(v+delta*(end-v)/(chin-eye))/724);
      }
      batch('woman'+i,g,surfaces.women);
    }
  }
  scene.add(group);
  const frame=new T.Object3D(), root=new T.Matrix4(), torso=new T.Matrix4();
  const head=new T.Matrix4(), thigh=new T.Matrix4(), arm=new T.Matrix4(), spare=new T.Matrix4();
  function local(dest,parent,x,y,z,pitch=0,yaw=0,roll=0,s=1) {
    frame.position.set(x,y,z);
    frame.rotation.set(pitch,yaw,roll,'YXZ');
    frame.scale.setScalar(s);
    frame.updateMatrix();
    return parent ? dest.multiplyMatrices(parent,frame.matrix) : dest.copy(frame.matrix);
  }
  function draw(id,matrix,tint) {
    const mesh=batches.get(id);
    if(tint) mesh.setColorAt(mesh.count,tint);
    mesh.setMatrixAt(mesh.count++,matrix);
  }

  // Work in body space. The bridge faces -X, so local right runs along
  // world Z. Place both wrists independently even on the steep approaches.
  // The two equal-length sleeve segments pivot about shoulder and elbow.
  function gesture({x,y,z,scale,activity,dye,aboard,rowPhase=0},side,lean,pulse) {
    const lateral=side*.197, shoulderZ=.337*sin(lean);
    const shoulderY=1+.337*cos(lean)-(activity==='seated'?seatDrop:0);
    const pointing=activity==='point' && side===1;
    const signal=activity==='signal' && side===1;
    let reach,drop,palmPitch;
    if(pointing) {
      reach=.565+.016*pulse;
      drop=.19-.047*pulse;
      palmPitch=.45-.12*pulse;
    } else if(signal) {
      reach=.312+.065*pulse;
      drop=-.447+.035*pulse;
      palmPitch=-1.22+.26*pulse;
    } else if(activity==='welcome' || activity==='talk') {
      const guide=activity==='welcome';
      const lifted=guide ? side<0 : side>0;
      reach=lifted ? (guide?.459:.274)+.045*pulse : .13;
      drop=lifted ? .165-.087*pulse : .518+.028*pulse;
      palmPitch=lifted ? -.24+.16*pulse : 1.19;
    } else if(activity==='seated') {
      reach=.459-shoulderZ;
      drop=shoulderY-.783-(side>0?.055*(pulse+1):0);
      palmPitch=.06;
    } else if(activity==='row') {
      // The three rowers on each marked oar boat share this stroke phase.
      // Hands travel down the same sweep while the small side offset keeps
      // their wrists separated on the shaft.
      reach=.41+.09*pulse+side*.025;
      drop=.31-.03*pulse;
      palmPitch=-.15+.18*pulse;
    } else if(activity==='exchange' || activity==='receive') {
      // Keep the hands at the counter height. The vendor reaches with the
      // near hand while the customer receives the bowl and keeps the other
      // hand close to the waist for the small money bundle.
      const handing=activity==='exchange' ? side===1 : side===-1;
      reach=handing ? .46+.025*pulse : .15;
      drop=handing ? .22-.025*pulse : .46+.02*pulse;
      palmPitch=handing ? -.08+.12*pulse : 1.02;
    } else if(activity==='wait') {
      reach=.12;
      drop=.53+.02*pulse;
      palmPitch=1.08;
    } else if(activity==='carry') {
      reach=.34+side*.025+.02*pulse;
      drop=.31-.02*pulse;
      palmPitch=.12;
    } else if(activity==='lead' || activity==='escort') {
      const guide=activity==='lead' ? side===1 : side===-1;
      reach=guide ? .43+.03*pulse : .14;
      drop=guide ? .24-.03*pulse : .49;
      palmPitch=guide ? -.16+.08*pulse : 1.02;
    } else if(activity==='load') {
      const braced=side===1;
      reach=braced ? .37+.03*pulse : .17;
      drop=braced ? .28-.025*pulse : .47;
      palmPitch=braced ? .03 : 1.08;
    } else if(activity==='brace') {
      // S017 aft crew member leans over the cabin edge. Both cuffs stay
      // behind the roof and the open palms extend over its two pitches.
      reach=(.458-side*.038)/scale-shoulderZ;
      drop=shoulderY-(1.218-side*.012)/scale;
      palmPitch=.08;
    } else if(aboard) {
      reach=.286+side*.096;
      drop=.39+.027*pulse;
      palmPitch=.58;
    } else {
      const at=z+lateral*scale;
      // B029's upper rail is .844 m over the deck, .084 m thick.
      reach=(x-4.068)/scale-shoulderZ;
      drop=shoulderY-(bridgeHeight(at)+.913-y)/scale;
      palmPitch=.05;
    }
    const length=.308;
    const bend=Math.acos(min(1,Math.hypot(reach,drop)/(2*length)));
    const angle=atan2(reach,drop)-bend;
    local(arm,root,lateral,shoulderY,shoulderZ,-angle);
    draw('upperSleeve',arm,dye);
    local(spare,arm,0,-length,0,-2*bend);
    draw('foreSleeve',spare,dye);
    draw(pointing?'pointer':'palm',local(arm,spare,0,-length,0,palmPitch+angle+2*bend));
  }

  const camel={}, forward=new T.Vector3();
  function update(seconds,camera) {
    for(const mesh of batches.values()) mesh.count=0;
    if(camera) camera.getWorldDirection(forward);
    const slope=camera ? Math.tan(camera.fov*Math.PI/360)/camera.zoom : 0;
    const cone=1/Math.sqrt(1+slope*slope*(1+(camera?.aspect??1)**2));
    for(const citizen of people) {
      const {route,job,scale,seed,dye,activity,aboard,rowPhase=0}=citizen;
      // A brief stop every 16 s. All members of a lane share its clock so
      // loaded carts never catch another walker when the queue slows down.
      const t=route ? seconds+route.phase : seconds;
      const remainder=t%16;
      const travel=route ? route.speed*(t-max(0,remainder-14)-2*Math.floor(t/16)) : 0;
      const distance=(citizen.offset||0)+travel;
      if(route) {
        route.sample(distance,citizen);
        // Keep vehicles on the firmer ruts and let walkers drift out of file.
        // Narrow the stream on the approach to the gate and at crossings.
        if(job!=='cart' && job!=='camel') {
          const spread=.57*sin(seed+travel*.37)+.38*cos(seed*.7);
          if(citizen.ri===2) {
            const clear=min(1,max(0,abs(citizen.z-40)-5)/4);
            citizen.x+=spread*(.17+.59*clear);
          } else if(citizen.ri===3 || citizen.ri===0) citizen.z+=spread*.67;
        }
      }
      const {x,y,z,yaw}=citizen;
      const dx=x-(camera?.position.x??0), dz=z-(camera?.position.z??0);
      const dy=y+.9-(camera?.position.y??0);
      const distance2=dx*dx+dz*dz+dy*dy;
      if(camera && dx*dx+dz*dz>115**2 && camera.position.y<55) continue;
      // Keep silhouettes in the sun and river passes even when the viewer
      // faces away. Never drop the camel or a cart attached to an actor.
      const facing=dx*forward.x+dy*forward.y+dz*forward.z;
      const seated=activity==='seated';
      const watching=citizen.group==='G014'||citizen.group==='G015';
      if(camera && !seated && (distance2>25**2 || facing+3<Math.sqrt(distance2)*cone)
          && job!=='camel' && job!=='cart') {
        draw('distant',local(root,null,x,y,z,0,yaw,0,scale),dye);
        continue;
      }
      const phase=travel*TAU/(1.22*scale)+seed;
      const walking=route ? min(1,remainder*3,max(0,14-remainder)*3) : 0;
      const isCart=job==='cart', loaded=isCart || job==='carrier';
      const pulse=activity ? sin(t*1.61+(activity==='row'?rowPhase:seed)) : 0;
      const lean=activity ? waistAngles[activity]+.047*pulse :
        loaded?.129:job==='elder'?.087:.019;
      const bounce=walking*.026*abs(sin(phase))+.004*sin(2*t+seed);
      local(root,null,x,y,z,0,yaw,0,scale);
      if(activity) {
        local(torso,root,0,1-cos(lean)-(seated?seatDrop:0),-sin(lean),lean);
        draw(seated?'lap':job==='woman'?'longHem':'shortHem',root,dye);
        draw('jacket',torso,dye);
      } else {
        local(torso,root,0,bounce,0,lean,walking*.052*cos(phase),.027*walking*sin(phase));
        torso.elements[14]-=cos(yaw)*lean*scale;
        torso.elements[12]-=sin(yaw)*lean*scale;
        draw(job==='woman'?'skirt':'robe',torso,dye);
      }
      draw('collar',torso);
      if(job==='carrier') draw('pack',torso);
      if(activity) {
        // Follow the bow from the downhill positions. The lookout on the
        // forward deck turns up towards the bridge in answer.
        const turn=watching ? atan2(-8.5-z,3.4) : seated?.32:activity==='brace'?.57:0;
        const pitch=watching?.61:seated?.28:activity==='signal'?-.39:activity==='row'?-.16+.22*pulse:.12;
        local(head,torso,0,1.584,.015,pitch-lean+.07*pulse,turn+.1*sin(t+seed));
      } else local(head,torso,0,1.584,.015,-lean*.7+.04*sin(2*t+seed),.29*sin(.83*t+seed));
      draw(citizen.face,head);
      draw('hair',head);
      draw(citizen.cap,head);
      if(job==='guard') draw('staff',torso);
      for(const side of [-1,1]) {
        const step=phase+(side===1?0:PI);
        const lift=walking*max(0,-sin(step));
        const reach=seated?.392+side*.026:activity ? side*.055 : walking*.296*cos(step);
        const lateral=side*.109;
        const onBridge=route?.bridge || watching;
        const footZ=z+scale*(reach*cos(yaw)-lateral*sin(yaw));
        const slope=onBridge ? (bridgeHeight(footZ)-y)/scale : 0;
        const ankle=.084+.105*lift+slope;
        const hip=.889-(seated?seatDrop:0);
        const drop=hip-ankle;
        const bend=Math.acos(min(1,Math.hypot(drop,reach)/.875));
        const angle=-atan2(reach,drop)-bend;
        local(thigh,root,lateral,hip,0,angle);
        draw('trousers',thigh);
        draw('shin',local(spare,thigh,0,-.444,0,2*bend));
        const roll=activity&&onBridge ? atan2(bridgeHeight(footZ+.05)-bridgeHeight(footZ-.05),.1) : 0;
        draw('shoe',local(spare,root,lateral,ankle-.084,reach,0,0,roll));
        if(activity) {
          gesture(citizen,side,lean,pulse);
          continue;
        }
        const swing=isCart ? -.59 : walking*.34*cos(step)-.04;
        local(arm,torso,side*.208,1.337,0,swing,0,side*(isCart?.045:.128));
        draw('sleeve',arm,dye);
        draw('hand',arm);
        if(side===1 && job==='vendor') draw('basket',local(spare,arm,0,-.629,.12,-swing-lean,0,-.128));
      }
      if(isCart) {
        draw('cart',root);
        draw('wheel',local(spare,root,0,.356,1.32,travel/(scale*.335)));
      }
      if(job==='camel') {
        route.sample(distance-2.33,camel);
        local(root,null,camel.x,0,camel.z,0,camel.yaw);
        draw('camel',local(spare,root,0,bounce,0));
        for(const lateral of [-1,1]) for(const end of [-1,1]) {
          const stride=walking*.23*sin(travel*3.6+lateral*PI/2+end*.41);
          draw('hoof',local(spare,root,lateral*.212,1.124,end*.592,stride));
        }
      }
    }
    for(const mesh of batches.values()) {
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    }
  }
  update(0);
  return {update,count:people.length,people};
}
