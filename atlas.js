import { boats } from './boats.js';
import { actors } from './figures.js';
import { source, pixelAt, roads, roofMarks } from './scroll-data.js';
import { aim, bounds, clamp, floorAt, land, views } from './navigation.js';

const code=(prefix,n)=>prefix+String(n).padStart(3,'0');
const jobs={worker:'行人',woman:'女客',carrier:'背夫',vendor:'商贩',guard:'守卒',elder:'老者',cart:'推车人',camel:'牵驼人'};
export const categories={B:'建筑',S:'船只',G:'人物组',P:'人物',R:'街道',C:'流动行人'};

export function snapshot(entries) {
  return {
    version:1,source,categories,
    coordinates:{pixel:'原图左上为原点，向右、向下为正，空值表示未绑定。',
      world:'场景米制 [X,Y,Z]，Y 向上。流动行人为导出时位置。',
      interpretation:'人工目视落点。人物身份、三维位置与距离为推演，非历史测绘。'},
    entries:entries.map(e=>({...e,members:e.members?.map(m=>m.id),
      world:e.world.map(v=>+v.toFixed(3))}))
  };
}

// An entry is always backed by a placement. A missing pixel is meaningful:
// never invent an image coordinate by inverting a global projection.
export function makeAtlas(buildings,people) {
  const roofs=new Map(roofMarks.map(mark=>[code('B',mark[0]),mark]));
  const records=buildings.map(b=>{
    const mark=roofs.get(b.id);
    if(!mark) return {...b,type:'B',pixel:null};
    const [,tile,u,v,name,note]=mark;
    return {...b,type:'B',pixel:pixelAt(tile,u,v),name,note};
  });
  for (const b of boats) records.push({...b,type:'S'});
  for (const [n,t,u,v,name,path] of roads) {
    const mid=(path.length-1)/2;
    const [x,z]=path[Math.floor(mid)].map((d,i)=>(d+path[Math.ceil(mid)][i])/2);
    const [tx,tz]=path.at(-1);
    records.push({id:code('R',n),name,type:'R',pixel:pixelAt(t,u,v),path,
      world:[x,floorAt(x,z,[]),z],yaw:Math.atan2(x-tx,z-tz)});
  }
  for (const [i,[view,x,y,z,yaw,name,t,u,v]] of actors.entries()) {
    records.push({id:code('P',i+1),name,type:'P',pixel:pixelAt(t,u,v),world:[x,y,z],yaw,view,
      note:'近景角色取材于画中同类人物。衣饰、面貌及具体动作均为创作推演。'});
  }
  const groups=new Map();
  for (const p of people) {
    if(p.route) {
      records.push({id:p.id,type:'C',name:jobs[p.job],pixel:null,
        get world(){return [p.x,p.y,p.z]},get yaw(){return p.yaw}});
      continue;
    }
    const member={id:p.id,name:p.title+' · '+(p.aboard?'船工':jobs[p.job]),type:'P',
      pixel:p.pixel,world:[p.x,p.y,p.z],yaw:p.yaw,group:p.group,aboard:p.aboard};
    records.push(member);
    if(!groups.has(p.group)) groups.set(p.group,{type:'G',id:p.group,name:p.title,members:[]});
    groups.get(p.group).members.push(member);
  }
  for (const g of groups.values()) {
    const {pixel,world,yaw,aboard}=g.members[Math.floor(g.members.length/2)];
    records.push({...g,pixel,world,yaw,aboard,note:'已定位 '+g.members.length+' 人。按画中相邻人物分组，点人物编号可单独查看。'});
  }
  return records.sort((a,b)=>(b.pixel?.[0]??-1)-(a.pixel?.[0]??-1) || a.id.localeCompare(b.id));
}

export function nearest(entries,x,z) {
  return entries.reduce((best,e)=>{
    const [a,,b]=e.world, d=(a-x)**2+(b-z)**2;
    return d<best.d ? {entry:e,d} : best;
  },{d:Infinity}).entry;
}

export function targetPose(entry,walk,walls) {
  if(!walk && entry.view) return [...views[entry.view][1]];
  const [x,y,z]=entry.world;
  const building=entry.type==='B', ship=entry.type==='S', road=entry.type==='R';
  const angle=ship ? -entry.yaw : entry.yaw??0;
  const distance=building?12:ship?entry.length*1.28:road?6:entry.type==='G'?5:2.7;
  const tx=x+distance*Math.sin(angle), tz=z+distance*Math.cos(angle);
  const elevation=building ? y+7 : ship||road ? 6.4 : y+2.35;
  const look=building ? y*.62 : ship ? .4 : road ? y+.5 : y+1.22;
  const pose=aim(clamp(tx,bounds.left,bounds.right),elevation,clamp(tz,bounds.top,bounds.bottom),x,look,z);
  if(!walk) return pose;
  const [px,py,pz]=land(road?[x,0,z,0,0]:pose,walls);
  if(road) return [px,py,pz,Math.atan2(-Math.sin(angle),Math.cos(angle)),0];
  return aim(px,py,pz,x,look,z);
}
