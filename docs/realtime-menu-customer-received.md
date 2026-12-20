# Three dashboard changes: real-time notifications, one menu tab, customer-received status

Reviewer note: this document is written to be read on its own.

**Merge target: `DEV`.** This work is based on `DEV` at `6cb6564` and belongs on
`DEV`, not on `master` (`master` is five weeks behind and does not contain the
notifications panel, the menu tabs or the current order board).

Branch: `AB/realtime-notifications-items-tab-delivery-status`. Four commits, one
per change plus the documentation.

Nothing here adds an endpoint. Every read and write uses an API that already
exists and is documented in the tenant Swagger
(`/swagger/v1/swagger.json`). The one item that needs a decision from the
backend team is called out in section 3.

---

## 1. Notifications are real-time, not polled

**Before.** The bell hydrated from `GET /api/v1/admin/notifications` and then
re-read the inbox on a timer: every 5 s while the socket was down and every 15 s
while it was up (`OFFLINE_POLL_MS`, `LIVE_SYNC_MS` in
`src/notifications/useNotifications.ts`). A new order could therefore take up to
5 seconds to appear, and the dashboard made a request every few seconds for the
whole shift.

**Now.** The backend already exposes a SignalR hub at `/hubs/orders`
(`OrderPlaced`, `OrderPaymentProofSubmitted`, `OrderAlertResolved`) and the
client already had a hub adapter in `src/realtime/ordersHub.ts`. The timer is
gone. New orders arrive on the hub event that carries the order itself. The
inbox is only re-read:

- once on mount (first page plus the watermark used for catch-up),
- after a dropped connection comes back (`onReconnected`, unchanged),
- on `focus`, `online` and `visibilitychange`, and only while the socket is not
  live, so a healthy connection never pays for a background refresh.

**Authentication.** The hub connects with `accessTokenFactory`, i.e. the same
Bearer access token the REST calls use, and only when a real API session exists
(`ordersHub` is `null` in mock mode). Nothing about the token handling changed.

**Branch isolation.** The hub is not scoped per branch on the client side, so the
hook now receives `allowedBranchIds` (already computed by `BranchScopeProvider`)
and drops any live event whose `branchId` is outside the scope before it reaches
the inbox. An event with no `branchId` is dropped while a scope is active, so the
failure mode is closed. The board's "new order" toast in `OrdersPage` applies the
same filter.

**Files**

| File | Change |
| --- | --- |
| `src/notifications/useNotifications.ts` | Polling effect removed; event-driven catch-up added; `allowedBranchIds` option and `inBranchScope` guard |
| `src/App.tsx` | Passes `allowedBranchIds` into `useNotifications` |
| `src/pages/OrdersPage.tsx` | `announceOrderPlaced` ignores another branch's event |
| `src/notifications/useNotifications.test.tsx` | 6 new tests (see Tests) |

**Backend.** No change needed for the stream itself. The hub must keep requiring
the JWT and must only push events for branches the caller may see; the client
filter is defence in depth, not the boundary.

---

## 2. One menu tab, availability driven by the selected branch

**Before.** Three separate sidebar entries and three routes: `/manage/menu-items`,
`/manage/categories`, `/manage/addons`, each with the same three-tab strip on top.
The items list read the public menu without a branch (`GET /api/v1/menu/items`
with no `branchId`), and that endpoint reports `isAvailable` as `true` when no
branch is requested, so per-branch unavailability was invisible.

**Now.**

- One sidebar entry, `إدارة القائمة` / "Menu management", at `/manage/menu`. The
  three sections are tabs inside that page (`src/components/MenuSectionTabs.tsx`,
  already present, now mounted once).
- The branch selector sits at the top of the page. When the scope is "all
  branches" the page asks for a concrete branch and offers the branch buttons
  inline, because availability is a per-branch fact.
- The items section reads `GET /api/v1/menu/items?branchId=…` (the documented
  read, whose `isAvailable` is "branch availability; always true when no branch
  was requested"). An item that is off in the selected branch is rendered with
  `غير متوفر في هذا الفرع` and a switch, instead of disappearing.
- The switch writes the existing
  `PATCH /api/v1/admin/menu/items/{itemId}/branches/{branchId}/availability`
  (requires `menu.availability`), optimistically, and rolls back with a toast if
  the write fails.
- Old paths still work: `/manage/menu-items`, `/manage/categories` and
  `/manage/addons` redirect to `/manage/menu?section=…`, so bookmarks and links
  do not break.
- The mock adapter honours the same contract (per-branch overrides), so demo mode
  and the tests exercise the real shape.

**Files**

| File | Change |
| --- | --- |
| `src/pages/MenuManagePage.tsx` | New: branch selector, branch prompt, section tabs, section routing |
| `src/pages/MenuItemsPage.tsx` | `branchId` prop, branch-scoped read, availability switch, unavailable label |
| `src/api/Api.ts`, `src/api/httpApi.ts` | `listMenu(signal, branchId)` → `branchId` query on the existing read |
| `src/api/mockApi.ts` | Per-branch availability overrides instead of one global flag |
| `src/manage/modules.ts` | One visible menu module; the three old entries kept but `hidden` (they still supply section titles) |
| `src/manage/text.ts` | Copy for the merged page and the availability states, Arabic and English |
| `src/components/Sidebar.tsx` | Icon for the merged entry |
| `src/App.tsx` | `/manage/menu` route, redirects for the old paths, hidden modules filtered out of the sidebar |
| `src/pages/MenuManagePage.test.tsx` | New: 8 tests |

**Backend.** No change. The read and the write already exist and already take a
branch.

---

## 3. Fourth order status: delivered to the customer (`العميل استلم`)

**Before.** Status 5 (`OutForDelivery`) and 6 (`Completed`) both collapsed into a
single `delivered` state that lived only in the History tab. Handing an order to
the driver made it leave the board, and there was no way to record that the
customer had actually received it.

**Now.** The board has five columns, and the two delivery steps are distinct:

| Column | Code | Meaning |
| --- | --- | --- |
| `جديد` | 0, 1 | New / accepted |
| `قيد التجهيز` | 3 | Preparing |
| `جاهز` | 4 | Ready, waiting for the driver |
| `تم التسليم للمندوب` | 5 | Handed to the delivery driver |
| `العميل استلم` | 6 | Customer received the order |

- `transitionCodeFor` now returns `6` for a code-5 order, so the card in the
  driver column has one action: `العميل استلم`.
- The History tab keeps listing both 5 and 6 exactly as before, so nothing that
  exists today disappears; only the label for 6 changed to `العميل استلم`.
- The action is gated by the existing `orders.status.update` permission.

**Files**

| File | Change |
| --- | --- |
| `src/types.ts` | `LiveOrderStatus` gains `outForDelivery` and `deliveredToCustomer` |
| `src/orders.ts` | Status mapping and the 5 → 6 transition |
| `src/pages/OrdersPage.tsx` | Five columns, per-column styling, customer-received action, history feed, drawer label |
| `src/components/OrdersHistoryTable.tsx` | Status label for 6 |
| `src/components/PaymentReviewDrawer.tsx` | Stage label for the two delivery states |
| `src/i18n.ts` | Column labels and the action label, Arabic and English |
| `src/pages/OrdersPage.test.tsx`, `src/orders.test.ts` | Updated plus 2 new tests |

**Backend — one thing to confirm.** The `transition-status` description in the
Swagger reads:

> Advances an order through the strict BRD state machine (Accepted -> Preparing
> -> Ready -> OutForDelivery for delivery orders / Completed for pickup orders
> -> Closed) …

`Completed` (6) is a real status in the `OrderStatus` enum, `CompletedAtUtc` is
stamped "on fulfilment", and the live-board endpoint returns only
`New..OutForDelivery`, which means `Completed` is already treated as a finished
order for delivery as well. The dashboard therefore sends
`OutForDelivery → Completed` (5 → 6) for a delivery order.

If the state machine in the backend only allows `OutForDelivery → Closed`, that
button will surface the existing `transitionError` toast instead of working. The
fix on the server is one transition edge (allow 5 → 6); nothing on the client
would change. This is the only place where the three changes touch backend
behaviour, and it is worth a two-minute check before the merge.

---

## Tests

`npm test` — 80 files, **995 tests, all passing** (983 before this branch; 12
added). `npm run build` (`tsc -b` plus `vite build`) is clean.

New coverage:

- `useNotifications.test.tsx` — no polling timer is scheduled (neither old
  cadence); a live order for another branch is dropped with no chime and no
  toast; a live order for an allowed branch is kept; an event without a
  `branchId` is dropped while a scope is active; a payment proof from another
  branch is dropped; the existing hydrate / reconnect / focus-catch-up / read /
  pagination tests still pass.
- `MenuManagePage.test.tsx` — the branch sits at the top and the three sections
  are behind one entry; switching sections does not leave the page; the
  categories section renders; an item unavailable in the branch is shown as
  unavailable with `aria-checked="false"` instead of being hidden; the switch
  writes `updateMenuItemAvailability(itemId, branchId, true)` and toasts; a
  failed write rolls back; a tenant-wide scope asks for a branch; the inline
  branch picker enables the switches.
- `OrdersPage.test.tsx` — five columns with the two delivery states separate; the
  customer-received action sends transition code 6 and moves the card; staff
  without `orders.status.update` do not see the action; history still lists both
  delivery states.
- `orders.test.ts` — 5 → `outForDelivery`, 6 → `deliveredToCustomer`, 5 → 6
  transition, nothing after 6.

## What is left for the owner

1. Review and merge the branch (`AB/realtime-notifications-items-tab-delivery-status`)
   into **`DEV`**, not `master`.
2. Confirm the 5 → 6 transition with the backend team (section 3).
3. Confirm the hub enforces branch scope server-side; the client now refuses
   events outside the user's branches, but the server is the boundary.
4. A pass in a real browser against a real tenant: the screens were verified in
   the mock build (screenshots: orders board with five columns, merged menu page,
   categories section), but the real tenant's data, fonts and permissions are the
   final check.
