# DataTable — Reusable Generic Data Table Component

A generic `<DataTable />` React component (TypeScript + hooks only) supporting client-side sorting, text search across all visible columns, and pagination. See `DataTable.tsx` for the full implementation.

## Example usage — two different data shapes

### Example 1: Users

```tsx
type User = { id: number; name: string; email: string; age: number };

const users: User[] = [
  { id: 1, name: "Asha", email: "asha@example.com", age: 29 },
  { id: 2, name: "Ben", email: "ben@example.com", age: 34 },
];

<DataTable<User>
  data={users}
  columns={[
    { key: "name", label: "Name" },
    { key: "email", label: "Email" },
    { key: "age", label: "Age" },
  ]}
  pageSize={10}
/>
```

### Example 2: Orders (different shape entirely)

```tsx
type Order = { orderId: string; total: number; status: string; placedAt: string };

const orders: Order[] = [
  { orderId: "A-100", total: 42.5, status: "shipped", placedAt: "2026-07-01" },
  { orderId: "A-101", total: 18.0, status: "pending", placedAt: "2026-07-05" },
];

<DataTable<Order>
  data={orders}
  columns={[
    { key: "orderId", label: "Order ID" },
    { key: "total", label: "Total", sortFn: (a, b) => a.total - b.total },
    { key: "status", label: "Status" },
  ]}
  pageSize={5}
/>
```

Note the component has zero knowledge of either `User` or `Order` — it's driven entirely by the `columns` prop and the generic type parameter `T`.

## Limitations / known edge cases

- **Search is naive substring matching only** — it stringifies every visible column's value and does a case-insensitive substring match. It does not support column-specific search operators (e.g. `age>30`), fuzzy matching, or searching hidden/non-displayed fields.
- **Sorting non-primitive values falls back to string comparison** — if a column value is an object or array, the default sort does `String(value)` comparison, which will produce meaningless orderings unless the column defines a custom `sortFn`.
- **No virtualization** — all rows for the current page are rendered directly; sorting and filtering run over the *entire* dataset on every keystroke/click (not just the current page), so this component is appropriate for small-to-medium in-memory datasets (roughly up to a few thousand rows), not for server-side-paginated or very large datasets.
- **Pagination resets to page 1 only on search query change**, not on sort change — sorting keeps the user on their current page, which can occasionally leave them looking at a page that no longer contains the rows they expect if the sort dramatically reorders the dataset. This was a deliberate choice (re-sorting rarely warrants losing your place), but it's worth calling out as a trade-off.
- **No support for multi-column sort** — clicking a new column header replaces the previous sort entirely rather than adding a secondary sort key.
- **Column values are rendered as plain strings** (`String(row[col.key])`) — there's no built-in custom cell renderer prop, so rich formatting (currency, dates, badges) requires pre-formatting the data before passing it in, or extending the component with a `render` function per column.
