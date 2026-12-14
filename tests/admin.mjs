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
db.exec(readFileSync("drizzle/0001_admin_verification.sql", "utf8"))
const e = globalThis.env
let now = Date.now(),
  cookie = "",
  sent = [],
  rejectSMS = false
Date.now = () => now
globalThis.fetch = async (url, init) => {
  const sms = String(url).includes("twilio.com")
  const text = sms ? init.body.get("Body") : JSON.parse(init.body).text
  sent.push(text.match(/\d{6}/)[0])
  return { ok: !sms || !rejectSMS }
}
async function admin(action, data = {}, id = undefined, user = "owner") {
  const res = await POST(
    new Request("https://example.test/api", {
      method: "POST",
      headers: {
        "x-pulse": "1",
        "oai-authenticated-user-email": user === "owner" ? e.PRESENTER_EMAIL : "other@test.invalid",
        "oai-authenticated-user-id": user,
        cookie,
      },
      body: JSON.stringify({ action, data, id }),
    }),
  )
  if (res.headers.has("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0]
  return res.json()
}
assert.equal((await admin("security")).configured, false)
await admin("read")
const survey = (await admin("history")).surveys[0]
assert.ok((await admin("edit", { ...first, title: "Edited" }, survey.id)).saved)
assert.ok((await admin("begin", { name: "Test", day: "2026-12-14" })).group)
const session = (await admin("history")).list[0]
await admin("start", {}, session.id)
assert.ok((await admin("edit", first, session.id)).error)
await admin("close", {}, session.id)
Object.assign(e, {
  ADMIN_EMAIL: "owner@example.invalid",
  ADMIN_MOBILE: "+10000000000",
  RESEND_API_KEY: "mock",
  RESEND_FROM: "sender@example.invalid",
  TWILIO_ACCOUNT_SID: "mock",
  TWILIO_AUTH_TOKEN: "mock",
  TWILIO_FROM: "mock",
})
const email = { identifier: e.ADMIN_EMAIL },
  phone = { identifier: "+1 000 000 0000" }
assert.ok((await admin("read")).verify)
assert.ok((await admin("sendCode", email, null, "other")).login)
assert.ok((await admin("sendCode", { identifier: "unknown" })).error)
assert.equal(sent.length, 0)
assert.ok((await admin("sendCode", email)).sent)
assert.equal(sent.length, 2)
assert.equal(sent[0], sent[1])
assert.ok((await admin("sendCode", phone)).error)
const old = cookie
assert.ok((await admin("verifyCode", { code: sent[0] })).accepted)
const valid = cookie
assert.ok((await admin("history")).list)
cookie = old
assert.ok((await admin("verifyCode", { code: sent[0] })).error)
cookie = valid
await admin("logout")
cookie = valid
assert.ok((await admin("history")).verify)
now += 61000
assert.ok((await admin("sendCode", phone)).sent)
const right = sent.at(-1),
  wrong = right === "000000" ? "111111" : "000000"
for (let i = 0; i < 5; i++) assert.ok((await admin("verifyCode", { code: wrong })).error)
assert.ok((await admin("verifyCode", { code: right })).error)
now += 61000
await admin("sendCode", phone)
now += 301000
assert.ok((await admin("verifyCode", { code: sent.at(-1) })).error)
rejectSMS = true
assert.ok((await admin("sendCode", phone)).error)
assert.ok((await admin("verifyCode", { code: sent.at(-1) })).error)
assert.ok((await admin("history")).verify)
console.log(
  "PASS: editor, owner access, mock delivery, cooldown, replay, logout, expiry, attempts and partial failure",
)
e.RESEND_API_KEY = undefined
e.ADMIN_TEST_PIN = String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, "0")
const before = sent.length
for (const identifier of [email, phone]) {
  now += 61000
  assert.equal((await admin("history")).testing, true)
  assert.ok((await admin("sendCode", identifier, null, "other")).login)
  assert.equal((await admin("sendCode", identifier)).sent, true)
  assert.ok((await admin("verifyCode", { code: e.ADMIN_TEST_PIN })).accepted)
  assert.ok((await admin("history")).list)
  assert.ok((await admin("security")).testing)
  await admin("logout")
}
assert.equal(sent.length, before)
console.log("PASS: both test identifiers, owner restriction, zero delivery requests")
