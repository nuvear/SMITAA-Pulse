"use client"
import { useEffect, useState } from "react"
import {
  ShieldCheck,
  Radio,
  ClipboardList,
  ChartColumn,
  Plus,
  LogOut,
  Monitor,
  Search,
  Pencil,
  Copy,
  Mail,
  Smartphone,
  KeyRound,
  Download,
  Users,
} from "lucide-react"
import { options } from "./shared"

async function request(action: string, data?: any, id?: string) {
  const response = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-pulse": "1" },
    body: JSON.stringify({ action, data, id }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error(((await response.json()) as any).error || "Please try again.")
  return (await response.json()) as any
}
export function SignIn({ verify, testing }: { verify: boolean; testing: boolean }) {
  const [identifier, setIdentifier] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("")
  async function submit(check: boolean) {
    setBusy(true)
    setErr("")
    try {
      const r = await request(check ? "verifyCode" : "sendCode", check ? { code } : { identifier })
      if (r.accepted || r.login) {
        location.reload()
        return
      }
      if (r.sent) {
        setSent(true)
        setCode("")
      } else setErr(r.error || "Please try again.")
    } catch {
      setErr("Could not reach the service. Please try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="access">
      <article>
        <i>
          <ShieldCheck />
        </i>
        <small>SMITAA Pulse</small>
        <h1>{verify ? (sent ? "Enter your code" : "Verify your identity") : "Admin sign-in"}</h1>
        {!verify ? (
          <>
            <p>Sign in with the presenter account to manage surveys and view results.</p>
            <a className="primary" href="/signin-with-chatgpt?return_to=%2Fadmin" target="_top">
              Sign in with ChatGPT
            </a>
            <a className="student" href="/?join=live">
              Join as an attendee
            </a>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit(sent)
            }}
          >
            {testing && <small className="testMode">Test mode · Delivery off</small>}
            <p>
              {testing
                ? sent
                  ? "Enter your four-digit test code. No email or SMS was sent."
                  : "Enter your registered email or mobile number with country code. You’ll use your fixed test code on the next screen."
                : sent
                  ? "Use the same six-digit code from either message within five minutes."
                  : "Enter your registered email or mobile number. We’ll send one code to both your email and phone."}
            </p>
            {sent ? (
              <label>
                Verification code
                <input
                  required
                  inputMode="numeric"
                  type={testing ? "password" : "text"}
                  pattern={testing ? "[0-9]{4}" : "[0-9]{6}"}
                  maxLength={testing ? 4 : 6}
                  autoComplete={testing ? "off" : "one-time-code"}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            ) : (
              <label>
                Email or mobile number
                <input
                  required
                  autoComplete="username"
                  placeholder="Email or +65 mobile number"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </label>
            )}
            {err && <p role="alert">{err}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "Please wait…" : sent ? "Verify and continue" : testing ? "Continue" : "Send code"}
            </button>
            {sent && testing && (
              <button
                type="button"
                onClick={() => {
                  setSent(false)
                  setCode("")
                  setErr("")
                }}
              >
                Change email or number
              </button>
            )}
            {sent && !testing && (
              <button type="button" disabled={busy} onClick={() => submit(false)}>
                Resend code
              </button>
            )}
            <a className="student" href="/signout-with-chatgpt?return_to=%2Fadmin" target="_top">
              Use another account
            </a>
          </form>
        )}
      </article>
    </main>
  )
}
export function resultsCSV(s: any) {
  const rows = [
    [
      "Session",
      "Date",
      "Type",
      "Run ID",
      "Chapter",
      "Survey",
      "Question",
      "Choice",
      "Answer",
      "Responses",
      "Total",
      "Percent",
    ],
  ]
  for (const run of Array.isArray(s) ? s : [s])
    run.data.qs.forEach((q: any, i: number) =>
      options(q.a).forEach((a, j) => {
        const n = run.counts[i][j]
        rows.push([
          run.name || "Earlier surveys",
          run.day || "",
          run.practice ? "Practice" : run.name ? "Audience" : "Legacy",
          run.id,
          run.data.chapter,
          run.data.title,
          q.title,
          "ABC"[j],
          a,
          n,
          run.n,
          run.n ? ((100 * n) / run.n).toFixed(1) : "0",
        ])
      }),
    )
  const csv = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[\s]*[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n")
  return csv
}
export function exportResults(s: any) {
  const csv = resultsCSV(s)
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
  link.download = "Pulse-" + (s.id || "results") + ".csv"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
const sortChapters = (a: any, b: any) => a.data.chapter.localeCompare(b.data.chapter, "en", { numeric: true })
function today() {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function Dashboard({
  show,
  edit,
  qr,
  tab,
  change,
  version,
  initialModel,
}: {
  show: (id: string) => void
  edit: (session?: any, duplicate?: boolean) => void
  qr: () => void
  tab: string
  change: (tab: string) => void
  initialModel?: any
  version: any
}) {
  const [model, update] = useState<any>(initialModel),
    [error, fail] = useState(""),
    [busy, lock] = useState(false)
  const [panel, popup] = useState(""),
    [name, setName] = useState(""),
    [day, date] = useState(today),
    [practice, toggle] = useState(false)
  const [query, search] = useState(""),
    [group, pick] = useState(""),
    [chapter, choose] = useState(""),
    [preview, view] = useState<any>()
  const [removal, selectRemoval] = useState<{groups: any[], rows: any[], scope: string}>()
  const [confirmation, confirmText] = useState("")
  const [notice, notify] = useState("")
  const [revision, refresh] = useState(0)
  const [sec, status] = useState<any>()
  useEffect(() => {
    let active = true,
      pending = false
    async function load() {
      if (pending || document.hidden) return
      pending = true
      try {
        const h = await request("history", { results: tab === "Results" })
        if (!active) return
        if (h.verify || h.login) {
          location.reload()
          return
        }
        update({ ...h, loadedTab: tab })
      } catch {
        if (active) fail("Could not load surveys. Please refresh.")
      } finally {
        pending = false
      }
    }
    load()
    document.addEventListener("visibilitychange", load)
    const timer = tab === "Sessions" ? setInterval(load, 6000) : undefined
    return () => {
      active = false
      document.removeEventListener("visibilitychange", load)
      clearInterval(timer)
    }
  }, [tab, version, revision])
  useEffect(() => {
    const dialog = document.getElementById("manage") as HTMLDialogElement | null
    if (panel) dialog?.showModal()
    else dialog?.close()
  }, [panel])
  function navigate(next: string) {
    fail("")
    search("")
    pick("")
    choose("")
    change(next)
  }
  async function reviewRemoval(targets: any[], scope: "single" | "practice") {
    fail("")
    notify("")
    lock(true)
    try {
      const h = await request("history", { results: true })
      if (h.verify || h.login) return location.reload()
      const ids = new Set(targets.map(g => g.id))
      const selected = h.groups.filter((g: any) => ids.has(g.id) && g.ended !== null && (scope === "single" || g.practice))
      if (selected.length !== ids.size || h.list.some((r: any) => r.state === "live"))
        throw Error("Voting is open or the selection changed. Refresh and try again.")
      const rows = h.list.filter((r: any) => ids.has(r.audience) && r.state === "closed")
      selectRemoval({ groups: selected, rows, scope })
      confirmText("")
      popup(scope === "practice" ? "Delete practice sessions?" : "Delete session?")
    } catch (e: any) { fail(e.message) }
    finally { lock(false) }
  }
  async function submit(action: string, id?: string) {
    lock(true)
    fail("")
    try {
      const r = await request(action, action === "deletePast" ? {
        ids: removal?.groups.map(g => g.id), scope: removal?.scope, confirm: confirmation,
      } : { name, day, practice }, id)
      if (r.login || r.verify) {
        location.reload()
        return
      }
      if (r.deleted) {
        notify(r.deleted === 1 ? "1 session deleted." : r.deleted + " sessions deleted.")
        selectRemoval(undefined)
        confirmText("")
      }
      popup("")
      setName("")
      toggle(false)
      refresh((x) => x + 1)
    } catch (e: any) {
      fail(e.message)
    } finally {
      lock(false)
    }
  }
  if (!model || model.loadedTab !== tab) return <center>{error || "Loading workspace…"}</center>
  const { list, groups, surveys }: { list: any[]; groups: any[]; surveys: any[] } = model
  const active = groups.find((g) => g.ended === null)
  const live = list.find((r) => r.state === "live")
  const runs = list.filter((r) => (active ? r.audience === active.id : r.state === "live")).sort(sortChapters)
  const archived = groups.filter((g) => g.ended !== null)
  const practices = archived.filter(g => g.practice)
  const closed = list.filter((r) => r.state === "closed")
  const available = closed.filter((r) =>
    group === "practice"
      ? r.practice
      : group === "legacy"
        ? !r.audience
        : group
          ? r.audience === group
          : !r.practice,
  )
  const filtered = available.filter((r) => !chapter || r.data.chapter === chapter)
  const tabNames = ["Surveys", "Sessions", "Results"]
  const badge = (g: any) => (g.practice ? <b className="practice">Practice</b> : null)
  const report = (id: string) => {
    navigate("Results")
    pick(id)
  }
  return (
    <main className="admin">
      <div className="tabline">
        <div className="switch">
          {tabNames.map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => navigate(t)}>
              {t}
            </button>
          ))}
        </div>
        <button
          className="accountBtn"
          aria-label="Account"
          onClick={async () => {
            try {
              const a = await request("security")
              if (a.verify || a.login) {
                location.reload()
                return
              }
              status(a)
              popup("Account")
            } catch {
              fail("Unable to load account.")
            }
          }}
        >
          <ShieldCheck />
          Account
        </button>
      </div>
      {error && !panel && <p role="alert">{error}</p>}
      <div className="adminhead">
        <div>
          <h1>{tab}</h1>
        </div>
        {tab === "Surveys" ? (
          <button className="primary" onClick={() => edit()}>
            <Plus />
            New survey
          </button>
        ) : tab === "Sessions" ? (
          <>
            <button onClick={qr}>Audience QR</button>
            {active ? (
              <button disabled={!!live} onClick={() => popup("End session")}>
                End session
              </button>
            ) : (
              !live && (
                <button
                  className="primary"
                  onClick={() => {
                    date(today())
                    popup("New session")
                  }}
                >
                  <Plus />
                  New session
                </button>
              )
            )}
          </>
        ) : (
          <button disabled={!filtered.length} onClick={() => exportResults(filtered)}>
            <Download />
            Export CSV
          </button>
        )}
      </div>
      {tab === "Surveys" ? (
        <>
          <p>Prepare one survey per chapter. Changes apply to future sessions.</p>
          <div className="toolbar">
            <h2>Survey library</h2>
            <label>
              <Search />
              <input
                aria-label="Search surveys"
                placeholder="Search surveys"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <article className="registry">
            {surveys
              .filter((x) =>
                [x.data.title, x.data.chapter, ...x.data.qs.map((q: any) => q.title)]
                  .join(" ")
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .sort(sortChapters)
              .map((x) => (
                <div className="entry" key={x.id}>
                  <div className="summaryTitle">
                    <strong>
                      {x.data.chapter} · {x.data.title}
                    </strong>
                    <p>{x.data.qs.map((q: any) => q.title).join(" · ")}</p>
                  </div>
                  <div className="tools">
                    <button
                      title="Duplicate survey"
                      aria-label="Duplicate survey"
                      onClick={() => edit(x, true)}
                    >
                      <Copy />
                    </button>
                    <button onClick={() => edit(x)}>
                      <Pencil />
                      Edit
                    </button>
                    <button
                      onClick={() => {
                        view(x.data)
                        popup("Preview")
                      }}
                    >
                      Preview
                    </button>
                  </div>
                </div>
              ))}
          </article>
        </>
      ) : tab === "Sessions" ? (
        <>
          <div className="room">
            <div>
              <h2>
                {active ? active.name : live ? "Earlier survey in progress" : "Ready for a new audience?"}{" "}
                {active && badge(active)}
              </h2>
              <p>
                {active
                  ? active.day +
                    " · " +
                    runs.filter((r) => r.state === "closed").length +
                    " of " +
                    runs.length +
                    " surveys completed"
                  : live
                    ? "Close this vote before starting a new session."
                    : "Create a session to start all " +
                      surveys.length +
                      " surveys at zero. Past results stay saved."}
              </p>
              {active?.practice === 1 && <p>Practice uses the public QR. Anyone with the link can join.</p>}
            </div>
            {live && (
              <button onClick={() => show(live.id)}>
                <Radio />
                Live · {live.n} responses
              </button>
            )}
          </div>
          {runs.length > 0 && (
            <article className="registry">
              {runs.map((r) => (
                <div className="entry" key={r.id}>
                  <div className="summaryTitle">
                    <strong>
                      {r.data.chapter} · {r.data.title}
                    </strong>
                    <p>{r.data.qs[0].title}</p>
                  </div>
                  <span className={"state " + r.state}>
                    {r.state === "closed" ? "Completed" : r.state === "live" ? "Live" : "Ready"}
                  </span>
                  <span className="count">
                    <Users size={17} />
                    {r.n}
                  </span>
                  <button disabled={r.state === "ready" && !!live} onClick={() => show(r.id)}>
                    {r.state === "closed" ? "Results" : r.state === "live" ? "Present" : "Open survey"}
                  </button>
                </div>
              ))}
            </article>
          )}
          <div className="toolbar">
            <h2>Past sessions</h2>
            {practices.length > 0 && <button className="removePast" disabled={busy || !!live}
              onClick={() => reviewRemoval(practices, "practice")}>Delete all practice sessions ({practices.length})</button>}
          </div>
          {live && archived.length > 0 && <p>Close voting to enable deletion.</p>}
          {notice && <p role="status">{notice}</p>}
          <article className="registry">
            {archived.map((g) => (
              <div className="entry" key={g.id}>
                <div className="summaryTitle">
                  <strong>
                    {g.name} {badge(g)}
                  </strong>
                  <p>
                    {g.day} · {closed.filter((r) => r.audience === g.id).length} completed
                  </p>
                </div>
                <button onClick={() => report(g.id)}>Results</button>
                <button className="removePast" disabled={busy || !!live} aria-label={"Delete " + g.name + " on " + g.day}
                  onClick={() => reviewRemoval([g], "single")}>Delete</button>
              </div>
            ))}
            {closed.some((r) => !r.audience) ? (
              <div className="entry">
                <strong className="summaryTitle">Earlier surveys</strong>
                <button onClick={() => report("legacy")}>Results</button>
              </div>
            ) : (
              !archived.length && <p className="empty">Ended sessions will appear here.</p>
            )}
          </article>
        </>
      ) : (
        <>
          <div className="filters">
            <label>
              Session
              <select
                value={group}
                onChange={(e) => {
                  pick(e.target.value)
                  choose("")
                }}
              >
                <option value="">All audiences · excludes practice</option>
                <option value="practice">Practice only</option>
                <option value="legacy">Earlier surveys</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.practice ? "Practice · " : ""}
                    {g.name} · {g.day}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Chapter
              <select value={chapter} onChange={(e) => choose(e.target.value)}>
                <option value="">All chapters</option>
                {[...new Set(available.map((r) => r.data.chapter))]
                  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
                  .map((c) => (
                    <option key={c}>{c}</option>
                  ))}
              </select>
            </label>
          </div>
          <p className="legend">
            A · Reinforced knowledge &nbsp; B · Increased awareness &nbsp; C · New knowledge
          </p>
          <article className="registry">
            {filtered.map((r) => (
              <div className="report" key={r.id}>
                <div className="row">
                  <div>
                    <strong>
                      {r.name || "Earlier surveys"} {badge(r)}
                    </strong>
                    <p>
                      {r.day || new Date(r.created).toLocaleString()} · {r.data.chapter} · {r.data.title} ·{" "}
                      {r.n} responses
                    </p>
                  </div>
                  <button onClick={() => show(r.id)}>Charts</button>
                </div>
                {r.data.qs.map((q: any, i: number) => (
                  <div className="breakdown" key={i}>
                    <span>{q.title}</span>
                    {r.counts[i].map((n: number, j: number) => (
                      <b key={j}>
                        {"ABC"[j]} {r.n ? Math.round((n * 100) / r.n) + "%" : "—"}
                      </b>
                    ))}
                  </div>
                ))}
              </div>
            ))}
            {!filtered.length && <p className="empty">No completed surveys for this selection.</p>}
          </article>
        </>
      )}
      <dialog id="manage" onCancel={() => popup("")}>
        <div className="row">
          <h2>{panel}</h2>
          <button
            onClick={() => {
              popup("")
              fail("")
            }}
          >
            Cancel
          </button>
        </div>
        {panel.startsWith("Delete ") && removal ? (
          <div className="reviewRemoval">
            <p>This permanently deletes the listed sessions, their chapter runs and all responses. Your reusable surveys stay available. This cannot be undone.</p>
            <ul>{removal.groups.map(g => <li key={g.id}><strong>{g.name}</strong> · {g.day} {badge(g)}</li>)}</ul>
            {removal.rows.length ? <>
              <button disabled={busy} onClick={() => exportResults(removal.rows)}><Download size={16}/> Export results as CSV</button>
              <p>Save the totals before deleting. The CSV cannot restore individual responses.</p>
            </> : <p>No completed surveys to export.</p>}
            <label>Type <strong>DELETE</strong> to confirm
              <input value={confirmation} autoComplete="off" spellCheck={false}
                onChange={e => confirmText(e.target.value)} disabled={busy}/>
            </label>
            <button className="destroyPast" disabled={busy || !!live || confirmation !== "DELETE"}
              onClick={() => submit("deletePast")}>Delete permanently ({removal.groups.length})</button>
          </div>
        ) : panel === "New session" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit("begin")
            }}
          >
            <label>
              Session name
              <input
                required
                maxLength={100}
                value={name}
                placeholder="SMITAA Batch 1"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Date
              <input type="date" required value={day} onChange={(e) => date(e.target.value)} />
            </label>
            <label className="row">
              <input type="checkbox" checked={practice} onChange={(e) => toggle(e.target.checked)} />
              Practice session
            </label>
            <p>
              {practice
                ? "Practice uses the same public link. Its results are excluded from audience reports."
                : "Each survey starts with zero responses. You choose when to open voting."}
            </p>
            <button className="primary" disabled={busy || !name.trim()}>
              Create session
            </button>
          </form>
        ) : panel === "End session" && active ? (
          <>
            <p>
              End {active.name}? Completed results will be saved. You won’t be able to start any remaining
              chapters in this session.
            </p>
            <button className="primary" disabled={busy} onClick={() => submit("end", active.id)}>
              End session
            </button>
          </>
        ) : panel === "Preview" ? (
          <>
            <p>
              {preview.chapter} · {preview.prompt}
            </p>
            {preview.qs.map((q: any, i: number) => (
              <section className="sample" key={i}>
                <h2>{q.title}</h2>
                <p>{q.body}</p>
                {options(q.a).map((a, j) => (
                  <p key={j}>
                    {"ABC"[j]}. {a}
                  </p>
                ))}
              </section>
            ))}
          </>
        ) : panel === "Account" && sec ? (
          <article className="settings">
            <h2>Admin verification</h2>
            <p>
              {sec.testing
                ? "Test mode is active. A four-digit test code follows presenter sign-in. Email and SMS delivery are off."
                : sec.configured
                  ? "Sign in with the presenter account, then verify with the same code sent to both channels."
                  : "Your presenter account is active. One-time codes will be required once both delivery services are configured."}
            </p>
            {[
              [KeyRound, "Presenter sign-in", "ChatGPT"],
              [Mail, "Email · Resend", sec.email ? "Configured" : "Setup required"],
              [Smartphone, "SMS · Twilio", sec.sms ? "Configured" : "Setup required"],
            ].map(([Icon, name, value]: any) => (
              <div className="service" key={name}>
                <Icon />
                {name}
                <b>{value}</b>
              </div>
            ))}
            {!sec.configured && (
              <details>
                <summary>Delivery setup</summary>
                <p>
                  Configure the following private site environment variables and redeploy. Use an authorised
                  email sender and an SMS sender enabled for Singapore.
                </p>
                <p>
                  <b>Email</b> · RESEND_API_KEY, RESEND_FROM
                </p>
                <p>
                  <b>SMS</b> · TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM
                </p>
              </details>
            )}
            <button
              onClick={async () => {
                try {
                  await request("logout")
                } finally {
                  location.assign("/signout-with-chatgpt?return_to=%2Fadmin")
                }
              }}
            >
              <LogOut />
              Sign out
            </button>
          </article>
        ) : null}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </main>
  )
}
