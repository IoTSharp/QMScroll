import { source, tileURL } from './scroll-data.js';
import { clamp } from './navigation.js';

// One window over the original image. At most four half-resolution tiles
// are retained. Pan, zoom and hit testing all use full source pixels.
export function makeScroll(canvas,range,choose) {
  const ctx=canvas.getContext('2d');
  const cache=new Map();
  let cx=0,cy=900,zoom=1.5,scale=1,w=0,h=0,active,marks=[],dots=[],drag,shown=true;
  let manualZoom=false;
  const tools=id=>document.getElementById('atlas-'+id);
  function draw() {
    if(!canvas.clientWidth || !canvas.clientHeight) return;
    const ratio=Math.min(devicePixelRatio,2);
    w=canvas.clientWidth;h=canvas.clientHeight;
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)) {
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle='#49392a';
    ctx.fillRect(0,0,w,h);
    scale=Math.max(h/source.height,w/(source.tile*2))*zoom;
    const rx=w/scale/2, ry=h/scale/2;
    cx=clamp(cx,rx,source.width-rx);cy=clamp(cy,ry,source.height-ry);
    range.value=cx;
    const left=cx-rx,top=cy-ry;
    const lo=Math.floor(left/source.tile),hi=Math.min(source.count-1,Math.floor((cx+rx)/source.tile));
    for(const i of cache.keys()) if(i<lo-1 || i>hi+1) cache.delete(i);
    for(let i=lo;i<=hi;i++) {
      let tile=cache.get(i);
      if(!tile) {
        if(cache.size>=4) {
          const old=[...cache.keys()].find(k=>k<lo||k>hi);
          if(old!==undefined) cache.delete(old);
        }
        tile=new Image();
        tile.onload=tile.onerror=()=>{if(cache.get(i)===tile) draw()};
        tile.src=tileURL(i);
        cache.set(i,tile);
      }
      const x=(i*source.tile-left)*scale;
      if(tile.naturalWidth) {
        ctx.drawImage(tile,x,-top*scale,tile.naturalWidth*2*scale+.25,source.height*scale);
      } else if(tile.complete) {
        ctx.fillStyle='#fff0cc';ctx.fillText('原卷切片加载失败',12,24);
      }
    }
    dots=[];
    if(!shown) return;
    function dot(entry,highlight) {
      if(!entry.pixel) return;
      const x=(entry.pixel[0]-left)*scale,y=(entry.pixel[1]-top)*scale;
      if(x<0||y<0||x>w||y>h) return;
      if(!highlight && dots.some(d=>(d.x-x)**2+(d.y-y)**2<15**2)) return;
      dots.push({x,y,entry});
      ctx.beginPath();ctx.arc(x,y,highlight?9:4,0,2*Math.PI);
      if(highlight) {
        // Leave the head or roof fragment visible through the ring.
        ctx.lineWidth=4;ctx.strokeStyle='#8c2e1b';ctx.stroke();
      }
      ctx.lineWidth=highlight?1.6:1.3;
      ctx.fillStyle='#fff2cb';
      ctx.strokeStyle=highlight?'#fff1c8':'#59271b';
      if(!highlight) ctx.fill();
      ctx.stroke();
      if(highlight) {
        ctx.font='bold 12px monospace';
        const tw=ctx.measureText(entry.id).width+14;
        const tx=clamp(x-tw/2,1,w-tw),ty=y<37?y+15:y-35;
        ctx.fillStyle='#892c1e';ctx.fillRect(tx,ty,tw,20);
        ctx.fillStyle='#fff2d8';ctx.fillText(entry.id,tx+7,ty+14);
      }
    }
    if(active) dot(active,true);
    for(const e of marks) if(e!==active) dot(e,false);
  }
  function pan(dx,dy) {cx-=dx/scale;cy-=dy/scale;draw()}
  function magnify(multiplier,x=w/2,y=h/2) {
    manualZoom=true;
    const next=clamp(zoom*multiplier,1,6);
    cx+=(x-w/2)*(1-zoom/next)/scale;
    cy+=(y-h/2)*(1-zoom/next)/scale;
    zoom=next;draw();
  }
  canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.002),e.offsetX,e.offsetY)};
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dist:0};
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.dist+=Math.hypot(dx,dy);
    drag.x=e.clientX;drag.y=e.clientY;
    pan(dx,dy);
  };
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId || drag.dist>6) return;
    const hit=dots.reduce((best,d)=>{
      const dist=Math.hypot(d.x-e.offsetX,d.y-e.offsetY);
      return dist<best.dist?{entry:d.entry,dist}:best;
    },{dist:16});
    if(hit.entry) choose(hit.entry);
  };
  canvas.onlostpointercapture=()=>{drag=null};
  range.oninput=()=>{cx=Number(range.value);draw()};
  tools('plus').onclick=()=>magnify(1.45);
  tools('minus').onclick=()=>magnify(1/1.45);
  tools('marks').onclick=e=>{shown=!shown;e.currentTarget.setAttribute('aria-pressed',shown);draw()};
  new ResizeObserver(draw).observe(canvas);
  return (entry,items)=>{
    active=entry;marks=items;
    if(!manualZoom) {
      zoom=entry.type==='P'||entry.building ? 5.5 :
        entry.type==='G'||entry.evidence==='partial' ? 4 : 1.5;
    }
    if(entry?.pixel) [cx,cy]=entry.pixel;
    draw();
  };
}
