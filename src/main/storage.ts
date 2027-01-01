import { DatabaseSync } from 'node:sqlite';
import { initial, recover } from '../core/workspace';
import type { Workspace, Provider } from '../shared/contracts';

// The single desktop process is the only writer. Conversations never enter logs.
export class Storage {
  private db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(
      'PRAGMA secure_delete = ON; CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT',
    );
  }
  read() {
    const row = this.db.prepare("SELECT value FROM kv WHERE key='workspace'").get();
    if (!row) return initial();
    const data = JSON.parse(String(row.value));
    if (data.version !== 1) throw new Error('该工作区需要其他版本的 Research OS。');
    return recover(data as Workspace);
  }
  save(data: Workspace) {
    this.db.prepare("INSERT OR REPLACE INTO kv VALUES ('workspace',?)").run(JSON.stringify(data));
  }
  launcher(provider: Provider) {
    return this.db.prepare('SELECT value FROM kv WHERE key=?').get('client.' + provider)?.value as
      string | undefined;
  }
  saveLauncher(provider: Provider, path: string) {
    this.db.prepare('INSERT OR REPLACE INTO kv VALUES (?,?)').run('client.' + provider, path);
  }
  close() {
    this.db.close();
  }
}
