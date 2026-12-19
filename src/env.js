import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_PORT = 30005;
export const DEFAULT_WORLD = 'foundry-test';

export function foundryPort(env = process.env) {
  const raw = env.TEST_FOUNDRY_PORT;
  if (raw === undefined || raw === '') return DEFAULT_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`TEST_FOUNDRY_PORT must be a port number, got "${raw}"`);
  }
  return port;
}

export function testWorld(env = process.env) {
  return env.TEST_WORLD || DEFAULT_WORLD;
}

/** The system the world must run, or null for any system. */
export function testSystem(env = process.env) {
  return env.TEST_SYSTEM || null;
}

export function readManifest(root = process.cwd()) {
  const path = join(root, 'module.json');
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    throw new Error(`foundry-test reads the module id from ${path}, and could not read it: ${error.message}`);
  }
  const manifest = JSON.parse(text);
  if (typeof manifest.id !== 'string' || !manifest.id) {
    throw new Error(`${path} has no "id"`);
  }
  return manifest;
}

export function moduleId(root = process.cwd()) {
  return readManifest(root).id;
}
