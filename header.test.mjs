// Static contract checks only: these do not render React or verify real UI behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const source = readFileSync(new URL('./client.js', import.meta.url), 'utf8');
const start = source.indexOf('function HeaderView(');
const end = source.indexOf('function Header(props)', start);
assert.ok(start >= 0 && end > start, 'built client must contain HeaderView');
const header = source.slice(start, end);
const bodyStart = source.indexOf('function Body(', end);
assert.ok(bodyStart > end, 'built client must contain the header wrapper');
const wrapper = source.slice(end, bodyStart);
const has = (text, pattern, message) => assert.ok(pattern.test(text), message);

test('empty session and observation failure hide the header before HeaderView renders', () => {
  has(wrapper, /const\s+state\s*=\s*useCards\(props\.sessionId\)/, 'wrapper obtains current state');
  has(wrapper, /if\s*\(!props\.sessionId\s*\|\|\s*state\.failed\s*\|\|\s*!state\.cards\.length\)\s*return\s+null\s*;\s*return\s+h\(HeaderView/, 'empty, failed and missing session all return before rendering HeaderView');
});

test('available jobs retain preview, panel navigation and close hooks', () => {
  has(wrapper, /return\s+h\(HeaderView[^\n]*cards:\s*state\.cards[^\n]*watchFailed:\s*state\.failed/, 'wrapper passes the current state to HeaderView');
  has(header, /['"]data-agy-header['"]\s*:/, 'header entry is rendered');
  has(header, /const hasPreview\s*=\s*cards\.length\s*>\s*0\s*&&\s*!watchFailed/, 'healthy nonempty state enables preview');
  has(header, /hasPreview\s*\?\s*h\(['"]div['"],\s*\{[^\n]*['"]data-agy-popover['"]/, 'preview container remains conditional');
  has(header, /openPanel:\s*\(\)\s*=>\s*\{\s*close\(\);\s*ctx\.sidebarRight\.openTab\(['"]agy-monitor['"]\)/, 'preview offers panel navigation');
  has(source, /['"]data-agy-open-panel['"]\s*:[^\n]*onClick:\s*openPanel/, 'group renders the panel navigation button');
  has(header, /onPointerEnter:[^\n]*hasPreview/, 'hover preview remains conditional');
  has(header, /else if\s*\(pinned\)\s*close\(\)/, 'pinned preview toggles closed');
  has(header, /event\.key\s*===\s*['"]Escape['"][^\n]*anchor\.focus\(\)/, 'Escape closes and restores focus');
  has(header, /cards\.filter\(card\s*=>\s*card\.status\s*===\s*['"]running['"]/, 'running jobs passed to preview');
});

test('compact header styling retains its 460px container breakpoint', () => {
  has(header, /@container\s*\(max-width:\s*460px\)/, 'container breakpoint');
  has(header, /\.agyh-button\s+\.agyh-label\s*\{\s*display:\s*none/, 'compact mode hides label');
  has(header, /['"]aria-label['"]\s*:/, 'icon entry retains accessible label');
});

test('reports the exact build inspected', () => {
  console.log('client.js sha256=' + createHash('sha256').update(source).digest('hex'));
});
