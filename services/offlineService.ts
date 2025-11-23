import { db, OfflineAction } from './db';
import { Product, Sale, Expense, Employee, ShopDetails } from '../types';

export const offlineService = {
    // --- Queue Management ---

    addToQueue: async (action: Omit<OfflineAction, 'id' | 'timestamp'>) => {
        try {
            await db.offlineQueue.add({
                ...action,
                timestamp: Date.now()
            });
            console.log(`[Offline] Added action ${action.type} to queue`);
        } catch (error) {
            console.error('[Offline] Failed to add to queue:', error);
        }
    },

    getQueue: async () => {
        return await db.offlineQueue.toArray();
    },

    removeFromQueue: async (id: number) => {
        await db.offlineQueue.delete(id);
    },

    clearQueue: async () => {
        await db.offlineQueue.clear();
    },

    // --- Local Cache Management ---

    cacheProducts: async (products: Product[]) => {
        await db.products.bulkPut(products);
    },

    getCachedProducts: async (shopId: string) => {
        return await db.products.where('shopId').equals(shopId).toArray();
    },

    cacheSales: async (sales: Sale[]) => {
        await db.sales.bulkPut(sales);
    },

    getCachedSales: async (shopId: string) => {
        return await db.sales.where('shopId').equals(shopId).reverse().sortBy('timestamp');
    },

    cacheExpenses: async (expenses: Expense[]) => {
        await db.expenses.bulkPut(expenses);
    },

    getCachedExpenses: async (shopId: string) => {
        return await db.expenses.where('shopId').equals(shopId).toArray();
    },

    cacheEmployees: async (employees: Employee[]) => {
        await db.employees.bulkPut(employees);
    },

    getCachedEmployees: async (shopId: string) => {
        return await db.employees.where('shopId').equals(shopId).toArray();
    },

    cacheShopDetails: async (details: ShopDetails) => {
        await db.shops.put(details);
    },

    getCachedShopDetails: async (shopId: string) => {
        return await db.shops.get(shopId);
    }
};
