// A stand-in for Foundry's /join and /game pages, enough to drive the harness's login, checks and error guard.
import { createServer } from 'node:http';

const port = Number(process.env.TEST_FOUNDRY_PORT);
const users = [
  { id: 'gm0001', name: 'Gamemaster', role: 4 },
  { id: 'pl0001', name: 'Player 1', role: 1 },
  { id: 'pl0002', name: 'Player 2', role: 1 },
];
const active = { 'demo-module': false, 'guided-test': false };

const page = (script) => `<!doctype html><html><body><script>${script}</script></body></html>`;
const world = `{ id: 'foundry-test' }`;

const join = page(`
  window.game = { view: 'join', world: ${world} };
  // Foundry fills in the users after the page has gone quiet.
  setTimeout(() => { window.game.users = new Map(${JSON.stringify(users.map((u) => [u.id, u]))}); }, 900);
  document.body.innerHTML = '<form id="join-game-form"><select name="userId">' + ${JSON.stringify(users.map((u) => `<option value="${u.id}">${u.name}</option>`).join(''))} +
    '</select><input name="password" type="password"><button name="join" type="button">Join</button></form>';
  document.querySelector('button').onclick = () => {
    location.href = '/game?user=' + document.querySelector('select').value;
  };
`);

const game = () => page(`
  const user = new URLSearchParams(location.search).get('user');
  window.game = {
    ready: true, view: 'game', world: ${world}, system: { id: 'worldbuilding' }, release: { build: 371 }, userId: user,
    modules: new Map([['demo-module', { active: ${active['demo-module']}, version: '1.2.3' }], ['guided-test', { active: ${active['guided-test']}, version: '0.5.0' }]]),
    settings: {
      get: () => ({}),
      set: async (scope, key, value) => { await fetch('/enable', { method: 'POST', body: JSON.stringify(value) }); },
    },
  };
  document.body.innerHTML = '<div id="notifications"></div><div id="demo-panel" hidden>Demo</div>';
  window.openPanel = () => { document.getElementById('demo-panel').hidden = false; };
  window.moduleError = () => import('/modules/demo-module/fail.js');
  window.otherError = () => import('/modules/other-module/fail.js');
`);

createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/enable') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const enabled = JSON.parse(body);
      for (const id of Object.keys(active)) active[id] = enabled[id] === true;
      res.end('ok');
    });
    return;
  }
  if (url.pathname.endsWith('/fail.js')) {
    res.setHeader('content-type', 'text/javascript');
    res.end(`console.error('something failed');`);
    return;
  }
  if (url.pathname === '/api/status') {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ active: true, version: '14.371', world: 'foundry-test', system: 'worldbuilding' }));
    return;
  }
  res.setHeader('content-type', 'text/html');
  if (url.pathname === '/' || url.pathname === '/join') res.end(join);
  else if (url.pathname === '/game') res.end(game());
  else {
    res.statusCode = 404;
    res.end();
  }
}).listen(port, '127.0.0.1');
