# Development Guide

How to run Cost Guard from its folder, check a change, and find your way around
the code. `CONTRIBUTING.md` covers the rules; this covers the mechanics.

## Prerequisites

- Claude Code, a current version.
- Node.js 22 and npm.
- Git. On Windows, line endings are handled by `.gitattributes`; no setting is
  needed.

```sh
git clone https://github.com/adommeti/CostGuard.git
cd CostGuard
npm ci
```

## Running locally

Start Claude Code with the folder as a plugin directory:

```sh
claude --plugin-dir .
```

The mod loads from the folder and reloads at the end of any turn in which a file
changed. A reload runs `register` and `session.start` again; session state and
the plugin store are kept, and the module's own variables start over.

A copy run from its folder keeps its own plugin store: its own settings, daily
totals, budgets and learned history, starting from the defaults. It shares the
files in `~/.claude/cost-guard/` with the installed copy, the ledger among them.
So a report from the folder copy can show a week of tasks from the ledger beside
daily totals near zero. That is the two stores, not a fault.

If the installed copy of Cost Guard is also enabled, disable it first so the two
do not both run:

```
/plugin disable cost-guard@cost-guard
```

When Claude Code loads the mod it writes the engine's type definitions to
`.claude-plugin/types/`. That folder is ignored by git and regenerated on each
machine. `tsconfig.json` extends the `tsconfig.json` inside it, so an editor
resolves `'claude-code'` imports only after the mod has loaded once.

A failed hook prints one dim line in the transcript naming the plugin, the event
and the reason. `claude --debug` logs every occurrence.

## Checks

```sh
npm run check
```

runs, in order:

| Script         | Command                             | What it proves                                         |
| -------------- | ----------------------------------- | ------------------------------------------------------ |
| `format:check` | `prettier --check .`                | Formatting                                             |
| `validate`     | `claude plugin validate --strict .` | Manifest, marketplace file, type check, state contract |
| `test`         | `claude plugin test .`              | The hook tests                                         |

`npm run format` rewrites files in place.

`claude plugin test` runs every `*.test.ts` and `*.test.tsx` under the folder
and has no filter option. To run one test while working on it, temporarily
comment out the others; do not commit that.

## Writing a test

Tests of the hooks live in `hooks/register.test.tsx` and import from
`'claude-code/testing'`. A function that needs no engine (a price, a total, an
estimate) is tested directly in `hooks/pure.test.ts`, with the working of each
expected figure in a comment. Each test receives `$` (the engine interface) and
`on` (to register test hooks that stand in for the engine).

```tsx
test("a daily budget pauses and asks", async ($, on) => {
  const w = world(on, ["Stop"]); // answers for the question dialog, in order
  w.store.config = { dailyBudget: 2 };
  await $.turn.start({ turnId: "t1", text: "tidy the imports" });
  await step($, 0); // one model request: +$1.20
  // ...
});
```

- `world(on, answers)` mocks the clock, session cost, store, question dialog and
  model requests, and returns what it recorded.
- `step($, index)` drives one model request through the `turn.step` hook and
  collects any text the hook yielded.
- To mock the small model, add `on("model.complete", …)` returning
  `{ value: { isAnswered, text, usage } }`.
- The question dialog is a `tool.call` of `AskUserQuestion` in tests, not a
  `ui.ask` event.

## Tuning knobs

Constants a change is likely to touch, all in `hooks/`:

| Constant                                                                                  | File                                                 | Meaning                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DEFAULTS`                                                                                | `config.ts`                                          | Every setting's default                                                                                                                                                                        |
| `STARTER`                                                                                 | `history.ts`                                         | Starter estimates by kind                                                                                                                                                                      |
| `SIZE_FACTOR`, `TIER_FACTOR`                                                              | `history.ts`                                         | Scaling by size and model family                                                                                                                                                               |
| `STARTER_STEPS`, `RECENT_DAYS`, `RECENT_ENOUGH`                                           | `history.ts`                                         | How many requests a task of each size is taken to make; how far back estimates prefer to look, and how many tasks make that enough                                                             |
| `TABLE`, `CURRENT`, `LONG`                                                                | `pricing.ts`                                         | Per-model list prices; the model that stands for each family in price ratios; prices that depend on a prompt's length                                                                          |
| `FAST`, `WRITE_5M`, `WRITE_1H`, `EFFORT_KEEPS_CACHE`, `FALLBACK_NAME`, `TABLE_DATE`       | `pricing.ts`                                         | Fast-mode prices; what a cache write costs for each lifetime; the models a change of effort keeps the cache on; what an unknown model is priced as, by name; the day the list was last checked |
| `REVIEWED`, `SMALL_TASK_EFFORT`, `ENOUGH_EFFORT`, `EFFORT_SWITCH_SHARE`, `SUBAGENT_SHARE` | `guidance.ts`                                        | The day and models the tips were written for; how much effort a task needs; when a switch is worth suggesting; when subagents are worth a word                                                 |
| `PROFILES`, `PROPOSAL_PROMPTS`, `PROPOSAL_OPENING`, `PROPOSAL_MAX_USD`                    | `guidance.ts`                                        | What each profile sets; how many past prompts a proposal may send, how much of each, and what it may cost                                                                                      |
| `COMPACT_CTX`, `COMPACT_SHARE`, `REREAD_NOTE_USD`, `REREAD_NOTE_SHARE`                    | `guidance.ts`                                        | When the note about re-reading a long chat is raised, and when the band names what re-reading costs                                                                                            |
| `HANDOFF`, `WRAP_UP_REQUESTS`                                                             | `register.tsx`                                       | The name of the note left for a task that met a limit with nobody there; how many requests a task asked to wrap up may make                                                                    |
| `LAPSE_CTX`                                                                               | `register.tsx`                                       | How long a chat must be before a lapsed cache is asked about                                                                                                                                   |
| Sizing, rewrite and proposal prompts                                                      | `register.tsx` (`sizeUp`, `rewriteOf`, `proposedBy`) | What the small model is asked                                                                                                                                                                  |
| Feedback thresholds                                                                       | `register.tsx` (`finishTask`)                        | When the question is raised                                                                                                                                                                    |
| Tip thresholds                                                                            | `register.tsx` (`resize`, `turn.step`, `finishTask`) | When each tip is raised                                                                                                                                                                        |

Changing a price in `TABLE` affects everything the mod prices itself: past
transcripts, the chat-length part of estimates, cache figures, the cost of a
switch behind the tips, the cache question and the shares in `/spend why`. Live
cost comes from Claude Code.

## When a model is released, or prices change

Everything to check is in `hooks/pricing.ts`, against the vendor's pricing page
and Claude Code's page on prompt caching:

1. `TABLE`: a row for the model, above any broader row that would match it.
   `LONG` if it charges more for a long prompt.
2. `FAST`: its fast-mode prices, if it has fast mode. A read from the cache
   keeps the share of the input price it has at standard speed. A row names the
   versions that have the price and must not match a later one.
3. `CURRENT`: the family's current model, and `FALLBACK` with `FALLBACK_NAME` if
   the current Sonnet changed.
4. `EFFORT_KEEPS_CACHE`: whether a change of effort keeps the cache on it.
5. `TABLE_DATE`: the day you checked, whether or not anything changed.
6. `REVIEWED` in `guidance.ts`, if the tips were gone over too.

The direct tests in `hooks/pure.test.ts` hold the figures; change them with the
table.

## State changes

Session-state values are declared in `types/index.d.ts` and created with
`atom(...)` in `register.tsx`, each with a `shape` string. When you change the
type of a value, bump its shape (`active-20` → `active-21`). Without the bump, a
reload hands new code a value in the old layout.

Values in the plugin store have no shape check. Read them defensively:
`loadConfig` merges stored settings over `DEFAULTS` so a setting added later has
a value.

## Releasing

1. Update the version in `.claude-plugin/plugin.json` and `package.json`.
2. Add the changes to `RELEASE_NOTES.md`; revise the known limitations.
3. Run `npm run check` and the manual checks in `TEST_STRATEGY.md` section 5.
4. Merge to `main`, then tag `v<version>` and push the tag. The release workflow
   re-runs the checks and publishes the GitHub release.

Users pick up the release with `claude plugin marketplace update cost-guard`
then `claude plugin update cost-guard`.

## Repository layout

```
.claude-plugin/     plugin.json, marketplace.json
.github/            dependabot.yml
.github/workflows/  ci.yml, release.yml
hooks/              the mod: register.tsx and its helpers; the tests
types/              the state contract
docs/               guides
docs/adr/           architecture decision records
*.md                specs: PRD, UX, architecture, security, tests, release notes
package.json        development tooling only
```
