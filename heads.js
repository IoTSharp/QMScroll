const profiles = [
  // height, half breadth, front, back
  [-119,  3,  71,  66], [-115, 26, 78, 39], [-106, 46, 82,  5],
  [ -94, 60,  82, -28], [ -77, 68, 84,-57], [ -55, 73, 86,-83],
  [ -26, 79,  87, -99], [   0, 79, 85,-105], [ 24, 80, 90,-104],
  [  47, 78,  87,-100], [ 72, 70, 78,-91], [ 92, 55, 56,-72],
  [ 106, 35,  32, -49], [ 114,  1, -5, -8]
];

// Pixel landmarks measured in the three 724px cells of faces.png. Positions
// are atlas coordinates; the mesh is built in mm, with eyes at y=0.
const portraits = [
  // pupils (x), eye line, nose centre, nostrils (y), lip seam, chin, breadth
  [270,464,300,369,444,530,668,.965],
  [992,1190,295,1093,435,525,684,1],
  [1713,1914,299,1818,437,531,681,1.025]
];

const bell = (v, s) => Math.exp(-(v*v)/(s*s));

// C1 interpolation of horizontal skull sections keeps the jaw and brow
// smooth without forcing a crease at every measured height.
function section(y) {
  const k = Math.min(profiles.length-2, profiles.findLastIndex(p => p[0]<=y));
  const a=profiles[k], b=profiles[k+1], span=b[0]-a[0], t=(y-a[0])/span;
  const p=profiles[Math.max(0,k-1)], q=profiles[Math.min(profiles.length-1,k+2)];
  return [1,2,3].map(i => {
    const m=(b[i]-p[i])*span/(b[0]-p[0]), n=(q[i]-a[i])*span/(q[0]-a[0]);
    return a[i]+t*(m+t*(3*(b[i]-a[i])-2*m-n+t*(m+n-2*(b[i]-a[i]))));
  });
}

function relief(x,y,index,detail) {
  const at=(cx,cy,rx,ry)=>bell(x-cx,rx)*bell(y-cy,ry);
  const older=index===1, jaw=index===2 ? 5 : 2;
  let dz = 11*at(55,-23,27,56)+6*at(47,-21,22,18)+jaw*at(46,-80,21,25)
    -8*at(31,0,19,12)+4*at(32,17,25,9)                   // orbit and brow
    +14*at(0,-19,10,32)+17*at(0,-38,12,10)+9*at(14,-44,7,6)
    +4*at(0,-71,30,16)+6*at(0,-101,24,12);
  if (!detail) return dz;
  const opening=Math.max(0,1-((x-31)/15)**2);
  const lip=bell(x,21), bow=2*bell(x-6,4);
  dz += 5*at(31,0,13,8)+2.1*at(31,4*opening,14,2.5)
    +1.6*at(31,-4*opening,14,2)-1.4*at(31,4*opening+4,13,2)
    +(older ? 3.5 : 1.5)*at(32,-11,17,4)                 // lower eyelid
    -4*at(11,-46,4,2.5)+2*at(0,-46,4,5)                 // nares and columella
    -1.5*at(0,-57,3,7)+1.2*at(4,-57,2.5,7)             // philtrum
    -(older ? 3 : 1.5)*at(21-.43*(y+48),-56,3,16)       // nasolabial fold
    +lip*(4*bell(y+67-bow,4)+5*bell(y+76,4.6)-2*bell(y+71,1.8))
    -2*at(24,-72,4,5)-2*at(0,-85,16,4);
  if (older) dz+=4*at(16,-61,18,8)+4*at(0,-110,38,14);
  return dz;
}

// The second atlas has a different eye line and shorter lower faces.
const travellers = [
  [280,454,288,368,412,496,633,1.03],
  [1004,1182,290,1095,422,504,630,.98],
  [1727,1905,292,1816,418,500,628,1]
];
export function travellerGeometry(T,index) {
  return sculpt(T,index,0,travellers);
}

function sculpt(T,index,quality,atlas=portraits) {
  const [left,right,eyes,nose,nostrils,mouth,chin,width]=atlas[index];
  const detail=quality===2;
  const [n,rows]=[[16,18],[36,38],[144,132]][quality];
  const vertices=[], uv=[], colors=[], triangles=[];
  for(let row=0;row<=rows;row++) {
    // Concentrate samples on the front of the face and below the hairline.
    const y=detail && row>108 ? 27+(row-108)*87/24 : -119+row*(detail ? 146/108 : 233/rows);
    const [rx,front,back]=section(y);
    const v = y>=0 ? eyes-3*y : y>=-46 ? eyes-y*(nostrils-eyes)/46 :
      y>=-71 ? nostrils-(y+46)*(mouth-nostrils)/25 : mouth-(y+71)*(chin-mouth)/48;
    const cx=(left+right)/2;
    const shift=(nose-cx)*T.MathUtils.smoothstep(-y,0,38);
    for(let j=0;j<n;j++) {
      const a=j/n-.5, angle=detail && Math.abs(a)<=1/3 ? a :
        detail ? Math.sign(a)*(4*Math.abs(a)-1) : a*2;
      const f=Math.cos(angle*Math.PI), x=rx*Math.sin(angle*Math.PI);
      let z=(front+back)/2+(front-back)/2*f;
      if(f>0) z+=f*relief(Math.abs(x),y,index,detail);
      vertices.push(x*width*.001,y*.001,z*.001);
      // Hold temple skin at the silhouette. Keep the jaw within the face
      // instead of projecting the background or ear through the cheek.
      const edge=221-45*T.MathUtils.smoothstep(-y,59,102);
      const u=T.MathUtils.clamp(x*(right-left)/62,-edge,edge);
      const blend=T.MathUtils.smoothstep(f,0,.34);
      const temple=163*T.MathUtils.clamp(x/28,-1,1);
      uv.push((cx+shift+u*blend+temple*(1-blend))/2172,
        1-Math.max(6,v*blend+378*(1-blend))/724);
      const shade=(.71+.29*blend)*(quality===0 ? 1 : 1-.24*bell(y+118,13)-.14*bell(y-50,22));
      colors.push(shade,shade,shade);
      if(row) {
        const i=row*n+j, next=row*n+(j+1)%n;
        triangles.push(i-n,next-n,next,i-n,next,i);
      }
    }
  }
  // Close the underside and crown so looking up from street height never
  // reveals the inside of the skull.
  for(let i=1;i<n-1;i++) {
    const top=rows*n;
    triangles.push(0,i+1,i,top,top+i,top+i+1);
  }
  const mesh=new T.BufferGeometry();
  for(const [attribute,data,size] of [['position',vertices,3],['uv',uv,2],['color',colors,3]]) {
    mesh.setAttribute(attribute,new T.Float32BufferAttribute(data,size));
  }
  mesh.setIndex(triangles);
  mesh.computeVertexNormals();
  return mesh;
}

// One shared, linear, half-size detail map for the three nearest faces.
// Local contrast estimates fine relief; broad shadows stay in the colour map.
const skinMaps=new WeakMap();
function skinMap(T,texture) {
  if (!texture?.image || typeof document==='undefined') return null;
  if (skinMaps.has(texture)) return skinMaps.get(texture);
  const canvas=document.createElement('canvas');
  const w=canvas.width=1086, h=canvas.height=362;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(texture.image,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h), p=pixels.data;
  // Read only blue for the high-pass stencil, leaving it unchanged. Pack
  // height into red and roughness into green. Dark hair stays more matte.
  for(let y=0;y<h;y++) {
    for(let x=0;x<w;x++) {
      const k=4*(y*w+x);
      const avg=x>0 && x<w-1 && y>0 && y<h-1 ?
        (p[k-2]+p[k+6]+p[k+2-4*w]+p[k+2+4*w])*.25 : p[k+2];
      p[k]=128+3*(p[k+2]-avg);
      p[k+1]=205-.31*p[k+1];
    }
  }
  ctx.putImageData(pixels,0,0);
  // Cornea spans a narrow almond. Limit specular highlights to the aperture.
  ctx.fillStyle='rgb(128,68,0)';
  for(const [left,right,eyes] of portraits) {
    for(const pupil of [left,right]) {
      ctx.beginPath();
      ctx.ellipse(pupil/2,eyes/2,18,5.4,0,0,Math.PI*2);
      ctx.fill();
    }
  }
  const map=new T.CanvasTexture(canvas);
  skinMaps.set(texture,map);
  return map;
}

// Both pinnae share one draw call. Radial rings form the concha, antihelix
// and rolled outer rim, with a closed rear surface meeting the temple.
function ears(T,tint) {
  const position=[],color=[],indices=[], n=32;
  for(const s of [-1,1]) {
    const start=position.length/3;
    const vertex=(u,v,d,shade)=>{
      position.push(s*(79+.72*u+.69*d)*.001,(v-23)*.001,(-.69*u+.72*d)*.001);
      color.push(tint.r*shade,tint.g*shade,tint.b*shade);
    };
    const tri=(a,b,c)=>s===1 ? indices.push(a,b,c) : indices.push(a,c,b);
    vertex(0,0,-1,.52);
    const rings=[[.26,0,.65],[.46,4,.93],[.59,1,.79],[.72,2,.87],[.87,5,1],[1,1,.94],[.92,-3,.78]];
    for(const [r,d,shade] of rings) {
      const base=position.length/3;
      for(let j=0;j<n;j++) {
        const angle=j*2*Math.PI/n, v=r*30*Math.sin(angle);
        const u=r*(13+.09*v)*Math.cos(angle)+v*.18;
        vertex(u,v,d+2*bell(v+24,6),shade);
        const i=base+j, next=base+(j+1)%n;
        if(base===start+1) tri(start,i,next);
        else {
          tri(i-n,i,next);
          tri(i-n,next,next-n);
        }
      }
    }
    const end=position.length/3;
    vertex(0,0,-6,.8);
    for(let i=0;i<n;i++) tri(end,end-n+(i+1)%n,end-n+i);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function makeHead(T, role, surfaces, distant = false) {
  const index = ['vendor', 'boatman', 'porter'].indexOf(role);
  const head = new T.Group();
  const material = (color, map = null) => new T.MeshStandardMaterial({color, map, roughness: .86});
  const face = material(surfaces.faces ? 0xffffff : 0xbf8562, surfaces.faces);
  face.vertexColors = true;
  const cap = material(index === 2 ? 0x363334 : 0x292825, surfaces.cloth);
  const hair = material(index === 1 ? 0x39322b : 0x221e19);
  function part(geometry, mat, x=0, y=0, z=0) {
    const mesh = new T.Mesh(geometry, mat);
    mesh.position.set(x,y,z);
    mesh.receiveShadow = mesh.castShadow = true;
    head.add(mesh);
    return mesh;
  }
  const sphere = distant ? new T.SphereGeometry(1,8,6) : new T.SphereGeometry(1,24,18);
  function oval(mat,x,y,z,w,h,d) {
    const mesh = part(sphere,mat,x,y,z);
    mesh.scale.set(w,h,d);
    return mesh;
  }
  if (distant) {
    // The crowd renderer instances this first mesh and remaps its UVs.
    part(sculpt(T,index,0),face);
  } else {
    const detail=skinMap(T,surfaces.faces);
    const skin=face.clone();
    skin.bumpMap=skin.roughnessMap=detail;
    skin.bumpScale=.00039;
    skin.roughness=detail ? 1 : .64;
    const lod=new T.LOD();
    lod.name=role+'_face';
    const close=part(sculpt(T,index,2),skin);
    const far=part(sculpt(T,index,1),face);
    far.visible=false;
    lod.addLevel(close,0);
    lod.addLevel(far,4,.12);
    head.add(lod);
  }
  oval(hair,0,.011,-.048,.084,.107,.071);
  if (distant) {
    oval(cap,0,.075,-.012,.091,.067,.113);
    oval(cap,.006,.139,-.043,.043,.035,.061);
    return head;
  }
  const tint=new T.Color([0xc48a69,0xb47856,0xc18565][index]);
  const earMaterial=material(0xffffff);
  earMaterial.vertexColors=true;
  part(ears(T,tint),earMaterial).name=role+'_ears';
  for (const s of [-1, 1]) {
    oval(hair,s*.077,.011,-.005,.008,.027,.021);
  }
  if (index === 1) {
    const straw = material(0xc69a5e, surfaces.cloth);
    const hat = part(new T.CylinderGeometry(.036,.246,.104,52,4,true),straw,0,.126,-.022);
    hat.rotation.x = -.09;
    straw.side = T.DoubleSide;
    // Tension hoops and hand-split bamboo ribs follow the conical brim.
    const cane = material(0x835b34);
    for (const r of [.04,.084,.145,.193,.235,.246]) {
      const edge = part(new T.TorusGeometry(r,r>.231 ? .0028 : .0015,6,56),cane);
      edge.rotation.x = Math.PI/2;
      edge.position.set(0,.052 - (r-.036)*.495,0);
      hat.add(edge);
    }
    const ribs = new T.InstancedMesh(new T.CylinderGeometry(.0014,.0018,.232,5),cane,32);
    const axis = new T.Vector3(0,1,0);
    const rib = new T.Object3D();
    for (let i=0;i<32;i++) {
      const a=i*Math.PI/16;
      const x=Math.cos(a),z=Math.sin(a);
      rib.position.set(.141*x,-.001,.141*z);
      rib.quaternion.setFromUnitVectors(axis,new T.Vector3(x,-.495,z).normalize());
      rib.updateMatrix();
      ribs.setMatrixAt(i,rib.matrix);
    }
    hat.add(ribs);
    for (const s of [-1,1]) {
      const upper = new T.Vector3(s*.088,.094,.023);
      const lower = new T.Vector3(s*.022,-.114,.052);
      const tie = part(new T.CylinderGeometry(.0019,.0021,upper.distanceTo(lower),7),cane);
      tie.position.copy(upper).lerp(lower,.5);
      tie.quaternion.setFromUnitVectors(axis,upper.sub(lower).normalize());
    }
    oval(straw,0,.177,-.027,.038,.009,.038);
  } else {
    const top = oval(cap,0,.085,-.024,.09,.063,.11);
    top.rotation.z = index===2 ? .11 : -.09;
    oval(cap,.012,.126,-.056,.051,.043,.059).rotation.z = -.29;
    for (let j=0;j<4;j++) {
      const wrap = new T.TorusGeometry(.081,.0105,10,48);
      const p = wrap.attributes.position;
      for (let i=0;i<p.count;i++) {
        const a = Math.atan2(p.getY(i),p.getX(i));
        const sag = .004*Math.sin(2*a+.46*j)+.0018*Math.sin(5*a+.53*j);
        p.setXYZ(i,p.getX(i),p.getY(i),p.getZ(i)+sag);
      }
      wrap.computeVertexNormals();
      const fold = part(wrap,cap,0,.048+j*.011,-.01);
      fold.scale.y = 1.19;
      fold.rotation.set(Math.PI/2+.08*j,0,.04);
      fold.rotateY(.07 - .043*j);
    }
    const knot = oval(cap,-.041,.023,-.107,.032,.081,.019);
    knot.rotation.z=-.4;
    oval(cap,-.012,.064,-.118,.046,.027,.023).rotation.z=.36;
  }
  return head;
}
