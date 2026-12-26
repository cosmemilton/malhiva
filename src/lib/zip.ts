export type ZipEntry = { path: string; text?: string; directory?: boolean };

export const isSafeZipPath = (path: string) => path.length > 0 && path.length <= 1024 &&
  path.split('/').every((part) => part.length > 0 && part !== '.' && part !== '..' &&
    !/[\\\\\x00-\x1f:*?"<>|]/u.test(part) && !/[. ]$/.test(part) &&
    !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part));


// Stored ZIP entries preserve relative paths and extensionless names across browsers.
export function zipArchive(files: ZipEntry[]): Blob {
  const text = new TextEncoder(),
    buffers: ArrayBuffer[] = [],
    central: ArrayBuffer[] = [];
  const names = new Set<string>();
  let offset = 0,
    centralSize = 0;
  const checksum = (data: Uint8Array) => {
    let crc = 0xffffffff;
    for (const b of data) {
      crc ^= b;
      for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  function header(size: number) {
    const b = new ArrayBuffer(size);
    return { b, view: new DataView(b), bytes: new Uint8Array(b) };
  }
  for (const file of files) {
    const path = file.directory ? file.path.replace(/\/$/, '') : file.path;
    if (!isSafeZipPath(path)) throw Error('Caminho inválido para o ZIP: ' + file.path);
    const key = path.toLowerCase();
    const data = text.encode(file.directory ? '' : (file.text ?? '')),
      name = text.encode(path + (file.directory ? '/' : '')),
      folded = key;
    if (names.has(folded)) throw Error('Dois arquivos têm o mesmo caminho: ' + file.path);
    names.add(folded);
    const crc = checksum(data),
      local = header(30 + name.length),
      meta = header(46 + name.length);
    const l = local.view,
      m = meta.view;
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x800, true);
    l.setUint16(12, 33, true);
    l.setUint32(14, crc, true);
    l.setUint32(18, data.length, true);
    l.setUint32(22, data.length, true);
    l.setUint16(26, name.length, true);
    local.bytes.set(name, 30);
    m.setUint32(0, 0x02014b50, true);
    m.setUint16(4, 20, true);
    m.setUint16(6, 20, true);
    m.setUint16(8, 0x800, true);
    m.setUint16(14, 33, true);
    m.setUint32(16, crc, true);
    m.setUint32(20, data.length, true);
    m.setUint32(24, data.length, true);
    m.setUint16(28, name.length, true);
    m.setUint32(38, file.directory ? 0x10 : 0, true);
    m.setUint32(42, offset, true);
    meta.bytes.set(name, 46);
    buffers.push(local.b, data.buffer);
    central.push(meta.b);
    offset += local.b.byteLength + data.length;
    centralSize += meta.b.byteLength;
  }
  const end = header(22).view;
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...buffers, ...central, end.buffer as ArrayBuffer], { type: 'application/zip' });
}
