import { verification } from "./verification"
import { env } from "cloudflare:workers"
import { first, second, third, fourth, fifth } from "../shared"
declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database
      PRESENTER_EMAIL?: string
    }
  }
}
export const dynamic = "force-dynamic"
const send = (data: any, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
export async function POST(req: Request) {
  if (req.headers.get("x-pulse") !== "1") return send({}, 403)
  const { action, id, data, voter, answers } = (await req.json()) as any
  const db = env.DB,
    sql = (q: string, ...args: any[]) => db.prepare(q).bind(...args)
  const host =
    import.meta.env.DEV ||
    (!!env.PRESENTER_EMAIL &&
      req.headers.get("oai-authenticated-user-email")?.toLowerCase() === env.PRESENTER_EMAIL.toLowerCase())
  const join = action === "join" || action === "vote"
  if (!host && !join) return send({ login: true })
  if (!join) {
    const gate = await verification(req, env, action, data)
    if (gate) return gate
    if (action === "sendCode" || action === "verifyCode") return send({ accepted: true })
  }
  // A shared audience link follows only the current live survey. Votes always
  // carry the exact session ID shown on the phone, even during a chapter change.
  if (action === "join" && id === "live") {
    if (typeof voter !== "string" || !/^[a-f0-9-]{36}$/.test(voter)) return send({}, 400)
    const current = await sql(
      `SELECT id, data, EXISTS(SELECT 1 FROM votes v WHERE v.session=s.id AND v.voter=?) AS done
      FROM sessions s WHERE state='live' ORDER BY created DESC, rowid DESC LIMIT 1`,
      voter,
    ).first<{ id: string; data: string; done: number }>()
    if (!current) return send({ state: "waiting" })
    const { chapter, title, prompt, qs } = JSON.parse(current.data)
    return send({
      id: current.id,
      state: "live",
      done: !!current.done,
      data: current.done ? { chapter, title } : { chapter, title, prompt, qs },
    })
  }
  // Old "sessions" are individual chapter runs. Their IDs and votes stay intact.
  if (!join && (action === "history" || (action === "read" && !id))) {
    // Import each distinct definition once. No user rows are renamed or deleted.
    if (!(await db.prepare("SELECT 1 FROM surveys LIMIT 1").first())) {
      await sql(
        `INSERT INTO surveys(id,data)
       SELECT lower(hex(randomblob(16))), definition FROM (
         SELECT DISTINCT data AS definition FROM sessions WHERE audience IS NULL
         UNION SELECT ? WHERE NOT EXISTS(SELECT 1 FROM sessions WHERE json_extract(data,'$.chapter')='Chapter 1')
         UNION SELECT ? WHERE NOT EXISTS(SELECT 1 FROM sessions WHERE json_extract(data,'$.chapter')='Chapter 2')
       ) WHERE NOT EXISTS(SELECT 1 FROM surveys)`,
        JSON.stringify(first),
        JSON.stringify(second),
      ).run()
    }
    // Add later chapters to existing libraries without overwriting edits or run snapshots.
    if (action === "read") {
      for (const survey of [third, fourth, fifth]) {
        await sql(
          `INSERT OR IGNORE INTO surveys(id,data)
           SELECT ?,? WHERE NOT EXISTS (
             SELECT 1 FROM surveys WHERE json_extract(data,'$.template')=?
             OR (json_extract(data,'$.chapter')=? AND json_extract(data,'$.qs')=json(?))
           )`,
          survey.template, JSON.stringify(survey), survey.template, survey.chapter, JSON.stringify(survey.qs),
        ).run()
      }
      return send({ dashboard: true })
    }
    const surveys = (await db.prepare("SELECT * FROM surveys ORDER BY rowid").all<any>()).results
    const groups = (await db.prepare("SELECT * FROM audiences ORDER BY created DESC,rowid DESC").all())
      .results
    const runs = (
      await db
        .prepare(
          `SELECT s.*,a.name,a.day,a.practice,
     (SELECT count(*) FROM votes WHERE session=s.id) n FROM sessions s
     LEFT JOIN audiences a ON a.id=s.audience
     WHERE (s.audience IS NULL AND s.state!='ready') OR (s.audience IS NOT NULL AND a.ended IS NULL) OR s.state='closed'
     ORDER BY s.created DESC,s.rowid DESC`,
        )
        .all<any>()
    ).results
    const list = runs.map((r) => {
      const data = JSON.parse(r.data)
      return { ...r, data, counts: data.qs.map(() => [0, 0, 0]) }
    })
    if (data?.results) {
      const byId = new Map(list.map((r) => [r.id, r]))
      const totals = await db
        .prepare(
          `SELECT v.session,j.key AS question,j.value AS choice,count(*) AS n
       FROM votes v JOIN sessions s ON s.id=v.session,json_each(v.answers) j
       WHERE s.state='closed' GROUP BY v.session,j.key,j.value`,
        )
        .all<any>()
      for (const t of totals.results) {
        const run = byId.get(t.session)
        if (run?.state === "closed") run.counts[t.question][t.choice] = t.n
      }
    }
    return send({ list, groups, surveys: surveys.map((r) => ({ ...r, data: JSON.parse(r.data) })) })
  }
  if (action === "deletePast") {
    const ids = data?.ids
    const practiceOnly = data?.scope === "practice"
    if (data?.confirm !== "DELETE" || !Array.isArray(ids) || !ids.length ||
        !ids.every((v: unknown) => typeof v === "string" && v.length === 36) ||
        new Set(ids).size !== ids.length ||
        (!practiceOnly && (data.scope !== "single" || ids.length !== 1)))
      return send({ error: "Confirm the selection before deleting." }, 400)

    // D1 batches run transactionally. The guard uses only immutable target
    // metadata and live state, so it stays identical until the last statement.
    const target = `SELECT id FROM audiences WHERE ended IS NOT NULL
      AND (? = 0 OR practice = 1) AND id IN (SELECT value FROM json_each(?))`
    const guard = `(SELECT count(*) FROM (${target})) = ?
      AND NOT EXISTS (SELECT 1 FROM sessions WHERE state='live')`
    const args = [practiceOnly ? 1 : 0, JSON.stringify(ids)]
    const remove = (query: string) => sql(query + " AND " + guard, ...args, ...args, ids.length)
    const batch = await db.batch([
      remove(`DELETE FROM votes WHERE session IN (SELECT id FROM sessions WHERE audience IN (${target}))`),
      remove(`DELETE FROM sessions WHERE audience IN (${target})`),
      remove(`DELETE FROM audiences WHERE id IN (${target})`),
    ])
    if (batch[2].meta.changes !== ids.length)
      return send({ error: "Voting is open or the selection changed. Refresh Past sessions and try again." }, 409)
    return send({ deleted: ids.length })
  }
  if (action === "begin") {
    const day = String(data?.day || "")
    if (
      typeof data?.name !== "string" ||
      !data.name.trim() ||
      data.name.trim().length > 100 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day
    )
      return send({ error: "Enter a session name and valid date." }, 400)
    const group = crypto.randomUUID(),
      now = Date.now()
    await db.batch([
      sql(
        `INSERT INTO audiences(id,name,day,practice,created) SELECT ?,?,?,?,?
       WHERE NOT EXISTS(SELECT 1 FROM audiences WHERE ended IS NULL)
       AND NOT EXISTS(SELECT 1 FROM sessions WHERE state='live') AND EXISTS(SELECT 1 FROM surveys)`,
        group,
        data.name.trim(),
        day,
        data.practice === true ? 1 : 0,
        now,
      ),
      sql(
        `INSERT INTO sessions(id,data,created,audience,survey)
       SELECT lower(hex(randomblob(16))),data,?,?,id FROM surveys WHERE EXISTS(SELECT 1 FROM audiences WHERE id=?)`,
        now,
        group,
        group,
      ),
    ])
    if (!(await sql("SELECT 1 FROM audiences WHERE id=?", group).first()))
      return send({ error: "Close the live survey and end the active session first." }, 409)
    return send({ group })
  }
  if (action === "end") {
    const ended = await sql(
      `UPDATE audiences SET ended=? WHERE id=? AND ended IS NULL
     AND NOT EXISTS(SELECT 1 FROM sessions WHERE state='live') RETURNING id`,
      Date.now(),
      id,
    ).first()
    return ended
      ? send({ ended: true })
      : send({ error: "Close live voting before ending the active session." }, 409)
  }
  if (action === "create" || action === "edit") {
    const ok = (s: any) => typeof s === "string" && s.trim() && s.length <= 1000
    if (
      !ok(data?.chapter) ||
      !ok(data.title) ||
      !ok(data.prompt) ||
      !Array.isArray(data.qs) ||
      !data.qs.length ||
      data.qs.length > 12 ||
      !data.qs.every((q: any) => ok(q?.title) && ok(q.body) && ok(q.a)) ||
      (data.takeaway != null && typeof data.takeaway !== "string")
    )
      return send({ error: "Please complete all fields." }, 400)
    const saved =
      action === "edit"
        ? await sql("UPDATE surveys SET data=? WHERE id=? RETURNING id", JSON.stringify(data), id).first()
        : await sql(
            "INSERT INTO surveys(id,data) VALUES(?,?) RETURNING id",
            crypto.randomUUID(),
            JSON.stringify(data),
          ).first()
    if (!saved) return send({ error: "Survey not found." }, 404)
    return send({ saved: true })
  }
  const key = id
  if (!key || typeof key !== "string") return send({ error: "Invalid survey link." }, 404)
  if (action === "start") {
    await sql(
      `UPDATE sessions SET state='live' WHERE id=? AND state='ready'
     AND audience IN (SELECT id FROM audiences WHERE ended IS NULL) AND NOT EXISTS (SELECT 1 FROM sessions WHERE state='live')`,
      key,
    ).run()
  }
  if (action === "close") {
    await sql("UPDATE sessions SET state='closed' WHERE id=? AND state='live'", key).run()
  }
  const row = await sql(
    "SELECT s.*,a.name,a.day,a.practice FROM sessions s LEFT JOIN audiences a ON s.audience=a.id WHERE s.id=?",
    key,
  ).first<any>()
  if (!row) return send({ error: "Survey not found." }, 404)
  if (action === "start" && row.state === "ready") {
    return send({ error: "Select a ready survey in the active session and close any live vote first." }, 409)
  }
  const d = JSON.parse(row.data)
  if (join) {
    if (!/^[a-f0-9-]{36}$/.test(voter)) return send({}, 400)
    if (action === "vote") {
      if (
        !Array.isArray(answers) ||
        answers.length !== d.qs.length ||
        !answers.every((a: number) => [0, 1, 2].includes(a))
      )
        return send({}, 400)
      await sql(
        "INSERT OR IGNORE INTO votes SELECT id,?,? FROM sessions WHERE id=? AND state='live'",
        voter,
        JSON.stringify(answers),
        key,
      ).run()
    }
    return send({
      id: key,
      state: row.state,
      data: row.state === "live" ? d : { chapter: d.chapter, title: d.title },
      done: !!(await sql("SELECT 1 FROM votes WHERE session=? AND voter=?", key, voter).first()),
    })
  }
  const n = await sql("SELECT count(*) n FROM votes WHERE session=?", key).first("n")
  const counts = d.qs.map(() => [0, 0, 0])
  if (row.state === "closed")
    for (const v of (
      await sql("SELECT answers,count(*) n FROM votes WHERE session=? GROUP BY answers", key).all<any>()
    ).results)
      JSON.parse(v.answers).forEach((a: number, i: number) => (counts[i][a] += v.n))
  return send({ ...row, data: d, n, counts })
}
