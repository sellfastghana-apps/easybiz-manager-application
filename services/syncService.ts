import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './supabaseClient';
import {
  Product,
  Sale,
  Expense,
  Employee,
  ShopDetails,
  Customer,
  HeldCart,
  SubscriptionStatus,
  Role,
  SubscriptionPlan
} from '../types';

import { offlineService } from './offlineService';

// Offline Queue Processing
const drainQueue = async () => {
  if (!navigator.onLine) return;

  try {
    const queue = await offlineService.getQueue();
    if (queue.length === 0) return;

    console.log(`[Sync] Processing ${queue.length} offline actions...`);

    for (const item of queue) {
      try {
        let success = false;

        switch (item.type) {
          case 'ADD_SALE':
            // Payload: { sales: Sale[], shopId: string, employeeId: string }
            const saleResult = await syncService.saveSales(item.payload.sales, item.shopId, item.payload.employeeId);
            success = saleResult.success;
            break;
          case 'ADD_EXPENSE':
            // Payload: Expense
            await syncService.saveExpenses(item.shopId, [item.payload]);
            success = true;
            break;
          case 'ADD_HELD_CART':
            // Payload: HeldCart
            await syncService.saveHeldCart(item.shopId, item.payload);
            success = true;
            break;
          // Add other cases as needed
        }

        if (success) {
          await offlineService.removeFromQueue(item.id!);
        }
      } catch (e) {
        console.error(`[Sync] Failed to process action ${item.id} (${item.type}):`, e);
        // Keep in queue to retry later
      }
    }
  } catch (e) {
    console.error('[Sync] Error draining queue:', e);
  }
};

export const trySyncQueued = async () => {
  if (navigator.onLine) {
    await drainQueue();
  }
};

// Maps DB columns (shop_name, location, contact) to ShopDetails interface
const mapShopRowToShopDetails = (data: any): ShopDetails => {
  return {
    id: data?.id ?? null,
    name: data?.shop_name ?? '', // Mapped from shop_name
    slug: data?.slug ?? '',
    address: data?.location ?? '', // Mapped from location
    contactPhone: data?.contact ?? '', // Mapped from contact
    logo: data?.logo_url ?? '', // Mapped from logo_url
    trialStartDate: data?.trial_start_date ?? null,
    subscriptionStatus: data?.subscription_status ?? 'trial',
    subscriptionPlan: data?.subscription_plan ?? null, // Now mapped from DB
    subscriptionMonths: data?.subscription_months ?? null, // Now mapped from DB
    subscriptionExpiryDate: data?.subscription_expiry_date ?? null, // Now mapped from DB
    pendingActivationCode: data?.pending_activation_code ?? null
  } as ShopDetails;
};

// Helper to map DB Employee row to Typescript Employee interface
// Helper to map DB Employee row to Typescript Employee interface
const mapEmployeeRow = (row: any): Employee => ({
  id: row.id,
  firstName: row.first_name,
  lastName: row.last_name,
  email: row.email,
  phone: row.phone, // Reverted to phone
  role: row.role as Role,
  shopId: row.shop_id, // Can be null now
  auth_user_id: row.auth_user_id,
  is_active: row.is_active
});

const mapSaleRow = (s: any): Sale => ({
  id: s.id,
  items: (s.sale_items || []).map((i: any) => ({
    productId: i.product_id, name: i.product_name, quantity: i.quantity, sellingPrice: i.selling_price
  })),
  subtotal: s.subtotal, discount: s.discount, total: s.total, paymentMethod: s.payment_method,
  timestamp: s.timestamp, employeeId: s.employee_id, loyaltyPointsEarned: s.loyalty_points_earned
});

export type AuthResult = {
  success: boolean;
  user?: Employee;
  shopId?: string;
  message?: string;
};

export const syncService = {
  trySyncQueued,

  // --- Initialization ---
  isFirstRun: async (): Promise<boolean> => {
    // Check if there are any employees at all to determine if this is a fresh install
    try {
      const { count, error } = await supabase.from('employees').select('*', { count: 'exact', head: true });
      if (error) return true;
      return (count ?? 0) === 0;
    } catch (e) {
      return true;
    }
  },

  // --- Auth: Sign Up (Director) ---
  signUpDirector: async (director: Employee & { password?: string }, shopDetails?: ShopDetails): Promise<AuthResult> => {
    const email = director.email;

    // 1. Supabase Auth Signup
    // We use metadata to store basic info, but the real source of truth is the 'employees' table.
    const initialMetadata = {
      first_name: director.firstName ?? "",
      last_name: director.lastName ?? "",
      phone: director.phone ?? "",
      role: "Director"
    };

    let authData, authError;
    try {
      ({ data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password: director.password || 'EasyBiz123!',
        options: { data: initialMetadata }
      }));
    } catch (e) {
      authError = e;
    }

    if (authError) {
      return { success: false, message: authError.message || "Registration error. Please contact support." };
    }

    if (!authData?.session) {
      return { success: true, message: "Account created. Please confirm your email before continuing." };
    }

    // 2. Create Employee Record (Director)
    // CRITICAL: shop_id is NULL because the shop has not been created yet.
    const userId = authData.user?.id;
    if (!userId) {
      return { success: false, message: 'Auth succeeded but no user id found.' };
    }

    // Changed to INSERT and removed 'id' to let DB generate it (avoids RLS/permission issues with upsert)
    // REMOVED .select() because the user likely has no SELECT policy for employees, which causes RLS error on return.
    const { error: empError } = await supabase.from('employees').insert([{
      shop_id: null, // Explicitly null
      auth_user_id: userId,
      first_name: director.firstName ?? "",
      last_name: director.lastName ?? "",
      email: email,
      phone: director.phone ?? "", // Using 'phone' column
      role: 'Director', // Enforce Director role (Title Case)
      is_active: true
    }]);

    if (empError) {
      // If employee creation fails, we might want to cleanup the auth user, but for now just return error
      return { success: false, message: 'Failed to create profile: ' + empError.message };
    }

    // Success — return user info with null shopId
    // The UI should detect this state (shopId === null) and redirect to Shop Registration
    // We don't have the DB-generated ID because we didn't select it, but we have auth_user_id which is sufficient for linking.
    return { success: true, user: { ...director, id: userId, auth_user_id: userId, shopId: null }, shopId: undefined };
  },

  // --- Reporting RPCs ---
  getDashboardStats: async (shopId: string, startDate: Date, endDate: Date) => {
    if (!shopId) return { totalSales: 0, transactionCount: 0, topProducts: [] };

    const { data, error } = await supabase.rpc('get_dashboard_stats', {
      p_shop_id: shopId,
      p_start_date: startDate.toISOString(),
      p_end_date: endDate.toISOString()
    });

    if (error) {
      console.error("Error fetching dashboard stats:", JSON.stringify(error, null, 2));
      console.error("Params:", { shopId, startDate: startDate.toISOString(), endDate: endDate.toISOString() });
      return null;
    }
    return data;
  },

  getSalesReport: async (shopId: string, startDate: Date, endDate: Date, interval: 'day' | 'week' | 'month') => {
    if (!shopId) return [];
    const { data, error } = await supabase.rpc('get_sales_report', {
      p_shop_id: shopId,
      p_start_date: startDate.toISOString(),
      p_end_date: endDate.toISOString(),
      p_interval: interval
    });

    if (error) {
      console.error("Error fetching sales report:", error);
      return [];
    }
    return data;
  },

  // --- Auth: Create Employee (Staff) ---
  createEmployee: async (employee: Employee & { password?: string }): Promise<{ success: boolean; message?: string }> => {
    console.time("CreateEmployee-Total");

    console.time("CreateEmployee-Import");
    // We use a temporary client to avoid signing out the current user (Director)
    // This is necessary because supabase.auth.signUp automatically signs in the new user
    const { createClient } = await import('@supabase/supabase-js');
    const { SUPABASE_URL, SUPABASE_ANON_KEY } = await import('./supabaseClient');
    console.timeEnd("CreateEmployee-Import");

    console.time("CreateEmployee-Init");
    const tempSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `temp_employee_creation_${Date.now()}`, // Unique key per instance to avoid warnings
        storage: { // Use in-memory storage to avoid conflicts
          getItem: () => null,
          setItem: () => { },
          removeItem: () => { },
        }
      }
    });
    console.timeEnd("CreateEmployee-Init");

    const email = employee.email;
    const password = employee.password || 'EasyBiz123!'; // Default password if not provided

    // 1. Create Auth User
    console.time("CreateEmployee-SignUp");
    const { data: authData, error: authError } = await tempSupabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          first_name: employee.firstName,
          last_name: employee.lastName,
          role: employee.role,
          phone: employee.phone
        }
      }
    });
    console.timeEnd("CreateEmployee-SignUp");

    if (authError) {
      console.error("Auth SignUp Error:", authError);
      if (authError.message.includes('already registered') || authError.message.includes('already exists')) {
        return { success: false, message: 'This email is already registered.' };
      }
      return { success: false, message: authError.message };
    }

    if (!authData.user) {
      return { success: false, message: 'Failed to create auth user.' };
    }

    // 2. Insert into employees table
    // Note: The Director (current user) is performing this insert. 
    // RLS must allow Directors to insert into employees table for their shop.
    console.time("CreateEmployee-DBInsert");
    const { error: dbError } = await supabase.from('employees').insert([{
      shop_id: employee.shopId,
      auth_user_id: authData.user.id,
      first_name: employee.firstName,
      last_name: employee.lastName,
      email: email,
      phone: employee.phone,
      role: employee.role,
      is_active: true
    }]);
    console.timeEnd("CreateEmployee-DBInsert");

    console.timeEnd("CreateEmployee-Total");

    if (dbError) {
      return { success: false, message: 'Auth created but failed to save profile: ' + dbError.message };
    }

    return { success: true };
  },

  // --- Shop Registration (Post-Auth) ---
  registerShop: async (directorId: string, shopDetails: ShopDetails): Promise<{ success: boolean, shopId?: string, message?: string }> => {
    const shopId = crypto.randomUUID();
    const slug = (shopDetails.name || "").toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');

    // 1. Create Shop
    const { error: shopError } = await supabase.from('shops').insert([{
      id: shopId,
      owner_id: directorId, // Link owner explicitly
      shop_name: shopDetails.name,
      location: shopDetails.address,
      contact: shopDetails.contactPhone,
      logo_url: shopDetails.logo || null,
      slug: slug,
      subscription_status: 'trial',
      trial_start_date: new Date().toISOString()
    }]);

    if (shopError) {
      return { success: false, message: 'Shop creation failed: ' + shopError.message };
    }

    // 2. Link Director to Shop
    const { error: linkError } = await supabase
      .from('employees')
      .update({ shop_id: shopId })
      .eq('auth_user_id', directorId);

    if (linkError) {
      return { success: false, message: 'Failed to link shop to account: ' + linkError.message };
    }

    return { success: true, shopId };
  },

  // --- Auth: Login ---
  authenticateUser: async (email: string, password: string): Promise<AuthResult> => {
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (authError || !authData.user) {
        return { success: false, message: 'Invalid email or password.' };
      }

      // Fetch full employee profile
      let { data: employee, error: empError } = await supabase
        .from('employees')
        .select('*')
        .eq('auth_user_id', authData.user.id)
        .maybeSingle();



      if (empError || !employee) {
        await supabase.auth.signOut();
        return { success: false, message: 'User profile not found. Please contact support.' };
      }

      const userObj = mapEmployeeRow(employee);

      // If shop_id is null/empty, it will be handled by UI to show Shop Registration
      return { success: true, user: userObj, shopId: employee.shop_id || undefined };
    } catch (e) {
      console.error("Login Error", e);
      return { success: false, message: 'Authentication failed.' };
    }
  },

  // --- Auth: Restore Session ---
  restoreSession: async (): Promise<AuthResult> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return { success: false };

      const { data: employee } = await supabase
        .from('employees')
        .select('*')
        .eq('auth_user_id', session.user.id)
        .maybeSingle();

      if (!employee) return { success: false };

      const userObj = mapEmployeeRow(employee);

      return { success: true, user: userObj, shopId: employee.shop_id || undefined };
    } catch (e) {
      return { success: false };
    }
  },

  logout: async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('easybiz_user');
    localStorage.removeItem('easybiz_shop_id');
  },

  sendPasswordResetEmail: async (email: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin, // Redirect back to the app after clicking the link
      });
      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Password reset error:', error);
      return { success: false, message: error.message || 'Failed to send reset email.' };
    }
  },

  authenticateSuperAdmin: async (password: string): Promise<boolean> => {
    const adminKey = process.env.REACT_APP_SUPER_ADMIN_KEY || 'admin123';
    return password === adminKey;
  },

  updateEmployeeProfile: async (id: string, updates: { firstName?: string; lastName?: string }): Promise<{ success: boolean; message?: string }> => {
    try {
      const { error } = await supabase
        .from('employees')
        .update({
          first_name: updates.firstName,
          last_name: updates.lastName
        })
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error('Profile update error:', error);
      return { success: false, message: error.message || 'Failed to update profile.' };
    }
  },

  // --- Data Methods (Syncing) ---

  validatePhoneNumber: (phone: string): boolean => /^\d{10,15}$/.test(phone.trim()),

  checkUniqueness: async (field: 'email' | 'shopName', value: string): Promise<boolean> => {
    try {
      const val = value.trim();
      let table = '', column = '';
      if (field === 'shopName') { table = 'shops'; column = 'shop_name'; }
      else if (field === 'email') { table = 'employees'; column = 'email'; }

      if (!table) return false;

      const { data, error } = await supabase.from(table).select(column).ilike(column, val).limit(1);
      if (error) return true;
      return (data || []).length === 0;
    } catch (e) {
      return true;
    }
  },

  getShopDetails: async (shopId: string): Promise<ShopDetails | null> => {
    if (!shopId) return null;
    try {
      const { data, error } = await supabase.from('shops').select('*').eq('id', shopId).single();
      if (error) throw error;
      const details = mapShopRowToShopDetails(data);
      await offlineService.cacheShopDetails(details);
      return details;
    } catch (e) {
      console.warn('Fetching shop details offline/failed, using cache');
      return await offlineService.getCachedShopDetails(shopId) || null;
    }
  },

  saveShopDetails: async (shopId: string, details: ShopDetails) => {
    // Update using DB columns: shop_name, location, contact, logo_url
    await supabase.from('shops').update({
      shop_name: details.name,
      location: details.address,
      contact: details.contactPhone,
      logo_url: details.logo,
    }).eq('id', shopId);
  },

  // --- Super Admin Actions ---
  expireShop: async (shopId: string) => {
    const adminKey = process.env.REACT_APP_SUPER_ADMIN_KEY || 'admin123';
    const { error } = await supabase.rpc('admin_expire_shop', {
      target_shop_id: shopId,
      secret_key: adminKey
    });
    if (error) {
      console.error("Failed to expire shop:", error);
      alert("Failed to expire shop. Ensure you have run the 'create_admin_functions.sql' script.");
    }
  },

  updateShopSubscription: async (shopId: string, status: SubscriptionStatus) => {
    const adminKey = process.env.REACT_APP_SUPER_ADMIN_KEY || 'admin123';
    const { error } = await supabase.rpc('admin_update_subscription', {
      target_shop_id: shopId,
      new_status: status,
      secret_key: adminKey
    });
    if (error) {
      console.error("Failed to update subscription:", error);
      alert("Failed to update subscription. Ensure you have run the 'create_admin_functions.sql' script.");
    }
  },

  deleteShop: async (shopId: string): Promise<{ success: boolean; message?: string }> => {
    const adminKey = process.env.REACT_APP_SUPER_ADMIN_KEY || 'admin123';
    console.log(`[DeleteShop] Attempting to delete shop ${shopId} with key length ${adminKey.length}`);

    try {
      const { data, error } = await supabase.rpc('admin_delete_shop', {
        target_shop_id: shopId,
        secret_key: adminKey
      });

      console.log("[DeleteShop] RPC Response:", { data, error });

      if (error) {
        console.error("RPC Delete Error:", error);
        return { success: false, message: error.message };
      }

      if (data && !data.success) {
        console.error("RPC Logic Failure:", data.message);
        return { success: false, message: data.message };
      }

      return { success: true };
    } catch (e: any) {
      console.error("Failed to delete shop:", e);
      return { success: false, message: e.message || "Failed to delete shop." };
    }
  },

  getProducts: async (shopId: string): Promise<Product[]> => {
    try {
      console.log("[SyncService] Fetching products for shop:", shopId);
      const { data, error } = await supabase.from('products').select('*').eq('shop_id', shopId);
      if (error) {
        console.error("[SyncService] Product fetch error:", error);
        throw error;
      }
      console.log("[SyncService] Products fetched:", data?.length);
      const products = (data || []).map((p: any) => ({
        id: p.id, name: p.name, quantity: p.quantity, lowStockAlert: p.low_stock_alert,
        costPrice: p.cost_price, sellingPrice: p.selling_price, productCode: p.product_code,
        expiryDate: p.expiry_date, imageUrl: p.image_url, lastEditedAt: p.last_edited_at,
        description: p.description, expirationAlert: p.expiration_alert,
        wholesalePrice: p.wholesale_price, retailPrice: p.retail_price,
        singleUnitPrice: p.single_unit_price, minWholesaleQuantity: p.min_wholesale_quantity,
        category: p.category, brand: p.brand,
        supplierName: p.supplier_name, supplierContact: p.supplier_contact, supplierEmail: p.supplier_email
      }));
      await offlineService.cacheProducts(products);
      return products;
    } catch (e) {
      console.warn('Fetching products offline/failed, using cache');
      return await offlineService.getCachedProducts(shopId);
    }
  },

  saveProducts: async (shopId: string, products: Product[]) => {
    const db = products.map(p => ({
      id: p.id.length === 36 ? p.id : undefined,
      shop_id: shopId, name: p.name, quantity: p.quantity, low_stock_alert: p.lowStockAlert,
      cost_price: p.costPrice, selling_price: p.sellingPrice, product_code: p.productCode,
      expiry_date: p.expiryDate, image_url: p.imageUrl,
      last_edited_at: new Date().toISOString(),
      description: p.description, expiration_alert: p.expirationAlert,
      wholesale_price: p.wholesalePrice, retail_price: p.retailPrice,
      single_unit_price: p.singleUnitPrice, min_wholesale_quantity: p.minWholesaleQuantity,
      category: p.category, brand: p.brand,
      supplier_name: p.supplierName, supplier_contact: p.supplierContact, supplier_email: p.supplierEmail
    }));
    await supabase.from('products').upsert(db);
  },

  getSales: async (shopId: string): Promise<Sale[]> => {
    try {
      const { data, error } = await supabase.from('sales').select('*').eq('shop_id', shopId).order('timestamp', { ascending: false });
      if (error) throw error;
      const sales = (data || []).map(mapSaleRow);
      await offlineService.cacheSales(sales);
      return sales;
    } catch (e) {
      console.warn('Fetching sales offline/failed, using cache');
      return await offlineService.getCachedSales(shopId);
    }
  },

  getSalesPaginated: async (shopId: string, page: number, pageSize: number): Promise<{ sales: Sale[], count: number }> => {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, count, error } = await supabase
      .from('sales')
      .select('*', { count: 'exact' })
      .eq('shop_id', shopId)
      .order('timestamp', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('Error fetching paginated sales:', error);
      return { sales: [], count: 0 };
    }

    return { sales: (data || []).map(mapSaleRow), count: count || 0 };
  },

  // --- New Performance RPCs ---
  getTopProducts: async (shopId: string, limit: number = 10) => {
    if (!shopId) return [];
    const { data, error } = await supabase.rpc('get_top_products', {
      p_shop_id: shopId,
      p_limit: limit
    });

    if (error) {
      console.error("Error fetching top products:", error);
      return [];
    }
    return data || [];
  },

  getInventoryValuation: async (shopId: string) => {
    if (!shopId) return null;
    const { data, error } = await supabase.rpc('get_inventory_valuation', {
      p_shop_id: shopId
    });

    if (error) {
      console.error("Error fetching inventory valuation:", error);
      return null;
    }
    return data;
  },

  getExpenseSummary: async (shopId: string, startDate: Date, endDate: Date) => {
    if (!shopId) return null;
    const { data, error } = await supabase.rpc('get_expense_summary', {
      p_shop_id: shopId,
      p_start_date: startDate.toISOString(),
      p_end_date: endDate.toISOString()
    });

    if (error) {
      console.error("Error fetching expense summary:", error);
      return null;
    }
    return data;
  },

  // --- Sales & Checkout ---
  saveSales: async (sales: Sale[], shopId: string, employeeId: string): Promise<{ success: boolean; message?: string }> => {
    if (!navigator.onLine) {
      await offlineService.addToQueue({
        type: 'ADD_SALE',
        shopId,
        payload: { sales, shopId, employeeId }
      });
      return { success: true, message: 'Sale saved offline. Will sync when online.' };
    }

    try {
      // Use Atomic Transaction RPC
      for (const sale of sales) {
        const itemsPayload = sale.items.map(item => ({
          product_id: item.productId,
          quantity: item.quantity
        }));

        const { error } = await supabase.rpc('process_sale_transaction', {
          p_shop_id: shopId,
          p_employee_id: employeeId,
          p_items: itemsPayload,
          p_total: sale.total,
          p_payment_method: sale.paymentMethod
        });

        if (error) throw error;
      }

      return { success: true };
    } catch (error: any) {
      console.error("Transaction failed:", error);
      return { success: false, message: error.message || 'Transaction failed' };
    }
  },

  getExpenses: async (shopId: string): Promise<Expense[]> => {
    try {
      const { data, error } = await supabase.from('expenses').select('*').eq('shop_id', shopId).order('created_at', { ascending: false });
      if (error) throw error;
      const expenses = (data || []).map((e: any) => ({
        id: e.id, amount: e.amount, category: e.category, description: e.note, timestamp: e.incurred_at
      }));
      await offlineService.cacheExpenses(expenses);
      return expenses;
    } catch (e) {
      console.warn('Fetching expenses offline/failed, using cache');
      return await offlineService.getCachedExpenses(shopId);
    }
  },

  saveExpenses: async (shopId: string, expenses: Expense[]) => {
    if (!navigator.onLine) {
      for (const e of expenses) {
        await offlineService.addToQueue({ type: 'ADD_EXPENSE', shopId, payload: e });
      }
      return;
    }
    const db = expenses.map(e => ({
      id: e.id.length === 36 ? e.id : undefined, shop_id: shopId, amount: e.amount,
      category: e.category, note: e.description, incurred_at: e.timestamp
    }));
    await supabase.from('expenses').upsert(db);
  },

  getEmployees: async (shopId: string): Promise<Employee[]> => {
    try {
      const { data, error } = await supabase.from('employees').select('*').eq('shop_id', shopId);
      if (error) throw error;
      const employees = (data || []).map(mapEmployeeRow);
      await offlineService.cacheEmployees(employees);
      return employees;
    } catch (e) {
      console.warn('Fetching employees offline/failed, using cache');
      return await offlineService.getCachedEmployees(shopId);
    }
  },

  saveEmployees: async (shopId: string, employees: Employee[]) => {
    const db = employees.map(e => ({
      id: e.id.length === 36 ? e.id : undefined,
      shop_id: shopId,
      first_name: e.firstName,
      last_name: e.lastName,
      role: e.role,
      email: e.email,
      phone: e.phone,
      is_active: e.is_active !== undefined ? e.is_active : true
    }));
    await supabase.from('employees').upsert(db);
  },

  getCustomers: async (shopId: string): Promise<Customer[]> => {
    const { data } = await supabase.from('customers').select('*').eq('shop_id', shopId);
    return (data || []).map((c: any) => ({
      id: c.id, name: c.name, phone: c.phone, loyaltyPoints: c.loyalty_points,
      totalSpent: c.total_spent, lastVisit: c.last_visit
    }));
  },

  findCustomerByPhone: async (shopId: string, phone: string): Promise<Customer | null> => {
    const { data } = await supabase.from('customers').select('*').eq('shop_id', shopId).eq('phone', phone).single();
    if (!data) return null;
    return {
      id: data.id, name: data.name, phone: data.phone, loyaltyPoints: data.loyalty_points,
      totalSpent: data.total_spent, lastVisit: data.last_visit
    };
  },

  saveCustomer: async (shopId: string, c: Customer) => {
    await supabase.from('customers').upsert({
      id: c.id.length === 36 ? c.id : undefined, shop_id: shopId, name: c.name,
      phone: c.phone, loyalty_points: c.loyaltyPoints, total_spent: c.totalSpent, last_visit: c.lastVisit
    });
  },

  getHeldCarts: async (shopId: string): Promise<HeldCart[]> => {
    const { data } = await supabase.from('held_carts').select('*').eq('shop_id', shopId);
    return (data || []).map((h: any) => ({
      id: h.id, items: h.items_json, timestamp: h.timestamp, customerName: h.customer_name, note: h.note
    }));
  },

  saveHeldCart: async (shopId: string, c: HeldCart) => {
    if (!navigator.onLine) {
      await offlineService.addToQueue({ type: 'ADD_HELD_CART', shopId, payload: c });
      return;
    }
    await supabase.from('held_carts').insert({
      id: c.id.length === 36 ? c.id : undefined, shop_id: shopId, items_json: c.items,
      customer_name: c.customerName, note: c.note, timestamp: c.timestamp
    });
  },

  removeHeldCart: async (shopId: string, cartId: string) => {
    await supabase.from('held_carts').delete().eq('id', cartId).eq('shop_id', shopId);
  },

  getAllShops: async () => {
    const adminKey = process.env.REACT_APP_SUPER_ADMIN_KEY || 'admin123';

    // Use the secure RPC function to bypass RLS and get ALL shops
    const { data, error } = await supabase.rpc('admin_get_all_shops', {
      secret_key: adminKey
    });

    if (error) {
      console.error("Failed to fetch all shops:", error);
      return [];
    }

    if (!data) return [];

    // Map the returned data to the ClientData structure
    const clientData = data.map((row: any) => {
      const shop = row.shop_data;
      const director = row.director_data;

      return {
        shopId: shop.id,
        details: mapShopRowToShopDetails(shop),
        director: director ? mapEmployeeRow(director) : undefined
      };
    });

    return clientData;
  },



  generateActivationCode: (shopId: string, plan: 'monthly' | 'yearly' | 'custom' = 'monthly', months?: number) => {
    // Encode plan in the code: M=monthly, Y=yearly, C=custom
    const planCode = plan === 'monthly' ? 'M' : plan === 'yearly' ? 'Y' : 'C';
    const duration = plan === 'monthly' ? '01' : plan === 'yearly' ? '12' : (months || 1).toString().padStart(2, '0');
    return `${shopId.slice(0, 4)}-${planCode}${duration}-${Math.floor(1000 + Math.random() * 9000)}-EBM`.toUpperCase();
  },

  savePendingActivationCode: async (shopId: string, code: string, plan?: 'monthly' | 'yearly' | 'custom', months?: number) => {
    const updates: any = { pending_activation_code: code };
    if (plan) {
      updates.subscription_plan = plan;
      updates.subscription_months = plan === 'custom' ? months : (plan === 'yearly' ? 12 : 1);
    }
    await supabase.from('shops').update(updates).eq('id', shopId);
  },
  validateActivationCode: async (code: string, shopId?: string) => {
    if (!shopId) return false;
    const { data } = await supabase.from('shops').select('pending_activation_code').eq('id', shopId).single();
    return data?.pending_activation_code === code;
  },

  subscribeToShopChanges: (callback: () => void) => {
    // Subscribe to real-time changes on shops table
    const subscription = supabase
      .channel('shops-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shops' }, () => {
        callback();
      })
      .subscribe();

    return subscription;
  },

  activateSubscription: async (shopId: string, plan: SubscriptionPlan, months: number, expiryDate: string) => {
    await supabase.from('shops').update({
      subscription_status: 'active',
      subscription_plan: plan,
      subscription_months: months,
      subscription_expiry_date: expiryDate,
      pending_activation_code: null // Clear the used code
    }).eq('id', shopId);
  }
};

if (typeof window !== 'undefined' && navigator.onLine) {
  trySyncQueued().catch(() => { });
}
