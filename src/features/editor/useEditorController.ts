import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useReactFlow, type Edge, type ReactFlowProps } from '@xyflow/react';
import {
  demo,
  initialLinkKind,
  presets,
  service,
  type Project,
  type Kind,
  type LinkKind,
  type Link,
  type Service,
} from '../../domain/model';
import { generate } from '../../domain/compose';
import { validate } from '../../domain/validation';
import { sideFromHandle, type Endpoint, type AnchorSide } from '../../domain/anchors';
import { planProjectRoutes, type Point } from '../../domain/edgeRouting';
import { composeSnippet } from '../../domain/composeSnippet';
import type { InspectorTab } from '../../components/inspector/ServiceInspector';
import type { EditorPanel } from '../../components/dialogs/EditorDialogs';
import { useProjectFiles, blankProject } from './useProjectFiles';
import { useProjectState } from './useProjectState';
import { useEditorShortcuts } from './useEditorShortcuts';
import { createDiagramGraph } from './diagramGraph';

export function useEditorController() {
  const { project, setProject, saved, commit, record, replace, undo, redo, canUndo, canRedo } =
    useProjectState();
  const [selected, select] = useState<string | null>('api');
  const [link, setLink] = useState<string | null>(null);
  const [panel, setPanel] = useState<EditorPanel>(null);
  const [file, setFile] = useState('compose.yaml');
  const [tab, setTab] = useState<InspectorTab>('Geral');
  const [layer, setLayer] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [hand, setHand] = useState(false);
  const [spacePan, setSpacePan] = useState(false);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [imageSearch, setImageSearch] = useState(false);
  const [reconnectNode, setReconnectNode] = useState<string | null>(null);
  const panning = hand || spacePan;
  const reconnecting = useRef<Link | null>(null),
    drag = useRef<Kind | null>(null);
  const nodeMove = useRef<Project | null>(null),
    frame = useRef<HTMLElement | null>(null);
  const { screenToFlowPosition, fitView, setViewport, zoomIn, zoomOut, setCenter } = useReactFlow();
  const issues = useMemo(() => validate(project), [project]);
  const files = useMemo(() => generate(project), [project]);
  const current = project.services.find((s) => s.id === selected),
    conn = project.links.find((e) => e.id === link);
  const from = project.services.find((s) => s.id === conn?.from),
    to = project.services.find((s) => s.id === conn?.to);
  function place() {
    const el = frame.current;
    if (!el) return;
    const z = Math.min(1, Math.max(0.42, Math.min(el.clientWidth / 1102, el.clientHeight / 790)));
    void setViewport({ x: Math.max(0, (el.clientWidth - 1102 * z) / 2), y: 0, zoom: z });
  }
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const o = new ResizeObserver(place);
    o.observe(el);
    place();
    return () => o.disconnect();
  }, []);

  function replaceProject(next: Project) {
    replace(next);
    nodeMove.current = null;
    drag.current = null;
    reconnecting.current = null;
    select(next.services[0]?.id ?? null);
    setLink(null);
    setTab('Geral');
    setLayer(0);
    setPanel(null);
    setMenu(false);
    setConnecting(false);
    setReconnectNode(null);
    setImageSearch(false);
    setHand(false);
    setSpacePan(false);
    place();
    if (next.services.length)
      requestAnimationFrame(() => void fitView({ padding: 0.2, maxZoom: 1 }));
  }
  const transfer = useProjectFiles(project, replaceProject);
  function dismiss() {
    setPanel(null);
    setConnecting(false);
    setMenu(false);
  }
  function selectTool(move: boolean) {
    setHand(move);
    setConnecting(false);
  }
  function nudge(id: string, dx: number, dy: number) {
    commit((p) => ({
      ...p,
      services: p.services.map((s) => (s.id === id ? { ...s, x: s.x + dx, y: s.y + dy } : s)),
    }));
  }
  useEditorShortcuts({
    dismiss,
    pendingSwitch: !!transfer.pendingProject,
    modalOpen: !!(panel || transfer.pendingProject),
    undo,
    redo,
    setSpacePan,
    selectTool,
    panning,
    hasService: (id) => project.services.some((s) => s.id === id),
    nudge,
  });
  function focusNode(id: string) {
    setImageSearch(false);
    select(id);
    setLink(null);
    setTab('Geral');
    setMenu(false);
  }
  function focusLink(id: string) {
    setImageSearch(false);
    setLink(id);
    select(null);
    setConnecting(false);
    setMenu(false);
  }
  function add(kind: Kind, pos?: { x: number; y: number }) {
    const base = kind === 'migrate' ? 'tarefa' : kind === 'scheduled' ? 'agenda' : kind;
    let id: string = base,
      n = 2;
    while (project.services.some((s) => s.id === id || s.name === id)) id = base + '-' + n++;
    const p = pos ?? {
      x: 24 + (project.services.length % 4) * 245,
      y: 160 + Math.floor(project.services.length / 4) * 124,
    };
    commit((old) => ({ ...old, services: [...old.services, service(kind, id, p.x, p.y)] }));
    focusNode(id);
  }
  function edit(data: Partial<Service>) {
    commit((p) => ({
      ...p,
      services: p.services.map((s) => (s.id === selected ? { ...s, ...data } : s)),
    }));
  }
  function connect(
    source: string | null,
    destination: string | null,
    sourceSide?: AnchorSide,
    targetSide?: AnchorSide,
  ) {
    const target = project.services.find((s) => s.id === destination);
    if (
      !source ||
      !target ||
      source === target.id ||
      project.links.some((e) => e.from === source && e.to === target.id)
    )
      return;
    const id = crypto.randomUUID();
    commit((p) => ({
      ...p,
      links: [
        ...p.links,
        {
          id,
          from: source,
          to: target.id,
          kind: initialLinkKind(target.kind),
          sourceSide,
          targetSide,
        },
      ],
    }));
    focusLink(id);
  }
  function configureProxyRoute(to: string) {
    if (!current || !['caddy', 'nginx'].includes(current.kind)) return;
    const from = current.id;
    commit((p) => {
      const existing = p.links.find((l) => l.from === from && l.to === to && l.kind === 'uses');
      const selectedRoute = p.links.find(
        (l) => l.from === from && l.to === to && l.kind === 'route',
      );
      const links = p.links.filter(
        (l) => l.from !== from || l.kind !== 'route' || l.id === selectedRoute?.id,
      );
      if (!to || selectedRoute) return { ...p, links };
      if (existing)
        return {
          ...p,
          links: links.map((l) => (l.id === existing.id ? { ...l, kind: 'route' } : l)),
        };
      return { ...p, links: [...links, { id: crypto.randomUUID(), from, to, kind: 'route' }] };
    });
  }
  function setAnchor(end: Endpoint, side: AnchorSide) {
    commit((p) => ({
      ...p,
      links: p.links.map((e) =>
        e.id === link ? { ...e, [end === 'source' ? 'sourceSide' : 'targetSide']: side, waypoints: undefined } : e,
      ),
    }));
  }
  function reconnect(
    e: Edge,
    next: {
      source: string;
      target: string;
      sourceHandle: string | null;
      targetHandle: string | null;
    },
  ) {
    const current = project.links.find((l) => l.id === e.id);
    if (!current || next.source !== current.from || next.target !== current.to) return;
    const a = sideFromHandle(next.sourceHandle),
      b = sideFromHandle(next.targetHandle);
    const patch = {
      ...(next.sourceHandle !== e.sourceHandle && a ? { sourceSide: a } : {}),
      ...(next.targetHandle !== e.targetHandle && b ? { targetSide: b } : {}),
    };
    if (Object.keys(patch).length)
      commit((p) => ({
        ...p,
        links: p.links.map((l) => (l.id === current.id ? { ...l, ...patch, waypoints: undefined } : l)),
      }));
    focusLink(current.id);
  }
  function setRoute(id:string,points?:Point[]) {
    commit(p=>({...p,links:p.links.map(l=>l.id===id?{...l,waypoints:points?.length?points:undefined}:l)}));
  }
  function changeKind(kind: LinkKind) {
    commit((p) => ({ ...p, links: p.links.map((e) => (e.id === link ? { ...e, kind } : e)) }));
  }
  function remove() {
    commit((p) => ({
      ...p,
      services: p.services.filter((s) => s.id !== selected),
      links: p.links.filter((e) => e.id !== link && e.from !== selected && e.to !== selected),
    }));
    select(null);
    setLink(null);
  }

  function openFile(name: string) {
    setFile(name);
    setPanel('files');
  }
  function snippet(name: string | undefined, dependenciesOnly = false) {
    return composeSnippet(files, name, dependenciesOnly);
  }
  function check() {
    setPanel('checks');
  }
  function closePanel() {
    setPanel(null);
  }
  function showService(id: string) {
    focusNode(id);
    setInspectorCollapsed(false);
    setPanel(null);
  }
  function openImage(id: string) {
    focusNode(id);
    setInspectorCollapsed(false);
    setImageSearch(true);
  }
  const layout = useMemo(() => planProjectRoutes(project), [project]);
  const { nodes, edges } = createDiagramGraph({
    project,
    selected,
    link,
    layer,
    reconnectNode,
    openImage,
    onRoute: setRoute,
    panning,
    layout,
  });
  const flow: ReactFlowProps = {
    nodes,
    edges,
    onMove: (_, viewport) => setZoom(viewport.zoom),

    onNodeClick: (e, n) => {
      if (panning) return;
      if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus({ preventScroll: true });
      if (connecting && selected && selected !== n.id) {
        connect(selected, n.id);
        setConnecting(false);
      } else focusNode(n.id);
    },
    onEdgeClick: (_, e) => {
      if (!panning) focusLink(e.id);
    },
    onPaneClick: () => {
      if (panning) return;
      select(null);
      setLink(null);
      setMenu(false);
    },
    onNodeDragStart: () => {
      nodeMove.current = project;
    },
    onNodeDragStop: () => {
      if (nodeMove.current) {
        record(nodeMove.current);
        nodeMove.current = null;
      }
    },
    onNodesChange: (cs) => {
      const moves = cs.filter((c) => c.type === 'position');
      if (moves.length)
        setProject((p) => ({
          ...p,
          services: p.services.map((s) => {
            const c = moves.find((x) => x.id === s.id);
            return c?.position ? { ...s, x: c.position.x, y: c.position.y } : s;
          }),
        }));
    },
    onConnect: ({ source, target: destination, sourceHandle, targetHandle }) =>
      connect(source, destination, sideFromHandle(sourceHandle), sideFromHandle(targetHandle)),
    onReconnect: reconnect,
    onReconnectStart: (_, edge, handle) => {
      reconnecting.current = project.links.find((l) => l.id === edge.id) ?? null;
      setReconnectNode(handle === 'source' ? edge.source : edge.target);
    },
    onReconnectEnd: () => {
      reconnecting.current = null;
      setReconnectNode(null);
    },
    isValidConnection: (candidate) =>
      reconnecting.current
        ? candidate.source === reconnecting.current.from && candidate.target === reconnecting.current.to
        : candidate.source !== candidate.target &&
          candidate.targetHandle !== 'target-left-low' &&
          !project.links.some((edge) => edge.from === candidate.source && edge.to === candidate.target),
  };
  function startDrag(event: DragEvent<HTMLButtonElement>, kind: Kind) {
    drag.current = kind;
    event.dataTransfer.setData('text/plain', kind);
    event.dataTransfer.effectAllowed = 'copy';
  }
  function dragOver(event: DragEvent<HTMLElement>) {
    if (drag.current) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  }
  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    const kind = event.dataTransfer.getData('text/plain') as Kind;
    if (drag.current && Object.hasOwn(presets, kind))
      add(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    drag.current = null;
  }
  function resetExample() {
    transfer.requestProject(demo());
  }
  return {
    shell: { catalogCollapsed: collapsed, inspectorCollapsed },
    header: {
      name: project.title,
      rename: (title: string) => commit((p) => ({ ...p, title })),
      check,
      exportFiles: () => openFile('compose.yaml'),
      saved: transfer.desktop ? transfer.fileSaved : saved,
      newProject: () => transfer.requestProject(blankProject),
      saveProject: () => void transfer.saveProject(),
      saveAs: transfer.desktop ? () => void transfer.saveProject(true) : undefined,
      activeFileName: transfer.activeFileName,
      openProject: () => void transfer.openProject(),
      dockerEditor: () => setPanel('docker'),
      resetExample,
    },
    transfer,
    catalog: {
      activeKind: current?.kind,
      query,
      change: setQuery,
      add,
      start: startDrag,
      end: () => {
        drag.current = null;
      },
      collapsed,
      toggle: () => setCollapsed((x) => !x),
    },
    canvas: {
      frame,
      project,
      layer,
      setLayer,
      projectError: transfer.pendingProject ? '' : transfer.projectError,
      clearError: transfer.clearError,
      flow,
      onDragOver: dragOver,
      onDrop: drop,
      center: (x: number, y: number) => void setCenter(x, y, { zoom }),
      controls: {
        zoom,
        panning,
        connecting,
        canUndo,
        canRedo,
        place,
        undo,
        redo,
        zoomIn: () => void zoomIn(),
        zoomOut: () => void zoomOut(),
        fit: () => void fitView({ padding: 0.15 }),
        selectCursor: () => selectTool(false),
        selectHand: () => selectTool(true),
        toggleConnecting: () => {
          setConnecting((x) => !x);
          setHand(false);
        },
      },
    },
    inspector: {
      inspectorCollapsed,
      toggle: () => {
        setInspectorCollapsed((x) => !x);
        setMenu(false);
      },
      service: current
        ? {
            current,
            project,
            tab,
            setTab,
            close: () => select(null),
            menu,
            setMenu,
            remove,
            imageSearch,
            setImageSearch,
            edit,
            configureProxyRoute,
            focusLink,
            connect,
            snippet,
            openFile,
          }
        : null,
      connection:
        conn && from && to
          ? { conn, from, to, close: () => setLink(null), remove, changeKind, setAnchor, snippet, resetRoute: () => setRoute(conn.id) }
          : null,
    },
    footer: { project, issues, openFile, check },
    dialogs: {
      panel,
      project,
      issues,
      files,
      file,
      setFile,
      showService,
      check,
      close: closePanel,
      changeDockerAssets: (dockerAssets: Project['dockerAssets']) =>
        commit((p) => ({ ...p, dockerAssets })),
    },
  };
}
