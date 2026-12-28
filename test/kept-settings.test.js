import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hasSettings, keptSettings, needsReload, perform, putSettingsBack } from '../module/scripts/actions.js';

const KEPT = 'guided-test.w.kept';
let values;

beforeEach(() => {
  const store = new Map();
  values = new Map([['on.light', 'test value']]);
  vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  vi.stubGlobal('game', {
    world: { id: 'w' },
    settings: {
      settings: values,
      get: (module, key) => {
        if (!values.has(`${module}.${key}`)) throw new Error(`"${module}.${key}" is not a registered game setting`);
        return values.get(`${module}.${key}`);
      },
      set: async (module, key, value) => { values.set(`${module}.${key}`, value); },
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

const keep = (settings) => localStorage.setItem(KEPT, JSON.stringify({ test: 'Old', settings }));

it('puts settings back and forgets them', async () => {
  keep({ 'on.light': 'own value' });
  expect(await putSettingsBack()).toBe(true);
  expect(values.get('on.light')).toBe('own value');
  expect(keptSettings()).toBeNull();
});

it('keeps the settings of a module that is off until it is on again', async () => {
  keep({ 'on.light': 'own value', 'off.door': 'slow' });
  expect(await putSettingsBack()).toBe(true);
  expect(keptSettings().settings).toEqual({ 'off.door': 'slow' });
  expect(await putSettingsBack()).toBe(false);
  values.set('off.door', 'fast');
  expect(await putSettingsBack()).toBe(true);
  expect(values.get('off.door')).toBe('slow');
  expect(keptSettings()).toBeNull();
});

it('files a new change under the test that made it, beside values that wait', async () => {
  keep({ 'off.door': 'slow' });
  const scene = { flags: { 'guided-test': { checks: { test: 'New' } } } };
  await perform(scene, [{ do: 'setting', key: 'on.light', value: 'changed' }]);
  expect(keptSettings()).toEqual({ test: 'New', settings: { 'off.door': 'slow', 'on.light': 'test value' } });
});

it('a check whose module is off has no settings to change, and says which module to turn on', () => {
  const sceneOf = (key) => ({ flags: { 'guided-test': { checks: { test: 'T', baseline: [{ do: 'setting', key, value: 'x', reload: true }], steps: [{ setup: [] }] } } } });
  expect(hasSettings(sceneOf('on.light'), 0)).toBe(true);
  expect(needsReload(sceneOf('on.light'), 0)).toBe(true);
  expect(hasSettings(sceneOf('off.door'), 0)).toBe(false);
  expect(() => needsReload(sceneOf('off.door'), 0)).toThrow('Turn on the module "off"');
});
