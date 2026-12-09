export type BusinessType = "grocery" | "pharmacy" | "aquarium" | "custom";

export type LogoStorageType = "base64" | "storage";

export type MemberRole = "admin" | "super_admin";
export type MemberStatus = "active" | "invited" | "disabled";
export type InviteStatus = "active" | "used" | "revoked";

export type PermissionKey =
  | "canCreateSales"
  | "canEditSales"
  | "canDeleteProducts"
  | "canRestockInventory"
  | "canManageCustomers"
  | "canCollectDue"
  | "canExportReports";

export type MemberPermissions = Record<PermissionKey, boolean>;

export type AuditAction =
  | "member.created"
  | "member.disabled"
  | "member.enabled"
  | "member.permissions_updated"
  | "member.removed"
  | "invite.created"
  | "invite.revoked"
  | "invite.redeemed"
  | "shop.updated"
  | "sale.edited"
  | "stock.edited"
  | "due.edited"
  | "data.exported";

export type AuditCategory =
  | "team"
  | "invites"
  | "shop"
  | "sales"
  | "inventory"
  | "dues"
  | "exports";

export type StockChangeType =
  | "initial"
  | "restock"
  | "sale"
  | "adjustment"
  | "return"
  | "damage";

export type PaymentMethod =
  | "cash"
  | "card"
  | "mobile_banking"
  | "bank_transfer"
  | "credit";

export type DuePaymentMethod = Exclude<PaymentMethod, "credit">;

export type PaymentStatus = "paid" | "partial" | "due";

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  shopId?: string;
  role?: MemberRole;
  defaultShopId?: string;
  shopIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Shop {
  id: string;
  name: string;
  businessType: BusinessType;
  customBusinessType?: string;
  logoBase64?: string;
  logoUrl?: string;
  logoStorageType: LogoStorageType;
  ownerId: string;
  currency: string;
  phone?: string;
  address?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopMember {
  id: string;
  shopId: string;
  uid: string;
  email: string;
  displayName?: string;
  role: MemberRole;
  isOriginalOwner: boolean;
  status: MemberStatus;
  inviteCode?: string;
  permissions?: Partial<MemberPermissions>;
  joinedAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  shopId: string;
  action: AuditAction;
  category: AuditCategory;
  actorUid: string;
  actorName: string;
  actorRole: MemberRole;
  targetId?: string;
  targetLabel?: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface ShopInvite {
  code: string;
  shopId: string;
  shopName: string;
  createdBy: string;
  createdByEmail: string;
  role: "admin";
  status: InviteStatus;
  createdAt: string;
  expiresAt: string;
  usedBy?: string;
  usedByEmail?: string;
  usedAt?: string;
}

export interface Category {
  id: string;
  shopId: string;
  name: string;
  description?: string;
  color?: string;
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  shopId: string;
  categoryId: string;
  categoryName: string;
  name: string;
  costPrice: number;
  sellingPrice: number;
  quantity: number;
  lowStockThreshold: number;
  expiryDate?: string;
  stockEntryDate: string;
  unit?: string;
  sku?: string;
  barcode?: string;
  notes?: string;
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockHistory {
  id: string;
  shopId: string;
  productId: string;
  productName: string;
  type: StockChangeType;
  quantityAdded: number;
  costPrice: number;
  totalCost: number;
  date: string;
  previousQuantity?: number;
  newQuantity?: number;
  sellingPrice?: number;
  expiryDate?: string;
  referenceId?: string;
  note?: string;
  createdBy?: string;
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  unit?: string;
  quantity: number;
  costPriceAtSale: number;
  sellingPriceAtSale: number;
  subtotal: number;
}

export interface Sale {
  id: string;
  shopId: string;
  invoiceNumber: string;
  saleDate: string;
  customerId?: string;
  customerName: string;
  isWalkIn: boolean;
  items: SaleItem[];
  totalRevenue: number;
  totalCost: number;
  netProfit: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  notes?: string;
  createdBy: string;
  createdByName?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  totalPurchased: number;
  currentDue: number;
  totalPaid?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DuePayment {
  id: string;
  shopId: string;
  customerId: string;
  customerName?: string;
  saleId?: string;
  amount: number;
  paymentMethod: DuePaymentMethod;
  previousDue: number;
  remainingDue: number;
  note?: string;
  receivedBy: string;
  paidAt: string;
  createdAt: string;
}
