/**
 * Data store.
 *
 * All reads are served from memory; every write goes to memory first and is then
 * saved by an adapter. There are two adapters:
 *   - FileAdapter  -> server/data/db.json (default, nothing to install)
 *   - MongoAdapter -> MongoDB, used when MONGODB_URI is set
 *
 * This keeps the route code identical for both. It assumes ONE server process;
 * to run several, replace the in-memory reads with direct MongoDB queries.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, DATA_DIR } from './config.js';

export const COLLECTIONS = [
  'users', 'history', 'reports', 'medicines', 'doseLogs', 'emergencies', 'certificates',
  'appointments', 'notifications', 'audit', 'chats', 'contactMessages', 'accessGrants', 'resets',
];

class FileAdapter {
  name = 'file';
  file = path.join(DATA_DIR, 'db.json');
  timer = null;
  async load() {
    if (!fs.existsSync(this.file)) return null;
    return JSON.parse(fs.readFileSync(this.file, 'utf8'));
  }
  save(_coll, _op, _doc, all) {
    this.all = all;
    if (!this.timer) this.timer = setTimeout(() => this.flush(), 150);
  }
  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.all) return;
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.all(), null, 1));
    fs.renameSync(tmp, this.file); // atomic: a crash never leaves half a file
  }
}

class MongoAdapter {
  name = 'mongodb';
  queue = Promise.resolve();
  async load() {
    const { MongoClient } = await import('mongodb');
    this.client = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
    await this.client.connect();
    this.db = this.client.db(config.mongoDb);
    const out = {};
    for (const c of COLLECTIONS) {
      const docs = await this.db.collection(c).find().toArray();
      out[c] = docs.map(({ _id, ...doc }) => doc);
    }
    return out.users.length ? out : null;
  }
  save(coll, op, doc) {
    const snapshot = doc && structuredClone(doc);
    this.queue = this.queue
      .then(() => {
        const c = this.db.collection(coll);
        if (op === 'clear') return c.deleteMany({});
        if (op === 'remove') return c.deleteOne({ _id: snapshot.id });
        return c.replaceOne({ _id: snapshot.id }, snapshot, { upsert: true });
      })
      .catch((e) => console.error(`[db] MongoDB write failed (${coll}):`, e.message));
  }
  flush() { return this.queue; }
}

class Store {
  data = new Map(COLLECTIONS.map((c) => [c, new Map()]));

  /** Connects and loads. Returns true when existing data was found. */
  async open() {
    this.adapter = config.mongoUri ? new MongoAdapter() : new FileAdapter();
    const saved = await this.adapter.load();
    if (!saved) return false;
    for (const c of COLLECTIONS) for (const d of saved[c] || []) this.data.get(c).set(d.id, d);
    return true;
  }
  #dump = () => Object.fromEntries([...this.data].map(([c, m]) => [c, [...m.values()]]));
  #save(coll, op, doc) { this.adapter?.save(coll, op, doc, this.#dump); }

  all(coll) { return [...this.data.get(coll).values()]; }
  get(coll, id) { return this.data.get(coll).get(id) || null; }
  find(coll, pred) { return this.all(coll).filter(pred); }
  findOne(coll, pred) { return this.all(coll).find(pred) || null; }
  insert(coll, doc) {
    this.data.get(coll).set(doc.id, doc);
    this.#save(coll, 'put', doc);
    return doc;
  }
  update(coll, id, patch) {
    const doc = this.get(coll, id);
    if (!doc) return null;
    Object.assign(doc, patch);
    this.#save(coll, 'put', doc);
    return doc;
  }
  remove(coll, id) {
    const doc = this.get(coll, id);
    if (!doc) return false;
    this.data.get(coll).delete(id);
    this.#save(coll, 'remove', doc);
    return true;
  }
  clear() {
    for (const c of COLLECTIONS) {
      this.data.get(c).clear();
      this.#save(c, 'clear');
    }
  }
  /** Next readable ID, e.g. nextId('users', 'PT', 1001) -> "PT-1009" */
  nextId(coll, prefix, start = 1001) {
    const max = this.all(coll).reduce((m, d) => {
      const [p, n] = String(d.id).split('-');
      return p === prefix ? Math.max(m, Number(n) || 0) : m;
    }, start - 1);
    return `${prefix}-${max + 1}`;
  }
  flush() { return this.adapter?.flush(); }
}

export const db = new Store();
