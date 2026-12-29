import { DurableObject } from "cloudflare:workers";

const KEEP = 100;
const PHONES = 5;

/** Holds the messages for one sticker. They arrive encrypted and are never readable here. */
export class Mailbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, box TEXT UNIQUE NOT NULL, at INTEGER NOT NULL)");
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS phones (endpoint TEXT PRIMARY KEY, at INTEGER NOT NULL)");
  }

  add(box) {
    const { sql } = this.ctx.storage;
    sql.exec("INSERT OR IGNORE INTO messages (box, at) VALUES (?, ?)", box, Date.now());
    sql.exec("DELETE FROM messages WHERE id <= (SELECT MAX(id) FROM messages) - ?", KEEP);
  }

  /** Remembers a phone to ring. The first ones stay, so a stranger cannot push the owner out. */
  listen(endpoint) {
    const { sql } = this.ctx.storage;
    const known = sql.exec("SELECT endpoint FROM phones").toArray();
    if (known.some((phone) => phone.endpoint === endpoint)) return true;
    if (known.length >= PHONES) return false;
    sql.exec("INSERT INTO phones (endpoint, at) VALUES (?, ?)", endpoint, Date.now());
    return true;
  }

  /** Rings every phone, and forgets the ones that no longer want it. A busy push service is asked three times. */
  async ring(contact) {
    const { sql } = this.ctx.storage;
    const sponsor = this.env.SPONSOR.getByName("sponsor");
    await Promise.all(sql.exec("SELECT endpoint FROM phones").toArray().map(async ({ endpoint }) => {
      for (const wait of [0, 500, 2000]) {
        await new Promise((done) => setTimeout(done, wait));
        try {
          const authorization = await sponsor.pushPass(new URL(endpoint).origin, contact);
          const { status } = await fetch(endpoint, { method: "POST", body: new Uint8Array(0), headers: { authorization, ttl: "86400", urgency: "high" } });
          if (status === 404 || status === 410) sql.exec("DELETE FROM phones WHERE endpoint = ?", endpoint);
          if (status < 500 && status !== 429) return;
          console.warn("A phone could not be rung", status);
        } catch (error) { console.warn(error); }
      }
    }));
  }

  list() {
    return this.ctx.storage.sql.exec("SELECT id, box, at FROM messages ORDER BY id").toArray();
  }
}
