import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

test('páginas compõem componentes nomeados, nunca elementos JSX nativos', () => {
  const folder = new URL('../src/pages/', import.meta.url);
  const pages = readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.tsx'));
  assert.ok(pages.length, 'A estrutura de páginas existe.');
  for (const name of pages) {
    const source = ts.createSourceFile(
      name,
      readFileSync(new URL(name.replaceAll('\\', '/'), folder), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const tags = [];
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(source);
        if (!/^[A-Z]/.test(tag)) tags.push(tag);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.deepEqual(tags, [], name + ': mova o JSX nativo para src/components.');
  }
});
