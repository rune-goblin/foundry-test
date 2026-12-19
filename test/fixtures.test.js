import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { watchErrors } from '../src/fixtures.js';

const consoleMessage = (type, text, url = '') => ({ type: () => type, text: () => text, location: () => ({ url }) });

describe('watchErrors', () => {
  const setup = () => {
    const page = new EventEmitter();
    const sink = [];
    watchErrors(page, { id: 'my-module', title: 'My Module' }, sink, 'gm');
    return { page, sink };
  };

  it('records any uncaught page error', () => {
    const { page, sink } = setup();
    page.emit('pageerror', new Error('boom'));
    expect(sink).toHaveLength(1);
    expect(sink[0]).toMatch(/^\[gm\] uncaught: Error: boom/);
  });

  it('records console errors from the module or naming it', () => {
    const { page, sink } = setup();
    page.emit('console', consoleMessage('error', 'x', 'http://127.0.0.1:30005/modules/my-module/scripts/a.js'));
    page.emit('console', consoleMessage('error', 'my-module | failed'));
    page.emit('console', consoleMessage('error', 'My Module could not read the scene'));
    expect(sink).toHaveLength(3);
  });

  it('ignores other modules, warnings and logs', () => {
    const { page, sink } = setup();
    page.emit('console', consoleMessage('error', 'x', 'http://127.0.0.1:30005/modules/other/a.js'));
    page.emit('console', consoleMessage('warning', 'my-module is slow'));
    page.emit('console', consoleMessage('log', 'my-module ready'));
    expect(sink).toHaveLength(0);
  });
});
