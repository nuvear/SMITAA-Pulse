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
const student = { voter: crypto.randomUUID(), answers: [1, 2] }
const room = () => call("join", "live", student, false)
assert.deepEqual(await room(), { state: "waiting" })
await call("read")
const begin = (name, practice = false) => call("begin", null, { data: { name, day: "2026-12-14", practice } })
const reports = () => call("history", null, { data: { results: true } })
const a = await begin("Audience A")
assert.ok(a.group)
assert.ok((await begin("Concurrent")).error)
const { list, surveys } = await reports()
assert.equal(list.length, 2)
const one = list.find((x) => x.data.chapter === "Chapter 1"),
  two = list.find((x) => x.data.chapter === "Chapter 2")
assert.equal(one.data.chapter, "Chapter 1")
await call("start", one.id)
assert.equal((await room()).id, one.id)
assert.ok((await call("start", two.id)).error)
assert.equal((await room()).id, one.id)
assert.ok((await call("end", a.group)).error)
for (const action of ["begin", "end", "edit", "start", "close", "history", "read", "create"]) {
  assert.deepEqual(await call(action, one.id, student, false), { login: true })
}
assert.equal((await call("vote", one.id, student, false)).done, true)
assert.equal((await room()).done, true)
await call("vote", one.id, student, false)
assert.equal((await call("close", one.id)).n, 1)
assert.deepEqual(await room(), { state: "waiting" })
await call("start", two.id)
const next = await room()
assert.equal(next.id, two.id)
assert.equal(next.done, false)
assert.deepEqual(next.data.qs, second.qs)
assert.equal(next.counts, undefined)
assert.equal(next.data.takeaway, undefined)
await call("vote", one.id, { ...student, voter: crypto.randomUUID() }, false)
assert.equal((await call("read", two.id)).n, 0)
assert.equal((await call("read", one.id)).n, 1)
await call("vote", two.id, { ...student, answers: [0, 1] }, false)
assert.deepEqual((await call("close", two.id)).counts, [
  [1, 0, 0],
  [0, 1, 0],
])
assert.deepEqual((await call("read", one.id)).counts, [
  [0, 1, 0],
  [0, 0, 1],
])
assert.deepEqual(await room(), { state: "waiting" })
console.log("Single-link chapter cycle passed")
const template = surveys.find((x) => x.id === one.survey)
const revised = { ...template.data, title: "Revised" }
await call("edit", one.survey, { data: revised })
assert.equal((await call("read", one.id)).data.title, first.title)
assert.ok((await call("end", a.group)).ended)
const b = await begin("Audience B")
const nextRows = (await reports()).list.filter((r) => r.audience === b.group)
assert.equal(nextRows.length, 2)
assert.ok(nextRows.every((r) => r.n === 0 && r.state === "ready"))
const repeat = nextRows.find((r) => r.survey === one.survey)
assert.equal(repeat.data.title, "Revised")
assert.notEqual(repeat.id, one.id)
await call("edit", one.survey, { data: first })
assert.equal((await call("read", repeat.id)).data.title, "Revised")
await call("start", repeat.id)
assert.equal((await room()).done, false)
await call("vote", repeat.id, { ...student, answers: [0, 0] }, false)
await call("close", repeat.id)
await call("end", b.group)
assert.ok((await call("start", nextRows.find((r) => r.id !== repeat.id).id)).error)
const rehearsal = await begin("Rehearsal", true)
const run = (await reports()).list.find((r) => r.audience === rehearsal.group)
assert.equal(run.practice, 1)
await call("start", run.id)
await call("vote", run.id, student, false)
await call("close", run.id)
await call("end", rehearsal.group)
const results = (await reports()).list
assert.equal(results.filter((r) => !r.practice).length, 3)
assert.deepEqual(results.find((r) => r.id === one.id).counts, [
  [0, 1, 0],
  [0, 0, 1],
])
assert.deepEqual(results.find((r) => r.id === repeat.id).counts, [
  [1, 0, 0],
  [1, 0, 0],
])
console.log("PASS: two audiences, fresh runs, same voter, practice, snapshot edits, reporting")
