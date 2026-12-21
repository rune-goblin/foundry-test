import { createHash } from 'node:crypto';

/** A guided test's folder and scenes as source data, each document with the `_key` foundryvtt-cli files it under. */
export const readTestScenes = (page, { test, scenes }) => page.evaluate(([name, ids]) => {
  const { game, CONFIG } = window;
  const addKeys = (doc, documentClass, path, chain) => {
    doc._key = `!${path}!${chain}`;
    for (const [type, field] of Object.entries(documentClass.metadata.embedded)) {
      for (const child of [doc[field] ?? []].flat()) addKeys(child, CONFIG[type].documentClass, `${path}.${field}`, `${chain}.${child._id}`);
    }
    return doc;
  };
  const source = (doc, collection) => addKeys(doc.toObject(), doc.constructor, collection, doc.id);
  const docs = ids.map((id) => game.scenes.get(id));
  return {
    test: name,
    folder: source(docs[0].folder, 'folders'),
    scenes: docs.map((doc) => ({ key: doc.flags['guided-test'].checks.key, doc: source(doc, 'scenes') })),
  };
}, [test, scenes]);

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const stableId = (seed) => [...createHash('sha256').update(seed).digest().subarray(0, 16)].map((b) => ALPHABET[b % ALPHABET.length]).join('');

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Every document inside `doc`, itself first, found by its `_key`. */
function documentsIn(value) {
  if (value === null || typeof value !== 'object') return [];
  return [...(value._key ? [value] : []), ...Object.values(value).flatMap(documentsIn)];
}

// Foundry names a scene's first level this in every scene.
const FIXED_ID = 'defaultLevel0000';

/** Drop what belongs to the world the scene was built in: its users, its thumbnail file, its dates. */
function clean(doc) {
  for (const inner of documentsIn(doc)) {
    if (inner._stats) inner._stats = { coreVersion: inner._stats.coreVersion };
    delete inner.author;
    if ('ownership' in inner) inner.ownership = { default: 0 };
  }
  if ('active' in doc) Object.assign(doc, { active: false, thumb: null });
  return doc;
}

// Foundry lists a scene's documents by their random ids.
function sortByContent(doc) {
  const own = new Set(documentsIn(doc).map(({ _id }) => _id));
  const content = (inner) => JSON.stringify(inner).replace(/[A-Za-z0-9]{16}/g, (id) => (own.has(id) ? '' : id));
  for (const inner of documentsIn(doc)) {
    for (const list of Object.values(inner)) {
      if (Array.isArray(list) && list[0]?._key) list.sort((a, b) => (content(a) < content(b) ? -1 : 1));
    }
  }
  return doc;
}

/** Give every document an id made from `seed` and its place, in every reference to it too. */
function withStableIds(doc, seed, ids) {
  documentsIn(doc).forEach(({ _id, _key }, i) => {
    if (_id !== FIXED_ID) ids.set(_id, stableId(`${seed}/${_key.split('!')[1]}/${i}`));
  });
  return JSON.parse(JSON.stringify(doc).replace(/[A-Za-z0-9]{16}/g, (id) => ids.get(id) ?? id));
}

export function sourceFiles({ test, folder, scenes }) {
  const ids = new Map();
  const file = (name, seed, doc) => ({ name: `${slug(name)}.json`, doc: withStableIds(sortByContent(clean(doc)), seed, ids) });
  return [file(test, test, folder), ...scenes.map(({ key, doc }) => file(`${test}-${key}`, `${test}/${key}`, doc))];
}
