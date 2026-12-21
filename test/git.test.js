const test = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { runInNewContext } = require("node:vm")
const git = require("../src/git")

test("статус, переименование, конфликт и расхождение веток", () => {
  const status = git.parseStatus([
    "# branch.head main", "# branch.upstream origin/main", "# branch.ab +2 -1",
    "1 MM N... 1 1 1 a b два слова", "2 R. N... 1 1 1 a b R100 new", "? old",
    "u UU N... 1 1 1 1 a b c conflict", "? new file", "",
  ].join("\0"))
  assert.deepEqual(status, {
    branch: "main", tracking: { upstream: "origin/main", ahead: 2, behind: 1 },
    staged: ["new", "два слова"], modified: ["conflict", "два слова"], untracked: ["new file"],
  })
})

test("локальные ветки: текущая, занятая и доступная", async () => {
  const rows = await git.localBranches({ RunAsync: async ({ args }) => {
    assert.equal(args.at(-1), "refs/heads/")
    return { ok: true, stdout: "*\tmain\tbusy\n \twork\tbusy\n \tfix/ошибка\t\n" }
  } }, "/repo")
  assert.deepEqual(rows, [
    { name: "main", current: true, busy: false },
    { name: "work", current: false, busy: true },
    { name: "fix/ошибка", current: false, busy: false },
  ])
  for (const row of rows.slice(0, 2)) assert.equal(await git.switchBranch({}, "/repo", row, () => true), "blocked")
})

test("перед переключением проверяются изменения, ошибки статуса и актуальность сессии", async () => {
  const calls = []
  let check
  const proc = { RunAsync: async ({ args }) => {
    calls.push(args.slice(5))
    return check
  } }
  const run = (active = true) => git.switchBranch(proc, "/repo", { name: "fix/test" }, () => active)
  for (const stdout of ["?? new\0", "M  staged\0", " M modified\0", "UU conflict\0"]) {
    check = { ok: true, stdout }
    assert.equal(await run(), "dirty")
  }
  check = { ok: false, stderr: "failed" }
  await assert.rejects(run(), /failed/)
  check = { ok: true, stdout: "" }
  assert.equal(await run(false), "cancelled")
  assert.ok(calls.every(args => args[0] === "status" && args.includes("--untracked-files=all")))
  assert.equal(await run(), "switched")
  assert.deepEqual(calls.at(-1), ["switch", "--no-guess", "--no-overwrite-ignore", "--", "fix/test"])
})

test("отдельный HEAD без отслеживаемой ветки", () => {
  const status = git.parseStatus("# branch.oid abcdef1234\0# branch.head (detached)\0")
  assert.equal(status.branch, "HEAD (abcdef1)")
  assert.equal(status.tracking, null)
})

test("вне репозитория строка скрыта, ошибки запуска не скрываются", async () => {
  const run = (stderr) => git.readGitStatus({ RunAsync: async () => ({ ok: false, stderr }) }, "/repo")
  assert.equal(await run("fatal: not a git repository"), null)
  await assert.rejects(run("Git unavailable"), /Git unavailable/)
})

test("нижняя строка, список, сравнение и смена сессии во время запроса", async () => {
  const jobs = []
  const dialogs = {}
  let settingsPage
  const stored = { placement: "shared" }
  let slot, activeDialog, reroute, tick, finish, diffChanged, delayMs
  let query = ""
  const editor = { Text: () => query, SetText: (text) => { query = text }, Changed: { Connect() {} } }
  let diffStatus = "ready"
  let openedDiffs = 0
  let closedDiffs = 0
  let local = true
  const ui = {
    select: (props) => props, switch: (props) => props, field: (props) => props,
    settingsList: (_, rows) => rows, settingsRow: (entry, control) => ({ ...entry, control }),
    text: (text, props) => ({ text, ...props }), icon: (name) => name,
    button: (props) => props, row: (props, items) => ({ ...props, items }),
    col: (props, items) => ({ ...props, items }), virtualList: (props) => props, diffView: (props) => props,
  }
  const modules = { "@opencode/plugin": { defineWindow: (fn) => fn }, "@opencode/ui": ui, "./git": git }
  const entry = { exports: {} }
  runInNewContext(readFileSync("src/init.js", "utf8"), {
    module: entry, require: (id) => modules[id], task: { spawn: (fn) => jobs.push(fn()) },
    clearTimeout: () => {}, setTimeout: (fn, delay) => { delayMs = delay; tick = fn },
  })
  const view = { Memo: (_, version, build) => build(), Handler: (fn) => fn }
  const services = {
    Store: { Value(id, initial) {
      const callbacks = []
      return {
        Get: () => stored[id] ?? initial,
        Set(value) { stored[id] = value; callbacks.forEach((fn) => fn(value)) },
        Changed: { Connect: (fn) => callbacks.push(fn) },
      }
    } },
    Sessions: { Routed: () => ({ id: "1", directory: "D:\\my repo" }), RoutedChanged: { Connect: (fn) => { reroute = fn } } },
    Server: { IsLocal: () => local, Connected: { Connect() {} } },
    Dialog: {
      IsOpen: (id) => activeDialog === id,
      Open: (id) => {
        assert.ok(dialogs[id])
        activeDialog = id
      },
      Close: () => { activeDialog = undefined },
    },
    I18n: { T: (key) => key },
    Process: { RunAsync: async (spec) => {
      assert.equal(spec.args[4], "D:\\my repo")
      const modified = Array.from({ length: 20 }, (_, index) => `1 .M N... 1 1 1 a b src/changed-${index}.txt`)
      return { ok: true, stdout: ["# branch.head main", "? demo.txt", ...modified, ""].join("\0") }
    } },
    Diff: {
      Open: () => {
        openedDiffs++
        return {
          Status: () => diffStatus, Error: () => null,
          Files: () => [
            { path: "demo.txt", added: 5, removed: 0 },
            { path: "src/changed-0.txt", added: 12, removed: 3 },
          ],
          Changed: { Connect: (fn) => { diffChanged = fn } },
          Close() { closedDiffs++ },
        }
      },
      Mode: () => "split",
    },
  }
  entry.exports({
    services, CreateSignal: () => ({ Fire() {}, Version: () => 1 }), CreateEditor: () => editor,
    AddSettingsPage: (spec) => { settingsPage = spec; return { Refresh() {} } },
    AddSlot: (spec) => {
      assert.equal(slot, undefined)
      slot = spec
      return { Withdraw() { slot = undefined } }
    },
    AddDialog: (spec) => { dialogs[spec.id] = spec },
  })
  await jobs[0]
  assert.equal(slot.at, "window.bottom")
  const bar = (width = 1600) => slot.render(view, { width })
  assert.equal(settingsPage.title, "Git Status")
  assert.equal(settingsPage.page, undefined)
  const page = () => settingsPage.render(view).items
  const fields = () => page().slice(2).flat()
  assert.equal(fields().length, 17)
  assert.equal(stored.placement, "separate")
  const change = (id, value) => fields().find(row => row.id === id).control.onChange(
    typeof value === "boolean" ? { checked: value } : { value })
  assert.equal(bar().justify, "start")
  assert.equal(bar().wrap, true)
  assert.ok(slot.order < 0)
  const row = bar().items
  assert.equal(row[0].items[0], "branch")
  assert.equal(row[0].items[1].text, "main")
  assert.equal(row[2].onPress, undefined)
  assert.equal(row[2].items[1].items[0].text, "0")
  assert.equal(row[4].items[0].text, "untracked")
  assert.equal(row[4].items[1].fill, "status-info-bg")
  assert.equal(row[4].items[1].items[0].text, "1")
  row[3].onPress()
  assert.equal(activeDialog, "files")
  assert.equal(dialogs.files.size, "tall")
  const modifiedList = dialogs.files.render(view).items[1]
  assert.equal(modifiedList.count, 20)
  assert.ok(modifiedList.h < modifiedList.count * modifiedList.estimatedRowHeight)
  const [icon, label, counts] = modifiedList.renderRow(0).items
  assert.equal(icon, "file:changed-0.txt")
  assert.equal(label.items[0].text, "changed-0.txt")
  assert.equal(label.items[1].text, "src/")
  assert.equal(counts.items[0].text, "+12")
  assert.equal(counts.items[1].text, "−3")
  assert.equal(modifiedList.renderRow(1).items[2].text, "—")

  diffStatus = "loading"
  row[4].onPress()
  const newList = dialogs.files.render(view).items[1]
  assert.equal(newList.h, newList.estimatedRowHeight)
  assert.equal(newList.renderRow(0).items[2].help, "loading")
  diffStatus = "ready"
  diffChanged()
  const loadedRow = dialogs.files.render(view).items[1].renderRow(0)
  assert.equal(loadedRow.items[2].items[0].text, "+5")
  assert.equal(loadedRow.items[2].items[1].text, "−0")
  loadedRow.onPress()
  assert.equal(activeDialog, "preview")
  const preview = dialogs.preview.render(view)
  assert.equal(preview.h, "full")
  assert.equal(preview.items[1].file, "demo.txt")
  assert.equal(preview.items[1].grow, 1)
  preview.items[0].items[0].onPress()
  assert.equal(closedDiffs, 1)
  assert.equal(openedDiffs, 2)
  assert.equal(activeDialog, "files")
  assert.equal(dialogs.files.render(view).items[0].text, "main · untracked (1)")
  dialogs.files.render(view).items[1].renderRow(0).onPress()
  services.Process.RunAsync = () => new Promise((resolve) => { finish = resolve })
  const pending = tick()
  local = false
  reroute()
  assert.equal(activeDialog, undefined)
  assert.equal(closedDiffs, 2)
  finish({ ok: true, stdout: "# branch.head stale\0" })
  await pending
  assert.equal(bar(), null)
  assert.equal(jobs.length, 1)

  local = true
  services.Process.RunAsync = async () => ({ ok: false, stderr: "fatal: not a git repository" })
  reroute()
  await jobs[1]
  assert.equal(bar(), null)
  change("hideOutside", false)
  assert.equal(bar().items[0].text, "outside")

  services.Process.RunAsync = async () => ({ ok: true, stdout: "# branch.head main\0" })
  await tick()
  change("placement", "auto")
  assert.equal(bar(500).items[2].items[0].text, "stagedShort")
  assert.equal(bar().items[2].items[0].text, "staged")
  change("compact", true)
  assert.equal(bar().items[2].items[0].text, "stagedShort")
  change("wrap", false)
  assert.equal(bar().wrap, false)
  change("placement", "overlay")
  assert.equal(bar().ml, 0)
  assert.equal(bar(900).w, "full")
  assert.equal(bar().mb, -26)
  change("order", "below")
  assert.ok(slot.order > 0)
  assert.equal(bar().mt, -26)
  assert.equal(bar().w, 800)
  change("alignment", "center")
  assert.equal(bar().ml, 400)
  change("alignment", "end")
  assert.equal(bar().justify, "end")
  assert.equal(bar().ml, 800)
  change("placement", "separate")
  assert.equal(bar().w, "full")
  assert.equal(bar().mt, undefined)
  assert.equal(bar().ml, undefined)
  assert.equal(delayMs, 3000)
  for (const seconds of [1, 3, 5, 10, 30, 60]) {
    change("interval", String(seconds))
    assert.equal(delayMs, seconds * 1000)
  }
  change("interval", "0")
  assert.equal(delayMs, 60000)
  change("hideZeros", true)
  assert.equal(bar().items.length, 2)
  change("showBranch", false)
  assert.equal(bar(), null)
  change("showBranch", true)
  change("iconsOnly", true)
  change("modifiedColor", "red")
  const sample = page()[1].items
  assert.equal(sample[0].onPress, undefined)
  assert.equal(sample[0].items[1], false)
  assert.equal(sample[3].items[0].text, "✎")
  assert.equal(sample[3].items[1].fill, "status-danger-bg")
  assert.equal(sample[3].onPress, undefined)
  change("showModified", false)
  assert.equal(page()[1].items.length, 4)

  services.Process.RunAsync = async ({ args }) => {
    if (args[5] === "for-each-ref") return { ok: true, stdout: "*\tmain\tbusy\n \tother\tbusy\n \tfix/Test\t\n" }
    assert.equal(args[5], "status")
    return { ok: true, stdout: "?? new\0" }
  }
  await bar().items[0].onPress()
  assert.equal(activeDialog, "branches")
  const picker = () => dialogs.branches.render(view).items
  assert.equal(picker()[2].renderRow(0).onPress, undefined)
  assert.equal(picker()[2].renderRow(1).onPress, undefined)
  editor.SetText("TEST")
  assert.equal(picker()[2].count, 1)
  await picker()[2].renderRow(0).onPress()
  assert.equal(picker()[1].text, "dirty")
  assert.equal(picker()[1].wrap, true)
  assert.equal(picker()[1].w, "full")
})
