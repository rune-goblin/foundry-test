// A stand-in for Foundry's main.js, enough for create-world: setup and create actions, launch, /join, /game.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const data = join(arg('dataPath'), 'Data');
const port = Number(arg('port'));
let world = null;

const settingsFile = () => join(data, 'worlds', world, 'data', 'settings.json');
const readSettings = () => (existsSync(settingsFile()) ? JSON.parse(readFileSync(settingsFile(), 'utf8')) : {});
const usersFile = () => join(data, 'worlds', world, 'data', 'users.json');
const readUsers = () => (existsSync(usersFile()) ? JSON.parse(readFileSync(usersFile(), 'utf8')) : [{ id: 'gm1', name: 'Gamemaster', role: 4 }]);
const worldSystem = () => JSON.parse(readFileSync(join(data, 'worlds', world, 'world.json'), 'utf8')).system;
const installed = () => readdirSync(join(data, 'modules')).filter((id) => existsSync(join(data, 'modules', id, 'module.json')));

const page = (script) => `<!doctype html><html><body><script>${script}</script></body></html>`;
const joinPage = () => page(`
  window.game = { view: 'join', world: { id: ${JSON.stringify(world)} }, users: new Map(${JSON.stringify(readUsers().map((u) => [u.id, u]))}) };
  document.body.innerHTML = '<form id="join-game-form"><select name="userId">' + ${JSON.stringify(readUsers().map((u) => `<option value="${u.id}">${u.name}</option>`).join(''))} + '</select>' +
    '<input name="password" type="password"><button name="join" type="button">Join</button></form>';
  document.querySelector('button').onclick = () => { location.href = '/game'; };
`);
const gamePage = () => {
  const config = readSettings()['core.moduleConfiguration'] ?? {};
  const modules = installed().map((id) => [id, { active: config[id] === true }]);
  return page(`
    window.CONST = { USER_ROLES: { PLAYER: 1, ASSISTANT: 3, GAMEMASTER: 4 } };
    window.User = { create: (d) => fetch('/users', { method: 'POST', body: JSON.stringify(d) }) };
    window.game = {
      users: ${JSON.stringify(readUsers())},
      ready: true, view: 'game', release: { build: 371 }, system: { id: ${JSON.stringify(worldSystem())}, version: '1.0.0' },
      modules: new Map(${JSON.stringify(modules)}),
      settings: {
        get: () => (${JSON.stringify(config)}),
        set: (scope, key, value) => fetch('/settings', { method: 'POST', body: JSON.stringify({ [scope + '.' + key]: value }) }),
      },
    };
  `);
};

function actions(body) {
  switch (body.action) {
    case 'installPackage':
      setTimeout(() => {
        mkdirSync(join(data, 'systems', body.id), { recursive: true });
        writeFileSync(join(data, 'systems', body.id, 'system.json'), JSON.stringify({ id: body.id }));
      }, 300);
      return {};
    case 'createWorld':
      if (!existsSync(join(data, 'systems', body.system, 'system.json'))) return { error: `The requested system ${body.system} does not seem to exist!` };
      mkdirSync(join(data, 'worlds', body.id, 'data'), { recursive: true });
      writeFileSync(join(data, 'worlds', body.id, 'world.json'), JSON.stringify({ id: body.id, title: body.title, system: body.system }));
      return { id: body.id };
    case 'launchWorld':
      world = body.world;
      return {};
    default:
      return { error: `Unsupported action ${body.action}` };
  }
}

createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.method === 'POST' && url.pathname === '/users') {
      writeFileSync(usersFile(), JSON.stringify([...readUsers(), { id: `u${readUsers().length}`, ...JSON.parse(body) }]));
      return res.end('{}');
    }
    if (req.method === 'POST' && url.pathname === '/settings') {
      writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), ...JSON.parse(body) }));
      return res.end('{}');
    }
    if (req.method === 'POST') {
      res.setHeader('content-type', 'application/json');
      if (req.headers.origin !== `http://${req.headers.host}`) return res.end(JSON.stringify({ error: 'The request could not be processed.' }));
      return res.end(JSON.stringify(actions(JSON.parse(body))));
    }
    if (url.pathname === '/api/status') {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify(world ? { active: true, world, system: worldSystem() } : { active: false }));
    }
    res.setHeader('content-type', 'text/html');
    if (url.pathname === '/join' && world) return res.end(joinPage());
    if (url.pathname === '/game' && world) return res.end(gamePage());
    if (url.pathname === '/') return res.end('<!doctype html><title>Setup</title>');
    res.statusCode = 404;
    res.end();
  });
}).listen(port, '127.0.0.1');

process.on('SIGINT', () => process.exit(0));
