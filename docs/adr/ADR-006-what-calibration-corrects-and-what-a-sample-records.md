# ADR-006: What calibration corrects, and what a sample records

- Status: Accepted
- Date: 2026-12-28
- Phase: 0.5.2

## Context

Estimates draw on samples: one per finished task, with its kind, cost, size,
model family and effort. ADR-003 set how samples are matched and how thin
history is corrected. ADR-004 set what each feedback answer does to them. A
study of the code at 0.4.0 (`docs/ARCHITECTURE-NOTES.md`, section 4.1) found
four places where a sample, or the correction applied to an estimate, did not
mean what those decisions intended:

- With ten or more tasks overall but fewer than five of a kind, the estimate is
  a blend of that kind's starter figure, scaled by the person's overall spend,
  and their overall median. ADR-003 decision 4 then multiplies the blend by the
  calibration ratio. Both halves are already in the person's own dollars, so the
  correction is applied twice. With true costs at twice the starter figures, the
  first blended estimate for a $1.00 task was $3.47.
- A task's model family was read from the model the chat asked for, before a
  hand-off was applied. A task started on Sonnet from an Opus chat was filed as
  an Opus task, at a Sonnet price.
- "Estimate was off" added two more samples with the kind, cost and day only.
- "Task ran away" removed a sample, though a paused task never adds one.

## Decisions

### 1. Calibration corrects starter figures only

- The median of the last 20 actual-to-estimate ratios, kept between 0.5 and 2,
  multiplies an estimate made from starter figures alone.
- A blended estimate is not multiplied. This supersedes the words "or a blend"
  in ADR-003 decision 4. The rest of that decision stands, including that
  matched groups are not calibrated.

### 2. A sample is filed under what the task ran on

- The model family and effort of a sample are those of the task's first request
  as it was sent, after any hand-off made before it.
- A task that changed model part-way cost what neither model would have. Its
  sample carries no model family, and counts only in the groups that do not ask
  for one: kind and size, and kind. A task that changed effort part-way carries
  no effort in the same way.
- The ledger row still records the model family the task started on and the
  model it was handed to.

### 3. A feedback answer acts on that task's own sample

- "Estimate was off" adds the task's sample twice more as it was stored, with
  its size, model family and effort.
- "Bigger than usual" and "Smaller than usual" remove the latest sample of the
  same kind, cost and day.
- "Task ran away" removes nothing. This corrects the table in ADR-004 decision
  2: a paused task has no sample to remove.

## Consequences

- For a person whose costs run above or below the starter figures, blended
  estimates no longer overshoot. They may now be somewhat off in the other
  direction until a kind has five samples; the scorecard will show it.
- Samples stored before 0.5.2 under the wrong model family stay as they are.
  Nothing in a sample says whether it was handed off, so they cannot be found
  and moved.
- Tasks that change model part-way add nothing to the model-matched groups.
  Someone who always accepts "Finish on Sonnet" builds those groups more slowly.
- The pairing evidence in `docs/PLAN-profiles-and-pairings.md`, step 7, is keyed
  by model family and effort. It can rely on a sample's being filed under what
  the task ran on.
- Each of these is verified by a hook test only, not in a live session.
