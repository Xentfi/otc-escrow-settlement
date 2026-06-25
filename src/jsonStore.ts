/**
 * Minimal file-backed JSON store.
 * Used to persist local application state (e.g. checkout sessions, rule
 * registries) that XentFi itself does not store on the caller's behalf.
 * Not a replacement for a production database — for production deployments
 * swap this out for Postgres/Redis while keeping the same interface.
 */
import fs from "fs";
import path from "path";

export class JsonStore<T extends object> {
  private filePath: string;
  private cache: Record<string, T> = {};

  constructor(fileName: string) {
    const dir = path.join(__dirname, "..", "data");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    this.filePath = path.join(dir, fileName);
    this.load();
  }

  private load() {
    if (fs.existsSync(this.filePath)) {
      try {
        this.cache = JSON.parse(fs.readFileSync(this.filePath, "utf-8"));
      } catch {
        this.cache = {};
      }
    }
  }

  private persist() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.cache, null, 2));
  }

  get(id: string): T | undefined {
    return this.cache[id];
  }

  all(): Record<string, T> {
    return this.cache;
  }

  set(id: string, value: T): T {
    this.cache[id] = value;
    this.persist();
    return value;
  }

  update(id: string, patch: Partial<T>): T | undefined {
    const existing = this.cache[id];
    if (!existing) return undefined;
    this.cache[id] = { ...existing, ...patch };
    this.persist();
    return this.cache[id];
  }

  delete(id: string): boolean {
    if (!(id in this.cache)) return false;
    delete this.cache[id];
    this.persist();
    return true;
  }

  find(predicate: (item: T) => boolean): T[] {
    return Object.values(this.cache).filter(predicate);
  }
}
