import { DatabaseSync } from "node:sqlite"
import { readFileSync } from "node:fs"
import { stripTypeScriptTypes } from "node:module"
import assert from "node:assert/strict"
const db = new DatabaseSync(":memory:")
db.exec(readFileSync("drizzle/0000_sessions.sql", "utf8"))
db.exec(readFileSync("drizzle/0002_teaching.sql", "utf8"))
globalThis.env = {
  PRESENTER_EMAIL: "host@test.invalid",
  DB: {
    async batch(items) {
      db.exec("BEGIN")
      try {
        const rows = items.map((item) => item.run())
        db.exec("COMMIT")
        return rows
      } catch (err) {
        db.exec("ROLLBACK")
        throw err
      }
    },
    prepare(q) {
      let s = db.prepare(q)
      return {
        bind(...p) {
          this.p = p
          return this
        },
        first(k) {
          let r = s.get(...(this.p || []))
          return k ? r?.[k] : r
        },
        run() {
          return s.run(...(this.p || []))
        },
        all() {
          return { results: s.all(...(this.p || [])) }
        },
      }
    },
  },
}
let src =
  readFileSync("app/api/verification.ts", "utf8") +
  "\n" +
  readFileSync("app/shared.ts", "utf8") +
  "\n" +
  readFileSync("app/api/route.ts", "utf8")
    .replace(/^import .*$/gm, "")
    .replace("import.meta.env.DEV", "false")
let { POST, first, second } = await import(
  "data:text/javascript," + encodeURIComponent(stripTypeScriptTypes(src))
)
const call = async (action, id, more = {}, host = true) =>
  (
    await POST(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { "x-pulse": "1", ...(host ? { "oai-authenticated-user-email": env.PRESENTER_EMAIL } : {}) },
        body: JSON.stringify({ action, id, ...more }),
      }),
    )
  ).json()
// Run with Node 22.13+ (use --experimental-strip-types on Node 22.13).
for (const [i, state] of ["ready", "live", "closed"].entries())
  db.prepare("INSERT INTO sessions(id,state,created,data) VALUES(?,?,?,?)").run(
    String(i),
    state,
    i,
    JSON.stringify(first),
  )
db.prepare("INSERT INTO votes VALUES(?,?,?)").run("2", "old", "[0,2]")
await call("read")
await call("read")
const r = await call("history", null, { data: { results: true } })
assert.equal(r.surveys.length, 4)
assert.equal(r.list.length, 2)
assert.deepEqual(r.list[0].counts, [
  [1, 0, 0],
  [0, 0, 1],
])
assert.equal((await call("close", "1")).state, "closed")
console.log("Legacy data retained")
