async function readGitStatus(processes, directory) {
  if (!/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(directory)) return null
  const result = await processes.RunAsync({
    program: "git",
    args: [
      "--no-optional-locks", "-c", "core.fsmonitor=false", "-C", directory,
      "status", "--porcelain=v2", "--branch", "--ahead-behind", "-z", "--untracked-files=all",
    ],
    env: { LC_ALL: "C" },
    encoding: "utf8",
    timeout: 5,
  })
  if (result.ok) return parseStatus(result.stdout)
  if (result.stderr.startsWith("fatal: not a git repository")) return null
  throw new Error(result.error || result.stderr || "git status")
}

function parseStatus(output) {
  let branch = ""
  let commit = ""
  let upstream = ""
  let divergence = null
  const staged = []
  const modified = []
  const untracked = []

  const records = output.split("\0")
  for (let index = 0; index < records.length; index++) {
    const record = records[index]
    if (record.startsWith("# branch.head ")) branch = record.slice("# branch.head ".length)
    if (record.startsWith("# branch.oid ")) commit = record.slice("# branch.oid ".length)
    if (record.startsWith("# branch.upstream ")) upstream = record.slice("# branch.upstream ".length)
    const ab = /^# branch\.ab \+(\d+) -(\d+)$/.exec(record)
    if (ab) divergence = { ahead: Number(ab[1]), behind: Number(ab[2]) }

    switch (record[0]) {
      case "1":
      case "2": {
        const renamed = record[0] === "2"
        const path = pathAfterFields(record, renamed ? 9 : 8)
        if (renamed) index++ // The next NUL-delimited entry is the original path.
        if (record[2] !== ".") staged.push(path)
        if (record[3] !== ".") modified.push(path)
        break
      }
      case "u":
        modified.push(pathAfterFields(record, 10))
        break
      case "?":
        untracked.push(record.slice(2))
        break
    }
  }

  return {
    branch: branch === "(detached)" ? `HEAD (${commit.slice(0, 7)})` : branch,
    tracking: upstream && divergence ? { upstream, ...divergence } : null,
    staged: staged.sort(),
    modified: modified.sort(),
    untracked: untracked.sort(),
  }
}

function pathAfterFields(record, count) {
  const metadata = record.split(" ", count).join(" ")
  return record.slice(metadata.length + 1)
}

module.exports = { readGitStatus, parseStatus }
