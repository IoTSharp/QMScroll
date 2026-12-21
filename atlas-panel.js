import { categories, nearest, snapshot } from './atlas.js';
import { makeScroll } from './scroll-view.js';

const el=id=>document.getElementById('atlas-'+id);
const metres=([x,y,z])=>'X '+x.toFixed(2)+'   Y '+y.toFixed(2)+'   Z '+z.toFixed(2)+' m';
export function atlasPanel(T,records,camera,fly,release) {
  const shell=document.querySelector('.stage3d-shell');
  const panel=document.getElementById('scroll-atlas');
  const pin=el('pin'),result=el('result'),query=el('query'),type=el('type');
  const point=new T.Vector3();
  const byId=new Map(records.map(e=>[e.id,e]));
  const scroll=makeScroll(el('image'),el('range'),e=>{select(e);fly(e,false)});
  let list=[],active,last=0;

  function link(id) {
    const b=document.createElement('button');
    b.textContent=id;
    b.onclick=()=>find(byId.get(id));
    el('members').append(b);
  }
  function select(entry) {
    active=entry;
    pin.hidden=true;
    result.value=entry?.id??'';
    const count=list.length;
    el('count').textContent=count ? (result.selectedIndex+1)+' / '+count : '未找到';
    for(const name of ['flight','land','prev','next']) el(name).disabled=!entry;
    result.disabled=!entry;
    el('info').hidden=!entry;
    el('members').replaceChildren();
    el('empty').hidden=!!entry?.pixel;
    el('empty').textContent=entry?'尚未绑定原图坐标':'未找到对应编号或名称';
    el('range').disabled=!entry?.pixel;
    if(entry?.pixel) scroll(entry,list);
    if(!entry) return;
    const {id,name,pixel,world,uncertain,view,group,members,aboard}=entry;
    const landmark=['B029','B030','B031','S017'].includes(id);
    const status=!pixel ? entry.type==='C'?'动态补景':'待核建筑' :
      uncertain?'船体待辨':landmark?'画中地标':'位置推演';
    el('level').textContent=categories[entry.type]+' · '+status;
    el('pixel').textContent=pixel ? '原图 '+pixel.join(', ')+' px':'暂无原图落点';
    el('xyz').textContent=metres(world);
    el('note').textContent=entry.note || (!pixel?'仅有三维坐标，未与原卷绑定。':
      entry.type==='P'?'标记取自画中可见人物。职业和面貌为推演。':
      entry.path?'画中取街道一点，三维坐标指向路段中部。':'以可见屋顶或门面为参照。形制、间距和朝向经压缩调整。');
    if(group) link(group);
    if(members) for(const m of members) link(m.id);
    if(aboard) link(aboard);
    if(view==='boatman') link('S017');
    if(entry.type==='S') {
      if(id==='S017') link('P003');
      const crew=records.find(e=>e.type==='G'&&e.aboard===id);
      if(crew) link(crew.id);
    }
    pin.textContent=id+'  '+name;
  }
  function filter(preferred) {
    const q=query.value.trim().toLowerCase();
    const kind=type.value;
    list=records.filter(e=>{
      if(kind==='U' ? e.pixel||e.type!=='B' : kind ? e.type!==kind || (kind==='B'&&!e.pixel) :
        !q && (!e.pixel||e.group)) return false;
      return !q || (e.id+' '+e.name).toLowerCase().includes(q);
    });
    result.replaceChildren(...list.map(e=>new Option(e.id+'  '+e.name,e.id)));
    select(list.find(e=>e.id===q.toUpperCase()) || (list.includes(preferred)?preferred:list[0]));
  }
  function find(e) {
    query.value='';
    type.value=e?.group?'P':e?.type==='C'?'C':e&&!e.pixel?'U':'';
    filter(e);
  }
  function nearby() {
    const {x,z}=camera.position;
    find(nearest(records.filter(e=>e.pixel&&!e.group),x,z));
  }
  function toggle(show=panel.hidden) {
    if(show===!panel.hidden) return;
    release();
    panel.hidden=!show;
    shell.classList.toggle('comparing',show);
    el('toggle').setAttribute('aria-expanded',show);
    if(show) {
      if(!active) find(byId.get('B029'));
      else if(active.pixel) scroll(active,list);
    } else {
      pin.hidden=true;
      document.getElementById('scene3d-canvas').focus({preventScroll:true});
    }
  }
  function step(i) {if(list.length) select(list[(result.selectedIndex+list.length+i)%list.length])}
  el('prev').onclick=()=>step(-1);
  el('next').onclick=()=>step(1);
  el('near').onclick=nearby;
  el('export').onclick=()=>{
    const data=JSON.stringify(snapshot(records),null,2);
    const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='QMScroll-atlas.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  };
  el('close').onclick=()=>toggle(false);
  el('toggle').disabled=false;
  el('flight').onclick=()=>fly(active,false);
  el('land').onclick=()=>fly(active,true);
  type.onchange=()=>filter(active);
  query.oninput=()=>filter(active);
  query.onkeydown=e=>{if(e.key==='Enter'&&active) fly(active,false)};
  result.onchange=()=>select(byId.get(result.value));
  panel.onfocusin=release;

  function update(now) {
    if(panel.hidden || !active) return;
    const [x,y,z]=active.world;
    if(active.type==='C' && now-last>150) {el('xyz').textContent=metres([x,y,z]);last=now}
    const lift={B:.18,S:1.2,P:1.85,C:1.85,G:1.85,R:.4}[active.type];
    point.set(x,y+lift,z).project(camera);
    pin.hidden=Math.abs(point.x)>.97 || Math.abs(point.y)>.91 || Math.abs(point.z)>1;
    if(!pin.hidden) {
      const canvas=document.getElementById('scene3d-canvas');
      pin.style.left=((point.x+1)*canvas.clientWidth/2)+'px';
      pin.style.top=((1-point.y)*canvas.clientHeight/2)+'px';
    }
  }
  return {toggle,update,get open(){return !panel.hidden},get selected(){return !panel.hidden?active:null}};
}
