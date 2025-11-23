
# EasyBiz Manager - Backend Migration Guide

This guide details the steps to transition from LocalStorage to Supabase.

## 1. Supabase Setup
1. Create a new Supabase project.
2. Go to the SQL Editor in Supabase.
3. Run the contents of `supabase/schema.sql` to create tables.
4. Run the contents of `supabase/policies.sql` to enable RLS security.

## 2. Environment Variables
1. Rename `.env.example` to `.env`.
2. Fill in your `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` from Supabase Project Settings > API.

## 3. Connecting the UI (CRITICAL)
The new `syncService.ts` uses asynchronous Promises (`async/await`), whereas the old LocalStorage version was synchronous. 
**The React UI components must be updated to handle this change.**

### Example Update Pattern:

**Old (Synchronous):**
```typescript
// In App.tsx
const products = syncService.getProducts(currentShopId);
setProducts(products);
```

**New (Asynchronous):**
```typescript
// In App.tsx
useEffect(() => {
    const loadData = async () => {
        if (currentShopId) {
            const products = await syncService.getProducts(currentShopId);
            setProducts(products);
        }
    };
    loadData();
}, [currentShopId]);
```

**Note:** Do not rely on `syncService` returning data immediately. Always show a loading state (spinner) while fetching data.

## 4. Offline Support
Supabase JS Client has basic offline support, but for full offline capabilities matching the previous version, consider integrating **RxDB** or **TanStack Query** with persistence to cache the Supabase responses locally.

## 5. Printing
The `printingService.ts` file has been added. To enable optional printing:
1. Import `printingService` in `Sales.tsx`.
2. Call `printingService.printReceipt(sale, shopDetails)` after a successful transaction.

## 6. Splash Screen
Logic configuration is in `config/splashConfig.ts`. Ensure your `App.tsx` references these constants (e.g., `SPLASH_CONFIG.MAX_DURATION`) instead of hardcoded timeouts.
