# ADR-016: A profile can be proposed from past prompts, when asked for

- Status: Accepted
- Date: 2026-12-30
- Phase: 0.8

## Context

ADR-015 gave Cost Guard four profiles and a command to choose one. Someone who
never types that command stays on Daily driver, and most people will not know
which of the four fits them. Their past prompts do say what kind of work they
do.

Reading those prompts is something Cost Guard does only with permission
(`/spend learn`), and until now it has sent nothing from them anywhere: prompt
text was used in memory to sort a task into a kind, and dropped.

## Decisions

### 1. A proposal is asked for, never made unasked

- After `/spend learn` has read past chats, and only where no profile has been
  chosen, Cost Guard asks how to choose one: "Propose one from my past prompts",
  "Pick by hand" or "Stay on Daily driver".
- The question says what proposing sends before anything is sent. Picking by
  hand, staying, or closing the question sends nothing.
- "Stay on Daily driver" is a choice and is not asked about again. A question
  closed without an answer is asked at the next `/spend learn`.

### 2. What is sent is bounded

- One call to the small model, holding the first 400 characters of at most the
  200 most recent past prompts. A prompt is cut to 400 characters before its
  spacing is tidied, so nothing beyond them can be sent. No more than that many
  openings are held in memory while past chats are read, and none where a
  profile has already been chosen.
- The whole request is counted at a token a character, which errs toward too
  many, with its reply. Where that would cost more than 3 cents the oldest
  prompts are left out, and where not one fits nothing is sent. At built-in
  prices the whole sample costs under a cent.
- It goes to the provider the session uses. Past chats are read from every
  project, and Cost Guard cannot tell which provider each prompt first went to,
  so this may send a prompt to a provider that has not seen it. The question
  says where the prompts go, and picking by hand sends nothing.
- The permission to read past chats is looked at again before the call and
  before a proposal is kept. A question can stay open for hours; `/spend forget`
  in that time means nothing is sent and nothing taken from past chats is kept.

### 3. One word of the reply is used

- The reply is searched for the four profile names. It is used only if exactly
  one is there.
- Nothing else of the reply is used, stored or shown. The reason given beside a
  proposal ("75% of your past tasks were research, 25% code") is counted by Cost
  Guard from the tasks it found.
- The prompts are untrusted text. The model is told they are material to sort
  and not instructions, and whatever it says, the most it can do is name one of
  four profiles, which the person then keeps or changes.

### 4. Without a usable reply, the kinds of past tasks decide

- With at least 20 past tasks: Developer where code and debugging are half or
  more, Research where research, review, docs and data are, otherwise Daily
  driver. Operations has no kinds of its own and is only ever proposed or
  picked.
- With fewer than 20, nothing is proposed and the profile stays as it is.

### 5. The person confirms

The proposal is shown with its reason and what the profile sets. One press keeps
it; the other three profiles are offered beside it. A profile kept this way is
recorded as proposed or as worked out; another picked there is recorded as
chosen by hand.

### 6. Undo

`/spend forget`, which withdraws permission to read past chats and deletes what
was learned from them, also puts a profile that was proposed or worked out back
to Daily driver. A profile chosen by hand did not come from past chats and
stays.

### 7. Setup asks, and existing users are told once

- `/spend setup` ends with a question naming the four. It is apart from the
  questions before it: closing it keeps the profile and saves their answers.
- Someone who had Cost Guard before profiles is told of them in one notice at
  the start of a session. Someone new is being welcomed already, and someone who
  has chosen a profile needs no telling.

## Differences from the plan

- **Setup does not propose.** The plan has both `/spend learn` and
  `/spend setup` offer a proposal. A proposal needs the prompts that only the
  reading of past chats finds, so setup offers the four and points to
  `/spend learn`.
- **`/spend forget` resets less.** The plan resets the profile whatever its
  origin. Resetting a profile the person typed would undo a choice that had
  nothing to do with past chats.
- **Nothing is stored about the proposal** beyond the profile and how it was
  chosen, as the plan says.
- **"No new recipient" does not hold without a condition.** The plan takes the
  provider that receives the proposal to be the one that received the prompts.
  That is so for someone who has used one provider, and cannot be checked.

## Consequences

- Old prompts are sent to a provider again, once, when asked for.
  `SECURITY_AND_PRIVACY.md` section 3 says so, and says which provider.
- The question arrives when the reading of past chats ends, which can be some
  seconds after `/spend learn` was typed. Where it appears if the chat has moved
  on has not been seen in an interactive session.
- The 3-cent ceiling is not reached at built-in prices. It is tested with a
  prices file that makes the small model dear.
