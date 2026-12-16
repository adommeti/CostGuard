# ADR-005: Reporting data, files for other tools, and notices

- Status: Accepted
- Date: 2026-12-16
- Phase: 0.5

## Context

Up to 0.4 Cost Guard reported by day and by kind of task, kept one hard-coded
price table, and spoke only inside the terminal. Other cost tools report by
project and by cache use, read prices from a table the person can correct, and
write files other tools can read. People who leave a long task running also miss
a pause question until they come back.

Three of these touch contracts in ADR-001: where figures come from, what is
stored, and the rule against network requests.

## Decisions

### 1. The ledger row is a supported format

- Each row gains optional fields: the project folder, cache token counts, and
  two rough dollar figures for the cache.
- A field is only ever added as optional. Exports carry a `schema` number, which
  rises if a field changes meaning or goes away.
- The project is the folder the session was started in, as the engine reports
  it. The full path is stored; only the folder's name is shown.

### 2. Cache dollars come from the price table, and say so

- Live cost stays the session's figure (ADR-001, decision 1).
- "Saved" and "extra" for the cache are computed from `pricing.ts`, for every
  request of a task, and only for models the table knows. They are labelled
  rough wherever shown.

### 3. Prices are corrected by a local file

- `~/.claude/cost-guard/prices.json`, read at session start, tried before the
  built-in table.
- A shared price list fetched from the network was not adopted: it needs the
  network, and a tool that guards spending should not depend on a file it does
  not control.
- A file was chosen over a `/spend set` setting because a price table is a list
  a person pastes and edits whole.
- Ratios between model families are taken from the table, not written as
  separate constants.

### 4. Notices use the engine, not the network

- With `notify` on, Cost Guard calls the engine's own notification when a task
  waits at a limit or a budget or plan window passes 80%.
- A webhook was considered and not built. The engine's notification serves the
  same need without a network request, a stored address, or a change to ADR-001
  decision 3, which stands.
- Off by default, in keeping with "quiet by default".

### 5. Plan limits inform and never pause

- On a subscription basis the fullest plan window is read after each request. At
  80% it is said once for each window.
- No pause question: Cost Guard cannot raise a plan limit, so the question would
  have no useful answer.

### 6. The checks run on a pinned CLI

- The Claude Code CLI is a pinned development dependency, updated by Dependabot.
  This replaces installing the latest CLI on each CI run. The mod itself still
  has no dependencies.

## Consequences

- The ledger and exports now hold folder paths. `SECURITY_AND_PRIVACY.md` says
  so.
- Cache dollars can be wrong where the price table is wrong, and "extra" is low
  where one-hour cache writes are used.
- A notice reaches only where the engine's notifications reach. Someone away
  from the computer is not told. If that need proves real, a webhook needs a new
  ADR that supersedes ADR-001 decision 3.
- A plan window filled from another device is seen at the next request, not
  before.
- CI can pass on a CLI version that users have moved past, for up to a week.
- The manifest states the oldest Claude Code version the mod has been run on,
  2.1.348. It may work on older versions; none was tried.
