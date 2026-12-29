# ADR-009: Estimates count the chat they are made in, and prefer recent tasks

- Status: Accepted
- Date: 2026-12-28
- Phase: 0.6

## Context

ADR-003 set how an estimate is made: from the closest group of past tasks with
at least five, by kind, size, model family and effort. That treats a task's cost
as a property of the task.

It is not only that. Every request the main chat makes reads the whole chat
again. In a long chat that reading is a large part of what any task costs, and
it has nothing to do with the task. A task logged in the session this was
written in was estimated at $2.53 and cost $11.66; the chat was 596,000 tokens
long, and $5.20 of the cost was reading it again. The estimate had no way to
know the chat's length, and the samples it drew on carried the re-reading of
whatever chats they had run in.

A second thing ADR-003 left open: a sample never ages. A task from a year ago,
on another model at other prices, counts the same as yesterday's.

## Decisions

### 1. A past task is taken without its own re-reading

- A sample records what the task spent reading its chat again, and how many
  requests the main chat made.
- When a sample is used to estimate, that re-reading is subtracted. What is left
  is the cost of the work.
- The matching in ADR-003 decision 3 is unchanged. It now matches on the cost of
  the work.

### 2. This chat's re-reading is added

- The price of reading the chat once is the length of the main chat's last
  request, times the cache-read price of the model in use, in the person's
  dollars.
- It is multiplied by the number of requests the task is likely to make and
  added to both figures: the median number for the likely figure, the 80th
  percentile for the 80% figure.
- That number comes from the matched group where five or more of its tasks
  recorded one. Otherwise it is a starter figure by size: 4 for a small task, 12
  for a medium one or one with no size, 30 for a large one. With a starter
  figure, the 80% figure allows for half as many requests again.
- The chat's length is taken as the task starts. The small model's reading
  arrives later, and by then the task's own first request may have lengthened
  the chat; the estimate is refined for the chat as the task found it.
- When anything is added, the estimate's basis says "with this chat's length
  counted".

### 3. Estimates prefer the last 90 days

- Where the last 90 days hold ten or more tasks, only those are drawn on.
  Otherwise every task is. Ninety days is ninety dates, today among them.
- Nothing is deleted. A person who comes back after a gap still has their
  history to start from.

## Consequences

- The same request has a higher estimate in a long chat than in a fresh one.
  That is the point, and it is also a reason to compact or start afresh that the
  estimate now shows.
- The starter figures for requests are judgement, as the starter costs are. They
  are replaced by a person's own figures as their tasks record them. The
  scorecard shows whether they are wrong.
- Samples from before 0.6.0, and samples learned from past chats, recorded no
  re-reading. Theirs stays in their cost, so until newer tasks outnumber them an
  estimate in a long chat counts some of it twice and runs high.
- A chat grows while a task runs, and the estimate takes its length at the
  start. On a task that reads a great deal in, the estimate still runs low.
- The Sonnet offer divides the whole estimate by the price ratio, re-reading
  included. For Opus to Sonnet that is exact. For Fable to Sonnet it puts
  Sonnet's re-reading too low, because the two models' cache prices are closer
  than their input prices.
- Each of these is verified by a hook test only.
