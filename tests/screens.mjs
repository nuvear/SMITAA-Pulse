// Exercise the dashboard's server-rendered markup and aggregate export without a browser.
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import ts from "typescript"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
const require = createRequire(import.meta.url)
function compile(name, modules = {}) {
  const text = readFileSync("app/" + name, "utf8")
  const compiled = ts.transpileModule(text, {
    fileName: name,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  })
  const exports = {}
  new Function("exports", "require", compiled.outputText)(exports, (path) => modules[path] ?? require(path))
  return exports
}
const shared = compile("shared.ts")
const { Dashboard, resultsCSV } = compile("admin-ui.tsx", { "./shared": shared })
const run = {
  id: "1",
  day: "2026-12-14",
  name: "Test, A",
  state: "closed",
  audience: "a",
  n: 2,
  counts: [
    [1, 1, 0],
    [2, 0, 0],
  ],
  data: shared.first,
}
const rehearsal = { ...run, id: "2", name: "Rehearsal", practice: 1, audience: "b" }
const render = (tab, groups = []) =>
  renderToStaticMarkup(
    createElement(Dashboard, {
      tab,
      initialModel: { loadedTab: tab, list: [run, rehearsal], groups, surveys: [run] },
    }),
  )
assert.match(render("Sessions"), /New session/)
assert.match(render("Sessions", [{ id: "a", name: "Test A", ended: null }]), /End session/)
assert.match(render("Surveys"), /How AI learns/)
const result = render("Results")
assert.ok(result.includes("Test, A") && result.includes("B 50%") && !result.includes("Rehearsal"))
const csv = resultsCSV([run])
assert.equal(csv.split("\r\n").length, 7)
assert.match(csv, /"Test, A","2026-12-14","Audience"/)
assert.ok(!csv.includes("Rehearsal"))
console.log("Dashboard markup and CSV passed")
const past = render("Sessions", [{id:"a",name:"Class",ended:1},{id:"b",name:"Demo",practice:1,ended:2}])
assert.match(past,/Delete all practice sessions \(1\)/)
assert.match(past,/Delete Class on/)
assert.doesNotMatch(render("Sessions",[{id:"a",name:"Current",ended:null,practice:1}]),/Delete Current|Delete all practice/)
assert.match(resultsCSV([rehearsal]),/"Rehearsal"/)
