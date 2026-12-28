import { DurableObject } from "cloudflare:workers";

const KEEP = 100;

/** Holds the messages for one sticker. They arrive encrypted and are never readable here. */
export class Mailbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, box TEXT UNIQUE NOT NULL, at INTEGER NOT NULL)");
  }

  add(box) {
    const { sql } = this.ctx.storage;
    sql.exec("INSERT OR IGNORE INTO messages (box, at) VALUES (?, ?)", box, Date.now());
    sql.exec("DELETE FROM messages WHERE id <= (SELECT MAX(id) FROM messages) - ?", KEEP);
  }

  list() {
    return this.ctx.storage.sql.exec("SELECT id, box, at FROM messages ORDER BY id").toArray();
  }
}
