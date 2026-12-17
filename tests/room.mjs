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
          const result = s.run(...(this.p || [])); return { ...result, meta: result }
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
let { POST, first, second, third, fourth, fifth, options } = await import(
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
assert.equal(list.length, 5)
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
assert.equal(nextRows.length, 5)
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
const run = (await reports()).list.find((r) => r.audience === rehearsal.group && r.data.chapter === "Chapter 3")
assert.equal(run.practice, 1)
await call("start", run.id)
const reflection = (await room()).data
assert.deepEqual(reflection.qs, third.qs)
assert.equal(reflection.qs.length, 2)
for (const question of reflection.qs) assert.deepEqual(options(question.a), options(first.qs[0].a))
await call("vote", run.id, student, false)
assert.deepEqual((await call("close", run.id)).counts, [[0,1,0],[0,0,1]])
const ch4 = (await reports()).list.find(r => r.audience === rehearsal.group && r.survey === fourth.template)
assert.equal(ch4.n, 0)
await call("start", ch4.id)
const current = await room()
assert.equal(current.done, false)
assert.deepEqual(current.data.qs, fourth.qs)
assert.deepEqual(current.data.qs.map(q => q.title), [
  "How AI remembers information",
  "The limitations of the context window",
])
for (const q of current.data.qs) assert.deepEqual(options(q.a), options(first.qs[0].a))
await call("vote", ch4.id, { ...student, answers: [0, 1] }, false)
assert.deepEqual((await call("close", ch4.id)).counts, [[1, 0, 0], [0, 1, 0]])
const ch5 = (await reports()).list.find(r => r.audience === rehearsal.group && r.survey === fifth.template)
assert.equal(ch5.n, 0)
await call("start", ch5.id)
const promptSurvey = await room()
assert.equal(promptSurvey.done, false)
assert.deepEqual(promptSurvey.data.qs, fifth.qs)
assert.deepEqual(promptSurvey.data.qs.map(q => q.title), [
  "The importance of asking well",
  "Preserving uncertainty and verifying answers",
])
for (const q of promptSurvey.data.qs) assert.deepEqual(options(q.a), options(first.qs[0].a))
await call("vote", ch5.id, { ...student, answers: [1, 2] }, false)
assert.deepEqual((await call("close", ch5.id)).counts, [[0, 1, 0], [0, 0, 1]])
assert.deepEqual(await room(), { state: "waiting" })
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

// Simulate the upgrade for a library already holding earlier chapters.
db.prepare("DELETE FROM surveys WHERE id=?").run(third.template)
db.prepare("DELETE FROM surveys WHERE id=?").run(fourth.template)
db.prepare("DELETE FROM surveys WHERE id=?").run(fifth.template)
await call("read")
assert.deepEqual((await reports()).surveys.find(r => r.id === fifth.template).data, fifth)
await call("edit", fifth.template, { data: { ...fifth, title: "Edited prompt survey" } })
await call("read")
assert.equal((await reports()).surveys.find(r => r.id === fifth.template).data.title, "Edited prompt survey")
assert.equal((await call("read", ch5.id)).data.title, fifth.title)
await call("read")
assert.deepEqual((await reports()).surveys.find(r => r.id === fourth.template).data, fourth)
await call("edit", fourth.template, { data: { ...fourth, title: "Updated chapter" } })
await call("read")
assert.equal((await reports()).surveys.find(r => r.id === fourth.template).data.title, "Updated chapter")
assert.equal((await call("read", ch4.id)).data.title, fourth.title)
const restored = (await reports()).surveys.find(r => r.id === third.template)
assert.deepEqual(restored.data.qs,third.qs)
await call("edit",restored.id,{data:{...third,title:"Edited in admin"}})
await call("read")
const after = await reports()
assert.equal(after.surveys.length, 5)
assert.equal(after.surveys.find(r=>r.id===third.template).data.title,"Edited in admin")
assert.equal(after.list.find(r=>r.id===run.id).data.title,third.title)
console.log("PASS: Chapters 3, 4 and 5 content, upgrade, voting and preserved edits")

const removePast = (ids, scope = "single", confirm = "DELETE", host = true) =>
  call("deletePast", null, { data: { ids, scope, confirm } }, host)
const another = await begin("Extra rehearsal", true)
assert.ok((await removePast([another.group])).error)
const liveRun = (await reports()).list.find(r => r.audience === another.group)
await call("start", liveRun.id)
assert.ok((await removePast([a.group])).error)
await call("close",liveRun.id)
await call("end",another.group)
assert.ok((await removePast([a.group],"single","DELETE",false)).login)
assert.ok((await removePast([a.group],"single","")).error)
assert.ok((await removePast([a.group,b.group])).error)
assert.ok((await removePast([a.group,rehearsal.group],"practice")).error)
assert.ok((await removePast([crypto.randomUUID(),rehearsal.group],"practice")).error)
const prior = await reports()
db.exec("CREATE TRIGGER block_delete BEFORE DELETE ON audiences BEGIN SELECT RAISE(ABORT,'test rollback'); END")
await assert.rejects(removePast([a.group]), /test rollback/)
db.exec("DROP TRIGGER block_delete")
assert.deepEqual(await reports(),prior)
assert.deepEqual(await removePast([another.group,rehearsal.group],"practice"),{deleted:2})
assert.deepEqual((await reports()).list,after.list.filter(r=>!r.practice))
assert.deepEqual(await removePast([a.group]),{deleted:1})
assert.ok((await removePast([a.group])).error)
const remaining = await reports()
assert.deepEqual(remaining.groups.map(g=>g.id),[b.group])
assert.deepEqual(remaining.surveys,after.surveys)
assert.deepEqual(remaining.list,after.list.filter(r=>r.audience===b.group))
assert.equal(db.prepare("SELECT count(*) AS n FROM votes WHERE session NOT IN (SELECT id FROM sessions)").get().n,0)
assert.equal(db.prepare("SELECT count(*) AS n FROM sessions WHERE audience != ?").get(b.group).n,0)
console.log("PASS: deletion scope, active and live protection, confirmation, owner, stale selection, rollback and survey preservation")
