import { useEffect, useRef, useState } from 'react';
import { demo, presets, type Project, type Service } from '../../domain/model';

const storageKey = 'infracanvas-v1';
const old: Record<string, [number, number]> = {
  caddy: [20, 360],
  api: [290, 360],
  migracao: [290, 160],
  postgres: [560, 160],
  worker: [560, 360],
};
function readDraft(): Project {
  try {
    const p = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (
      p &&
      Array.isArray(p.services) &&
      Array.isArray(p.links) &&
      p.services.every((s: Service) => Object.hasOwn(presets, s.kind))
    ) {
      if (
        p.services.length === 5 &&
        p.services.every((s: Service) => old[s.id]?.[0] === s.x && old[s.id]?.[1] === s.y)
      ) {
        const layout = new Map(demo().services.map((s) => [s.id, s]));
        p.services = p.services.map((s: Service) => ({
          ...s,
          x: layout.get(s.id)!.x,
          y: layout.get(s.id)!.y,
        }));
      }
      return p;
    }
  } catch {
    /* first visit */
  }
  return demo();
}

export function useProjectState() {
  const [project, setProject] = useState(readDraft);
  const [saved, setSaved] = useState(true);
  const past = useRef<Project[]>([]),
    future = useRef<Project[]>([]);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(project));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [project]);
  function record(previous: Project = project) {
    past.current = [...past.current.slice(-49), previous];
    future.current = [];
  }
  function commit(update: (current: Project) => Project) {
    record();
    setProject(update);
  }
  function undo() {
    const prior = past.current.pop();
    if (prior) {
      future.current.push(project);
      setProject(prior);
    }
  }
  function redo() {
    const next = future.current.pop();
    if (next) {
      past.current.push(project);
      setProject(next);
    }
  }
  function replace(next: Project) {
    past.current = [];
    future.current = [];
    setProject(next);
  }
  return {
    project,
    setProject,
    saved,
    commit,
    record,
    undo,
    redo,
    replace,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
