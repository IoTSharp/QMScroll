// Dimensions in mm. Facial features use the three frontal portraits as a
// common projection, with narrower cheek and chin profiles for the vendor.
const profiles = [
  // height, half breadth, front, back
  [-119,  3,  71,  66], [-115, 26, 78, 39], [-106, 46, 82,  5],
  [ -94, 60,  82, -28], [ -77, 68, 84,-57], [ -55, 73, 86,-83],
  [ -26, 79,  87, -99], [   0, 79, 85,-105], [ 24, 80, 90,-104],
  [  47, 78,  87,-100], [ 72, 70, 78,-91], [ 92, 55, 56,-72],
  [ 106, 35,  32, -49], [ 114,  1, -5, -8]
];

function sculpt(T, index, distant) {
  const vertices = [], uv = [], triangles = [], colors = [];
  const n = distant ? 16 : 96, rows = distant ? 18 : 100;
  // Pixel landmarks in the 724px squares of faces.png.
  const [cx, eyes, chin, width] = [
    [366, 300, 666, .965], [1090, 295, 684, 1], [1813, 298, 681, 1.025]
  ][index];
  const bulge = (v, s) => Math.exp(-(v * v) / (s * s));
  for (let row = 0; row <= rows; row++) {
    const y = -119 + row * 233 / rows;
    const k = Math.min(profiles.length - 2, profiles.findLastIndex(p => p[0] <= y));
    const a = profiles[k], b = profiles[k + 1];
    const t = (y - a[0]) / (b[0] - a[0]);
    const [rx, front, back] = [1, 2, 3].map(i => a[i] + t * (b[i] - a[i]));
    for (let j = 0; j <= n; j++) {
      const theta = (j / n - .5) * 2 * Math.PI;
      const f = Math.cos(theta), x = rx * Math.sin(theta), side = Math.abs(x);
      let z = (front + back) / 2 + (front - back) / 2 * f;
      if (f > 0) {
        // Flatten the midface, recess the orbits and model the zygomatic arch.
        const feature = (at, h, w, falloff) => bulge(side - at, w) * bulge(y - h, falloff);
        z += f * (10 * feature(55,-23,27,56) - 6 * feature(31,0,17,11)
          + 3 * feature(32,18,24,9) + 6 * feature(47,-21,22,18)
          + 15 * feature(0,-19,10,32) + 18 * feature(0,-40,12,10)
          + 8 * feature(13,-43,7,6) - 3 * feature(10,-49,5,3)
          + 4 * feature(0,-66,24,6) + 5 * feature(0,-76,20,6)
          + 5 * feature(0,-100,24,12));
      }
      vertices.push(x * width * .001, y * .001, z * .001);
      const v = eyes - y * (y > 0 ? 3 : (chin - eyes) / 119);
      const u = Math.max(-222, Math.min(222, x * 3.09));
      // Fold the projection into a strip of temple skin behind the ears.
      const sideBlend = T.MathUtils.smoothstep(f, -.04, .35);
      const temple = distant ? 152 : Math.sign(x)*163;
      uv.push((cx + u * sideBlend + temple * (1 - sideBlend)) / 2172,
        1 - Math.max(6, v * sideBlend + 378 * (1 - sideBlend)) / 724);
      const shade = (.71 + .29 * sideBlend) * (distant ? 1 : 1-.24*bulge(y+118,13)-.14*bulge(y-50,22));
      colors.push(shade, shade, shade);
      if (row && j) {
        const i = row * (n + 1) + j;
        triangles.push(i - n - 2, i - n - 1, i, i - n - 2, i, i - 1);
      }
    }
  }
  const mesh = new T.BufferGeometry();
  for (const [attribute, data, size] of [['position',vertices,3], ['uv',uv,2], ['color',colors,3]]) {
    mesh.setAttribute(attribute, new T.Float32BufferAttribute(data, size));
  }
  mesh.setIndex(triangles);
  mesh.computeVertexNormals();
  return mesh;
}

export function makeHead(T, role, surfaces, distant = false) {
  const index = ['vendor', 'boatman', 'porter'].indexOf(role);
  const head = new T.Group();
  const material = (color, map = null) => new T.MeshStandardMaterial({color, map, roughness: .86});
  const face = material(surfaces.faces ? 0xffffff : 0xbf8562, surfaces.faces);
  face.vertexColors = true;
  const cap = material(index === 2 ? 0x363334 : 0x292825, surfaces.cloth);
  const skin = material([0xc48a69,0xb47856,0xc18565][index]);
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
  part(sculpt(T, index, distant), face);
  oval(hair,0,.011,-.048,.084,.107,.071);
  if (distant) {
    oval(cap,0,.075,-.012,.091,.067,.113);
    oval(cap,.006,.139,-.043,.043,.035,.061);
    return head;
  }
  for (const s of [-1, 1]) {
    oval(skin,s*.079,-.024,.001,.014,.031,.016).rotation.z = -s*.21;
    oval(material(0x995f47),s*.087,-.023,.011,.005,.017,.005);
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
