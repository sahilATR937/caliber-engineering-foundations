# React Component Architecture: A Guide for New Team Members

## When to split a component into two

I split when a piece of UI has its own reason to change independently, has reusable value elsewhere, or when keeping it inline would make the parent hard to reason about. A concrete signal: if I'm passing more than 4-5 props down to a "component" that's really just a visual grouping with no logic of its own, that's often a sign it should stay inline JSX. Conversely, if a chunk of JSX has its own local state (a toggle, a form's validation state) or needs to re-render independently for performance, that's a strong signal to extract it.

**Concrete example**: a `UserProfileCard` that renders a user's avatar, name, bio, and an inline "edit bio" text field with its own draft/dirty state. The edit-bio piece has state that's entirely local to it (the draft text, whether it's currently being edited) and doesn't affect anything else on the card — I'd extract it into `EditableBio`, passing down the current bio and an `onSave` callback. The card itself stays a simple, mostly-presentational shell; `EditableBio` owns its own editing lifecycle.

## Custom hooks instead of duplicating logic

I reach for a custom hook when the *same stateful behavior* — not just the same UI — needs to exist in multiple components. Example: three different pages each need to fetch a resource, track loading/error state, and re-fetch when a dependency changes. Copy-pasting `useState` + `useEffect` into each component means any bug fix (e.g., handling a race condition on rapid dependency changes) has to be applied N times and will inevitably drift. A `useFetch(url)` hook centralizes that logic once; each component just calls the hook and gets `{ data, loading, error }` back. The key distinction from a shared component: a hook shares *behavior*, not *markup* — the three pages can render completely different UI around the same fetched data.

## Before/after: refactoring a "god component"

**Before**: a single `Dashboard` component that fetches user data, fetches notifications, manages a search filter's text state, computes filtered results inline, and renders a header, a notification bell, a search bar, and a results list — all in one 300-line function with a dozen `useState` calls.

**After**:
- `useUserData()` — custom hook, fetches and returns user info
- `useNotifications()` — custom hook, fetches and returns notification list + unread count
- `useSearchFilter(items)` — custom hook, owns the search text state and returns filtered results
- `<DashboardHeader user={user} />` — presentational, renders user info
- `<NotificationBell count={unreadCount} />` — presentational
- `<SearchBar value={query} onChange={setQuery} />` — presentational
- `<ResultsList items={filteredResults} />` — presentational
- `<Dashboard />` — container: calls the three hooks, wires their outputs into the presentational children as props

Each presentational piece is now independently testable with plain props and has no idea where its data comes from; each hook is independently testable without rendering any DOM at all.

## Sharing state between sibling components with no common parent (other than the root)

If two components need to share state but don't have a nearby common parent, the options are: (1) **lift the state up** to the nearest actual common ancestor, even if that's several levels up, and pass it down through props — this is the default, simplest option and should be tried first; (2) if lifting means threading the state through many intermediate components that don't care about it (prop drilling), use **React Context** to let both siblings read/write the shared value without every layer in between needing to know about it; (3) if the state updates frequently and is read by many consumers across the tree, a lightweight external store like **Zustand** avoids the re-render-everything cost that plain Context has, since components can subscribe to just the slice of state they need.

I default to option 1 unless the prop-drilling depth becomes genuinely painful (3+ layers of pass-through), at which point I introduce Context, and only reach for an external store when Context's coarse re-render granularity becomes a measured, real performance problem — not preemptively.

## Common mistakes to avoid

- **Deeply nested props ("prop drilling")**: passing a prop through 4+ components that don't use it themselves, just to get it to a distant descendant. Fix with Context or component composition (passing children/render props instead of drilling data).
- **Components that do too much**: a component that fetches data, manages three unrelated pieces of state, and renders five visually distinct sections is a sign the single-responsibility principle has been violated — split by responsibility (data-fetching → hook, distinct UI sections → separate presentational components).
