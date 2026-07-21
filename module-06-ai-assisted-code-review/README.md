# AI-Assisted Code Review: `/users/search` Handler

## Original code

```javascript
app.post('/users/search', async (req, res) => {
  const query = req.body.q;
  const users = await db.query(`SELECT * FROM users WHERE name LIKE '%${query}%'`);
  return res.json(users.rows);
});
```

## My own review (before using AI)

1. **SQL injection** — `query` is interpolated directly into the SQL string with template literals. An attacker can send `q: "'; DROP TABLE users; --"` (or a UNION-based payload to exfiltrate data from other tables) and it executes as raw SQL.
2. **No authentication/authorization** — this endpoint searches the entire user table with no check that the caller is logged in, let alone allowed to search all users. Any anonymous client can enumerate the user base.
3. **Over-fetching with `SELECT *`** — returns every column, including presumably sensitive fields (password hash, email, internal flags) that the client has no business seeing for a "search" result.
4. **No error handling** — no `try/catch` around the `await db.query(...)` call; if the DB call throws (bad connection, timeout, malformed query), this becomes an unhandled promise rejection and Express will hang or crash depending on version/config, with no response ever sent to the client.
5. **No input validation** — `req.body.q` isn't checked for existence or type. If `q` is `undefined` (missing from the body), the query becomes `LIKE '%undefined%'`, silently doing the wrong thing instead of returning a clear 400.
6. **No pagination/limit** — a broad search term (or an empty string) returns the entire matching set with no `LIMIT`, which is both a performance risk and a resource-exhaustion vector (a client sending `q: ""` gets the whole table).

## Prompt sent to the AI assistant (Claude)

> "Review this Node.js Express handler for security vulnerabilities, missing error handling, poor naming, and performance problems. Be specific about exploit scenarios, not just general best practices:
>
> ```javascript
> app.post('/users/search', async (req, res) => {
>   const query = req.body.q;
>   const users = await db.query(`SELECT * FROM users WHERE name LIKE '%${query}%'`);
>   return res.json(users.rows);
> });
> ```"

## AI's response (key points)

- Flagged the SQL injection as the primary issue, with a concrete exploit example (`q: "' OR '1'='1"` returning all rows, or a stacked query to drop tables depending on driver support for multi-statement execution).
- Flagged missing authentication and recommended adding middleware to verify the caller before allowing a full-table search.
- Flagged `SELECT *` as over-fetching and recommended an explicit column list.
- Flagged the missing `try/catch`, explaining that an unhandled rejection in an Express async route handler (without a wrapping error-handling middleware or a try/catch) will not produce a client response and can crash the process on some Express/Node version combinations.
- Suggested renaming `query` (which shadows/could be confused with a query object) to something like `searchTerm`.
- Suggested adding a `LIMIT` clause and pagination.
- Additionally flagged that raw string search (`LIKE '%term%'`) with a leading wildcard prevents the database from using a standard B-tree index on `name`, making the query a full table scan that gets slower as the table grows — a performance point I had not caught myself.

## Comparison — what each side caught

- **Both caught**: SQL injection, missing auth, `SELECT *` over-fetching, missing error handling.
- **AI caught, I missed**: the specific performance detail that a leading-wildcard `LIKE` query defeats standard index usage and forces a full table scan — I had flagged "no pagination" as a performance concern but hadn't connected the wildcard-search pattern itself to index behavior.
- **I caught, AI didn't explicitly flag**: the `undefined`-query edge case (missing `q` silently producing `LIKE '%undefined%'` instead of a 400) — the AI's error-handling comments focused on the DB-call try/catch, not on validating the input shape before it reaches the query.
- **False positives / hallucinations**: none that I could verify as incorrect. The AI's exploit examples were accurate for how `pg`/similar drivers behave, and it didn't claim anything about the code that wasn't actually there.

## Corrected code

```javascript
app.post('/users/search', authMiddleware, async (req, res) => {
  const searchTerm = req.body.q;

  if (typeof searchTerm !== 'string' || searchTerm.trim().length === 0) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'q is required' } });
  }

  try {
    const users = await db.query(
      'SELECT id, name, email FROM users WHERE name ILIKE $1 LIMIT 50',
      [`%${searchTerm}%`]
    );
    return res.json(users.rows);
  } catch (err) {
    console.error('users/search failed:', err);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Search failed' } });
  }
});
```

Fixes applied: parameterized query (`$1` placeholder, no string interpolation) eliminates the SQL injection; `authMiddleware` requires the caller to be authenticated; explicit column list (`id, name, email`) instead of `SELECT *`; input validation returns 400 on missing/empty `q`; `try/catch` returns a proper 500 instead of hanging; `LIMIT 50` bounds the result set and reduces the resource-exhaustion risk.

## When to use AI vs. a human reviewer

I'd use AI for a fast, broad first pass that reliably catches well-known vulnerability classes and style issues on any diff before a human ever looks at it, but I'd still want a human reviewer for anything touching business logic correctness, cross-service architectural trade-offs, or domain-specific edge cases the AI has no way to know about (e.g., "this search must never expose users from a different tenant," which requires knowledge of the system beyond the snippet itself).
