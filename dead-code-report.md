# Dead code report

Audit of `main` at `21aaa51` (0.8.0), on branch `chore/remove-dead-code`.

## Baseline

`npm run check` before any edit: formatting passes, validation passes, 388 hook
tests pass, 0 fail. There is no separate build step: the mod is loaded from
source, and `claude plugin validate --strict .` is the nearest thing to one.

## Entry points and surfaces consumed from outside

| Surface                                               | Where                                | Consumer                                                        |
| ----------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------- |
| `register`                                            | `hooks/register.tsx`                 | Claude Code, through `hooks/hooks.json`                         |
| The `/spend` command and its words                    | `hooks/register.tsx`                 | The person typing                                               |
| The `capSubagents` setting                            | `.claude-plugin/plugin.json`         | Claude Code's `/plugin` screen                                  |
| The state contract: eight `cost-guard.*` state values | `types/index.d.ts`, by `plugin.json` | Claude Code, and any other mod that reads this one's state      |
| Plugin store keys                                     | `hooks/*.ts`                         | Older and newer copies of Cost Guard reading the same store     |
| `ledger-<year>-<month>.jsonl`, `ledger.jsonl`         | `~/.claude/cost-guard/`              | Cost Guard, and whatever a person points at the files           |
| `export.json`, `tasks.csv`, `days.csv`                | `~/.claude/cost-guard/`              | Other tools; `export.json` carries a schema number for them     |
| `dashboard.html`                                      | `~/.claude/cost-guard/`              | A browser                                                       |
| `prices.json`                                         | `~/.claude/cost-guard/`              | Written by the person, read by Cost Guard                       |
| `npm run` scripts                                     | `package.json`                       | CI (`.github/workflows/ci.yml`, `release.yml`) and contributors |

Every other module (`config.ts`, `history.ts`, `pricing.ts`, `guidance.ts`,
`dashboard.ts`, `export.ts`) is reached only through `register.tsx`. Nothing
outside the repository can import from them, so an export there that nothing in
the repository uses has no consumer.

## Analyzers run

All were run from a scratch folder, and none was added to the repository.

| Analyzer                                                                         | What it looks for                          | Result                                              |
| -------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------- |
| TypeScript 5, `noUnusedLocals` and `noUnusedParameters`, over code and tests     | Unused locals, imports, parameters         | 1 unused parameter; 2 unrelated diagnostics         |
| knip 5, with `register.tsx` and the test file as entries                         | Unused files, exports, types, dependencies | 12 exports and 6 types not imported by another file |
| A script over the TypeScript checker: parameters no caller supplies              | Parameters that are always left out        | 1                                                   |
| A script over the TypeScript checker: declared properties nothing reads          | Fields written and never read              | 5 after sorting out false positives                 |
| Text search: every exported name, store key, pane view, stop cause and CSS class | Things referred to by a string             | No store key, view, stop cause or CSS class is dead |
| `git log -S` on each candidate                                                   | Whether it was ever used                   | See each item                                       |

For each candidate I looked for a reason it is alive: a reference by string, a
place it is written to a file, a mention in `hooks.json`, `plugin.json`, the CI
workflows, `package.json` or the documents, and its history.

## Tier A: internal, no static or dynamic reference

| #   | Symbol                                | Where                                                                                  | Evidence                                                                                                                                                                                                                                                       |
| --- | ------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | `usdNow`                              | `hooks/config.ts:186-189`                                                              | No call and no import anywhere in code or tests. Its callers went in `3516fac`, which moved every reader to `listNow` and `multOf`. Named once in prose, `docs/ARCHITECTURE-NOTES.md:110`, a study of 0.4.0. Not referred to by a string, a config file or CI. |
| A2  | `onProgress` parameter                | `hooks/history.ts:432`, used at `:493`; passed `undefined` at `hooks/register.tsx:255` | The one caller passes `undefined`. In the code since `90867c8` and never supplied. `docs/ARCHITECTURE-NOTES.md:545` already lists it as unused.                                                                                                                |
| A3  | `export type { LedgerRow }` re-export | `hooks/history.ts:735`                                                                 | Every file that uses `LedgerRow` imports it from `../types`. Nothing imports it from `./history`. `docs/ARCHITECTURE-NOTES.md:546` already lists it as unused. Type only: no effect at run time.                                                               |

## Tier B: public, or with no known consumer

| #   | Symbol                                                                     | Where                                                             | Evidence                                                                                                                                                                                                                     | What would settle it                                                                                                                         |
| --- | -------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | `Report.withinP80`, and the `judged` and `within` values worked out for it | `types/index.d.ts:475`; `hooks/register.tsx:2052-2053`, `:2068`   | Written once, read nowhere: the pane, the dashboard and the text report all use `score.within`. Not in any export. `docs/ARCHITECTURE-NOTES.md:543` lists it as unused. It is part of the `cost-guard.panel` state contract. | Whether any other mod reads `cost-guard.panel`. If none does, it can go, with the `panel` shape number raised as the repository's rule asks. |
| B2  | `Offer.alt.model`                                                          | `types/index.d.ts:138`; set in `cheaperFor`, `hooks/register.tsx` | Always `"sonnet"`, and never read: the pane's button says "Start on Sonnet" in its own words. Also in the `cost-guard.panel` state contract.                                                                                 | The same question as B1. It may also be wanted when a second cheaper model is offered (the plan's step 8).                                   |
| B3  | `RawUsage.cache_creation.ephemeral_5m_input_tokens`                        | `hooks/pricing.ts:41`                                             | A member of a type, read nowhere through that type: `costOf` takes the hour-long writes and treats the rest as five-minute ones. It records the shape of the provider's usage object.                                        | Whether `RawUsage` is meant to describe the whole of what arrives, or only what is read. Removing it changes nothing at run time.            |

## Tier C: possible dynamic, external or scheduled use

| #   | Symbol                 | Where                  | Evidence                                                                                                                                                        | What would settle it                                                                                       |
| --- | ---------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| C1  | `LedgerRow.isExplicit` | `types/index.d.ts:265` | Written to every row, read by nothing in Cost Guard. It is in the ledger files and in `export.json`, which other tools may read.                                | Whether anything of yours reads `export.json` or the ledger for it. Dropping it is a change to the export. |
| C2  | `LedgerRow.session`    | `types/index.d.ts:283` | Written to every row, read by nothing in Cost Guard. `SECURITY_AND_PRIVACY.md` section 5 says it is there "for other tools to group tasks by". Alive by intent. | Nothing: keep it unless that purpose is given up.                                                          |

## Looked at and found alive

- **Readers of older data.** The one longer budget of earlier settings
  (`OldPeriod` in `loadConfig`), `ledger.jsonl` and `ledger.jsonl.old`, history
  stored before 0.4.1, a task limit stored before profiles. These are migrations
  and were not candidates.
- **Exports used only inside their own file.** `DEFAULTS`, `correctionLabel`,
  `runsOutAt`, `SCHEMA`, `PROFILE_MIN_TASKS`, `PROFILE_KINDS`, `homeOf`,
  `kindOf`, `loadLearned`, `modelOf`, `effortOf`, and the types `Budget`,
  `Profile`, `Sample`, `History` and `Price`. The code is used; only the word
  `export` is not needed. Left as they are.
- **`daysBack` of `scanTranscripts`.** Always 30, and always supplied.
- **Every plugin store key, pane view, stop cause, tip kind and CSS class** has
  both a writer and a reader.
- **Test helpers.** None unused.
- **Dependencies.** `prettier` and the pinned `@anthropic-ai/claude-code` are
  both used by `npm run check`.

## Other things noticed, and not changed

- `hooks/register.tsx:2722`: TypeScript says the `weekly: null, monthly: null`
  before `...c.projects[project]` is always overwritten. It is not: a project
  with no entry gives `undefined` at run time, and the two values are then what
  is used. The type of `Config.projects` does not say an entry can be missing.
- `hooks/register.tsx:3509`: the `$` of `.catch(($, e, next) => next(e))` is
  unused, and has to be there for the two after it.
- `docs/ARCHITECTURE-NOTES.md:110` names `usdNow()` as the one source of live
  cost. That has not been so since `3516fac`. The document is a study of 0.4.0
  and says so.
- `tsconfig.json` extends `.claude-plugin/types/tsconfig.json`, which Claude
  Code writes when the mod loads and which is not in the repository. A fresh
  clone cannot be type-checked with `tsc` until the mod has been loaded once.
- `hooks/register.tsx` imports from `./history` in three statements, and
  `round2` is defined in both `register.tsx` and `history.ts`. Both are already
  in `docs/ARCHITECTURE-NOTES.md` section 4.4.
