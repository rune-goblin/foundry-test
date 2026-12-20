import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { findAssistant } from '../src/foundry.js';
import { freePort, portInUse } from '../src/ports.js';

const servers = [];
const listen = (port) => new Promise((resolve, reject) => {
  const server = createServer();
  servers.push(server);
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => resolve(server.address().port));
});

afterEach(() => { for (const server of servers.splice(0)) server.close(); });

describe('ports', () => {
  it('skips a port that is taken', async () => {
    const taken = await listen(0);
    expect(await portInUse(taken)).toBe(true);
    expect(await freePort(taken)).toBeGreaterThan(taken);
  });

  it('says so when every port it tried is taken', async () => {
    const taken = await listen(0);
    await expect(freePort(taken, 1)).rejects.toThrow(/No free port/);
  });
});

describe('the Assistant GM', () => {
  it('is the user with the Assistant role, never the Gamemaster or a Player', () => {
    const users = [{ id: 'a', name: 'Gamemaster', role: 4 }, { id: 'b', name: 'Player', role: 1 }, { id: 'c', name: 'Assistant', role: 3 }];
    expect(findAssistant(users)).toEqual(users[2]);
    expect(findAssistant(users.slice(0, 2))).toBeNull();
  });
});
