const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const { readGitStatus } = require("./git")

const FILE_ROW_HEIGHT = 42
const FILE_ROW_GAP = 4
const FILE_LIST_MAX_HEIGHT = 420

module.exports = plugin.defineWindow((ctx) => {
  const { Sessions, Server, Process, Dialog, Diff, I18n } = ctx.services
  const changed = ctx.CreateSignal()
  const t = (key) => I18n.T(key)
  let generation = 0
  let timer
  let status = null
  let failure = ""
  let selection = null

  function dismissFiles() {
    const previous = selection
    selection = null
    previous?.diff.Close()
    changed.Fire()
  }

  function reset() {
    const token = ++generation
    clearTimeout(timer)
    status = null
    failure = ""
    if (Dialog.IsOpen("files") || Dialog.IsOpen("preview")) Dialog.Close()
    dismissFiles()
    const session = Sessions.Routed()
    if (!session || !Server.IsLocal()) return

    async function refresh() {
      if (token !== generation) return
      if (Sessions.Routed()?.id !== session.id || !Server.IsLocal()) return reset()
      let next = null
      let error = ""
      try {
        next = await readGitStatus(Process, session.directory)
      } catch (reason) {
        error = String(reason)
      }
      if (token !== generation) return
      status = next
      failure = error
      changed.Fire()
      timer = setTimeout(refresh, 3000)
    }
    task.spawn(refresh)
  }

  ctx.AddSlot({
    id: "status",
    at: "window.bottom",
    render: (view) => view.Memo("git", changed.Version(), () => {
      if (failure) return ui.text(t("unavailable"), { help: failure, size: 12 })
      if (!status) return null
      const { branch, tracking } = status
      return ui.row({ align: "center", gap: 8, px: 12, pb: 4, h: 26 }, [
        ui.row({
          align: "center", gap: 5, px: 6, py: 2, radius: 5,
          fill: "surface-1", help: branch, shrink: true,
        }, [
          ui.icon("branch", { size: 14, color: "text-interactive" }),
          ui.text(branch, { size: 12, weight: 550, color: "text-base", maxW: 250, truncate: true }),
        ]),
        tracking && ui.row({ gap: 5, help: tracking.upstream }, [
          ui.text(`↑${tracking.ahead}`, { size: 12, color: tracking.ahead ? "text-interactive" : "text-weak" }),
          ui.text(`↓${tracking.behind}`, { size: 12, color: tracking.behind ? "text-interactive" : "text-weak" }),
        ]),
        .../** @type {const} */ ([
          { kind: "staged", color: "status-success", fill: "status-success-bg" },
          { kind: "modified", color: "status-warning", fill: "status-warning-bg" },
          { kind: "untracked", color: "status-info", fill: "status-info-bg" },
        ]).map(({ kind, color, fill }) => {
          const files = status[kind]
          const active = files.length > 0
          return ui.row({
            align: "center", gap: 2, px: 3, py: 1, radius: 4,
            role: active ? "button" : undefined, focusable: active,
            hover: active ? "surface-1" : undefined,
            cursor: active ? "pointer" : "default",
            onPress: active ? view.Handler(() => {
              const session = Sessions.Routed()
              if (!session || !Server.IsLocal()) return
              if (selection) dismissFiles()
              const diff = Diff.Open({ sessionId: session.id, source: "git" })
              selection = { kind, files, branch, diff, path: null }
              diff.Changed.Connect(() => {
                if (selection?.diff === diff) changed.Fire()
              })
              changed.Fire()
              Dialog.Open("files")
            }) : undefined,
          }, [
            ui.text(t(kind), { size: 12, color: "text-base" }),
            ui.row({ px: 4, radius: 4, fill: active ? fill : undefined }, [
              ui.text(String(files.length), { size: 12, weight: 550, color: active ? color : "text-weak" }),
            ]),
          ])
        }),
      ])
    }),
  })

  ctx.AddDialog({
    id: "files",
    title: "Git",
    size: "tall",
    onDismiss: dismissFiles,
    render: (view) => view.Memo("files", changed.Version(), () => {
      if (!selection) return null
      const { kind, files, branch, diff } = selection
      const heading = `${branch} · ${t(kind)} (${files.length})`
      const diffState = diff.Status()
      const stats = new Map((diffState === "ready" ? diff.Files() : []).map((file) => [file.path, file]))
      const statsUnavailable = diffState === "loading" ? t("loading") : diff.Error() || t("missing")
      const listHeight = files.length * FILE_ROW_HEIGHT + (files.length - 1) * FILE_ROW_GAP
      return ui.col({ w: "full", shrink: true, minH: 0, gap: 8, pad: 12 }, [
        ui.text(heading, { truncate: true, help: heading }),
        ui.virtualList({
          count: files.length, estimatedRowHeight: FILE_ROW_HEIGHT, gap: FILE_ROW_GAP,
          h: Math.min(listHeight, FILE_LIST_MAX_HEIGHT),
          w: "full", shrink: true, minH: 0,
          version: changed.Version(),
          renderRow: (index) => {
            const path = files[index]
            const separator = path.lastIndexOf("/")
            const name = path.slice(separator + 1)
            const directory = path.slice(0, separator + 1)
            const lines = stats.get(path)
            return ui.row({
              w: "full", h: FILE_ROW_HEIGHT, align: "center", gap: 8, px: 8, radius: 4,
              role: "button", focusable: true, label: path, help: path,
              fill: "surface-1", hover: "surface-2", cursor: "pointer",
              onPress: view.Handler(() => {
                if (selection?.diff !== diff) return
                selection.path = path
                changed.Fire()
                Dialog.Open("preview")
              }),
            }, [
              ui.icon(`file:${name}`, { size: 16 }),
              ui.col({ grow: 1, shrink: true, minW: 0 }, [
                ui.text(name, { weight: 550, truncate: true }),
                directory && ui.text(directory, { size: 11, color: "text-weak", truncate: true }),
              ]),
              lines ? ui.row({ gap: 8 }, [
                ui.text(`+${lines.added}`, { size: 12, color: "status-success", tabular: true, minW: 34, textAlign: "end" }),
                ui.text(`−${lines.removed}`, { size: 12, color: "status-danger", tabular: true, minW: 34, textAlign: "end" }),
              ]) : ui.text("—", { color: "text-weak", help: statsUnavailable }),
            ])
          },
        }),
      ])
    }),
  })

  ctx.AddDialog({
    id: "preview",
    title: "Git",
    size: "large",
    onDismiss: dismissFiles,
    render: (view) => view.Memo("preview", changed.Version(), () => {
      if (!selection?.path) return null
      const { kind, path, diff } = selection
      const state = diff.Status()
      const found = state === "ready" && diff.Files().some((file) => file.path === path)
      return ui.col({ w: "full", h: "full", gap: 8, pad: 12 }, [
        ui.row({ align: "center", gap: 8 }, [
          ui.button({
            text: `← ${t(kind)}`, size: "small",
            onPress: view.Handler(() => Dialog.Open("files")),
          }),
          ui.text(path, { truncate: true, shrink: true, minW: 0, help: path }),
        ]),
        found ? ui.diffView({ diff, file: path, mode: Diff.Mode(), w: "full", grow: 1, shrink: true, minH: 0 })
          : ui.text(state === "loading" ? t("loading") : diff.Error() || t("missing")),
      ])
    }),
  })

  Sessions.RoutedChanged.Connect(reset)
  Server.Connected.Connect(reset)
  reset()
})
