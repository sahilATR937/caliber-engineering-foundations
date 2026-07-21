# REST API Design: Blog Platform (users, posts, comments)

## Endpoints (12 total)

1. `GET /users` — list users, paginated
2. `GET /users/:id` — fetch one user's public profile
3. `PATCH /users/:id` — update own profile (auth required, owner only)
4. `GET /posts` — list posts, paginated, supports `?authorId=`, `?tag=`, `?sort=`
5. `POST /posts` — create a post (auth required)
6. `GET /posts/:id` — fetch a single post
7. `PATCH /posts/:id` — partial update of a post (auth required, owner only)
8. `DELETE /posts/:id` — delete a post (auth required, owner or admin)
9. `GET /posts/:id/comments` — list comments for a post, paginated
10. `POST /posts/:id/comments` — create a comment on a post (auth required)
11. `GET /comments/:id` — fetch a single comment directly by id
12. `DELETE /comments/:id` — delete a comment (auth required, owner or admin)

## URL naming conventions

I use plural nouns for every collection (`/users`, `/posts`, `/comments`) rather than singular or verb-based paths, because REST resources represent collections of things, and pluralizing keeps `GET /posts` (list) and `GET /posts/:id` (single item) visually consistent as the same resource at different specificity.

Comments are nested under posts for creation and listing (`POST`/`GET /posts/:id/comments`) because a comment's existence is contingent on its parent post — nesting makes that ownership explicit in the URL and lets the server validate the parent exists before doing anything else. But I expose a flat `GET`/`DELETE /comments/:id` at the top level too, since once a client has a comment's id (e.g., from a previous list response), forcing it to also carry the parent post id just to fetch or delete that comment adds friction with no benefit — the id alone is a sufficient, unique identifier for that operation.

## Status codes

- **Success**: 200 (GET/PATCH), 201 (POST create), 204 (DELETE, no body)
- **Not found**: 404 for any operation on an id that doesn't exist
- **Validation error**: 400 for malformed/missing required fields
- **Unauthorised**: 401 (no/invalid token) vs 403 (valid token, wrong owner) — I distinguish these because they mean different things to a client: 401 says "log in," 403 says "you're logged in but not allowed"
- **Server error**: 500 for anything unexpected/unhandled

## Pagination

I use cursor-based pagination for `GET /posts` (a `cursor` query param encoding the last-seen post's id/timestamp, returning a `nextCursor` in the response), rather than offset-based (`?page=2&limit=20`).

Offset pagination breaks under concurrent writes: if new posts are inserted while a client pages through, offset-based paging can skip or duplicate rows because "page 2" means a different set of rows once the underlying order shifts. Cursor pagination anchors to a stable position (the last item actually seen) so it's immune to that drift, which matters here since posts are actively being created while someone might be browsing.

## Design decision and trade-off

I chose to expose comments both nested (for creation) and flat (for direct access) rather than picking one exclusively. The alternative I rejected was strictly flat comments with a query filter, e.g. `GET /comments?postId=x` for listing and `POST /comments` with `postId` in the body for creation.

I rejected pure-flat because it loses the URL-level guarantee that a comment belongs to an existing, specific post at creation time — the nested POST forces the server to 404 immediately if the parent post doesn't exist, whereas a flat POST would need that same validation done manually in application logic with no help from routing. The trade-off is that my API now has two ways to reach a comment (nested and flat), which is slightly more surface area to document and test, but I judged that cost worth it for the clearer ownership semantics on write operations.

## Edge cases

- **Deleting a post that still has comments**: comments should cascade-delete or be soft-deleted alongside the post, otherwise `GET /comments/:id` on an orphaned comment returns confusing data referencing a post that no longer exists.
- **Pagination cursor tampering**: an invalid/malformed cursor should return 400, not silently fall back to page 1, since that could look like a partial result to a naive client.
- **Concurrent comment creation during a post delete**: the `DELETE` and `POST /posts/:id/comments` can race; the safest resolution is a foreign-key constraint at the DB level that fails the comment insert with a clear error if the post row is gone, rather than trusting application-level ordering.
