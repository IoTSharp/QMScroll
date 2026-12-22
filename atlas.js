import { boats } from './boats.js';
import { actors } from './figures.js';
import { source, pixelAt, roads, roofMarks, pendingBuildingReview } from './scroll-data.js';
import { aim, bounds, clamp, floorAt, land, views } from './navigation.js';

const code=(prefix,n)=>prefix+String(n).padStart(3,'0');
const jobs={worker:'行人',woman:'女客',carrier:'背夫',vendor:'商贩',guard:'守卒',elder:'老者',cart:'推车人',camel:'牵驼人'};
export const categories={B:'建筑',S:'船只',G:'人物组',P:'人物',R:'街道',C:'流动行人'};

// Same map and navigation as the rest of the scroll. Oblique views expose
// the arch and lowered spar, avoiding a generic approach through shop roofs.
export const highlights=['B029','S017','G014','B030','B031','B084','B093'];
const studies={
  B029:{eye:[-13.4,4.4,-6.8],look:[5.8,2.04,-8.5],walk:[5.54,-3.56],links:['S017','G014','B084','R009']},
  S017:{eye:[3.25,3.72,.06],look:[-.38,.47,-8.5],walk:[-2.15,-4.1],links:['P003','G045','G014','B029']},
  G014:{eye:[.03,4.09,-6.69],look:[4.28,3.49,-7.43],walk:[5.59,-5.29],links:['G015','S017','B029'],
    note:'观船人沿临船一侧聚集。能辨出伸臂与俯身的轮廓，前后遮挡处依栏高和桥坡推算手脚位置。'},
  G015:{eye:[-.03,3.71,-12.51],look:[4.24,3.2,-11.81],walk:[5.54,-13.36],links:['G014','S017'],
    note:'从桥顶往下，头肩随栏杆逐渐降低。部分脚步被栏板挡住，按桥坡安排扶栏与探身动作。'},
  B084:{eye:[4.72,4.04,-6.6],look:[6.87,3.79,-8.54],walk:[5.54,-7.12],links:['B029','G014','G193'],
    note:'桥上摊棚沿下游栏边展开。竹格压住草苫，摊主把酒碗递给靠近台面的客人，另一人收下钱帛。人物手势和交易物件按可见尺度补景。'},
  G045:{eye:[-.39,2.81,-1.51],look:[-1.51,.74,-8.5],walk:[-2.15,-4.1],links:['P003'],
    note:'篷前和舱后各取一处可辨人影，与船头艄公共用同一甲板。示意、侧身和握篙的时刻由模型设定。'},
  B030:{eye:[2.46,6.46,21.95],look:[4,5.93,40],walk:[4,32.4],links:['G046','G031','G109','R015','B093']},
  B093:{eye:[9.1,4.08,28.15],look:[4.02,-.23,29.8],walk:[4,25.2],links:['B030','R014'],
    note:'城前栏桥保留平直木面和两侧栏杆。桥下加入浅窄水道、土岸和桥脚阴影，水道与岸线仍是局部复原。'},
  B031:{eye:[.1,4.29,58.1],look:[9.46,3.77,55.67],walk:[4.1,53.1],links:['G047','G034','G118','G119','R017']},
  G046:{eye:[-2.64,8.66,39.32],look:[-.05,7.81,40.04],walk:[4,32.4],links:['B030']},
  G047:{eye:[7.02,5.2,63.14],look:[9.36,4.53,61.79],walk:[4.1,57.5],links:['B031']}
};

export function snapshot(entries) {
  return {
    version:1,source,categories,
    coordinates:{pixel:'原图左上为原点，向右、向下为正，空值表示未绑定。',
      world:'场景米制 [X,Y,Z]，Y 向上。流动行人为导出时位置。',
      interpretation:'人工目视落点。人物身份、三维位置与距离为推演，非历史测绘。',
      buildingReview:pendingBuildingReview},
    entries:entries.map(e=>({...e,members:e.members?.map(m=>m.id),
      world:e.world.map(v=>+v.toFixed(3))}))
  };
}

// An entry is always backed by a placement. A missing pixel is meaningful:
// never invent an image coordinate by inverting a global projection.
export function makeAtlas(buildings,people) {
  const roofs=new Map(roofMarks.map(mark=>[code('B',mark[0]),mark]));
  const reviews=new Map(pendingBuildingReview.flatMap(segment=>
    segment.ids.map(id=>[id,{segment:segment.id,title:segment.title,note:segment.note,
      status:segment.status,sourceTiles:segment.sourceTiles,decision:segment.decision,next:segment.next}])));
  const records=buildings.map(b=>{
    const mark=roofs.get(b.id);
    if(!mark) return {...b,type:'B',pixel:null,review:reviews.get(b.id)};
    const [,tile,u,v,name,note,evidence]=mark;
    return {...b,type:'B',pixel:pixelAt(tile,u,v),name,note,evidence};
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
      ...(view==='boatman'?{aboard:'S017'}:{}),
      note:view==='boatman'?'艄公立于前甲板，向桥孔侧身，长篙越过船舷入水。衣饰、容貌与撑篙动作均由画面推演。':
        '近景角色取材于画中同类人物。衣饰、面貌及具体动作均为创作推演。'});
  }
  const groups=new Map();
  for (const p of people) {
    if(p.route) {
      records.push({id:p.id,type:'C',name:jobs[p.job],pixel:null,
        get world(){return [p.x,p.y,p.z]},get yaw(){return p.yaw}});
      continue;
    }
    const member={id:p.id,name:p.title+' · '+(p.aboard?'船工':jobs[p.job]),type:'P',
      pixel:p.pixel,world:[p.x,p.y,p.z],yaw:p.yaw,group:p.group,aboard:p.aboard,
      note:p.note,activity:p.activity,building:p.building};
    records.push(member);
    if(!groups.has(p.group)) groups.set(p.group,{type:'G',id:p.group,name:p.title,members:[]});
    groups.get(p.group).members.push(member);
  }
  for (const g of groups.values()) {
    // Keep the existing group pins when supplementing the original rows.
    const anchor={G014:1,G015:2,G045:0}[g.id]??Math.floor(g.members.length/2);
    const {pixel,world,yaw,aboard,building,note}=g.members[anchor];
    records.push({...g,pixel,world,yaw,aboard,building,note:'已定位 '+g.members.length+' 人。'+
      (studies[g.id]?.note??note??'按画中相邻人物分组，点人物编号可单独查看。')});
  }
  for(const e of records) {
    const links=studies[e.id]?.links;
    if(links) e.related=[...links];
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
  const study=studies[entry.id] || (entry.building && studies[entry.group]);
  if(walk && (entry.group==='G014'||entry.group==='G015')) {
    const ground=land([5.59,0,z+.76,0,0],walls);
    return aim(...ground.slice(0,3),x,y+1.26,z);
  }
  if(study) {
    if(!walk) return aim(...study.eye,...study.look);
    const [u,v]=study.walk;
    const ground=land([u,0,v,0,0],walls);
    // A walker stays outside the building, looking up from the street.
    if(entry.building) return aim(...ground.slice(0,3),...studies[entry.building].look);
    return aim(...ground.slice(0,3),...study.look);
  }
  if(entry.aboard==='S017') {
    if(!walk) return aim(x+.94,1.76,z+2.26,x,y+1.12,z);
    const ground=land([x,0,-4.1,0,0],walls);
    return aim(...ground.slice(0,3),x,y+.96,z);
  }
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
