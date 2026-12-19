const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const test = require('node:test');

execFileSync(process.execPath, [require.resolve('typescript/bin/tsc')]);

const { StreamRenderer } = require('../dist/chat/stream-renderer');
const { INDENT, renderAssistantHeader } = require('../dist/chat/ui/theme');

function answer(...lines) {
  return [renderAssistantHeader(), ...lines.map((line) => INDENT + line), ''].join('\n');
}

function capture(t, tokens, isTTY) {
  const original = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY');
  Object.defineProperty(process.stdout, 'isTTY', { value: isTTY, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(process.stdout, 'isTTY', original);
    else delete process.stdout.isTTY;
  });

  let output = '';
  t.mock.method(process.stdout, 'write', (chunk) => {
    output += chunk;
    return true;
  });
  const renderer = new StreamRenderer();
  for (const token of tokens) renderer.push(token);
  assert.equal(renderer.finish(), tokens.join(''));
  return output;
}

test('redirected output contains each line once, including the final partial line', (t) => {
  const output = capture(t, ['第一', '行\n第', '二行'], false);
  assert.equal(output, answer('第一行', '第二行'));
});

test('a terminal skips previews that finish before the scheduled write', (t) => {
  const output = capture(t, ['one\n', 'two', '\n', 'three'], true);
  assert.equal(output, answer('one', 'two', 'three'));
});

test('a terminal replaces a visible preview when the final line has no newline', (t) => {
  const text = 'x'.repeat(64);
  const output = capture(t, [text, 'y'], true);
  assert.equal(output, answer(text + '\r\x1B[K' + INDENT + text + 'y'));
});

test('a terminal clears only the line that showed a preview', (t) => {
  const text = 'a'.repeat(64);
  const output = capture(t, [text, '\nnext\n'], true);
  assert.equal(output, answer(text + '\r\x1B[K' + INDENT + text, 'next'));
});
