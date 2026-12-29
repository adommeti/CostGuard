# ADR-008: Asking before an expensive task, and the one request that waits

- Status: Accepted
- Date: 2026-12-28
- Phase: 0.6

## Context

`README.md` names "no warning before an expensive task" as the first gap Cost
Guard fills. Until now it filled it only for `/spend <task>`: a person had to
suspect a task was expensive to find out that it was. An ordinary prompt started
at once, and the first word about its cost came at a pause or in the band.

To ask before an ordinary prompt starts, Cost Guard needs an estimate before the
first request. The keyword estimate is ready then, and it is weak: it does not
know a task's size. The small model's reading knows it, and arrives a moment
later. ADR-003 decision 2 says that reading never delays an ordinary prompt, and
`PRD.md` NFR-2 says the same.

## Decisions

### 1. The question is opt-in

- `ask` is off by default. With it off, nothing here runs and nothing waits.
- With it set to an amount, a tracked prompt whose likely figure is at or above
  the amount is asked about before its first request.

### 2. With `ask` set, the first request waits for the small model

- This is an exception to ADR-003 decision 2 and to NFR-2, for people who have
  turned `ask` on and no one else.
- The wait is the sizing call's own time cap, eight seconds, and usually a
  second or two. If the call fails, the keyword estimate is used.
- The reading is handed from the sizing call to the check directly. It is not
  read back from the task: in the test harness a value one hook has just written
  to session state was not yet what another hook's read returned.
- The estimate asked about is made again for the model the request is on. Until
  the first request, a task's estimate takes the model of the chat's last
  request, which is wrong after a change of model.
- Asking on the keyword estimate alone was not adopted. It would ask about short
  prompts that happen to contain a costly word and miss a short prompt that asks
  for a large job. A question that is often wrong is turned off.
- Waiting only when the keyword estimate is near the amount was considered. It
  would spare some prompts the wait and miss exactly the tasks the keyword
  estimate gets wrong, which are the ones the question is for.

### 3. The choices are those of `/spend <task>`

- Start with the suggested limit, start on Sonnet where that offer applies,
  start with no limit, or cancel; a typed amount is the limit.
- A choice made here is the person's: the limit no longer follows the estimate
  (ADR for `task auto`, in `ARCHITECTURE.md` section 9).
- A task started with `/spend <task>` has been through this already and is not
  asked again.

### 4. Cancel is not a pause at a limit

- A cancelled task is marked stopped with the cause `cancelled`. It is not
  learned from, raises no feedback question, and does not count toward the
  "tasks were stopped at their limit" habit.
- Dismissing the question is Cancel, as silence at a limit is Stop (ADR-002).

## Consequences

- While `ask` is on, every prompt's first request is slower by the sizing call,
  whether or not a question follows. The user guide says so where it describes
  the setting.
- The question is as good as the estimate. With starter figures it will ask
  about the wrong tasks until history builds up.
- A ledger row can carry `stoppedBy: "cancelled"`, a fifth value. As with `plan`
  (ADR-007), a new value is not a change of meaning and the export `schema`
  stays at 1.
- The question is awaited inside `turn.step` before the first request, the same
  mechanism as the pause question (ADR-002). It is verified against a mocked
  dialog only.
