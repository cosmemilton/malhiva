import { tileSize, planPorts, type AnchorSide, type PortLayout } from './anchors.ts';
import type { Project, Link, Service } from './model.ts';

export type Point = { x: number; y: number };
export type Rect = { left: number; right: number; top: number; bottom: number };
export type RoutedEdge = { points: Point[]; label: Point };
type Segment = { a: Point; b: Point };
const lead = 24, margin = 15, lane = 16;
const directions: Record<AnchorSide, Point> = { left:{x:-1,y:0},right:{x:1,y:0},top:{x:0,y:-1},bottom:{x:0,y:1} };
const equal = (a: Point,b: Point) => Math.abs(a.x-b.x)<.01 && Math.abs(a.y-b.y)<.01;
const distance = (a: Point,b: Point) => Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const axis = (a: Point,b: Point) => Math.abs(a.y-b.y)<.01 ? 0 : 1;
const between = (a:number,b:number) => [Math.min(a,b),Math.max(a,b)];
const overlap = (a:number,b:number,c:number,d:number) => Math.max(0,Math.min(Math.max(a,b),Math.max(c,d))-Math.max(Math.min(a,b),Math.min(c,d)));
const inside = (p:Point,r:Rect) => p.x>r.left && p.x<r.right && p.y>r.top && p.y<r.bottom;
export const cardRect = (s:Service,pad=0):Rect => ({left:s.x-pad,right:s.x+tileSize(s).width+pad,top:s.y-pad,bottom:s.y+tileSize(s).height+pad});
export function portPoint(s:Service,p:PortLayout):Point {
  const r=cardRect(s);
  return p.side==='left'||p.side==='right'
    ? {x:p.side==='left'?r.left:r.right,y:r.top+(r.bottom-r.top)*p.fraction}
    : {x:r.left+(r.right-r.left)*p.fraction,y:p.side==='top'?r.top:r.bottom};
}
const stepOut = (p:Point,side:AnchorSide) => ({x:p.x+lead*directions[side].x,y:p.y+lead*directions[side].y});
export function intersectsRect(a:Point,b:Point,r:Rect) {
  if (axis(a,b)===0) return a.y>r.top && a.y<r.bottom && overlap(a.x,b.x,r.left,r.right)>0;
  return a.x>r.left && a.x<r.right && overlap(a.y,b.y,r.top,r.bottom)>0;
}
function segmentCost(a:Point,b:Point,occupied:Segment[]) {
  const horizontal = axis(a,b)===0;
  let penalty=0;
  for(const {a:c,b:d} of occupied) {
    const otherHorizontal=axis(c,d)===0;
    if(horizontal===otherHorizontal) {
      const gap=Math.abs(horizontal?a.y-c.y:a.x-c.x);
      if(gap<lane) penalty+=overlap(horizontal?a.x:a.y,horizontal?b.x:b.y,horizontal?c.x:c.y,horizontal?d.x:d.y)*(1-gap/lane)*3;
    } else {
      const h=horizontal?{a,b}:{a:c,b:d},v=horizontal?{a:c,b:d}:{a,b};
      const [l,r]=between(h.a.x,h.b.x),[t,bot]=between(v.a.y,v.b.y);
      if(v.a.x>l && v.a.x<r && h.a.y>t && h.a.y<bot) penalty+=45;
    }
  }
  return distance(a,b)+penalty;
}

type HeapEntry={key:number;score:number;cost:number};
class MinHeap {
  private items:HeapEntry[]=[];
  push(v:HeapEntry) {const a=this.items;let i=a.length;a.push(v);while(i){const p=(i-1)>>1;if(a[p].score<=v.score)break;a[i]=a[p];i=p;}a[i]=v;}
  pop() {const a=this.items;if(!a.length)return undefined;const root=a[0],v=a.pop()!;if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].score<a[c].score)c++;if(a[c].score>=v.score)break;a[i]=a[c];i=c;}a[i]=v;}return root;}
}
const near = (a:number,b:number) => Math.abs(a-b)<.01;
const orthogonalSegment = (a:Point,b:Point) => near(a.x,b.x)||near(a.y,b.y);
const collinear = (a:Point,b:Point,c:Point) => (near(a.x,b.x)&&near(b.x,c.x))||(near(a.y,b.y)&&near(b.y,c.y));
const sameDirection = (a:Point,b:Point,c:Point) => distance(a,c)>=distance(a,b)+distance(b,c)-.01;

// Remove redundant points AND out-and-back spurs on the same axis.
export function simplify(points:Point[]):Point[] {
  const out:Point[]=[];
  for(const p of points){
    while(out.length>=2&&collinear(out[out.length-2],out[out.length-1],p))out.pop();
    if(out.length&&equal(out[out.length-1],p))continue;
    out.push({...p});
  }
  return out;
}

function intersection(a:Point,b:Point,c:Point,d:Point):Point|undefined{
  const h=axis(a,b)===0,k=axis(c,d)===0;
  if(h===k){
    if(h&&!near(a.y,c.y)||!h&&!near(a.x,c.x))return;
    const [lo,hi]=between(h?a.x:a.y,h?b.x:b.y);
    const [l,r]=between(h?c.x:c.y,h?d.x:d.y);
    const from=Math.max(lo,l),to=Math.min(hi,r);
    if(from>to+.01)return;
    const point=Math.abs((h?d.x:d.y)-from)<Math.abs((h?d.x:d.y)-to)?from:to;
    return h?{x:point,y:a.y}:{x:a.x,y:point};
  }
  const horizontal=h?{a,b}:{a:c,b:d},vertical=h?{a:c,b:d}:{a,b};
  const [l,r]=between(horizontal.a.x,horizontal.b.x),[t,bot]=between(vertical.a.y,vertical.b.y);
  const x=vertical.a.x,y=horizontal.a.y;
  return x>=l-.01&&x<=r+.01&&y>=t-.01&&y<=bot+.01?{x,y}:undefined;
}

// A link is one non-branching path. It cannot double back, cross or touch itself.
// Consecutive same-direction pieces (including fixed port leads) are allowed.
export function isSimpleOrthogonal(points:Point[]):boolean {
  const p=points.filter((point,i)=>i===0||!equal(point,points[i-1]));
  if(p.length<2||p.some(point=>!Number.isFinite(point.x)||!Number.isFinite(point.y)))return false;
  for(let i=1;i<p.length;i++){
    if(!orthogonalSegment(p[i-1],p[i]))return false;
    if(i>=2&&collinear(p[i-2],p[i-1],p[i])&&!sameDirection(p[i-2],p[i-1],p[i]))return false;
    for(let j=1;j<i-1;j++)if(intersection(p[j-1],p[j],p[i-1],p[i]))return false;
  }
  return true;
}

// Old v0.1.8 projects can contain loops. Remove each loop at its crossing without
// moving the endpoints, rather than drawing a branched path over the canvas.
export function eraseLoops(points:Point[]):Point[] {
  let path=simplify(points);
  for(let pass=0;pass<points.length;pass++){
    let cut=false;
    for(let i=1;i<path.length&&!cut;i++){
      for(let j=1;j<i-1;j++){
        const hit=intersection(path[j-1],path[j],path[i-1],path[i]);
        if(!hit)continue;
        path=simplify([...path.slice(0,j),hit,...path.slice(i)]);
        cut=true;break;
      }
    }
    if(!cut)break;
  }
  return path;
}

export function canUseRoute(points:Point[],obstacles:Rect[]):boolean{
  return isSimpleOrthogonal(points)&&points.slice(1,-1).every((p,i,arr)=>
    !arr[i+1]||!obstacles.some(r=>intersectsRect(p,arr[i+1],r)));
}

// A* over a rectilinear visibility grid: rectangles are unavailable terrain.
// Cost prefers short routes, fewer corners, and separate parallel paths.
function orthogonal(start:Point,end:Point,rects:Rect[],occupied:Segment[],startAxis?:number,endAxis?:number):Point[]|undefined {
  if(equal(start,end))return [start];
  const clear=(a:Point,b:Point)=>!rects.some(r=>intersectsRect(a,b,r));
  const xs=new Set([start.x,end.x,(start.x+end.x)/2]),ys=new Set([start.y,end.y,(start.y+end.y)/2]);
  // Nearby obstacles are enough to build the visibility lanes; test every obstacle on each segment.
  const nearest=rects.map(r=>({r,d:distance(start,{x:(r.left+r.right)/2,y:(r.top+r.bottom)/2})+distance(end,{x:(r.left+r.right)/2,y:(r.top+r.bottom)/2})}))
    .sort((a,b)=>a.d-b.d).slice(0,40);
  for(const {r} of nearest){xs.add(r.left);xs.add(r.right);ys.add(r.top);ys.add(r.bottom);}
  // Add alternative lanes beside already routed edges so the next edge can avoid overlap.
  for(const {a,b} of occupied.slice(-50)){
    if(axis(a,b)===0){ys.add(a.y-lane);ys.add(a.y+lane);}
    else {xs.add(a.x-lane);xs.add(a.x+lane);}
  }
  const X=[...xs].sort((a,b)=>a-b),Y=[...ys].sort((a,b)=>a-b),w=X.length,h=Y.length;
  const startNode=Y.indexOf(start.y)*w+X.indexOf(start.x),endNode=Y.indexOf(end.y)*w+X.indexOf(end.x);
  const points=(n:number):Point=>({x:X[n%w],y:Y[Math.floor(n/w)]});
  const initial=startNode*3+(startAxis??2);
  const heap=new MinHeap(),costs=new Map<number,number>([[initial,0]]),parents=new Map<number,number>();
  heap.push({key:initial,score:distance(start,end),cost:0});
  // Bound work on unusually large or overlapping diagrams.
  let iterations=0;
  while(iterations++<30000){
    const item=heap.pop();if(!item)break;
    if(item.cost!==costs.get(item.key))continue;
    const n=Math.floor(item.key/3),prevAxis=item.key%3;
    if(n===endNode){
      const result:Point[]=[];let k:number|undefined=item.key;
      while(k!==undefined){result.push(points(Math.floor(k/3)));k=parents.get(k);}
      return simplify(result.reverse());
    }
    const i=n%w,j=Math.floor(n/w),a=points(n);
    for(const [di,dj,newAxis] of [[1,0,0],[-1,0,0],[0,1,1],[0,-1,1]]){
      if(i+di<0||i+di>=w||j+dj<0||j+dj>=h)continue;
      const next=(j+dj)*w+i+di,b=points(next);
      if(!clear(a,b))continue;
      const turn=prevAxis!==2&&prevAxis!==newAxis?35:0;
      const terminal=next===endNode&&endAxis!==undefined&&newAxis!==endAxis?35:0;
      const value=item.cost+segmentCost(a,b,occupied)+turn+terminal;
      const key=next*3+newAxis;
      if(value>=(costs.get(key)??Infinity))continue;
      costs.set(key,value);parents.set(key,item.key);heap.push({key,cost:value,score:value+distance(b,end)});
    }
  }
  return undefined;
}
function fallback(a:Point,b:Point):Point[]{return simplify([a,{x:a.x,y:(a.y+b.y)/2},{x:b.x,y:(a.y+b.y)/2},b]);}
export function routePoints(source:Point,target:Point,sourceSide:AnchorSide,targetSide:AnchorSide,rects:Rect[],occupied:Segment[]=[],waypoints:Point[]=[]):Point[]{
  const a=stepOut(source,sourceSide),b=stepOut(target,targetSide);
  const startAxis=sourceSide==='left'||sourceSide==='right'?0:1,endAxis=targetSide==='left'||targetSide==='right'?0:1;
  const usable=waypoints.filter(p=>!rects.some(r=>inside(p,r)));
  // Preserve exact user-selected segments. The old implementation independently
  // rerouted *each* waypoint, and sometimes sent a path back over itself.
  if(usable.length){
    const chain=[a,...usable,b];
    let inner:Point[]=[a],failed=false;
    for(let i=1;i<chain.length;i++){
      const from=chain[i-1],to=chain[i];
      if(equal(from,to))continue;
      if(orthogonalSegment(from,to)&&!rects.some(r=>intersectsRect(from,to,r)))inner.push(to);
      else{
        const path=orthogonal(from,to,rects,[],i===1?startAxis:undefined,i===chain.length-1?endAxis:undefined);
        if(!path){failed=true;break;}
        inner.push(...path.slice(1));
      }
    }
    if(!failed){
      const repaired=[source,...eraseLoops(inner),target];
      if(canUseRoute(repaired,rects))return repaired;
    }
  }
  const auto=[source,...(orthogonal(a,b,rects,occupied,startAxis,endAxis)??fallback(a,b)),target];
  if(isSimpleOrthogonal(auto))return auto;
  // Only overlapping cards can make an ordinary route impossible. Prefer a simple
  // connected route over any backtracking, while retaining the endpoint anchors.
  const clean=eraseLoops(auto);
  if(clean.length>=2&&isSimpleOrthogonal(clean))return clean;
  return [source,...fallback(a,b),target];
}

function labelRect(p:Point,width:number):Rect {return {left:p.x-width/2,right:p.x+width/2,top:p.y-12,bottom:p.y+12};}
const rectOverlap=(a:Rect,b:Rect)=>overlap(a.left,a.right,b.left,b.right)*overlap(a.top,a.bottom,b.top,b.bottom);
const labelWidth:Record<Link['kind'],number>={uses:48,route:86,healthy:138,completed:102,started:100};
function labelPosition(points:Point[],width:number,rects:Rect[],placed:Rect[]):Point{
  let best=points[0],bestCost=Infinity;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],length=distance(a,b);if(length<10)continue;
    for(const f of [.5,.33,.67]){
      const p={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},r=labelRect(p,width);
      const cost=(axis(a,b)===0?0:60)-Math.min(200,length)+Math.abs(f-.5)*30+
        rects.reduce((sum,o)=>sum+rectOverlap(r,o)*3,0)+placed.reduce((sum,o)=>sum+rectOverlap(r,o)*8,0);
      if(cost<bestCost){bestCost=cost;best=p;}
    }
  }
  return best;
}
export function planProjectRoutes(project:Project){
  const ports=planPorts(project),nodes=new Map(project.services.map(s=>[s.id,s]));
  const obstacles=project.services.map(s=>cardRect(s,margin)),cards=project.services.map(s=>cardRect(s,3));
  const used:Segment[]=[],labels:Rect[]=[],routes=new Map<string,RoutedEdge>();
  // Order by endpoint identity rather than generated id or insertion order.
  const ordered=[...project.links].sort((a,b)=>(a.from+'\0'+a.to).localeCompare(b.from+'\0'+b.to));
  for(const link of ordered){
    const from=nodes.get(link.from),to=nodes.get(link.to),p=ports.byEdge.get(link.id);
    if(!from||!to||!p?.source||!p.target)continue;
    const points=routePoints(portPoint(from,p.source),portPoint(to,p.target),p.source.side,p.target.side,obstacles,used,validWaypoints(link.waypoints)?link.waypoints:[]);
    const width=labelWidth[link.kind],label=labelPosition(points,width,cards,labels);
    labels.push(labelRect(label,width));
    for(let i=1;i<points.length;i++)used.push({a:points[i-1],b:points[i]});
    routes.set(link.id,{points,label});
  }
  return {...ports,routes,obstacles};
}

export function validWaypoints(value:unknown):value is Point[]{
  return Array.isArray(value)&&value.length<=64&&value.every(p=>p&&typeof p==='object'&&typeof p.x==='number'&&typeof p.y==='number'&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=1e7&&Math.abs(p.y)<=1e7);
}

// Move an internal segment, leaving both ports and their first/last lead points fixed.
export function moveSegment(points:Point[],index:number,coordinate:number):Point[]{
  if(index<1||index>=points.length-2)return points;
  const a=points[index],b=points[index+1],horizontal=axis(a,b)===0;
  if(!orthogonalSegment(a,b)||!Number.isFinite(coordinate))return points;
  const shifted=(p:Point)=>horizontal?{...p,y:coordinate}:{...p,x:coordinate};
  const first=index===1,last=index===points.length-3;
  const prefix=points.slice(0,index),suffix=points.slice(index+2);
  return [ ...prefix,...(first?[a]:[]),shifted(a),shifted(b),...(last?[b]:[]),...suffix ];
}
// Port leads are recomputed when a card moves; never save them as user bends.
export function manualWaypoints(points:Point[]):Point[]{return simplify(points.slice(2,-2));}
export function orthogonalPath(points:Point[],radius=13):string{
  const p=eraseLoops(points);if(!p.length)return '';
  let d='M '+p[0].x+' '+p[0].y;
  for(let i=1;i<p.length-1;i++){
    const a=p[i-1],b=p[i],c=p[i+1],r=Math.min(radius,distance(a,b)/2,distance(b,c)/2);
    if(!r||axis(a,b)===axis(b,c)){d+=' L '+b.x+' '+b.y;continue;}
    const before={x:b.x+Math.sign(a.x-b.x)*r,y:b.y+Math.sign(a.y-b.y)*r};
    const after={x:b.x+Math.sign(c.x-b.x)*r,y:b.y+Math.sign(c.y-b.y)*r};
    d+=' L '+before.x+' '+before.y+' Q '+b.x+' '+b.y+' '+after.x+' '+after.y;
  }
  if(p.length>1)d+=' L '+p[p.length-1].x+' '+p[p.length-1].y;
  return d;
}
