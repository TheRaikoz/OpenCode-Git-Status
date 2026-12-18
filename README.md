# Git Status for OpenCode Desktop

[Документация на русском](README.ru.md)

A plugin that shows the Git branch and file changes for the active local session in the OpenCode Desktop status bar.

## Features

- See staged, unstaged, and untracked file counts. A file with both staged and unstaged changes appears in both lists.
- See how far the branch is ahead of or behind its upstream using local Git data. The plugin does not run `git fetch`.
- Click a non-zero count to see file names, directories, file-type icons, and added/removed line counts from the OpenCode diff. Select a file to open its diff. A dash means line counts are unavailable.

The plugin checks Git status every three seconds after the previous check finishes. It is hidden in remote sessions and outside Git repositories.

## Installation

Requires OpenCode Desktop 2.6.0 (GUI plugin contract 1.21) and Git on `PATH`. Desktop loads the plugin source directly; no build or npm install is needed to use it.

### From npm

After the first package release, add `@raikoz/opencode-git-status@latest` to `plugins` in your global `opencode.json` or `opencode.jsonc`. Keep any existing entries.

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

To publish a GitHub release, keep the version in `package.json`, `package-lock.json`, and `src/plugin.toml` in sync, then push a matching tag such as `v0.2.0`. After both CI jobs pass, GitHub Actions creates the release with generated notes. The **Source code (zip)** archive can be used for installation.

To publish the same version to npm, check out the release tag. Sign in with `npm login --registry=https://registry.npmjs.org/`, inspect the package with `npm pack --dry-run`, then run `npm publish`. The package is configured for public access. GitHub Releases and npm publishing are separate.

## License

[MIT](LICENSE)
