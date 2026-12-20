import type { Api } from '../api/Api'
import type { AdminOrderListItem, ListOrdersQuery, PagedResult } from '../api/types'

function dedupeOrders(
  items: AdminOrderListItem[],
  allowedBranchIds?: readonly string[] | null,
  onHiddenBranchOrder?: (order: AdminOrderListItem) => void,
): AdminOrderListItem[] {
  const allowed = allowedBranchIds && allowedBranchIds.length > 0 ? new Set(allowedBranchIds) : null
  const seen = new Set<string>()
  const result: AdminOrderListItem[] = []
  for (const item of items) {
    if (seen.has(item.orderId)) continue
    seen.add(item.orderId)
    // An order with no branch at all is kept: there is nothing to hide behind.
    // An order that names a branch outside the caller's list is not displayed,
    // because that is another branch's data, but it is reported instead of
    // disappearing (the caller surfaces it as a warning).
    if (allowed && item.branchId && !allowed.has(item.branchId)) {
      onHiddenBranchOrder?.(item)
      continue
    }
    result.push(item)
  }
  return result
}

/**
 * Fetches one page of orders scoped to a chosen branch or, when "All branches"
 * is selected, across the caller's allowed branches so data from other branches is excluded.
 */
export async function listScopedOrdersPage(
  api: Pick<Api, 'listOrders'>,
  query: ListOrdersQuery,
  branchId?: string | null,
  allowedBranchIds?: readonly string[] | null,
  signal?: AbortSignal,
  onHiddenBranchOrder?: (order: AdminOrderListItem) => void,
): Promise<PagedResult<AdminOrderListItem>> {
  if (branchId) {
    return api.listOrders({ ...query, branchId }, signal)
  }
  if (!allowedBranchIds || allowedBranchIds.length === 0) {
    return api.listOrders(query, signal)
  }
  if (allowedBranchIds.length === 1) {
    const onlyBranchId = allowedBranchIds[0]
    const page = await api.listOrders({ ...query, branchId: onlyBranchId }, signal)
    const items = dedupeOrders(page.items, allowedBranchIds, onHiddenBranchOrder)
    return { ...page, items, totalCount: items.length }
  }

  const pages = await Promise.all(
    allowedBranchIds.map((id) => api.listOrders({ ...query, branchId: id }, signal)),
  )
  const merged = dedupeOrders(
    pages.flatMap((page) => page.items),
    allowedBranchIds,
    onHiddenBranchOrder,
  ).sort((a, b) => (Date.parse(b.createdAtUtc) || 0) - (Date.parse(a.createdAtUtc) || 0))

  const limit = query.pageSize ?? 20
  const items = merged.slice(0, limit)
  return {
    items,
    totalCount: merged.length,
    page: query.pageNumber ?? 1,
    pageSize: limit,
    totalPages: Math.max(1, Math.ceil(merged.length / Math.max(1, limit))),
    hasPreviousPage: false,
    hasNextPage: pages.some((page) => page.hasNextPage) || merged.length > limit,
  }
}

/**
 * Walks paginated order results within a date window scoped to either a selected branch,
 * the caller's allowed branch subset (when "All branches" is selected), or the full tenant.
 */
export async function loadAllScopedOrders(
  api: Pick<Api, 'listOrders'>,
  baseQuery: Omit<ListOrdersQuery, 'pageNumber' | 'branchId'>,
  options: {
    branchId?: string | null
    allowedBranchIds?: readonly string[] | null
    maxPages?: number
    signal?: AbortSignal
  } = {},
): Promise<AdminOrderListItem[]> {
  const { branchId = null, allowedBranchIds = null, maxPages = 20, signal } = options

  const loadForBranch = async (targetBranchId?: string): Promise<AdminOrderListItem[]> => {
    const collected: AdminOrderListItem[] = []
    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
      const page = await api.listOrders(
        {
          ...baseQuery,
          pageNumber,
          ...(targetBranchId ? { branchId: targetBranchId } : {}),
        },
        signal,
      )
      collected.push(...page.items)
      if (!page.hasNextPage || page.items.length === 0) break
    }
    return collected
  }

  if (branchId) {
    const items = await loadForBranch(branchId)
    return dedupeOrders(items, [branchId])
  }
  if (!allowedBranchIds || allowedBranchIds.length === 0) {
    return loadForBranch(undefined)
  }
  if (allowedBranchIds.length === 1) {
    const items = await loadForBranch(allowedBranchIds[0])
    return dedupeOrders(items, allowedBranchIds)
  }

  const perBranch = await Promise.all(allowedBranchIds.map((id) => loadForBranch(id)))
  return dedupeOrders(perBranch.flat(), allowedBranchIds)
}
