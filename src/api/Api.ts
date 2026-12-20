import type { CreateDailyOfferInput, DailyOffer, DailyOfferItemInput } from './dailyOffers'
import type { AddOn, CreateAddOnInput, ListAddOnsQuery, UpdateAddOnInput } from './addOns'
import type {
  CreateMenuItemInput,
  ManagedMenuItem,
  MenuItemImageUploadRequest,
  MenuItemImageUploadUrl,
  UpdateMenuItemInput,
} from './menuItems'
import type {
  CategorySummary,
  CreateCategoryInput,
  ManagedCategory,
  ReorderCategoriesInput,
  UpdateCategoryInput,
} from './categories'
import type { CreateRoleInput, PermissionInfo, RoleSummary, RoleTemplate, UpdateRoleInput } from './roles'
import type {
  InviteStaffInput,
  ListStaffInvitationsQuery,
  ListStaffQuery,
  StaffInvitation,
  StaffUser,
  UpdateStaffInput,
} from './staff'
import type {
  BranchDetails,
  CreateBranchInput,
  DeliverySettings,
  ListBranchesQuery,
  UpdateBranchInput,
} from './branches'
import type {
  CreateOfferInput,
  ListOffersQuery,
  OfferImageUploadRequest,
  OfferImageUploadUrl,
  OfferStatusInput,
  PromotionalOffer,
  UpdateOfferInput,
} from './offers'
import type { Coupon, CreateCouponInput, ListCouponsQuery, UpdateCouponInput } from './coupons'
import type {
  LoyaltyConfig,
  LoyaltyImageUploadRequest,
  LoyaltyImageUploadUrl,
  LoyaltyReward,
  SaveLoyaltyConfigInput,
  SaveLoyaltyRewardInput,
} from './loyalty'
import type { BroadcastOfferCampaignResponse, NotificationFeed, NotificationListQuery } from './notifications'
import type {
  AdminOrderDetails,
  AdminOrderListItem,
  PaymentMethodName,
  RestaurantPaymentMethodConfig,
  UpdatePaymentMethodInput,
  BrandingFetchResult,
  ListOrdersQuery,
  MenuCategory,
  PagedResult,
  ReportRange,
  ReportsSummary,
  RestaurantSettings,
} from './types'

// Single interface describing the dashboard operations
export interface Api {
  listOrders(query?: ListOrdersQuery, signal?: AbortSignal): Promise<PagedResult<AdminOrderListItem>>
  transitionOrderStatus(id: string, targetStatus: number, signal?: AbortSignal): Promise<void>
  getOrderDetails(id: string, signal?: AbortSignal): Promise<AdminOrderDetails>
  getOrderReceiptHtml(id: string, signal?: AbortSignal): Promise<string>
  acceptOrder(id: string, signal?: AbortSignal): Promise<void>
  rejectOrder(id: string, rejectionReason: string, signal?: AbortSignal): Promise<void>
  confirmPayment(id: string, signal?: AbortSignal): Promise<void>
  rejectPaymentProof(id: string, rejectionReason: string, signal?: AbortSignal): Promise<void>
  // POST /api/v1/orders/{id}/mark-refunded (RefundRequired -> Refunded)
  markPaymentRefunded(id: string, signal?: AbortSignal): Promise<void>
  listPaymentMethods(signal?: AbortSignal): Promise<RestaurantPaymentMethodConfig[]>
  updatePaymentMethod(
    method: PaymentMethodName,
    input: UpdatePaymentMethodInput,
    signal?: AbortSignal,
  ): Promise<RestaurantPaymentMethodConfig>
  createOfferImageUploadUrl(input: OfferImageUploadRequest, signal?: AbortSignal): Promise<OfferImageUploadUrl>
  createOffer(input: CreateOfferInput, signal?: AbortSignal): Promise<PromotionalOffer>
  listOffers(query?: ListOffersQuery, signal?: AbortSignal): Promise<PagedResult<PromotionalOffer>>
  getOffer(id: string, signal?: AbortSignal): Promise<PromotionalOffer>
  updateOffer(id: string, input: UpdateOfferInput, signal?: AbortSignal): Promise<PromotionalOffer>
  setOfferStatus(id: string, input: OfferStatusInput, signal?: AbortSignal): Promise<PromotionalOffer>
  deleteOffer(id: string, signal?: AbortSignal): Promise<void>
  broadcastOfferCampaign(offerId: string, signal?: AbortSignal): Promise<BroadcastOfferCampaignResponse>
  createDailyOffer(input: CreateDailyOfferInput, signal?: AbortSignal): Promise<DailyOffer>
  setDailyOfferEnabled(id: string, isEnabled: boolean, signal?: AbortSignal): Promise<DailyOffer>
  setDailyOfferItems(id: string, items: DailyOfferItemInput[], signal?: AbortSignal): Promise<DailyOffer>
  listCoupons(query?: ListCouponsQuery, signal?: AbortSignal): Promise<PagedResult<Coupon>>
  createCoupon(input: CreateCouponInput, signal?: AbortSignal): Promise<Coupon>
  updateCoupon(id: string, input: UpdateCouponInput, signal?: AbortSignal): Promise<Coupon>
  deleteCoupon(id: string, signal?: AbortSignal): Promise<void>
  // Loyalty program (owner only): /api/v1/admin/loyalty.
  getLoyaltyConfig(signal?: AbortSignal): Promise<LoyaltyConfig>
  saveLoyaltyConfig(input: SaveLoyaltyConfigInput, signal?: AbortSignal): Promise<LoyaltyConfig>
  setLoyaltyStatus(isEnabled: boolean, signal?: AbortSignal): Promise<LoyaltyConfig>
  createLoyaltyImageUploadUrl(input: LoyaltyImageUploadRequest, signal?: AbortSignal): Promise<LoyaltyImageUploadUrl>
  listLoyaltyRewards(isActive?: boolean, signal?: AbortSignal): Promise<LoyaltyReward[]>
  createLoyaltyReward(input: SaveLoyaltyRewardInput, signal?: AbortSignal): Promise<LoyaltyReward>
  updateLoyaltyReward(id: string, input: SaveLoyaltyRewardInput, signal?: AbortSignal): Promise<LoyaltyReward>
  setLoyaltyRewardStatus(id: string, isActive: boolean, signal?: AbortSignal): Promise<LoyaltyReward>
  deleteLoyaltyReward(id: string, signal?: AbortSignal): Promise<void>
  listBranches(query?: ListBranchesQuery, signal?: AbortSignal): Promise<PagedResult<BranchDetails>>
  getBranch(id: string, signal?: AbortSignal): Promise<BranchDetails>
  createBranch(input: CreateBranchInput, signal?: AbortSignal): Promise<BranchDetails>
  updateBranch(id: string, input: UpdateBranchInput, signal?: AbortSignal): Promise<BranchDetails>
  createMenuItemImageUploadUrl(input: MenuItemImageUploadRequest, signal?: AbortSignal): Promise<MenuItemImageUploadUrl>
  createMenuItem(input: CreateMenuItemInput, signal?: AbortSignal): Promise<ManagedMenuItem>
  updateMenuItem(id: string, input: UpdateMenuItemInput, signal?: AbortSignal): Promise<ManagedMenuItem>
  removeMenuItemImage(id: string, signal?: AbortSignal): Promise<ManagedMenuItem>
  deleteMenuItem(id: string, signal?: AbortSignal): Promise<void>
  listAddOns(query?: ListAddOnsQuery, signal?: AbortSignal): Promise<PagedResult<AddOn>>
  createAddOn(itemId: string, input: CreateAddOnInput, signal?: AbortSignal): Promise<AddOn>
  updateAddOn(itemId: string, addOnId: string, input: UpdateAddOnInput, signal?: AbortSignal): Promise<AddOn>
  deleteAddOn(itemId: string, addOnId: string, signal?: AbortSignal): Promise<void>
  listRootCategories(signal?: AbortSignal): Promise<CategorySummary[]>
  listSubcategories(categoryId: string, signal?: AbortSignal): Promise<CategorySummary[]>
  createCategory(input: CreateCategoryInput, signal?: AbortSignal): Promise<ManagedCategory>
  updateCategory(id: string, input: UpdateCategoryInput, signal?: AbortSignal): Promise<ManagedCategory>
  reorderCategories(input: ReorderCategoriesInput, signal?: AbortSignal): Promise<void>
  deleteCategory(id: string, signal?: AbortSignal): Promise<void>
  listPermissions(signal?: AbortSignal): Promise<PermissionInfo[]>
  listRoleTemplates(signal?: AbortSignal): Promise<RoleTemplate[]>
  listRoles(signal?: AbortSignal): Promise<RoleSummary[]>
  getRole(id: string, signal?: AbortSignal): Promise<RoleSummary>
  createRole(input: CreateRoleInput, signal?: AbortSignal): Promise<RoleSummary>
  updateRole(id: string, input: UpdateRoleInput, signal?: AbortSignal): Promise<RoleSummary>
  replaceRolePermissions(id: string, permissionKeys: string[], signal?: AbortSignal): Promise<void>
  deleteRole(id: string, signal?: AbortSignal): Promise<void>
  listStaff(query?: ListStaffQuery, signal?: AbortSignal): Promise<PagedResult<StaffUser>>
  listStaffInvitations(query?: ListStaffInvitationsQuery, signal?: AbortSignal): Promise<PagedResult<StaffInvitation>>
  inviteStaff(input: InviteStaffInput, signal?: AbortSignal): Promise<StaffInvitation>
  resendStaffInvitation(id: string, signal?: AbortSignal): Promise<void>
  cancelStaffInvitation(id: string, signal?: AbortSignal): Promise<void>
  updateStaff(id: string, input: UpdateStaffInput, signal?: AbortSignal): Promise<void>
  changeStaffRole(id: string, roleId: string, signal?: AbortSignal): Promise<void>
  updateStaffBranches(id: string, branchIds: string[], signal?: AbortSignal): Promise<void>
  deactivateStaff(id: string, signal?: AbortSignal): Promise<void>
  reactivateStaff(id: string, signal?: AbortSignal): Promise<void>
  deleteStaff(id: string, signal?: AbortSignal): Promise<void>
  getDeliverySettings(signal?: AbortSignal): Promise<DeliverySettings>
  updateDeliverySettings(input: DeliverySettings, signal?: AbortSignal): Promise<DeliverySettings>
  getBranding(etag?: string, signal?: AbortSignal): Promise<BrandingFetchResult>
  // branchId scopes per-branch availability; omit it for the restaurant-wide read
  listMenu(signal?: AbortSignal, branchId?: string | null): Promise<MenuCategory[]>
  updateMenuItemAvailability(itemId: string, branchId: string, available: boolean, signal?: AbortSignal): Promise<void>
  getReportsSummary(range: ReportRange, signal?: AbortSignal, branchId?: string | null, allowedBranchIds?: readonly string[] | null): Promise<ReportsSummary>
  getRestaurantSettings(signal?: AbortSignal): Promise<RestaurantSettings>
  updateRestaurantSettings(settings: RestaurantSettings, signal?: AbortSignal): Promise<void>
  // Staff notifications (order alerts and payment proofs), newest first.
  listNotifications(query?: NotificationListQuery, signal?: AbortSignal): Promise<NotificationFeed>
  markNotificationRead(notificationId: string, signal?: AbortSignal): Promise<void>
  markAllNotificationsRead(signal?: AbortSignal): Promise<void>
}
