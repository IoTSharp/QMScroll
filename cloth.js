// The loose fabric shares one material and one draw call with the belt.
// All simulation coordinates are in metres relative to the hips. The UV
// seam and embroidered edge have render vertices, but no extra mass.
const columns = 40, ties = 8, h = 1/60;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

export function sewGarment(T, data, { hips, chest, hem, dye, border, linen, colliders }) {
  const rows = clamp(Math.round((.99-hem)/.042),6,13);
  const skirtSize = (rows+1)*columns;
  const count = skirtSize + 2*(ties+1)*3;
  const p = new Float32Array(count*3);
  const massInv = new Float32Array(count);
  const links = [], bindings = [], seams = [], faces = [];
  const start = data.positions.length;
  const waist = .99-hips.position.y;
  function point(i,x,y,z,w) {
    p.set([x,y,z],3*i);
    massInv[i] = w;
  }
  function link(i,j,strength) {
    const sum = massInv[i]+massInv[j];
    if (!sum) return;
    const a = i*3, b = j*3;
    const length = Math.hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2]);
    links.push(a,b,length,strength*massInv[i]/sum,strength*massInv[j]/sum);
  }
  // Warp and weft have different stiffness. Both diagonals resist shear.
  // Second-neighbour links limit bending without locking the pleats.
  function weave(first,width,height,closed) {
    const at = (r,c) => first+r*width+(c%width);
    for (let r=0;r<=height;r++) for (let c=0;c<width;c++) {
      const i = at(r,c);
      if (closed || c+1<width) {
        link(i,at(r,c+1),.91);
        if (r) {
          link(i,at(r-1,c+1),.36);
          link(at(r,c+1),at(r-1,c),.36);
        }
      }
      if (closed || c+2<width) link(i,at(r,c+2),.16);
      if (r) link(i,at(r-1,c),.98);
      if (r>=2) link(i,at(r-2,c),closed ? .19 : .09);
    }
  }
  function vertex(i,j,t,color,shade,u,v) {
    const a=i*3,b=j*3;
    bindings.push(a,b,t);
    for (let k=0;k<3;k++) data.positions.push(p[a+k]+t*(p[b+k]-p[a+k]));
    data.colors.push(color.r*shade,color.g*shade,color.b*shade);
    data.uv.push(u,v);
  }
  function stitch(offset,width) {
    for (let c=0;c<width-1;c++) {
      const a = offset+c-width, b = offset+c;
      data.indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const outer = new T.Color(dye), trim = new T.Color(border), thread = new T.Color(linen);
  const folds = new Float32Array(skirtSize);
  for (let r=0;r<=rows;r++) for (let c=0;c<columns;c++) {
    const i=r*columns+c, t=r/rows, a=(c/columns-.5)*2*Math.PI;
    const pleat=.055*Math.sin(a*7+t*1.7)+.034*Math.sin(a*11-t)+.018*Math.sin(a*4+t*3);
    folds[i]=pleat*t;
    point(i,(.177+.07*t)*(1+folds[i])*Math.sin(a),waist-(.99-hem)*t,
      .014*t+(.13+.067*t)*(1+folds[i])*Math.cos(a),!r ? 0 : r===rows ? .73 : 1);
    if (r && c>columns/4 && c<=3*columns/4) {
      const b = i-1, a = b-columns;
      faces.push(a*3,b*3,(a+1)*3,(a+1)*3,b*3,i*3);
    }
  }
  weave(0,columns,rows,true);
  function ring(r,t,color) {
    const offset=data.positions.length/3;
    seams.push(offset*3,(offset+columns)*3);
    for (let c=0;c<=columns;c++) {
      const j=r*columns+c%columns, i=r ? j-columns : j;
      vertex(i,j,t,color,.97+folds[j]*1.9,c/columns,(.99-hem)*(r-1+t)*2/rows);
    }
    if (r) stitch(offset,columns+1);
  }
  for (let r=0;r<rows;r++) ring(r,1,outer);
  const edge = rows/(.99-hem);
  // Paint the facing and a 3 mm line of light stitching directly into the
  // final strip. Separate overlapping trim would float off when bent.
  ring(rows,1-.022*edge,outer);
  ring(rows,1-.020*edge,trim);
  ring(rows,1-.017*edge,trim);
  ring(rows,1-.016*edge,thread);
  ring(rows,1-.014*edge,thread);
  ring(rows,1-.013*edge,trim);
  ring(rows,1,trim);
  for (const s of [-1,1]) {
    const first=skirtSize+(s>0 ? (ties+1)*3 : 0);
    for (let r=0;r<=ties;r++) {
      const t=r/ties, offset=data.positions.length/3;
      for (let c=0;c<3;c++) {
        const i=first+r*3+c;
        const x=.086+s*(.021+.03*t)+(c-1)*.019;
        const z=.14*Math.sqrt(1-(x/.19)**2)+.065*t+.008*Math.sin(t*Math.PI);
        point(i,x,waist-(.22-.045*s)*t,z+.004*(c%2),r ? 1.3 : 0);
        vertex(i,i,0,r===ties ? thread : trim,c===1 ? 1.1 : .92,c*.022,t*.45);
      }
      if (r) stitch(offset,3);
    }
    weave(first,3,ties,false);
  }

  const rest=p.slice(), last=p.slice(), constraints=new Float32Array(links);
  const capsules=colliders.map(c=>({...c,base:c.a.clone(),axis:c.b.clone()}));
  function poseColliders() {
    for (const c of capsules) {
      c.base.copy(c.a);
      c.axis.copy(c.b);
      // Leg → hips or forearm → arm → chest → hips.
      let parent=c.bone;
      for (let j=0;j<3 && parent!==hips;j++,parent=parent.parent) {
        c.base.applyQuaternion(parent.quaternion).add(parent.position);
        c.axis.applyQuaternion(parent.quaternion).add(parent.position);
      }
      c.axis.sub(c.base);
      c.inverse=1/Math.max(1e-8,c.axis.lengthSq());
      c.minY=c.base.y+Math.min(c.axis.y,0)-c.radius;
      c.maxY=c.base.y+Math.max(c.axis.y,0)+c.radius;
    }
  }
  function constrain() {
    for (let j=0;j<constraints.length;j+=5) {
      const a=constraints[j],b=constraints[j+1];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const e=1-constraints[j+2]/Math.sqrt(x*x+y*y+z*z+1e-12);
      const f=e*constraints[j+3],g=e*constraints[j+4];
      p[a]+=x*f; p[a+1]+=y*f; p[a+2]+=z*f;
      p[b]-=x*g; p[b+1]-=y*g; p[b+2]-=z*g;
    }
  }
  function bodyContacts() {
    for (let i=columns;i<count;i++) {
      if (!massInv[i]) continue;
      const a=i*3;
      let x=p[a],y=p[a+1],z=p[a+2];
      if (y>-.15) {
        const d=clamp((.06-y)/.10,0,1);
        const u=x/(.16+d*.016),v=z/(.119+d*.016);
        const q=u*u+v*v;
        if (q<1 && q>0) { const scale=1/Math.sqrt(q); x*=scale; z*=scale; }
      }
      for (let j=0;j<capsules.length;j++) {
        const c=capsules[j];
        if (y<c.minY || y>c.maxY) continue;
        const b=c.base,w=c.axis;
        const t=clamp(((x-b.x)*w.x+(y-b.y)*w.y+(z-b.z)*w.z)*c.inverse,0,1);
        const dx=x-b.x-t*w.x,dy=y-b.y-t*w.y,dz=z-b.z-t*w.z;
        const q=dx*dx+dy*dy+dz*dz;
        if (q<c.radius*c.radius) {
          if (q<1e-12) z+=c.radius;
          else {
            const e=c.radius/Math.sqrt(q)-1;
            x+=dx*e; y+=dy*e; z+=dz*e;
          }
        }
      }
      p[a]=x; p[a+1]=Math.max(y,.004-hips.position.y); p[a+2]=z;
    }
  }

  // Bucket nearby particles in the XY plane and test full 3D separation.
  // The 12 mm gap is smaller than the shortest edge of either fabric.
  const bins=new Int16Array(4096),next=new Int16Array(count),gap=.012;
  function selfContacts() {
    bins.fill(-1);
    for (let i=0;i<count;i++) {
      const a=i*3;
      const cell=Math.floor(p[a]/gap)+64*Math.floor(p[a+1]/gap);
      for (let dy=-64;dy<=64;dy+=64) for (let dx=-1;dx<=1;dx++) {
        // Every link strictly decreases the index, at most count entries.
        for (let j=bins[(cell+dy+dx)&4095];j>=0;j=next[j]) {
          const b=j*3,x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2];
          const q=x*x+y*y+z*z, sum=massInv[i]+massInv[j];
          if (q>=gap*gap || !sum) continue;
          const e=(gap/Math.sqrt(q+1e-14)-1)/sum;
          const f=massInv[i]*e,g=massInv[j]*e;
          p[a]+=x*f; p[a+1]+=y*f; p[a+2]+=z*f;
          p[b]-=x*g; p[b+1]-=y*g; p[b+2]-=z*g;
        }
      }
      next[i]=bins[cell&4095];
      bins[cell&4095]=i;
    }
  }

  // A light tie may slip through a gap between skirt particles. Resolve
  // against the actual front triangles along the local outward (+Z) axis.
  function tieContacts() {
    let x1=Infinity,x2=-Infinity,y1=Infinity,y2=-Infinity;
    for (let a=skirtSize*3;a<p.length;a+=3) {
      x1=Math.min(x1,p[a]); x2=Math.max(x2,p[a]);
      y1=Math.min(y1,p[a+1]); y2=Math.max(y2,p[a+1]);
    }
    for (let k=0;k<faces.length;k+=3) {
      const b=faces[k],c=faces[k+1],d=faces[k+2];
      const minX=Math.min(p[b],p[c],p[d]),maxX=Math.max(p[b],p[c],p[d]);
      if (maxX<x1 || minX>x2) continue;
      const minY=Math.min(p[b+1],p[c+1],p[d+1]),maxY=Math.max(p[b+1],p[c+1],p[d+1]);
      if (maxY<y1 || minY>y2) continue;
      const u=p[c]-p[b],v=p[c+1]-p[b+1],w=p[d]-p[b],s=p[d+1]-p[b+1];
      const det=u*s-v*w;
      if (det<1e-9) continue;
      for (let i=skirtSize;i<count;i++) {
        const a=i*3,x=p[a],y=p[a+1];
        if (x<minX || x>maxX || y<minY || y>maxY || !massInv[i]) continue;
        const l=((x-p[b])*s-(y-p[b+1])*w)/det;
        const m=((y-p[b+1])*u-(x-p[b])*v)/det;
        if (l>=0 && m>=0 && l+m<=1) {
          const z=p[b+2]*(1-l-m)+p[c+2]*l+p[d+2]*m;
          p[a+2]=Math.max(p[a+2],z+.008);
        }
      }
    }
  }

  let remaining=0, lastYaw=chest.rotation.y;
  function integrate(time,wind,turn) {
    const gust=wind*(.7+.4*Math.sin(time*2.7)+.29*Math.sin(time*4.7));
    for (let i=columns;i<count;i++) {
      if (!massInv[i]) continue;
      const a=i*3, tie=i>=skirtSize;
      const force=gust*(tie ? 4.2 : 1.9)-turn*2;
      // Damped Verlet. The bias towards the cut of the robe represents
      // fabric stiffness and keeps its tailored flare under gravity.
      for (let k=a;k<a+3;k++) {
        const x=p[k],velocity=clamp((x-last[k])*.93,-.018,.018);
        last[k]=x;
        const accel=k===a ? force : k===a+1 ? -9.81 : force*.31;
        p[k]=x+velocity+h*h*(accel+(rest[k]-x)*(tie ? 33 : 39));
      }
    }
    for (let j=0;j<4;j++) {
      constrain();
      if (j===3) selfContacts();
      bodyContacts();
    }
    tieContacts();
  }
  return geometry => {
    const {position,normal}=geometry.attributes;
    position.setUsage(T.DynamicDrawUsage);
    normal.setUsage(T.DynamicDrawUsage);
    return (dt,time,wind=.5) => {
      if (!(dt>0) || !Number.isFinite(dt+time+wind)) return;
      // Bound catch-up on a slow frame or a return from a hidden tab.
      remaining=Math.min(remaining+dt,4*h);
      if (remaining<h) return;
      const deadline=performance.now()+6;
      poseColliders();
      const turn=clamp((chest.rotation.y-lastYaw)/remaining,-1,1);
      lastYaw=chest.rotation.y;
      for (let step=0;step<4 && remaining>=h;step++) {
        remaining-=h;
        integrate(time-remaining,clamp(wind,0,1),turn);
        if (performance.now()>=deadline) { remaining%=h; break; }
      }
      for (let k=0;k<bindings.length;k+=3) {
        const a=bindings[k],b=bindings[k+1],t=bindings[k+2];
        for (let j=0;j<3;j++) position.array[start+k+j]=p[a+j]+t*(p[b+j]-p[a+j]);
      }
      position.needsUpdate=true;
      geometry.computeVertexNormals();
      for (let k=0;k<seams.length;k+=2) {
        const a=seams[k],b=seams[k+1],n=normal.array;
        const x=n[a]+n[b],y=n[a+1]+n[b+1],z=n[a+2]+n[b+2];
        const len=Math.sqrt(x*x+y*y+z*z)||1;
        n[a]=n[b]=x/len; n[a+1]=n[b+1]=y/len; n[a+2]=n[b+2]=z/len;
      }
    };
  };
}
