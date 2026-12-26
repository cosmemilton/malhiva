import { useRef, useState, type PointerEvent } from 'react';
import { type EdgeProps, getSmoothStepPath, BaseEdge, EdgeLabelRenderer, useReactFlow } from '@xyflow/react';
import type { AnchorSide } from '../../domain/anchors';
import type { LinkKind } from '../../domain/model';
import { canUseRoute, isSimpleOrthogonal, routePoints, manualWaypoints, moveSegment, orthogonalPath, type Point, type Rect, type RoutedEdge } from '../../domain/edgeRouting';

export const appearance: Record<LinkKind, [string, string, boolean]> = {
  uses: ['var(--edge-uses)', 'Usa', false],
  route: ['var(--edge-route)', 'Roteia para', false],
  healthy: ['var(--edge-wait)', 'Aguarda ficar pronto', true],
  completed: ['var(--edge-wait)', 'Aguarda concluir', true],
  started: ['var(--edge-start)', 'Aguarda iniciar', true],
};

type RouteData = { kind: LinkKind; route?: RoutedEdge; obstacles?: Rect[];
  onRoute?: (id: string, points: Point[]) => void; editable?: boolean };
type Drag = { index: number; start: Point; original: Point[]; preview: Point[]; changed: boolean };

// React Flow measures the actual handle centers. Align any subpixel CSS difference with
// the first/last orthogonal segments rather than drawing detached arrows.
function align(points:Point[], source:Point,target:Point):Point[] {
  const result=points.map(p=>({...p}));
  if(result.length<4)return result;
  const a=result[0],b=result[1],c=result[result.length-2],d=result[result.length-1];
  if(a.x===b.x){b.x=source.x;if(result[2].x===a.x)result[2].x=source.x;}
  else {b.y=source.y;if(result[2].y===a.y)result[2].y=source.y;}
  if(c.x===d.x){c.x=target.x;if(result[result.length-3].x===d.x)result[result.length-3].x=target.x;}
  else {c.y=target.y;if(result[result.length-3].y===d.y)result[result.length-3].y=target.y;}
  result[0]=source;result[result.length-1]=target;
  return result;
}
function previewLabel(points:Point[]) {
  let a=points[0],b=points[1],best=-1;
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i],length=Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
    const score=length+(p.y===q.y?40:0);
    if(score>best){best=score;a=p;b=q;}
  }
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};
}
export function FlowEdge({id,sourceX,sourceY,targetX,targetY,sourcePosition,targetPosition,data,selected,markerEnd}:EdgeProps){
  const {screenToFlowPosition}=useReactFlow();
  const info=(data??{}) as RouteData;
  const [color,label,dash]=appearance[info.kind??'uses'];
  const drag=useRef<Drag|null>(null);
  const [preview,setPreview]=useState<Point[]|null>(null);
  const route=info.route;
  const source={x:sourceX,y:sourceY},target={x:targetX,y:targetY};
  const measured=route?align(route.points,source,target):null;
  const points=measured&&isSimpleOrthogonal(measured)?measured:route?
    routePoints(source,target,sourcePosition as AnchorSide,targetPosition as AnchorSide,info.obstacles??[],[],manualWaypoints(route.points)):null;
  const shown=preview??points;
  const [fallback,labelX,labelY]=getSmoothStepPath({sourceX,sourceY,targetX,targetY,sourcePosition,targetPosition,borderRadius:13,offset:24});
  const position=preview?previewLabel(preview):route?.label??{x:labelX,y:labelY};

  function start(e:PointerEvent<HTMLButtonElement>,index:number){
    if(e.button!==0||!points)return;
    e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={index,start:screenToFlowPosition({x:e.clientX,y:e.clientY},{snapToGrid:false}),original:points,preview:points,changed:false};
  }
  function move(e:PointerEvent<HTMLButtonElement>){
    const g=drag.current;if(!g)return;e.stopPropagation();
    const current=screenToFlowPosition({x:e.clientX,y:e.clientY},{snapToGrid:false}),a=g.original[g.index],b=g.original[g.index+1];
    const horizontal=Math.abs(a.y-b.y)<.01,delta=horizontal?current.y-g.start.y:current.x-g.start.x;
    if(Math.abs(delta)<3&&!g.changed)return;
    const coordinate=Math.round(((horizontal?a.y:a.x)+delta)/6)*6;
    const candidate=moveSegment(g.original,g.index,coordinate);
    // Refuse a crossing or an overlap while dragging, keeping the last legal path.
    // This also prevents a port from becoming a dangling stub.
    if(!canUseRoute(candidate,info.obstacles??[]))return;
    g.changed=true;g.preview=candidate;setPreview(candidate);
  }
  function finish(e:PointerEvent<HTMLButtonElement>,cancel=false){
    const g=drag.current;if(!g)return;e.stopPropagation();drag.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    if(!cancel&&g.changed&&canUseRoute(g.preview,info.obstacles??[]))info.onRoute?.(id,manualWaypoints(g.preview));
    setPreview(null);
  }
  return <>
    <BaseEdge id={id} path={shown?orthogonalPath(shown):fallback} markerEnd={markerEnd}
      style={{stroke:color,strokeWidth:selected?3.5:2.6,strokeDasharray:dash?'9 5':undefined}} />
    <EdgeLabelRenderer>
      <span className={'edge-label '+(selected?'edge-picked':'')} style={{transform:'translate(-50%, -50%) translate('+position.x+'px,'+position.y+'px)'}}>{label}</span>
      {selected&&info.editable&&points&&points.slice(1,-2).map((a,i)=>{
        const index=i+1,b=points[index+1],horizontal=Math.abs(a.y-b.y)<.01,length=Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
        if(length<24)return null;
        const active=drag.current?.index===index;
        // Preserve the grabbed DOM element and its index during pointer capture, but draw it
        // on the actual preview segment (moving the first segment inserts a lead point).
        if (preview && !active) return null;
        const movedIndex=index+(index===1?1:0);
        const displayA=active&&preview?preview[movedIndex]:a;
        const displayB=active&&preview?preview[movedIndex+1]:b;
        const x=displayA.x+(displayB.x-displayA.x)*.28,y=displayA.y+(displayB.y-displayA.y)*.28;
        return <button type="button" key={index} className={'route-segment-handle nodrag nopan '+(horizontal?'horizontal':'vertical')+(active?' dragging':'')}
          data-edge-id={id} data-segment={index} aria-label={'Mover trecho '+(horizontal?'horizontal':'vertical')+' da conexão'}
          title={horizontal?'Arraste para cima ou para baixo':'Arraste para a esquerda ou direita'}
          style={{transform:'translate(-50%, -50%) translate('+x+'px,'+y+'px)',color}}
          onPointerDown={e=>start(e,index)} onPointerMove={move} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)}
          onClick={e=>e.stopPropagation()} onKeyDown={e=>{
            const delta=horizontal?(e.key==='ArrowUp'?-12:e.key==='ArrowDown'?12:0):(e.key==='ArrowLeft'?-12:e.key==='ArrowRight'?12:0);
            if(!delta)return;e.preventDefault();e.stopPropagation();
            const adjusted=moveSegment(points,index,(horizontal?a.y:a.x)+delta);
            if(canUseRoute(adjusted,info.obstacles??[]))info.onRoute?.(id,manualWaypoints(adjusted));
          }} />;
      })}
    </EdgeLabelRenderer>
  </>;
}
