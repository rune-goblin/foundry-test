import { connect } from 'node:net';

export function portInUse(port) {
  return new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

/** The first free port from `from` upward. Other repos' test Foundries often hold the default. */
export async function freePort(from, tries = 20) {
  for (let port = from; port < from + tries; port += 1) {
    if (!(await portInUse(port))) return port;
  }
  throw new Error(`No free port from ${from} to ${from + tries - 1}. Stop a test Foundry, or set TEST_FOUNDRY_PORT.`);
}
