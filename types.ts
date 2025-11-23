
export enum PaymentMethod {
  CASH = 'Cash',
  CARD = 'Card',
  MOBILE_MONEY = 'Mobile Money',
  CREDIT = 'Credit',
}

export interface Product {
  id: string;
  name: string;
  quantity: number;
  lowStockAlert: number;
  costPrice: number;
  sellingPrice: number;
  productCode?: string;
  expiryDate?: string;
  imageUrl?: string;
  lastEditedAt?: string;
  // New fields from CSV update
  description?: string;
  expirationAlert?: '1_week' | '2_weeks' | '1_month' | '2_months';
  wholesalePrice?: number;
  retailPrice?: number;
  singleUnitPrice?: number;
  minWholesaleQuantity?: number;
  category?: string;
  brand?: string;
  supplierName?: string;
  supplierContact?: string;
  supplierEmail?: string;
}

export interface CartItem {
  productId: string;
  name: string;
  quantity: number;
  sellingPrice: number;
}

export interface Sale {
  id: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  customerName?: string;
  customerPhone?: string;
  customerLocation?: string;
  timestamp: string; // ISO string format
  employeeId?: string; // Track who made the sale
  employeeName?: string;
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
}

export interface Expense {
  id: string;
  description: string;
  category: string;
  amount: number;
  timestamp: string; // ISO string format
}

export enum Role {
  DIRECTOR = 'Director',
  MANAGER = 'Manager',
  CASHIER = 'Cashier',
  SALES_ASSOCIATE = 'Sales Associate',
  SUPER_ADMIN = 'Super Admin',
}

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: Role;
  shopId: string | null; // CRITICAL: Links employee to a specific shop (Null for new Directors)
  auth_user_id?: string; // Links to Supabase Auth User ID
  is_active?: boolean;
}

export type SubscriptionStatus = 'trial' | 'active' | 'expired';
export type SubscriptionPlan = 'monthly' | 'yearly' | 'custom' | null;

export interface ShopDetails {
  id: string; // Mapped to DB 'id'
  name: string; // Mapped to DB 'name'
  slug: string; // Mapped to DB 'slug'
  address: string; // Mapped to DB 'address'
  contactPhone: string; // Mapped to DB 'contact_phone'

  // Optional fields for UI state, might not be in provided DB schema list yet
  logo?: string;
  trialStartDate?: string;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionPlan?: SubscriptionPlan;
  subscriptionMonths?: number; // For custom duration subscriptions
  subscriptionExpiryDate?: string; // ISO string
  lastNotificationDate?: string;
  pendingActivationCode?: string;
}

// --- New Interfaces for Extended Features ---

export interface Customer {
  id: string;
  name: string;
  phone: string;
  loyaltyPoints: number;
  totalSpent: number;
  lastVisit: string;
}

export interface HeldCart {
  id: string;
  items: CartItem[];
  timestamp: string;
  customerName?: string;
  note?: string;
}

export type ShopTab = 'INVENTORY' | 'TEAM' | 'AUDIT';
