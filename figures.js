import { boats } from './boats.js';
import { gallerySeats, pixelAt } from './scroll-data.js';
import { cityGroups } from './figures-city.js';
import { marketGroups } from './figures-market.js';
import { riverGroups } from './figures-river.js';
import { bridgeHeight, hallHeight } from './navigation.js';

// Entries mark heads or the visible upper torso, not inferred feet. Each
// group has an independent local baseline x,z and facing angle. Model jobs
// describe the available costume, not the sitter's historical identity.
export const actors = [
  ['vendor',-1.29,0,.37,.36,'提壶小贩',5,943,596],
  ['porter',.52,0,-.26,-.22,'提篮货郎',5,1143,571],
  ['boatman',2.25,-.18,-8.29,1.35,'船头艄公',6,201,311]
];

// Tile 06 shows a row on the ship-facing rail. World Z follows the arch
// from the market towards the far bank. The pose, costume and spacing are
// interpretations, particularly where the balustrade hides the lower body.
function spectator(group,index,u,v,z,job,activity,robe,headwear,note) {
  return {id:group+'-'+index,group,title:group==='G014'?'桥上观船':'倚栏俯看',
    pixel:pixelAt(6,u,v),x:4.445,y:bridgeHeight(z),z,yaw:-Math.PI/2,
    job,activity,robe,headwear,note};
}
const groups = [
  [1,11,'疏林赶脚',-99,4,1.45,[[799,420,'carrier']]],
  [2,10,'村前行人',-88,7.65,1.22,[[1236,389]]],
  [3,9,'郊野轿行',-77,3.57,1.62,[[1009,261],[1088,231,'carrier'],[1131,220],[1164,177,'carrier'],[1134,163]]],
  [4,9,'柳外行旅',-70,7.69,1.1,[[591,652],[675,652,'woman'],[773,708,'carrier'],[850,694,'woman'],[920,732]]],
  [5,9,'茅店相逢',-65.82,13.2,1.6,[[22,279,'vendor'],[95,277,'woman',-63.85,13.2,-1.3]]],
  [6,8,'码头卸货',-78,-16.89,2.2,[[1219,402],[1306,392,'carrier'],[1328,407],[1407,395,'carrier']]],
  [7,8,'铺前交谈',-73,-24.1,.1,[[1240,319,'elder'],[1276,338],[1318,320]]],
  [8,8,'挑担穿巷',-68,-25,.8,[[1036,168,'carrier'],[1080,175]]],
  [9,7,'负重入仓',-45,-19.4,2.9,[[950,170,'carrier'],[1014,185,'carrier'],[1053,192,'carrier']]],
  [10,7,'岸边并立',-53,-16.44,1.2,[[1468,232,'elder'],[1481,238]]],
  [11,7,'水榭窗边',-34,-24.43,.08,[[340,158,'woman'],[358,160],[408,168,'elder']]],
  [12,6,'沿岸牵缆',-29,-16.6,.22,[[1321,83],[1357,98],[1388,107],[1416,125],[1479,156]]],
  [13,6,'柳下候渡',-10,.26,-2.1,[[944,624],[1002,622,'vendor']]],
  [16,5,'桥头往来',8.36,2.65,-1.41,[[1436,539,'woman'],[1476,539],[1497,577,'elder']]],
  [17,5,'伞下商贩',9.55,.32,-1.84,[[1189,486,'vendor'],[1219,491],[1287,422,'woman']]],
  [18,5,'担篮赶集',1.93,7.88,.08,[[1098,780,'vendor'],[1168,767,'carrier']]],
  [19,5,'彩门迎客',15.52,-.45,.18,[[701,735],[744,679,'elder'],[771,662]]],
  [20,4,'河湾小憩',65,-16.52,.72,[[927,179],[944,175,'elder'],[989,180,'carrier']]],
  [21,4,'树下食客',57,1.46,2.94,[[806,514],[880,532,'elder'],[998,534]]],
  [22,4,'街旁整鞍',2.16,14.72,1.64,[[283,465],[317,479,'carrier'],[356,488],[386,493]]],
  [23,4,'路边问价',6.06,18.44,-1.33,[[180,238],[206,218,'woman'],[236,227],[271,223,'elder'],[295,226]]],
  [24,3,'树荫歇脚',1.81,21.35,1.5,[[936,288,'elder'],[986,287],[1014,273,'woman']]],
  [25,3,'草棚前客',6.04,24.61,-1.41,[[1216,364],[1242,355,'vendor'],[1271,357]]],
  [26,3,'轿边行人',1.91,25.53,1.62,[[493,340],[574,326],[686,351,'carrier'],[745,348]]],
  [27,3,'车旁避让',6.23,26.03,-1.4,[[222,626,'worker',5.57,25.33],[249,573],[313,503,'carrier']]],
  [28,2,'栏前看水',6.12,29.34,1.55,[[1098,718],[1135,725,'woman'],[1179,714],[1236,720,'elder'],[1268,716]]],
  [29,2,'门前挑夫',1.88,31.46,1.48,[[697,666,'carrier'],[819,653,'carrier'],[968,650,'vendor']]],
  [30,2,'树下行脚',6.18,34.65,-1.75,[[800,543],[882,561],[934,505,'elder']]],
  [31,2,'城门迎送',2.44,36.7,2.5,[[652,494,'guard'],[677,544,'guard',5.61,36.7,-2.6]]],
  [32,1,'驼前行旅',2.18,46.1,1.62,[[1311,553,'carrier'],[1466,618],[1540,673]]],
  [33,1,'酒瓮旁客',6.1,49.51,-1.46,[[1294,436,'vendor'],[1339,417],[1440,461,'elder']]],
  [34,1,'正店前客',6.53,55.3,-.53,[[872,453,'woman',6.35,55.09,1.84],[922,479,'vendor',6.07,55.99,2.78],[750,453,'elder',8.59,57.13,2.15]]],
  [35,1,'迎轿让道',2.19,56.96,1.64,[[632,578],[671,608,'carrier'],[757,607],[863,582,'carrier']]],
  [36,1,'围观街卖',6.82,61.12,-1.7,[[210,380],[246,374,'elder'],[292,407],[339,423],[381,378,'woman']]],
  [37,1,'街口驻足',-7.35,65.03,.06,[[68,558],[97,535,'elder'],[127,543],[159,525,'vendor']]],
  [38,0,'伞前看客',26.8,68.9,3.13,[[1316,449],[1357,434,'woman'],[1382,449],[1428,450,'elder'],[1463,431]]],
  [39,0,'井边汲水',39.6,64.93,.04,[[941,435,'carrier'],[1015,384],[1034,380],[1078,396]]],
  [40,0,'铺口问询',6.22,83.38,-1.64,[[753,376],[782,361,'elder'],[805,380]]],
  [41,0,'卷尾挑担',2.14,93.48,1.6,[[629,545,'carrier'],[751,538,'carrier'],[810,503],[844,555]]],
  ...cityGroups,...marketGroups,...riverGroups
];
// Each oar boat has three visible rowers. The source marks are kept close to
// the boat's original pixel while staying distinct for atlas export. A shared
// rowGroup and evenly spaced phase make their stroke visibly synchronous.
const deckhands = [
  [42,13,6,[[1492,419],[1501,423],[1510,428]]],
  [43,18,5,[[924,349],[934,357],[944,344]]],
  [44,22,4,[[1427,124],[1437,132],[1447,118]]]
];
export const groupId = n=>'G'+String(n).padStart(3,'0');
export const figures = groups.flatMap(([n,t,title,cx,cz,angle,points])=>
  points.map(([u,v,job='worker',px,pz,yaw=angle,activity,note],i)=>{
    const offset=(i-(points.length-1)/2)*.76;
    const x=px??cx+Math.cos(angle)*offset, z=pz??cz-Math.sin(angle)*offset;
    const y=n===28 ? .04 : n===193 ? bridgeHeight(z) : hallHeight(x,z);
    return {id:groupId(n)+'-'+(i+1),group:groupId(n),title,pixel:pixelAt(t,u,v),job,x,y,z,yaw,activity,note};
  }));
// Keep the original seven in the crowd's original render order. Existing
// pedestrians use their sequence number to seed face and garment variations.
figures.splice(figures.findIndex(p=>p.group==='G016'),0,
  spectator('G014',1,104,106,-5.75,'vendor','lean',0x836555,'wrap','桥坡上俯身看船。下身被前排人影遮住，按扶栏姿势补足。'),
  spectator('G014',2,139,101,-6.85,'woman','rest',0xb5a580,'knot','相邻人影间露出头肩，性别与发式按模型推演。'),
  spectator('G014',3,211,92,-9.05,'elder','lean',0x665f5b,'wrap','桥顶一人双臂压低，复原为弯腰向船头张望。'),
  spectator('G015',1,235,97,-10.15,'worker','rest',0xaf9b76,'wrap','栏杆转坡处的看客，手掌沿扶手高差放置。'),
  spectator('G015',2,281,110,-11.25,'worker','lean',0x556b68,'hat','浅色帽沿下可见俯身人影，手脚位置由坡度推演。'),
  spectator('G015',3,330,125,-12.35,'worker','lean',0x997158,'wrap','桥坡三人中靠近桥顶的一人，依巾帽和头部位置落点。'),
  spectator('G015',4,346,132,-12.9,'worker','rest',0xab957a,'wrap','桥坡三人中间的看客，身体局部被木栏遮挡。')
);
for (const [n,ship,t,pixels] of deckhands) {
  const boat=boats.find(b=>b.id==='S'+String(ship).padStart(3,'0'));
  const positions=boat.crewPositions??[boat.crew];
  positions.forEach(([x,y,z],i)=>{
    const [u,v]=pixels[i]??pixels.at(-1);
    figures.push({id:groupId(n)+'-'+(i+1),group:groupId(n),title:'合力摇橹船工',aboard:boat.id,
      pixel:pixelAt(t,u,v),job:'worker',x,y,z,yaw:Math.PI/2,activity:'row',
      rowGroup:boat.id,rowPhase:0,rowIndex:i,
      note:'与同船两名船工保持同一划桨节拍，手脚和躯干倾角为动作推演。'});
  });
}

// Tile 06 shows workers on both sides of the awning. Pick two visible
// upper bodies, then place their feet on the exposed planks in hull space.
const barge=boats.find(b=>b.id==='S017');
const [bx,by,bz]=barge.world;
for(const [id,u,v,dx,dz,heading,activity,note] of [
  ['G045-1',344,311,1.55,.43,1.17,'signal','船首篷口旁可见上身。抬手向桥上示意是动作推演。'],
  ['G045-2',570,147,-3.53,-.14,1.38,'brace','后舱旁有人探身，腿脚受船舷遮挡。扶身看桅的姿势为推演。']
]) {
  const c=Math.cos(barge.yaw), s=Math.sin(barge.yaw);
  figures.push({id,group:'G045',title:'落桅接应',aboard:barge.id,job:'worker',
    pixel:pixelAt(6,u,v),x:bx+c*dx+s*dz,y:by,z:bz-s*dx+c*dz,yaw:heading+barge.yaw,
    activity,note});
}
figures.push(
  spectator('G014',4,164,106,-7.4,'worker','point',0xb3a786,'wrap','桥顶左侧一人伸臂，模型将手势引向桥下。'),
  spectator('G014',5,189,93,-7.95,'worker','rest',0x8c5743,'headcloth','伸臂者旁露出头肩，顺着相邻人影复原为双手扶栏。'),
  spectator('G015',5,257,101,-10.7,'worker','lean',0x697270,'headcloth','桥顶下坡处相邻两人之间另见巾帽及肩背，补入栏前。'),
  spectator('G015',6,361,142,-13.45,'worker','lean',0x85624d,'wrap','桥坡三人中最靠近桥脚的一人，按可见头肩补入。')
);
for(const seat of gallerySeats) {
  figures.push({...seat,id:seat.group+'-1',job:'worker',activity:'seated',headwear:'wrap'});
}
