export type DesktopProject = { id: string; name: string };
type DesktopBridge = {
  openProject: () => Promise<(DesktopProject & { content: string }) | null>;
  saveProject: (data: { id: string | null; name: string; content: string }) => Promise<DesktopProject | null>;
  saveExport: (data: { name: string; data: ArrayBuffer }) => Promise<boolean>;
};

declare global {
  interface Window { malhivaDesktop?: DesktopBridge }
}

export function desktopBridge() {
  return window.malhivaDesktop;
}

export function fileError(error: unknown, fallback: string) {
  if (!(error instanceof Error)) return fallback;
  return error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}
