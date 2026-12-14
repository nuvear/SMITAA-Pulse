"use client"
import { useState, useEffect, useRef } from "react"
import { QRCodeSVG } from "qrcode.react"
import {
  AudioLines,
  Maximize,
  Minimize,
  History,
  Plus,
  ChevronDown,
  BrainCircuit,
  ShieldCheck,
  Users,
  Copy,
  Check,
  Play,
  ChartColumn,
  RotateCcw,
  X,
  MessagesSquare,
  ScanLine,
  Radio,
  Trash2,
  Expand,
  Presentation,
} from "lucide-react"
import { Dashboard, SignIn, exportResults } from "./admin-ui"
import { first, options } from "./shared"
const outcomes = [
  "Reinforcement of existing knowledge",
  "Increased conscious awareness",
  "Acquisition of new knowledge",
]
const blank = { title: "", body: "", a: first.qs[0].a }
export default function Page() {
  const [s, set] = useState<any>(),
    [err, error] = useState(""),
    [modal, open] = useState(""),
    [edit, form] = useState(first),
    [ans, answer] = useState<number[]>([]),
    [copied, copy] = useState(false),
    [full, fs] = useState(false),
    [busy, lock] = useState(false)
  const [tab, change] = useState("Sessions"),
    [admin, showAdmin] = useState(true),
    [editing, setEditing] = useState("")
  const seq = useRef(0),
    dialog = useRef<HTMLDialogElement>(null)
  async function call(action: string, id = s?.id, data?: any, poll = false) {
    let t = ++seq.current
    if (!poll) lock(true)
    try {
      const join = new URLSearchParams(location.search).get("join")
      let voter = ""
      if (join) {
        try {
          voter = localStorage.pulse ||= crypto.randomUUID()
        } catch {
          voter = window.name ||= crypto.randomUUID()
        }
      }
      const res = await fetch("/api", {
        signal: AbortSignal.timeout(12000),
        method: "POST",
        headers: { "Content-Type": "application/json", "x-pulse": "1" },
        body: JSON.stringify({
          action,
          id: action === "join" ? join : id,
          data,
          voter,
          answers: action === "vote" ? ans : undefined,
        }),
      })
      const r: any = await res.json()
      if (t !== seq.current) return
      if (!res.ok) throw Error(r.error || "Unable to update the survey. Please try again.")
      error("")
      if (r.saved) {
        open("")
        set({ dashboard: true })
        showAdmin(true)
        change("Surveys")
      } else {
        if (join && r.id !== s?.id) {
          answer([])
          window.scrollTo(0, 0)
        }
        if (r.login || r.verify) {
          open("")
          form(first)
        }
        if (!poll && r.id && !join) showAdmin(false)
        set({ ...r, join })
        if (!poll) open("")
      }
    } catch (e: any) {
      if (t === seq.current) error(e.message || "Connection lost. Please retry.")
    } finally {
      if (!poll) lock(false)
    }
  }
  useEffect(() => {
    call(location.search.includes("join=") ? "join" : "read")
    const sync = () => fs(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", sync)
    return () => document.removeEventListener("fullscreenchange", sync)
  }, [])
  useEffect(() => {
    if (busy || s?.login || s?.verify || (admin && !s?.join)) return
    const audience = new URLSearchParams(location.search).get("join")
    if (audience !== "live" && (!s || s.done || s.state === "closed" || (!audience && s.state === "ready")))
      return
    let pending = false
    async function refresh() {
      if (document.hidden || pending) return
      pending = true
      try {
        await call(audience ? "join" : "read", s?.id, null, true)
      } finally {
        pending = false
      }
    }
    const timer = setInterval(refresh, 2500)
    document.addEventListener("visibilitychange", refresh)
    window.addEventListener("online", refresh)
    window.addEventListener("pageshow", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
      window.removeEventListener("online", refresh)
      window.removeEventListener("pageshow", refresh)
    }
  }, [s, busy, admin])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
    else dialog.current?.close()
  }, [modal])
  const d: typeof first & { takeaway?: string } = s?.data,
    live = s?.state === "live",
    closed = s?.state === "closed",
    host = s && !s.join && !s.login && !s.verify,
    url = host ? location.origin + "/?join=live" : ""
  const newForm = () => {
    setEditing("")
    form({ ...first, chapter: "", qs: [{ ...blank }] })
    open("New survey")
  }
  const count = (
    <span className="count">
      <Users size={19} />
      {s?.n} response{s?.n === 1 ? "" : "s"}
    </span>
  )
  const qr = <QRCodeSVG value={url} level="M" size={400} fgColor="#10182d" />
  function fields(obj: any, k: string, label: string, i = -1) {
    return (
      <label>
        {label}
        <textarea
          rows={k === "body" || k === "prompt" ? 3 : 1}
          required={k !== "takeaway"}
          maxLength={1000}
          value={obj[k] ?? ""}
          onChange={(e) => {
            let a = structuredClone(edit)
            ;(i < 0 ? a : (a.qs[i] as any))[k] = e.target.value
            form(a)
          }}
        />
      </label>
    )
  }
  function downloadQR() {
    const svg = dialog.current?.querySelector(":scope > svg")
    if (!svg) return
    const xml = new XMLSerializer().serializeToString(svg)
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }))
    a.download = "SMITAA-Pulse.svg"
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  return (
    <>
      <header>
        <nav>
          <strong>
            <i>
              <AudioLines />
            </i>
            SMITAA <em>Pulse</em>
          </strong>
          {host && (
            <>
              {!admin && (
                <button onClick={() => showAdmin(true)}>
                  <History />
                  {tab}
                </button>
              )}
              <button
                className="square"
                title="Full screen"
                onClick={() =>
                  full
                    ? document.exitFullscreen()
                    : document.documentElement
                        .requestFullscreen()
                        .catch(() => error("Use your browser’s full screen command."))
                }
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            </>
          )}
        </nav>
      </header>
      {err && (
        <button className="err" onClick={() => (s ? error("") : location.reload())}>
          {err} · {s ? "Dismiss" : "Reload"}
        </button>
      )}
      {!s ? (
        <center>Connecting…</center>
      ) : s.login || s.verify ? (
        <SignIn verify={!!s.verify} testing={!!s.testing} />
      ) : host && admin ? (
        <Dashboard
          tab={tab}
          change={change}
          version={s}
          show={(id) => call("read", id)}
          qr={() => open("Scan to join")}
          edit={(row, duplicate) => {
            if (!row) {
              newForm()
              return
            }
            setEditing(duplicate ? "" : row.id)
            form(structuredClone(row.data))
            open(duplicate ? "Duplicate survey" : "Edit survey")
          }}
        />
      ) : s.join === "live" && (!live || s.done) ? (
        <main className="phone">
          <article className="waiting" aria-live="polite">
            <i>{s.done ? <Check /> : <Radio />}</i>
            <h2>{s.done ? "Response recorded" : closed ? "Voting has closed" : "You’re connected"}</h2>
            {s.done && (
              <p>
                {d.chapter} · {d.title}
              </p>
            )}
            <p>Keep this tab open. The next survey will appear here when the presenter starts it.</p>
          </article>
        </main>
      ) : s.join && (!live || s.done) ? (
        <center>
          {s.done ? <Check /> : <Radio />}
          <h2>{s.done ? "Thank you!" : closed ? "Survey closed" : "You’re connected"}</h2>
          {d.chapter} · {d.title}
          <p>
            {s.done
              ? "Your response has been recorded."
              : closed
                ? "This session is no longer accepting responses."
                : "The questions will appear here when the presenter starts."}
          </p>
        </center>
      ) : (
        <main className={s.join ? "phone" : closed ? "results" : ""}>
          <section>
            <div className="top">
              {host && (
                <strong>
                  {s.practice ? "Practice · " : ""}
                  {s.name || "Earlier surveys"}
                </strong>
              )}
              <b className="chapter">{d.chapter}</b>
              {host && (
                <>
                  <span className={"state " + s.state}>
                    {live ? "Live" : closed ? "Closed" : "Ready to start"}
                  </span>
                  {closed && count}
                </>
              )}
            </div>
            <h1>{closed ? "Survey results" : d.title}</h1>
            <p className="intro">{closed ? d.title : d.prompt}</p>
            <div className="cards">
              {d.qs.map((q, i) => {
                const Icon = i === 0 ? BrainCircuit : i === 1 ? ShieldCheck : MessagesSquare
                const heading = (
                  <>
                    <i>
                      <Icon />
                    </i>
                    <div>
                      <small>Question {i + 1}</small>
                      <h2>{q.title}</h2>
                    </div>
                  </>
                )
                const choices = options(q.a).map((a, j) => (
                  <button
                    key={j}
                    disabled={host}
                    aria-pressed={ans[i] === j}
                    onClick={() => {
                      let ar = [...ans]
                      ar[i] = j
                      answer(ar)
                    }}
                  >
                    <b>{"ABC"[j]}</b>
                    {a}
                  </button>
                ))
                return closed ? (
                  <article key={i}>
                    <div className="row">{heading}</div>
                    {outcomes.map((label, j) => {
                      let n = s.counts[i][j],
                        pct = s.n ? Math.round((n * 100) / s.n) : 0
                      return (
                        <div className={"bar color" + j} key={j}>
                          <div>
                            <b>{"ABC"[j]}</b>
                            {label}
                            <strong>{pct}%</strong> ({n})
                          </div>
                          <aside>
                            <div style={{ width: pct + "%" }} />
                          </aside>
                        </div>
                      )
                    })}
                  </article>
                ) : s.join ? (
                  <article key={i}>
                    <div className="row">{heading}</div>
                    <p>{q.body}</p>
                    {choices}
                  </article>
                ) : (
                  <details key={s.id + i}>
                    <summary>
                      <div className="row">
                        {heading}
                        <ChevronDown />
                      </div>
                      <p>{q.body}</p>
                    </summary>
                    {choices}
                  </details>
                )
              })}
            </div>
            {closed && d.takeaway && (
              <blockquote>
                <small>Chapter takeaway</small>
                {d.takeaway}
              </blockquote>
            )}
            {s.join ? (
              <button
                className="primary"
                disabled={busy || !d.qs.every((_, i) => ans[i] != null)}
                onClick={() => call("vote")}
              >
                Submit response
              </button>
            ) : closed ? (
              <div className="actions">
                <button onClick={() => exportResults(s)}>Export CSV</button>
                <button
                  onClick={() => {
                    change("Sessions")
                    showAdmin(true)
                  }}
                >
                  Back to sessions
                </button>
              </div>
            ) : null}
          </section>
          {host && !closed && (
            <aside className="panel">
              <div className="art">
                <svg className="waves" viewBox="0 0 400 500" preserveAspectRatio="none">
                  {Array.from({ length: 38 }, (_, i) => (
                    <path
                      key={i}
                      d={`M-10 ${235 + i * 5} C110 ${260 + i * 7} 240 ${520 - i * 4} 420 ${235 + i * 6}`}
                    />
                  ))}
                </svg>
                <h2>Scan to join</h2>
                <p className="once">One scan for all chapters</p>
                <button className="qr" title="Enlarge QR code" onClick={() => open("Scan to join")}>
                  {qr}
                  <Expand />
                </button>
                <button
                  className="copy"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url)
                      copy(true)
                      setTimeout(() => copy(false), 2000)
                    } catch {
                      prompt("Copy audience link", url)
                    }
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? "Link copied" : "Copy link"}
                </button>
              </div>
              <footer>
                {count}
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => (live ? open("Show results?") : call("start"))}
                >
                  {live ? (
                    <>
                      <ChartColumn />
                      Show results
                    </>
                  ) : (
                    <>
                      <Play fill="currentColor" />
                      Start survey
                    </>
                  )}
                </button>
              </footer>
            </aside>
          )}
        </main>
      )}
      <dialog ref={dialog} className={modal === "Scan to join" ? "large" : ""} onCancel={() => open("")}>
        <div className="row">
          <h2>{modal}</h2>
          <button className="square" aria-label="Close" onClick={() => open("")}>
            <X />
          </button>
        </div>
        {modal === "Scan to join" ? (
          <>
            <QRCodeSVG value={url} size={800} marginSize={4} level="M" fgColor="#10182d" />
            <div className="qrActions">
              <a href={url} target="_blank" rel="noopener">
                Open audience view
              </a>
              <button onClick={downloadQR}>Download QR</button>
            </div>
            {!admin && count}
          </>
        ) : modal === "Show results?" ? (
          <>
            <p>
              This will close voting and display the results for {s.n} response{s.n === 1 ? "" : "s"}.
            </p>
            <button className="primary" disabled={busy} onClick={() => call("close")}>
              Close and show results
            </button>
          </>
        ) : ["New survey", "Edit survey", "Duplicate survey"].includes(modal) ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              call(editing ? "edit" : "create", editing || undefined, edit)
            }}
          >
            <p>Saved changes apply to future sessions.</p>
            {fields(edit, "chapter", "Chapter")}
            {fields(edit, "title", "Survey title")}
            {fields(edit, "prompt", "Prompt")}
            {fields(edit, "takeaway", "Closing takeaway (optional)")}
            {edit.qs.map((q, i) => (
              <fieldset key={i}>
                <legend>Question {i + 1}</legend>
                {fields(q, "title", "Topic", i)}
                {fields(q, "body", "Statement", i)}
                {fields(q, "a", "Choice A", i)}
                <p>B. {options("")[1]}</p>
                <p>C. {options("")[2]}</p>
                {edit.qs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => form({ ...edit, qs: edit.qs.filter((_, j) => j !== i) })}
                  >
                    <Trash2 />
                    Remove
                  </button>
                )}
              </fieldset>
            ))}
            {edit.qs.length < 12 && (
              <button type="button" onClick={() => form({ ...edit, qs: [...edit.qs, { ...blank }] })}>
                <Plus />
                Add question
              </button>
            )}
            <button className="primary" disabled={busy}>
              {editing ? "Save changes" : "Create survey"}
            </button>
          </form>
        ) : null}
        {err && <p>{err}</p>}
      </dialog>
    </>
  )
}
