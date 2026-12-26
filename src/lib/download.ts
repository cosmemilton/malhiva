import { desktopBridge } from './desktop';

export async function downloadBlob(name: string, blob: Blob) {
  const desktop = desktopBridge();
  if (desktop) return desktop.saveExport({ name, data: await blob.arrayBuffer() });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
