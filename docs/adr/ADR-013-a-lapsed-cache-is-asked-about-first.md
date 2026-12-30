# ADR-013: A lapsed cache is asked about before it is paid for

- Status: Accepted
- Date: 2026-12-29
- Phase: 0.8

## Context

A long chat is cheap to carry on with while its prompt cache is warm: each
request reads the chat from the cache at a fraction of the input price. The
cache lasts five minutes, or an hour where the hour-long cache is in use, from
the last request. After that the next request writes the whole chat to the cache
again, at more than the input price. On a chat of 600,000 tokens on a large
model that is several dollars for one message, and it is paid by whoever comes
back from a break.

ADR-004 decision 4 gives a note about this at most once a day, and the note
comes after the request, when the cost has been paid. It was built that way
because a hook could not tell which lifetime a session's cache had. It can now:
a request's usage says how much it wrote for five minutes and how much for an
hour.

## Decisions

### 1. The question comes before the request that would pay

- Before a task's first request, Cost Guard works out how much of the chat's
  cache has lapsed since the main chat's last request came back. A session can
  cache part of a chat for five minutes and part for an hour; each part is taken
  to be the share that request's own writes had of each, and lapses in its own
  time.
- If so, and writing the chat again would cost the band's amount ($1 by default)
  or more over reading it, the person is asked: send it, or stop and compact
  first.
- This supersedes "at most once a day" in ADR-004 decision 4, for the cache
  note. It is asked each time it applies, because each time is a separate cost
  that can still be avoided. The note about a long chat is unchanged.

### 2. It is asked only when it can be known

- Nothing is asked until a request has named the lifetime of what it wrote. A
  session whose provider reports none is never asked.
- Nothing is asked where the model's price is not known, in a chat under 60,000
  tokens, or where the extra is under the band's amount.
- Where it cannot be asked, the note after the fact stands as before.

### 3. It is a tip, and answers like a question at a limit

- It is off with `tips` off, and `/spend tips off cache` stops it alone.
- "Send it" sends the request, and the note is not then given as well.
- "Stop, and compact first", closing the question, or leaving it unanswered for
  the time in ADR-011, sends nothing. The task is logged as not started.

## Consequences

- Someone on the five-minute cache who works in a long chat with breaks will be
  asked often. That is the cost being shown, and compacting or a fresh chat ends
  it. The kind can be turned off.
- What was in the cache is counted from the last request: what it read from the
  cache and what it wrote to it. Input it sent plain is not part of it.
- The extra is worked out from that count at the last request and the price of
  the model that answered it. A model changed since then, or a chat compacted
  since then, makes the figure wrong; the question says "about".
- The time is from the main chat's last request. A subagent's requests in
  between do not keep the main chat's cache warm, and are not counted as doing
  so.
- A session that has just been resumed has no last request on record, so its
  first message is not asked about. It is the most likely one to find the cache
  gone.
- Verified by hook tests only. That the two counts of cache writes arrive as the
  engine's type file says has not been seen in a session.
