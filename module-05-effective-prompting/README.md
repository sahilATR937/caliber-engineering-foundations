# Effective Prompting for Engineers

## Three real prompts and what made them effective

### 1. Code generation — REST endpoint scaffolding

**Prompt**: "Write an Express route handler for `POST /posts/:id/comments` that validates the post exists (404 if not), validates `content` is a non-empty string (400 if not), inserts the comment via the `commentsRepo.create()` function (already defined, takes `{postId, content, authorId}`), and returns 201 with the created comment. Use the existing `AppError` class for error responses, matching the pattern in `routes/posts.ts`."

**What made it effective**: it specified the exact function signatures and existing conventions to match (`AppError`, the repo pattern), rather than letting the model invent its own error-handling style. My first attempt just said "write a comment creation endpoint" and got back a generic Express handler using `res.status(400).json(...)` directly, which didn't match the codebase's actual error-handling convention — I had to rewrite it anyway. Naming the existing pattern to imitate turned a throwaway draft into something I could paste in with minor edits.

### 2. Debugging — a flaky test

**Prompt**: "This test passes locally but fails ~20% of the time in CI: [pasted test code]. It calls `createUser()` then immediately asserts `getUserByEmail()` returns it. Both hit the same Postgres test DB. List concrete hypotheses for why this would be flaky specifically in CI and not locally, ranked by likelihood, before suggesting a fix."

**What made it effective**: asking for ranked hypotheses *before* a fix forced the model to reason about the failure mode explicitly rather than jumping straight to a plausible-sounding patch. It correctly identified that CI likely runs tests in parallel against a shared DB while my local run doesn't, meaning a race condition on user creation ordering was the top hypothesis — which turned out to be right. Asking for a fix directly on the first attempt got me a generic "add a retry" suggestion that would have masked the real problem.

### 3. Code review — spotting a subtle bug

**Prompt**: "Review this pagination function for edge cases specifically: empty result set, single page of results, and a cursor pointing past the last item. Don't comment on style — only correctness for these three cases." [pasted function]

**What made it effective**: constraining the review to specific edge cases and explicitly excluding style feedback got a focused, actionable answer instead of a wall of generic suggestions (rename this variable, add comments, etc.) that I'd have to filter through myself.

## A confident-but-wrong answer, and how I caught it

I asked an AI assistant to explain why a Redis `SETNX`-based lock implementation was safe under concurrent access, and it confidently affirmed the logic was correct — including the part where the lock was released with a plain `DEL` after the critical section. I caught the bug not from the AI's explanation (which sounded entirely reasonable) but by separately checking Redis's own documentation on distributed locking, which explicitly calls out that a plain `DEL` is unsafe if the lock has expired and been acquired by someone else in the meantime — you can end up deleting a lock that isn't yours. The AI's explanation was fluent and structured exactly like a correct answer, which is what made it dangerous; the way I actually catch this kind of error is to independently verify any claim about *correctness under concurrency or security* against a primary source, never trusting the model's own confidence as a signal.

## Two categories of tasks I don't trust AI output on without thorough verification

1. **Anything involving concurrency, locking, or distributed consensus** — as above, these bugs are subtle, don't show up in casual testing, and the failure mode (race conditions, split-brain) only appears under load or bad timing, exactly when it's most expensive to discover. The model can produce fluent-sounding but subtly wrong reasoning here because these topics have a lot of superficially-correct-looking incorrect explanations in its training data.
2. **Security-sensitive logic (auth, crypto, permission checks)** — a model can write code that "looks like" an auth check but has a logic error (e.g., an `||` that should be `&&` in a permission gate) that silently grants access rather than failing loudly, and there's no natural signal (no crash, no obviously wrong output) that tells you it's wrong until it's exploited. I always trace through security-critical branches by hand rather than trusting that generated code "does what it says."
