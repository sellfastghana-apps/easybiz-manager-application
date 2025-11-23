import Dexie, { Table } from 'dexie';
import { Product, Sale, Expense, Employee, ShopDetails } from '../types';

export interface OfflineAction {
    id?: number;
    type: 'ADD_SALE' | 'ADD_PRODUCT' | 'UPDATE_PRODUCT' | 'ADD_EXPENSE' | 'ADD_EMPLOYEE' | 'UPDATE_SHOP' | 'ADD_HELD_CART';
    payload: any;
    timestamp: number;
    shopId: string;
}

export class EasyBizDatabase extends Dexie {
    // Offline Sync Queue
    offlineQueue!: Table<OfflineAction>;

    // Local Cache (for full offline mode)
    products!: Table<Product>;
    sales!: Table<Sale>;
    expenses!: Table<Expense>;
    employees!: Table<Employee>;
    shops!: Table<ShopDetails>;

    constructor() {
        super('EasyBizDatabase');

        this.version(1).stores({
            offlineQueue: '++id, type, timestamp, shopId',
            products: 'id, shopId, name, category',
            sales: 'id, shopId, timestamp, paymentMethod',
            expenses: 'id, shopId, date, category',
            employees: 'id, shopId, email',
            shops: 'id, businessName'
        });
    }
}

export const db = new EasyBizDatabase();
