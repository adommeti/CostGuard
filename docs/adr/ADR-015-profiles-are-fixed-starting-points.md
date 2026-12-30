# ADR-015: Profiles are fixed starting points, with one for a project

- Status: Accepted
- Date: 2026-12-29
- Phase: 0.8

## Context

Cost Guard applied one rule to everyone: the same $5 limit for a task, the same
test of which tasks are routine enough to offer Sonnet for, the same advice in
the same order. Someone who runs many short scripts and someone who spends a day
on one investigation are not served by the same figures.

`docs/PLAN-profiles-and-pairings.md` sets out profiles in its steps 3 and 5.
This records what was built of them and where it differs.

## Decisions

### 1. Four profiles, fixed, held as data

- Daily driver, Developer, Operations and Research, in `hooks/guidance.ts`.
  There are no profiles of a person's own making.
- A profile sets three things: the limit a task gets where the person has set
  none; which mid-sized tasks are routine, and so offered Sonnet; and which
  advice is put first. A small task is routine on every profile.
- A profile never touches what was spent, a budget, the history or what
  estimates have learned.
- Daily driver is what Cost Guard did before profiles, and is what applies where
  none is chosen. A test holds it to that.

### 2. A setting made by hand wins

In this order: a task limit set by hand; the profile of the project the session
is in; the profile used everywhere else; Daily driver.

- Until now every setting was stored, so a stored $5 could not be told from the
  $5 everyone started with. The settings now say whether the limit was chosen
  (`isTaskLimitSet`). For settings stored before, any limit but $5, and no limit
  at all, is taken as chosen; $5 is not.
- `/spend set task profile` gives the limit back to the profile. An answer to
  setup's question about the limit is a limit chosen by hand.

### 3. A project may have its own

- A project is the main folder of the repository the session is in, as it is for
  budgets by project (FR-26). A session in a folder below one that has a profile
  uses the nearest above it.
- At most 50 projects keep a profile; the one longest unchanged is dropped
  first.
- Where a project's profile is not the one used everywhere else, the band names
  it, so a limit or an offer that differs from the usual has a visible reason.

### 4. A change waits for the next task

The profile is settled as a task starts and kept on the task. A task that is
running keeps its limit and its test of what is routine. A limit that jumped
part-way through a task because of a command about something else would be a
surprise in the one place Cost Guard must not surprise.

### 5. Each task's row records its profile

Where it was not Daily driver. The week's habit about routine tasks on a costly
model counts a task as routine by the profile it ran under: what was routine
then is what could have been offered then.

## Differences from the plan

- **Where it is kept.** The plan names a store entry `profile`. The profile is
  in the settings (`profile`, `profileBy`, `profiles`), which every hook reads
  already.
- **Starter estimates do not differ by profile.** The plan lists them among what
  a profile changes and gives no figures. Estimates are learned from a person's
  own tasks within the first ten, and invented figures for four profiles would
  be a guess presented as knowledge. They can be added when there is something
  to base them on.
- **Starting pairings** belong to the plan's step 8 and are not here.
- **Steps 3 and 5 came together.** A profile nobody could choose would have been
  code with no use.

## Consequences

- A person who picks nothing sees no change.
- The limit figures ($5, $5, $3, $8) and the routine rules are drafts. They are
  to be gone over against real spending.
- The settings hold the path of each project that has a profile, as they do for
  one that has a budget.
- As each task starts, the engine is asked for the repository's folder once more
  than before, to know the profile.
