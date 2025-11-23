
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Product, CartItem, Sale, PaymentMethod, Employee, Customer, HeldCart, ShopDetails } from '../types';
import { PlusIcon, MinusIcon, TrashIcon, BarcodeIcon, DocumentTextIcon, ArrowDownIcon, ArrowUpTrayIcon, XMarkIcon, ShoppingCartIcon, ArrowPathIcon } from './Icons';
import { BarcodeScanner } from './Shop';
import { syncService } from '../services/syncService';

// TypeScript declaration for jspdf
declare var jspdf: any;

interface SalesProps {
    products: Product[];
    setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
    addSale: (sale: Sale) => void;
    currentUser: Employee;
    shopDetails: ShopDetails | null;
    onRefresh?: () => void;
}

const Sales: React.FC<SalesProps> = ({ products, setProducts, addSale, currentUser, shopDetails, onRefresh }) => {
    const [cart, setCart] = useState<CartItem[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
    const [discount, setDiscount] = useState(0);
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [customerLocation, setCustomerLocation] = useState('');
    const [isScannerOpen, setIsScannerOpen] = useState(false);

    // New Features State
    const [loyaltyPoints, setLoyaltyPoints] = useState(0);
    const [pointsToRedeem, setPointsToRedeem] = useState(0);
    const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
    const [isHeldCartsModalOpen, setIsHeldCartsModalOpen] = useState(false);
    const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);

    useEffect(() => {
        // Load held carts on mount
        if (currentUser.shopId) {
            const loadCarts = async () => {
                setHeldCarts(await syncService.getHeldCarts(currentUser.shopId));
            }
            loadCarts();
        }
    }, [currentUser.shopId]);

    // Customer Lookup & Loyalty Logic
    const handlePhoneChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const phone = e.target.value;
        setCustomerPhone(phone);
        if (phone.length >= 10 && currentUser.shopId) {
            const found = await syncService.findCustomerByPhone(currentUser.shopId, phone);
            if (found) {
                setActiveCustomer(found);
                setCustomerName(found.name);
                setLoyaltyPoints(found.loyaltyPoints);
            } else {
                setActiveCustomer(null);
                setLoyaltyPoints(0);
            }
        }
    };

    const filteredProducts = useMemo(() => {
        if (!searchTerm) return [];
        return products.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()) && p.quantity > 0).slice(0, 5);
    }, [searchTerm, products]);

    const addToCart = (product: Product) => {
        const existingItem = cart.find(item => item.productId === product.id);
        if (existingItem) {
            if (product.quantity > existingItem.quantity) {
                updateCartQuantity(product.id, existingItem.quantity + 1);
            }
        } else {
            setCart([...cart, { productId: product.id, name: product.name, quantity: 1, sellingPrice: product.sellingPrice }]);
        }
        setSearchTerm('');
    };

    const updateCartQuantity = (productId: string, newQuantity: number) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        if (newQuantity <= 0) {
            setCart(cart.filter(item => item.productId !== productId));
        } else if (newQuantity <= product.quantity) {
            setCart(cart.map(item => item.productId === productId ? { ...item, quantity: newQuantity } : item));
        }
    };

    const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.sellingPrice * item.quantity, 0), [cart]);
    const loyaltyDiscount = (pointsToRedeem / 100); // 100 points = 1 currency unit (Example)
    const total = useMemo(() => Math.max(0, subtotal - discount - loyaltyDiscount), [subtotal, discount, loyaltyDiscount]);

    const [lastCompletedSale, setLastCompletedSale] = useState<Sale | null>(null);

    // PDF Receipt Generation
    const generateReceipt = async (sale: Sale) => {
        try {
            const doc = new jspdf.jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: [80, 297] // Standard Thermal Receipt Width (80mm)
            });

            const pageWidth = doc.internal.pageSize.getWidth();
            const centerX = pageWidth / 2;

            // --- Header Section ---
            let y = 10;

            // Logos (Left and Right)
            if (shopDetails?.logo) {
                try {
                    // Attempt to add logo if available
                    // Note: In a real app, you might need to pre-load this as base64 to avoid CORS issues
                    // For now, we try adding it directly. If it fails, we catch it.
                    const logoSize = 15;
                    doc.addImage(shopDetails.logo, 'JPEG', 5, 5, logoSize, logoSize); // Left
                    doc.addImage(shopDetails.logo, 'JPEG', pageWidth - 5 - logoSize, 5, logoSize, logoSize); // Right
                } catch (e) {
                    console.warn("Could not load logo for receipt", e);
                }
            }

            // Shop Name
            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.text(shopDetails?.name || "EasyBiz Shop", centerX, y, { align: 'center' });
            y += 5;

            // Location
            doc.setFontSize(9);
            doc.setFont("helvetica", "normal");
            doc.text(shopDetails?.address || "", centerX, y, { align: 'center' });
            y += 5;

            // Employee Username
            doc.setFontSize(8);
            doc.text(`Served by: ${currentUser.firstName} ${currentUser.lastName} `, centerX, y, { align: 'center' });
            y += 5;

            // Contact
            doc.text(shopDetails?.contactPhone || "", centerX, y, { align: 'center' });
            y += 5;

            doc.text("-".repeat(45), centerX, y, { align: 'center' });
            y += 5;

            // Sale Details
            doc.text(`Date: ${new Date(sale.timestamp).toLocaleString()} `, 5, y);
            y += 4;
            doc.text(`Receipt #: ${sale.id.slice(-4)} `, 5, y);
            y += 4;
            doc.text("-".repeat(45), centerX, y, { align: 'center' });
            y += 5;

            // Items
            doc.setFontSize(9);
            sale.items.forEach(item => {
                const name = item.name.substring(0, 20);
                const qty = `x${item.quantity} `;
                const price = (item.sellingPrice * item.quantity).toFixed(2);

                doc.text(name, 5, y);
                doc.text(qty, 45, y);
                doc.text(price, pageWidth - 5, y, { align: 'right' });
                y += 5;
            });

            doc.text("-".repeat(45), centerX, y, { align: 'center' });
            y += 5;

            // Totals
            doc.setFontSize(10);
            doc.text(`Subtotal: `, 5, y);
            doc.text(sale.subtotal.toFixed(2), pageWidth - 5, y, { align: 'right' });
            y += 5;

            if (sale.discount > 0) {
                doc.text(`Discount: `, 5, y);
                doc.text(`- ${sale.discount.toFixed(2)} `, pageWidth - 5, y, { align: 'right' });
                y += 5;
            }

            doc.setFont("helvetica", "bold");
            doc.setFontSize(12);
            doc.text(`TOTAL: `, 5, y);
            doc.text(sale.total.toFixed(2), pageWidth - 5, y, { align: 'right' });
            y += 10;

            // Footer
            doc.setFontSize(8);
            doc.setFont("helvetica", "italic");
            doc.text("Thank you for your business!", centerX, y, { align: 'center' });

            // Auto Print & Save
            doc.autoPrint(); // Open print dialog
            doc.output('dataurlnewwindow'); // Open in new window
            // doc.save(`Receipt_${ sale.id.slice(-4) }.pdf`); // Optional: still download if needed
        } catch (err) {
            console.error("PDF Generation failed", err);
            alert("Could not generate PDF. Please check console.");
        }
    };

    const handleCompleteSale = () => {
        if (cart.length === 0) return;

        // Calculate points earned (1 point per 10 currency units)
        const pointsEarned = Math.floor(total / 10);

        const newSale: Sale = {
            id: crypto.randomUUID(), // UUID for Supabase
            items: cart,
            subtotal,
            discount,
            total,
            paymentMethod,
            customerName: customerName || undefined,
            customerPhone: customerPhone || undefined,
            customerLocation: paymentMethod === PaymentMethod.CREDIT ? customerLocation : undefined,
            timestamp: new Date().toISOString(),
            employeeId: currentUser.id,
            employeeName: `${currentUser.firstName} ${currentUser.lastName} `,
            loyaltyPointsEarned: pointsEarned,
            loyaltyPointsRedeemed: pointsToRedeem,
        };

        addSale(newSale);

        // Update Customer Logic
        if (currentUser.shopId && customerPhone) {
            const updatedCustomer: Customer = activeCustomer ? {
                ...activeCustomer,
                totalSpent: activeCustomer.totalSpent + total,
                loyaltyPoints: activeCustomer.loyaltyPoints + pointsEarned - pointsToRedeem,
                lastVisit: new Date().toISOString()
            } : {
                id: crypto.randomUUID(), // UUID for Supabase
                name: customerName || 'Guest',
                phone: customerPhone,
                loyaltyPoints: pointsEarned,
                totalSpent: total,
                lastVisit: new Date().toISOString()
            };
            syncService.saveCustomer(currentUser.shopId, updatedCustomer);
        }

        // Update stock
        setProducts(currentProducts =>
            currentProducts.map(p => {
                const cartItem = cart.find(item => item.productId === p.id);
                if (cartItem) {
                    return { ...p, quantity: p.quantity - cartItem.quantity };
                }
                return p;
            })
        );

        // Show Success Modal instead of auto-download
        setLastCompletedSale(newSale);

        // Reset state
        setCart([]);
        setDiscount(0);
        setPaymentMethod(PaymentMethod.CASH);
        setCustomerName('');
        setCustomerPhone('');
        setCustomerLocation('');
        setPointsToRedeem(0);
        setActiveCustomer(null);
    };

    const handleHoldCart = () => {
        if (cart.length === 0 || !currentUser.shopId) return;
        const note = prompt("Enter a reference note for this cart (optional):");
        const heldCart: HeldCart = {
            id: crypto.randomUUID(), // UUID for Supabase
            items: cart,
            timestamp: new Date().toISOString(),
            customerName: customerName || undefined,
            note: note || undefined
        };
        syncService.saveHeldCart(currentUser.shopId, heldCart);
        setHeldCarts(prev => [...prev, heldCart]);
        setCart([]);
        setCustomerName('');
        setCustomerPhone('');
        alert("Cart Parked successfully.");
    };

    const handleRestoreCart = (heldCart: HeldCart) => {
        setCart(heldCart.items);
        if (heldCart.customerName) setCustomerName(heldCart.customerName);
        if (currentUser.shopId) {
            syncService.removeHeldCart(currentUser.shopId, heldCart.id);
            setHeldCarts(prev => prev.filter(c => c.id !== heldCart.id));
        }
        setIsHeldCartsModalOpen(false);
    };

    const handleScanSuccess = (code: string) => {
        const product = products.find(p => p.productCode === code);
        if (product) {
            addToCart(product);
        } else {
            alert(`Product with barcode "${code}" not found.`);
        }
        setIsScannerOpen(false);
    };

    return (
        <div className="flex flex-col h-full w-full max-w-full overflow-x-hidden">
            {/* Actions Bar */}
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 mb-3 sm:mb-4 px-3 sm:px-4">
                <div className="relative flex-grow">
                    <input
                        type="text"
                        placeholder="Search product or scan barcode..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full p-3 pr-12 border border-gray-300 rounded-xl shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                    />
                    <button
                        type="button"
                        onClick={() => setIsScannerOpen(true)}
                        className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-500 hover:text-primary transition-colors"
                        aria-label="Scan barcode"
                    >
                        <BarcodeIcon className="w-6 h-6" />
                    </button>
                    {filteredProducts.length > 0 && (
                        <ul className="absolute z-10 w-full bg-white border border-gray-300 rounded-xl mt-1 shadow-xl max-h-60 overflow-y-auto">
                            {filteredProducts.map(product => (
                                <li key={product.id} onClick={() => addToCart(product)} className="p-3 hover:bg-green-50 cursor-pointer border-b last:border-0 text-sm">
                                    <span className="font-semibold">{product.name}</span> - ₵{product.sellingPrice.toFixed(2)} <span className="text-xs text-gray-500">(Stock: {product.quantity})</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <button onClick={() => setIsHeldCartsModalOpen(true)} className="bg-gray-200 p-3 rounded-xl text-gray-700 hover:bg-gray-300 transition-colors relative self-start sm:self-auto">
                    <ArrowUpTrayIcon className="w-6 h-6" />
                    {heldCarts.length > 0 && <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">{heldCarts.length}</span>}
                </button>
            </div>

            {/* Cart */}
            <div className="bg-white rounded-xl shadow-lg flex-grow p-4 sm:p-5 mb-3 sm:mb-4 mx-3 sm:mx-4 overflow-y-auto">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg sm:text-xl font-bold flex items-center">
                        <ShoppingCartIcon className="w-5 h-5 mr-2 text-primary" />
                        Cart ({cart.length})
                    </h2>
                    {cart.length > 0 && (
                        <button onClick={handleHoldCart} className="text-xs sm:text-sm text-orange-600 hover:text-orange-800 font-semibold border border-orange-300 bg-orange-50 px-3 py-1.5 rounded-full transition-colors">
                            Park Cart
                        </button>
                    )}
                </div>
                {cart.length === 0 ? (
                    <div className="text-center py-12">
                        <ShoppingCartIcon className="w-16 h-16 mx-auto text-gray-300 mb-3" />
                        <p className="text-gray-500 text-sm">Your cart is empty</p>
                        <p className="text-gray-400 text-xs mt-1">Add products to start a sale</p>
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {cart.map(item => (
                            <li key={item.productId} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg hover:bg-gray-100 transition-colors">
                                <div className="flex-1 min-w-0 mr-3">
                                    <p className="font-semibold text-sm truncate">{item.name}</p>
                                    <p className="text-xs text-gray-600">₵{item.sellingPrice.toFixed(2)} each</p>
                                </div>
                                <div className="flex items-center space-x-2 flex-shrink-0">
                                    <button onClick={() => updateCartQuantity(item.productId, item.quantity - 1)} className="p-1.5 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors"><MinusIcon className="w-4 h-4" /></button>
                                    <span className="font-semibold text-sm min-w-[1.5rem] text-center">{item.quantity}</span>
                                    <button onClick={() => updateCartQuantity(item.productId, item.quantity + 1)} className="p-1.5 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors"><PlusIcon className="w-4 h-4" /></button>
                                    <button onClick={() => updateCartQuantity(item.productId, 0)} className="text-red-500 hover:text-red-700 p-1.5"><TrashIcon className="w-5 h-5" /></button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Checkout Section */}
            <div className="bg-white rounded-xl shadow-lg p-4 sm:p-5 mx-3 sm:mx-4 space-y-4">
                <div className="flex justify-between items-center pb-2 border-b">
                    <span className="font-semibold text-gray-700">Subtotal</span>
                    <span className="font-bold text-lg">₵{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                    <label htmlFor="discount" className="font-medium text-sm text-gray-700">Discount</label>
                    <input
                        type="number"
                        id="discount"
                        name="discount"
                        value={discount}
                        onChange={(e) => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-24 p-2 text-right border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary"
                        placeholder="0.00"
                    />
                </div>

                {/* Loyalty Section */}
                {activeCustomer && (
                    <div className="bg-gradient-to-r from-green-50 to-green-100 p-3 rounded-xl border border-green-200 text-sm">
                        <div className="flex justify-between font-semibold text-green-800 mb-2">
                            <span>{activeCustomer.name}'s Points:</span>
                            <span className="bg-green-200 px-2 py-0.5 rounded-full text-xs">{activeCustomer.loyaltyPoints}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <label htmlFor="redeem" className="text-green-700 text-xs">Redeem Points:</label>
                            <input
                                type="number"
                                id="redeem"
                                name="redeem"
                                max={activeCustomer.loyaltyPoints}
                                value={pointsToRedeem}
                                onChange={(e) => setPointsToRedeem(Math.min(activeCustomer.loyaltyPoints, Math.max(0, parseInt(e.target.value) || 0)))}
                                className="w-20 p-1.5 text-right border border-green-300 rounded-lg text-xs focus:ring-2 focus:ring-green-400"
                            />
                        </div>
                        <p className="text-xs text-green-700 text-right mt-1 font-semibold">- ₵{loyaltyDiscount.toFixed(2)} discount</p>
                    </div>
                )}

                <div className="flex justify-between text-xl sm:text-2xl font-bold text-primary border-t-2 border-primary pt-3">
                    <span>Total</span>
                    <span>₵{total.toFixed(2)}</span>
                </div>

                {/* Customer Details Input */}
                <div className="space-y-2">
                    <input
                        type="tel"
                        name="customer-phone"
                        autoComplete="tel"
                        placeholder="Customer Phone (for Loyalty/Credit)"
                        value={customerPhone}
                        onChange={handlePhoneChange}
                        className="w-full p-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary"
                    />
                    {paymentMethod === PaymentMethod.CREDIT && (
                        <div className="space-y-2">
                            <input
                                type="text"
                                name="customer-name"
                                autoComplete="name"
                                placeholder="Customer Name"
                                value={customerName}
                                onChange={(e) => setCustomerName(e.target.value)}
                                className="w-full p-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary"
                            />
                            <input
                                type="text"
                                name="customer-location"
                                autoComplete="street-address"
                                placeholder="Location (Optional)"
                                value={customerLocation}
                                onChange={(e) => setCustomerLocation(e.target.value)}
                                className="w-full p-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary"
                            />
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                    {Object.values(PaymentMethod).map(method => (
                        <button key={method} onClick={() => setPaymentMethod(method)}
                            className={`p-2.5 rounded-lg text-xs font-semibold transition-all ${paymentMethod === method
                                    ? 'bg-primary text-white shadow-md'
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}>
                            {method}
                        </button>
                    ))}
                </div>

                <button
                    onClick={handleCompleteSale}
                    disabled={cart.length === 0 || (paymentMethod === PaymentMethod.CREDIT && (!customerName || !customerPhone))}
                    className="w-full bg-accent text-primary font-bold py-4 px-4 rounded-xl hover:bg-yellow-400 transition-all duration-300 disabled:bg-gray-300 disabled:cursor-not-allowed flex justify-center items-center space-x-2 shadow-lg hover:shadow-xl"
                >
                    <span>Complete Sale</span>
                    <DocumentTextIcon className="w-5 h-5" />
                </button>
            </div>

            {/* Held Carts Modal */}
            {isHeldCartsModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-40 p-4">
                    <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md max-h-[80vh] flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-bold">Parked Carts</h2>
                            <button onClick={() => setIsHeldCartsModalOpen(false)} className="text-gray-500"><XMarkIcon className="w-6 h-6" /></button>
                        </div>
                        <div className="overflow-y-auto flex-grow">
                            {heldCarts.length === 0 ? <p className="text-center text-gray-500">No held carts.</p> : (
                                <ul className="space-y-2">
                                    {heldCarts.map(c => (
                                        <li key={c.id} className="border p-3 rounded-lg flex justify-between items-center bg-gray-50">
                                            <div>
                                                <p className="font-bold text-sm">{c.note || `Cart #${c.id.slice(-4)} `}</p>
                                                <p className="text-xs text-gray-500">{new Date(c.timestamp).toLocaleString()}</p>
                                                <p className="text-xs text-gray-600">{c.items.length} items</p>
                                            </div>
                                            <button onClick={() => handleRestoreCart(c)} className="bg-primary text-white px-3 py-1 rounded text-sm hover:bg-green-800">Restore</button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {isScannerOpen && <BarcodeScanner onScan={handleScanSuccess} onClose={() => setIsScannerOpen(false)} />}

            {/* Sale Success Modal */}
            {lastCompletedSale && (
                <div className="fixed inset-0 bg-black bg-opacity-70 flex justify-center items-center z-50 p-4">
                    <div className="bg-white p-8 rounded-xl shadow-2xl w-full max-w-sm text-center transform transition-all scale-100">
                        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                        </div>
                        <h2 className="text-2xl font-bold text-gray-800 mb-2">Sale Successful!</h2>
                        <p className="text-gray-500 mb-6">Total: <span className="font-bold text-gray-800">₵{lastCompletedSale.total.toFixed(2)}</span></p>

                        <div className="space-y-3">
                            <button
                                onClick={() => generateReceipt(lastCompletedSale)}
                                className="w-full bg-primary text-white font-bold py-3 px-4 rounded-lg hover:bg-green-800 transition-colors flex items-center justify-center space-x-2"
                            >
                                <DocumentTextIcon className="w-5 h-5" />
                                <span>Print Receipt</span>
                            </button>

                            <button
                                onClick={() => setLastCompletedSale(null)}
                                className="w-full bg-gray-100 text-gray-700 font-bold py-3 px-4 rounded-lg hover:bg-gray-200 transition-colors"
                            >
                                Start New Sale
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Sales;
