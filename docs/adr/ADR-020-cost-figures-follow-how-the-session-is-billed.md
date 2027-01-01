# ADR-020: Cost figures follow how the session is billed

- Status: Accepted
- Date: 2027-01-01
- Phase: after 0.9

## Context

Three things Cost Guard treated as fixed now depend on the session.

- **How long the prompt cache is kept.** Claude Code asks for an hour on a
  subscription within the plan's included usage, and for five minutes on usage
  credits past it, an API key or a cloud provider. A person can set either. A
  write kept an hour costs twice the input price; one kept five minutes, a
  quarter over it.
- **Whether a change of effort costs the cache.** From Fable 5.1, Opus 5.5,
  Sonnet 5.5 and Haiku 5.5 on, a new effort level is stated in the message it
  applies to and the cached chat is still read. On earlier models each effort
  level has a cache of its own.
- **Fast mode.** The same model answers sooner at twice its prices.

Cost Guard already kept the share of a request's cache writes that named each
lifetime (ADR-013). It used that share to decide when to ask about a lapsed
cache, and nowhere else: the note after a lapse, what a task's cache writes
cost, and what moving a chat to another model costs were all worked out at the
five-minute rate. The lower-effort tip was held back on a long chat on every
model. A request made in fast mode in a past chat was priced at the standard
rate. A model with no price was priced as Sonnet and named only in the report.

The roadmap proposed working out the session's billing state from the plan
setting and from whether plan limits are reported. Reading the engine's types
showed that is not needed: the session's usage now carries Claude Code's own
reading of the main chat's prompt cache (whether it is warm, when it expires,
how long it is kept, and how many tokens the next request would write again),
and each request's usage already says how much it wrote for each lifetime.

The project's owner chose that a model with no known price is remarked on once
for each model.

## Decisions

### 1. The lapse question goes by Claude Code's reading of the cache

- Before a request from the main chat, where the session's usage gives a reading
  of the prompt cache, that reading decides. Nothing is asked while it says the
  cache is warm. Where it is cold, the tokens it says would be written again are
  priced at the lifetime it names.
- Where it gives no count of those tokens, nothing is asked. That is how it
  reads after a compaction, when the chat Cost Guard last saw is not the chat
  that would be written.
- Where the session gives no reading, Cost Guard goes by the time since the last
  request and the lifetimes that request's writes named, as in ADR-013.
- The amount at which the question is asked, the length of chat it needs and
  everything after the question are unchanged.

### 2. A write to the cache is priced at the lifetime it was written for

- The note after a lapse and what a task's cache writes cost over plain input
  are each worked out from the request's own two counts. A write that names no
  lifetime is counted at five minutes, as `/cost` counts it.
- What it costs to carry a chat on under another model, or under another effort
  on a model that loses its cache, is priced at the lifetimes the session's last
  writes named: the whole chat is written again, for as long as this session
  keeps a cache. Before any write has named one, five minutes.
- Nothing is inferred from the plan setting. A subscription past its included
  usage, or a person who has set a lifetime, is priced as what it writes.

### 3. A change of effort costs nothing where the model keeps its cache

- On Fable 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5 and later, the lower-effort tip
  and the standing rule for effort are no longer held back by the length of the
  chat, and a tip already shown stays as the chat grows.
- On an earlier model they are held back as before, where writing the chat again
  would be more than a tenth of what the task is likely to cost.
- The model is the one the provider named in the chat's last response.

### 4. Fast mode has its own prices

- Fable 5.2, Mythos 5.2, Opus 5.6, Opus 5.5 and Opus 5 are each priced at their
  fast-mode rates where a transcript marks a request as fast. A read from the
  cache keeps the share of the input price it has at standard speed.
- Fast mode on a model with no fast price here is priced at that model's
  standard rate and named as a guess, as "model in fast mode". `/spend prices`
  lists these apart from the models priced as Sonnet. A fast price belongs to
  the versions that have one: a later version of the same family, which this
  list has not heard of, is a guess.
- A person's own `prices.json` row stands at either speed.
- This changes what past chats are priced at. Live spend was already right: it
  is the session's own figure, which has fast mode in it. The shares in
  `/spend why` are worked out at standard prices, since a request's usage does
  not say which speed it ran at.

### 5. A model priced by guess is said once, and `/spend prices` shows the list

- The first time a response comes back from a model with no price, in the main
  chat or a subagent, one line says so and points to `/spend prices`. Which
  models have been remarked on is kept in the plugin store, the last twenty of
  them, so it is said once on the machine and not once a session.
- `/spend prices` shows the day the list was last checked, the current model of
  each family at the prices in use, a person's own included under whatever name
  matches the model's id, fast mode and long-prompt prices where a model has
  them, what a write to the cache costs, how long this chat's cache is kept
  where Claude Code reports it, every model priced by guess in this session or
  in past chats, and how to add or correct a price. It reads `prices.json`
  afresh, so a file changed since the session began is in use from then on.

## Consequences

- A session on a subscription is asked about a lapsed cache after an hour and
  not after five minutes, by the engine's own clock, and is told the dearer
  figure. A cache renewed by something Cost Guard does not see, such as a
  summary of the chat made while idle, is no longer asked about.
- On a session that caches for an hour, a move to Sonnet is offered on shorter
  chats than before, since writing the chat again costs more there.
- On the current models the lower-effort tip appears on long chats, where before
  it did not.
- Two exceptions the vendor names are not modelled: a session run with
  experimental betas turned off, and an organisation under a HIPAA
  configuration, lose the cache on a change of effort on every model. There the
  tip understates what the change costs. `/spend tips off effort` stops it.
- The list of models that keep their cache, the fast-mode prices and the price
  table are fixed at each release, as the table always was.
  `docs/DEVELOPMENT.md` lists what to check when a model is released.
- Not seen in a live session: the engine's reading of the cache as a real
  session gives it, the question asked from it, the one line about a model with
  no price, and the text of `/spend prices`.

## Alternatives considered

- **Work out the billing state from the plan setting.** The setting says how the
  person pays, and not whether they are past their included usage or have set a
  lifetime themselves. What the session writes and what the engine reports are
  the facts the setting would be a guess at.
- **Mark every estimate made on a model with no price.** It repeats for as long
  as the model is used, and the estimate is mostly history, not the table.
- **Say when the price list is old.** Live spend does not come from the list, so
  most of what is shown would be right, and the notice would recur until the
  plugin is updated. The date is in `/spend prices` and `/spend help`.
- **Read prices from the vendor.** Cost Guard makes no network request
  (ADR-001).
