# ADR-010: The task record is kept whole

- Status: Accepted
- Date: 2026-12-29
- Phase: 0.6

## Context

ADR-001 decision 4 says: "One file, `~/.claude/cost-guard/ledger.jsonl`, is the
durable per-task record." Every report, export, weekly notice and receipt is
built from it.

Claude Code offers a mod no write that adds to the end of a file. A finished
task is logged by reading the ledger and writing it back with one more line.
Until 0.6.0 that lost tasks in three ways:

- Two sessions finishing tasks together each wrote back their own copy, and one
  copy did not have the other's line.
- A ledger that could not be read was taken for an empty one, and written back
  holding only the new line.
- Past 3 MB the ledger was copied over `ledger.jsonl.old`, replacing what was
  there. Tasks older than two files' worth were gone for good, and everything
  that read the record read the current file alone, so it said too little just
  after a copy.

Release 0.6.0 fixed all three. In doing so it settled two rules that later work
has to keep, and it made the words "one file" untrue. This ADR records the
rules.

## Decisions

### 1. The record is the ledger and the files it is set aside as

- The durable per-task record is `ledger.jsonl` together with the files it has
  been set aside as when it grew large. This supersedes the words "One file" in
  ADR-001 decision 4. The rest of that decision stands: the record is local, per
  task, and kept until the person removes it.
- A file is set aside whole and is not written again.
- How those files are named, and when a ledger is set aside, are not part of
  this decision. Today it is past 3 MB, under a name that says when. The file
  earlier releases kept as `ledger.jsonl.old` is read as the oldest of them.

### 2. Everything that reads the record reads all of it, in one place

- One function reads the record: every file of it, oldest first. The report, the
  exports, the weekly notice and the receipt go through it.
- Nothing else reads `ledger.jsonl` by itself. A reader that did would be right
  until the ledger was next set aside, and then say too little without any sign
  of it.
- A reader that needs only recent tasks may one day skip older files. It does
  that inside the one function, not around it.

### 3. A line already written is never put at risk for a new one

- A line is written on the condition that nobody has written the file since it
  was read. A miss is tried again.
- Where the write cannot be made safely, the new line is given up: the ledger
  cannot be read, or other writers win every try. The ledger is left as it is.
- A ledger is set aside by a move that replaces nothing: the new name is created
  first, which one session alone can do for any one name. Two sessions setting
  it aside in the same second are one move. A second apart, the later one may
  set aside the fresh ledger the earlier one started, as a small file of its
  own. No line is lost either way.
- A task that could not be logged is said to the person. Reports are built from
  the record, so a gap in it is not hidden.

## Consequences

- A task can go unlogged. That is the price of decision 3, and the choice is
  deliberate: one task missing from the reports is better than a record that can
  lose many. The day's and the period's totals are kept apart from the ledger
  and still count it.
- The ledger is still read and written whole for each finished task, up to 3 MB.
  If Claude Code gains a write that appends, it replaces the read and write back
  and changes nothing here.
- The protection in decision 3 is between sessions of Cost Guard, which all
  write on that condition. An editor or another tool writing the ledger at the
  same moment is not covered. Nor is a file system that cannot say what version
  a file stands at: the write is then made plainly.
- Reading the record takes longer as files are set aside, since every reader
  reads every file. A file is a few thousand tasks.
- Files set aside are kept until the person deletes them, and each holds the
  openings of prompts as the ledger does. `SECURITY_AND_PRIVACY.md` lists them.
- A change to how the files are named or divided, such as one file a month,
  needs no new ADR while it keeps to these three decisions. A command that
  removes old tasks is a removal the person asks for, which decision 3 does not
  forbid; it must still leave every line it was not asked to remove.
- Each of these is verified by a hook test only, against files that carry a
  version as the engine's do. Two live sessions writing together has not been
  tried.
