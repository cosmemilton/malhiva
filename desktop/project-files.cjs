const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

async function replaceFile(file, data) {
  const old = await fs.lstat(file).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (old && !old.isFile()) throw new Error('Selecione um arquivo comum para salvar.');
  const temp = path.join(path.dirname(file), '.malhiva-' + randomUUID() + '.tmp');
  try {
    await fs.writeFile(temp, data, { flag: 'wx', mode: old ? old.mode & 0o777 : 0o600 });
    await fs.rename(temp, file);
  } finally {
    await fs.unlink(temp).catch(() => {});
  }
}

module.exports = { replaceFile };
