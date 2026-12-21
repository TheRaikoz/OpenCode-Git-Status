# Git Status for OpenCode Desktop

[Документация на русском](README.ru.md)

A plugin that shows the Git branch and file changes for the active local session in the OpenCode Desktop status bar.

## Features

- See staged, unstaged, and untracked file counts. A file with both staged and unstaged changes appears in both lists.
- See how far the branch is ahead of or behind its upstream using local Git data. The plugin does not run `git fetch`.
- Click a non-zero count to see file names, directories, file-type icons, and added/removed line counts from the OpenCode diff. Select a file to open its diff. A dash means line counts are unavailable.

Click the branch to search and switch local branches. The current branch and branches checked out in other worktrees are marked and unavailable. The plugin checks status again before `git switch`. Staged, modified or untracked files block switching. The plugin does not create branches, stash changes or force a switch.

By default, the plugin checks Git status three seconds after the previous check finishes. It is hidden in remote sessions.

## Status bar settings

In the **Settings → Git Status** sidebar page, choose alignment, row order, wrapping and compact labels. By default, Git uses a separate left-aligned row and hides outside Git repositories. Settings persist across restarts.

The preview uses sample data even outside a repository. Hide the branch, tracking arrows, individual counters or zero file counts. In icons-only mode, hover over the branch icon to see its name. `✓`, `✎` and `+` indicate staged, modified and new files. Each counter supports four theme colors. Choose a refresh delay of 1, 3, 5, 10, 30 or 60 seconds.

- **Automatic** shortens labels and limits branch width below 620 points.
- **Shared row** is an experimental manual mode. At widths of 1280 points or more, Git shifts 26 points toward the adjacent row. Choose a free area on the left, in the center or on the right. Narrower windows use a separate row.

OpenCode does not report adjacent row visibility or available space. If the neighboring row disappears or changes size, Git can cover window content. Choose **Separate row** in those cases. Users of the previous sharing mode must opt in again after updating.

## Screenshots

**Status bar** — the current branch and counts for staged, modified, and new files.

![Git status bar on the feature/dispatch-alerts branch](docs/screenshots/status-bar.png)

**File list** — file-type icons, parent directories, and added and removed line counts.

![List of new files with icons, directories, and line counts](docs/screenshots/file-list.png)

**Diff preview** — select a file to see its changes.

![Diff preview showing the new overdue shipment badge style in orders.css](docs/screenshots/file-diff.png)

## Installation

Requires OpenCode Desktop 2.6.0 (GUI plugin contract 1.21) and Git on `PATH`. Desktop loads the plugin source directly; no build or npm install is needed to use it.

### From npm

Add `@raikoz/opencode-git-status@latest` to `plugins` in your global `opencode.json` or `opencode.jsonc`. If you already use a local checkout of this plugin, replace its `file:` entry. Keep entries for other plugins.

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@raikoz/opencode-git-status@latest"]
}
```

Open a local session in a Git repository. The plugin is listed under **Settings → Extensions → Plugins**. Allow the `process` permission when prompted so it can run `git status`.

### From local source

1. Clone this repository or use **Code → Download ZIP** and extract it.
2. Add the absolute file URL of the repository folder to `plugins` in your global `opencode.json` or `opencode.jsonc`. Keep any existing entries. Example for Windows:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["file:///C:/Projects/OpenCode-Git-Status"]
}
```

   On Linux or macOS, use a file URL such as `file:///home/user/projects/OpenCode-Git-Status`.

3. Open a local session in a Git repository. The plugin is listed under **Settings → Extensions → Plugins**. Allow the `process` permission when prompted so it can run `git status`.

## Development

Use Node.js 24 and run:

```sh
npm ci --legacy-peer-deps
npm run build
npm test
```

GitHub Actions runs these checks on Windows and Linux.

## Releases

Keep the version in `package.json`, `package-lock.json`, and `src/plugin.toml` in sync. Push the release commit, then push a matching tag such as `v0.2.1` in a separate command. After CI passes on Windows and Linux, GitHub Actions creates a GitHub Release and publishes the package to npm. The GitHub Release's **Source code (zip)** archive can also be used for installation.

Before the first automated release, configure a [Trusted Publisher](https://docs.npmjs.com/trusted-publishers/) in the npm package settings: select **GitHub Actions**, enter owner `TheRaikoz`, repository `OpenCode-Git-Status`, and workflow filename `ci.yml`, leave the environment name blank, and enable **Allow npm publish**. No npm token is needed in GitHub. Publish within two days of adding the trust configuration so npm can validate it.

## License

[MIT](LICENSE)
