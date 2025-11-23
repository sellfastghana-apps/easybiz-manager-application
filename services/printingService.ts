
import { Sale, ShopDetails } from '../types';

interface PrintOptions {
    silent?: boolean;
    copies?: number;
}

export const printingService = {
    /**
     * Triggers the printing workflow for a specific sale.
     * This uses the browser's native printing API window.print() 
     * but isolates the logic so it can be replaced with a Bluetooth/Thermal printer driver later.
     */
    printReceipt: async (sale: Sale, shop: ShopDetails, options: PrintOptions = { copies: 1 }): Promise<boolean> => {
        console.log(`[PrintingService] Preparing receipt for Sale #${sale.id}`);
        console.log(`[PrintingService] Shop Info: ${shop.name} (${shop.contactPhone})`);

        try {
            // In a future migration, this could POST to a local print server:
            // await fetch('http://localhost:8080/print', { method: 'POST', body: JSON.stringify(sale) });

            // Current Web Implementation:
            // 1. The UI usually generates a PDF or specific DOM element.
            // 2. This service signals the browser to open the print dialog.
            
            window.print();
            
            return true;
        } catch (error) {
            console.error("Printing failed", error);
            return false;
        }
    },

    /**
     * Checks if a compatible printer is available (Browser API capability check)
     */
    isPrinterAvailable: (): boolean => {
        return typeof window !== 'undefined' && typeof window.print === 'function';
    }
};
