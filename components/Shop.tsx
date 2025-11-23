
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Product, Employee, Role, Sale, PaymentMethod, ShopDetails } from '../types';
import { TrashIcon, ArchiveIcon, BarcodeIcon, XMarkIcon, PencilSquareIcon, ArrowUpTrayIcon, ArrowUpIcon, ArrowDownIcon, PhotoIcon, ArrowPathIcon, PlusIcon } from './Icons';
import { ShopTab } from '../types';
import { syncService } from '../services/syncService';

// TypeScript declarations for libraries loaded via CDN
declare var jspdf: any;
declare var html2canvas: any;

type TimePeriod = 'today' | 'week' | 'month' | 'year';

const FullAuditReportModal: React.FC<{ onClose: () => void; sales: Sale[]; shopDetails: ShopDetails | null }> = ({ onClose, sales, shopDetails }) => {
    const [timePeriod, setTimePeriod] = useState<TimePeriod>('today');
    const [isExporting, setIsExporting] = useState(false);
    const reportContentRef = useRef<HTMLDivElement>(null);

    const filteredSales = useMemo(() => {
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const weekStart = new Date(todayStart);
        weekStart.setDate(todayStart.getDate() - todayStart.getDay());
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const yearStart = new Date(now.getFullYear(), 0, 1);

        let startDate: Date;
        switch (timePeriod) {
            case 'today': startDate = todayStart; break;
            case 'week': startDate = weekStart; break;
            case 'year': startDate = yearStart; break;
            case 'month': default: startDate = monthStart; break;
        }

        return sales.filter(s => new Date(s.timestamp) >= startDate);
    }, [sales, timePeriod]);

    const reportData = useMemo(() => {
        const summary = {
            totalSales: 0,
            byPaymentMethod: {
                [PaymentMethod.CASH]: 0,
                [PaymentMethod.CARD]: 0,
                [PaymentMethod.MOBILE_MONEY]: 0,
                [PaymentMethod.CREDIT]: 0,
            },
            creditSalesTotal: 0,
        };

        filteredSales.forEach(sale => {
            summary.totalSales += sale.total;
            summary.byPaymentMethod[sale.paymentMethod] += sale.total;
            if (sale.paymentMethod === PaymentMethod.CREDIT) {
                summary.creditSalesTotal += sale.total;
            }
        });

        let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
        let riskReason = "Sales patterns appear normal.";
        const cashSales = summary.byPaymentMethod[PaymentMethod.CASH];
        if (summary.totalSales > 0) {
            const cashRatio = cashSales / summary.totalSales;
            if (cashRatio > 0.95) {
                riskLevel = 'HIGH';
                riskReason = 'Over 95% of sales were cash. This can sometimes indicate unrecorded digital payments.';
            } else if (cashRatio > 0.8) {
                riskLevel = 'MEDIUM';
                riskReason = 'A very high percentage of sales were cash. Ensure all payment types are being recorded correctly.';
            }
        }

        return { summary, riskLevel, riskReason };
    }, [filteredSales]);

    const handleExportPDF = async () => {
        if (!reportContentRef.current) return;
        setIsExporting(true);
        try {
            const canvas = await html2canvas(reportContentRef.current, { scale: 2 });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jspdf.jsPDF({
                orientation: 'portrait',
                unit: 'pt',
                format: [canvas.width, canvas.height]
            });
            pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
            const today = new Date().toISOString().slice(0, 10);
            pdf.save(`EasyBiz_Audit_Report_${today}.pdf`);
        } catch (error) {
            console.error("Error exporting to PDF:", error);
            alert("Sorry, there was an error exporting the report.");
        } finally {
            setIsExporting(false);
        }
    };


    const timePeriods: { id: TimePeriod; label: string }[] = [
        { id: 'today', label: 'Today' }, { id: 'week', label: 'Week' },
        { id: 'month', label: 'Month' }, { id: 'year', label: 'Year' },
    ];
    const periodLabel = `This ${timePeriod.charAt(0).toUpperCase() + timePeriod.slice(1)}`;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-30 p-4">
            <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
                <div className="flex justify-between items-center mb-4 border-b pb-3">
                    <h2 className="text-2xl font-bold text-text-primary">Full Audit Report</h2>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-800"><XMarkIcon className="w-6 h-6" /></button>
                </div>
                <div className="flex justify-center bg-gray-100 rounded-lg p-1 mb-4">
                    {timePeriods.map(({ id, label }) => (
                        <button key={id} onClick={() => setTimePeriod(id)} className={`w-full py-2 px-1 text-sm font-semibold rounded-md transition-colors ${timePeriod === id ? 'bg-primary text-white shadow' : 'text-gray-600 hover:bg-gray-200'}`}>
                            {label}
                        </button>
                    ))}
                </div>
                <div ref={reportContentRef} className="overflow-y-auto space-y-4 p-4 bg-white">
                    {/* Standardized Header */}
                    <div className="text-center border-b-2 border-dashed pb-4 mb-4">
                        <h1 className="text-xl font-bold uppercase">{shopDetails?.name || 'Shop Name'}</h1>
                        <p className="text-sm text-gray-600">{shopDetails?.contactPhone}</p>
                        <p className="text-sm text-gray-600">{shopDetails?.address}</p>
                        <p className="text-xs text-gray-400 mt-2">Report Date: {new Date().toLocaleString()}</p>
                    </div>

                    <div className="bg-white p-4 rounded-lg shadow-md border">
                        <h3 className="font-bold text-lg mb-2 text-text-secondary">Financial Summary ({periodLabel})</h3>
                        <div className="space-y-2">
                            <div className="flex justify-between text-lg font-bold border-t pt-2">
                                <span>Total Sales:</span>
                                <span className="text-primary">₵{reportData.summary.totalSales.toFixed(2)}</span>
                            </div>
                            {Object.entries(reportData.summary.byPaymentMethod).map(([method, total]) => (
                                <div key={method} className="flex justify-between text-sm pl-2">
                                    <span>{method}:</span>
                                    <span className="text-gray-600">₵{Number(total).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="bg-white p-4 rounded-lg shadow-md border">
                        <h3 className="font-bold text-lg mb-2 text-text-secondary">Credit Sales Analysis</h3>
                        <div className="flex justify-between items-center text-lg">
                            <span>Total Credit Sales:</span>
                            <span className="font-bold text-secondary">₵{reportData.summary.creditSalesTotal.toFixed(2)}</span>
                        </div>
                    </div>
                    <div className="bg-white p-4 rounded-lg shadow-md border">
                        <h3 className="font-bold text-lg mb-2 text-text-secondary">Theft Risk Assessment</h3>
                        <div className={`p-3 rounded-lg flex items-start space-x-3 ${reportData.riskLevel === 'LOW' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                            <span className={`font-bold text-lg px-3 py-1 rounded-full ${reportData.riskLevel === 'LOW' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{reportData.riskLevel}</span>
                            <p className="text-sm text-gray-700 flex-1">{reportData.riskReason}</p>
                        </div>
                    </div>
                </div>
                <div className="mt-6 flex justify-end space-x-3 border-t pt-4">
                    <button onClick={onClose} className="bg-gray-200 text-gray-800 font-bold py-2 px-6 rounded-lg hover:bg-gray-300 transition-colors">Close</button>
                    <button onClick={handleExportPDF} disabled={isExporting} className="bg-primary text-white font-bold py-2 px-6 rounded-lg hover:bg-green-800 transition-colors disabled:bg-gray-400">
                        {isExporting ? 'Exporting...' : 'Export to PDF'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export const BarcodeScanner: React.FC<{ onScan: (code: string) => void; onClose: () => void; }> = ({ onScan, onClose }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const startCamera = async () => {
            try {
                if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                    streamRef.current = stream;
                    if (videoRef.current) {
                        videoRef.current.srcObject = stream;
                    }
                } else {
                    setError('Camera access is not supported by your browser.');
                }
            } catch (err) {
                console.error("Error accessing camera: ", err);
                setError('Could not access the camera. Please check permissions.');
            }
        };

        startCamera();

        return () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }
        };
    }, []);

    const handleSimulateScan = () => {
        const mockBarcode = `EASYBIZ-${Math.floor(100000 + Math.random() * 900000)}`;
        onScan(mockBarcode);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex flex-col justify-center items-center z-30 p-4">
            <div className="relative w-full max-w-lg bg-white rounded-lg overflow-hidden shadow-xl">
                <h3 className="text-lg font-bold p-4 bg-gray-50 border-b">Scan Barcode</h3>
                <div className="relative p-2">
                    <video ref={videoRef} autoPlay playsInline className="w-full h-auto rounded-md bg-gray-900"></video>
                    <div className="absolute inset-0 flex justify-center items-center">
                        <div className="w-3/4 h-1/3 border-4 border-dashed border-accent rounded-lg opacity-75"></div>
                    </div>
                </div>
                {error && <p className="text-red-500 text-center p-2">{error}</p>}
                <div className="p-4 bg-gray-50 border-t space-y-2">
                    <p className="text-sm text-center text-gray-600 mb-2">Point your camera at a product's barcode.</p>
                    <button
                        onClick={handleSimulateScan}
                        className="w-full bg-accent text-primary font-bold py-3 px-4 rounded-lg hover:bg-yellow-400 transition-all"
                    >
                        Simulate Scan
                    </button>
                    <button
                        onClick={onClose}
                        className="w-full bg-gray-200 text-gray-800 font-bold py-3 px-4 rounded-lg hover:bg-gray-300 transition-all"
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    );
};

const EditProductModal: React.FC<{
    product: Product;
    onClose: () => void;
    onUpdate: (updatedProduct: Product) => void;
}> = ({ product, onClose, onUpdate }) => {
    const [formData, setFormData] = useState<Product>({ ...product });
    const [adjustmentType, setAdjustmentType] = useState<'add' | 'remove'>('add');
    const [adjustmentQuantity, setAdjustmentQuantity] = useState('');
    const [error, setError] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        const updated = { ...formData };

        // Handle stock adjustment
        let newQuantity = updated.quantity;
        if (adjustmentQuantity.trim() !== '') {
            const adjQty = parseInt(adjustmentQuantity, 10);
            if (isNaN(adjQty) || adjQty <= 0) {
                setError('If adjusting quantity, it must be a positive number.');
                return;
            }
            if (adjustmentType === 'add') {
                newQuantity += adjQty;
            } else {
                if (adjQty > updated.quantity) {
                    setError('Cannot remove more stock than is available.');
                    return;
                }
                newQuantity -= adjQty;
            }
        }
        updated.quantity = newQuantity;

        // Validate numeric fields
        const numericFields: (keyof Product)[] = ['costPrice', 'sellingPrice', 'wholesalePrice', 'retailPrice', 'singleUnitPrice', 'minWholesaleQuantity', 'lowStockAlert'];
        for (const field of numericFields) {
            if (updated[field] !== undefined) {
                const val = parseFloat(updated[field] as any);
                if (isNaN(val) || val < 0) {
                    // Allow empty optional fields? No, they are numbers. If empty string, maybe 0 or undefined.
                    // For now assume they are controlled inputs.
                    // If user clears input, it might be NaN.
                    // Let's enforce valid numbers for mandatory ones.
                    if (field === 'costPrice' || field === 'sellingPrice' || field === 'lowStockAlert') {
                        setError(`Please enter a valid ${field}.`);
                        return;
                    }
                }
                // Update with number type
                (updated as any)[field] = val;
            }
        }

        onUpdate(updated);
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
            <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-bold text-text-primary">Edit Product</h2>
                    <button onClick={onClose}><XMarkIcon className="w-6 h-6 text-gray-500" /></button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Basic Info */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Product Name*</label>
                            <input type="text" name="name" value={formData.name} onChange={handleChange} required className="mt-1 block w-full p-2 border rounded-md" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Category</label>
                            <input type="text" name="category" value={formData.category || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Brand</label>
                            <input type="text" name="brand" value={formData.brand || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Product Code</label>
                            <input type="text" name="productCode" value={formData.productCode || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                        </div>
                    </div>

                    {/* Description */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Description</label>
                        <textarea name="description" value={formData.description || ''} onChange={handleChange} rows={2} className="mt-1 block w-full p-2 border rounded-md" />
                    </div>

                    {/* Pricing */}
                    <div className="border-t pt-4">
                        <h3 className="text-lg font-semibold mb-2">Pricing</h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Cost Price*</label>
                                <input type="number" step="0.01" name="costPrice" value={formData.costPrice} onChange={handleChange} required className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Selling Price*</label>
                                <input type="number" step="0.01" name="sellingPrice" value={formData.sellingPrice} onChange={handleChange} required className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Retail Price</label>
                                <input type="number" step="0.01" name="retailPrice" value={formData.retailPrice || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Wholesale Price</label>
                                <input type="number" step="0.01" name="wholesalePrice" value={formData.wholesalePrice || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Single Unit Price</label>
                                <input type="number" step="0.01" name="singleUnitPrice" value={formData.singleUnitPrice || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Min Wholesale Qty</label>
                                <input type="number" name="minWholesaleQuantity" value={formData.minWholesaleQuantity || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                        </div>
                    </div>

                    {/* Stock & Expiry */}
                    <div className="border-t pt-4">
                        <h3 className="text-lg font-semibold mb-2">Stock & Expiry</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Current Stock: {product.quantity}</label>
                                <div className="flex space-x-2 mt-1">
                                    <select value={adjustmentType} onChange={(e) => setAdjustmentType(e.target.value as 'add' | 'remove')} className="p-2 border rounded-md">
                                        <option value="add">Add</option>
                                        <option value="remove">Remove</option>
                                    </select>
                                    <input type="number" placeholder="Qty" value={adjustmentQuantity} onChange={(e) => setAdjustmentQuantity(e.target.value)} className="p-2 border rounded-md flex-1" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Low Stock Alert*</label>
                                <input type="number" name="lowStockAlert" value={formData.lowStockAlert} onChange={handleChange} required className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Expiry Date</label>
                                <input type="date" name="expiryDate" value={formData.expiryDate || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Expiration Alert</label>
                                <select name="expirationAlert" value={formData.expirationAlert || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md">
                                    <option value="">None</option>
                                    <option value="1_week">1 Week</option>
                                    <option value="2_weeks">2 Weeks</option>
                                    <option value="1_month">1 Month</option>
                                    <option value="2_months">2 Months</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Supplier Info */}
                    <div className="border-t pt-4">
                        <h3 className="text-lg font-semibold mb-2">Supplier Info</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Supplier Name</label>
                                <input type="text" name="supplierName" value={formData.supplierName || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Contact</label>
                                <input type="text" name="supplierContact" value={formData.supplierContact || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Email</label>
                                <input type="email" name="supplierEmail" value={formData.supplierEmail || ''} onChange={handleChange} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>
                        </div>
                    </div>

                    {error && <p className="text-red-500 text-sm">{error}</p>}

                    <div className="flex justify-end space-x-2 pt-4">
                        <button type="button" onClick={onClose} className="px-4 py-2 bg-gray-200 rounded-md">Cancel</button>
                        <button type="submit" className="px-4 py-2 bg-primary text-white rounded-md">Save Changes</button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const BulkUploadModal: React.FC<{
    onClose: () => void;
    onUpload: (newProducts: Product[]) => void;
}> = ({ onClose, onUpload }) => {
    const [file, setFile] = useState<File | null>(null);
    const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.files) {
            setFile(event.target.files[0]);
            setFeedback(null);
        }
    };

    const handleDownloadSample = () => {
        const headers = [
            'Product Name*', 'Quantity*', 'Product Code/Barcode*', 'Cost Price*', 'Selling Price*',
            'Product Description', 'Expiry Date (YYYY-MM-DD)', 'Low Stock Alert*',
            'Expiration Alert (1_week/2_weeks/1_month/2_months)', 'Wholesale Price', 'Retail Price',
            'Single Unit Price', 'Min Wholesale Quantity', 'Category', 'Brand',
            'Supplier Name', 'Supplier Contact', 'Supplier Email'
        ];
        const exampleRow = [
            'Geisha Soap', '100', 'GS123', '1.5', '2.5',
            'Fresh soap', '2025-12-31', '20',
            '1_month', '2.0', '2.5', '2.5', '10', 'Hygiene', 'Geisha',
            'Unilever', '0201234567', 'supply@unilever.com'
        ].join(',');
        const content = `${headers.join(',')}\n${exampleRow}`;
        const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", "sample_products.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleUpload = () => {
        if (!file) {
            setFeedback({ message: 'Please select a file to upload.', type: 'error' });
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target?.result as string;
            if (!text) {
                setFeedback({ message: 'Could not read the file.', type: 'error' });
                return;
            }
            try {
                const rows = text.split(/\r?\n/).filter(row => row.trim() !== '');
                if (rows.length <= 1) {
                    setFeedback({ message: 'CSV file is empty or contains only a header.', type: 'error' });
                    return;
                }

                const headerRow = rows.shift();
                if (!headerRow) {
                    setFeedback({ message: 'Could not read CSV header.', type: 'error' });
                    return;
                }

                // Helper to parse CSV line handling quotes
                const parseCSVLine = (line: string) => {
                    const result: string[] = [];
                    let current = '';
                    let inQuotes = false;
                    for (let i = 0; i < line.length; i++) {
                        const char = line[i];
                        if (char === '"') {
                            if (inQuotes && line[i + 1] === '"') {
                                current += '"';
                                i++;
                            } else {
                                inQuotes = !inQuotes;
                            }
                        } else if (char === ',' && !inQuotes) {
                            result.push(current.trim());
                            current = '';
                        } else {
                            current += char;
                        }
                    }
                    result.push(current.trim());
                    return result;
                };

                const headers = parseCSVLine(headerRow).map(h => h.toLowerCase().replace(/[*]/g, '').trim());

                const getIdx = (patterns: string[]) => headers.findIndex(h => patterns.some(p => h.includes(p)));

                const nameIdx = getIdx(['product name', 'name']);
                const quantityIdx = getIdx(['quantity', 'qty']);
                const codeIdx = getIdx(['product code', 'barcode', 'code']);
                const costIdx = getIdx(['cost price', 'cost']);
                const priceIdx = getIdx(['selling price', 'price']);
                const descIdx = getIdx(['description']);
                const expiryIdx = getIdx(['expiry date', 'expiry']);
                const lowStockIdx = getIdx(['low stock alert', 'low stock']);
                const expAlertIdx = getIdx(['expiration alert']);
                const wholesaleIdx = getIdx(['wholesale price']);
                const retailIdx = getIdx(['retail price']);
                const unitIdx = getIdx(['single unit price']);
                const minWholesaleIdx = getIdx(['min wholesale quantity']);
                const categoryIdx = getIdx(['category']);
                const brandIdx = getIdx(['brand']);
                const supplierNameIdx = getIdx(['supplier name']);
                const supplierContactIdx = getIdx(['supplier contact']);
                const supplierEmailIdx = getIdx(['supplier email']);

                if (nameIdx === -1 || quantityIdx === -1 || costIdx === -1 || priceIdx === -1) {
                    setFeedback({ message: 'Missing required columns (Product Name, Quantity, Cost Price, Selling Price). Please use the sample format.', type: 'error' });
                    return;
                }

                const newProducts: Product[] = [];
                const errorLog: string[] = [];

                rows.forEach((row, index) => {
                    const rowNumber = index + 2;
                    const values = parseCSVLine(row);
                    const rowErrors: string[] = [];

                    const name = values[nameIdx];
                    if (!name) rowErrors.push('Product name is required.');

                    const quantityStr = values[quantityIdx];
                    const quantity = parseInt(quantityStr, 10);
                    if (isNaN(quantity) || quantity < 0) {
                        rowErrors.push(`Quantity ("${quantityStr || 'empty'}") must be a positive whole number.`);
                    }

                    const sellingPriceStr = values[priceIdx];
                    const sellingPrice = parseFloat(sellingPriceStr);
                    if (isNaN(sellingPrice) || sellingPrice < 0) {
                        rowErrors.push(`Selling Price ("${sellingPriceStr || 'empty'}") must be a positive number.`);
                    }

                    const costPriceStr = values[costIdx];
                    const costPrice = parseFloat(costPriceStr);
                    if (isNaN(costPrice) || costPrice < 0) {
                        rowErrors.push(`Cost Price ("${costPriceStr || 'empty'}") must be a positive number.`);
                    }

                    let lowStockAlert = 0;
                    if (lowStockIdx > -1 && values[lowStockIdx]) {
                        const parsed = parseInt(values[lowStockIdx], 10);
                        if (!isNaN(parsed) && parsed >= 0) lowStockAlert = parsed;
                    }

                    if (rowErrors.length > 0) {
                        errorLog.push(`Row ${rowNumber}: ${rowErrors.join(' ')}`);
                        return;
                    }

                    // Helper to parse date to ISO
                    const parseDate = (dateStr: string | undefined): string | undefined => {
                        if (!dateStr) return undefined;
                        const d = new Date(dateStr);
                        return !isNaN(d.getTime()) ? d.toISOString() : undefined;
                    };

                    newProducts.push({
                        id: crypto.randomUUID(),
                        name: name,
                        quantity: quantity,
                        sellingPrice: sellingPrice,
                        costPrice: costPrice,
                        lowStockAlert: lowStockAlert,
                        productCode: codeIdx > -1 ? values[codeIdx] : undefined,
                        expiryDate: expiryIdx > -1 ? parseDate(values[expiryIdx]) : undefined,
                        description: descIdx > -1 ? values[descIdx] : undefined,
                        expirationAlert: expAlertIdx > -1 ? values[expAlertIdx] as any : undefined,
                        wholesalePrice: wholesaleIdx > -1 && !isNaN(parseFloat(values[wholesaleIdx])) ? parseFloat(values[wholesaleIdx]) : undefined,
                        retailPrice: retailIdx > -1 && !isNaN(parseFloat(values[retailIdx])) ? parseFloat(values[retailIdx]) : undefined,
                        singleUnitPrice: unitIdx > -1 && !isNaN(parseFloat(values[unitIdx])) ? parseFloat(values[unitIdx]) : undefined,
                        minWholesaleQuantity: minWholesaleIdx > -1 && !isNaN(parseInt(values[minWholesaleIdx], 10)) ? parseInt(values[minWholesaleIdx], 10) : undefined,
                        category: categoryIdx > -1 ? values[categoryIdx] : undefined,
                        brand: brandIdx > -1 ? values[brandIdx] : undefined,
                        supplierName: supplierNameIdx > -1 ? values[supplierNameIdx] : undefined,
                        supplierContact: supplierContactIdx > -1 ? values[supplierContactIdx] : undefined,
                        supplierEmail: supplierEmailIdx > -1 ? values[supplierEmailIdx] : undefined
                    });
                });

                if (newProducts.length > 0) onUpload(newProducts);

                if (errorLog.length > 0) {
                    const successMsg = `Successfully processed ${newProducts.length} products.`;
                    const errorMsg = `Skipped ${errorLog.length} rows due to errors.`;
                    setFeedback({ message: `${successMsg} ${errorMsg}`, type: 'error' });
                    console.warn('Upload Errors:', errorLog);
                } else {
                    setFeedback({ message: `Successfully uploaded ${newProducts.length} products!`, type: 'success' });
                    setTimeout(() => {
                        onClose();
                        setFile(null);
                        setFeedback(null);
                    }, 1500);
                }

            } catch (err) {
                console.error(err);
                setFeedback({ message: 'An error occurred while parsing the file. Please ensure it is a valid CSV.', type: 'error' });
            }
        };
        reader.readAsText(file);
    };


    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
            <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
                <h2 className="text-2xl font-bold mb-4 text-text-primary">Bulk Upload Products via CSV</h2>
                <div className="space-y-4">
                    <p className="text-sm text-gray-600">
                        Upload a CSV with columns: `name`, `quantity`, `sellingPrice`. Optional: `costPrice`, `lowStockAlert`, `productCode`, `expiryDate`.
                    </p>
                    <button onClick={handleDownloadSample} className="text-sm text-primary font-semibold hover:underline">
                        Download sample CSV template
                    </button>
                    <div>
                        <input
                            type="file"
                            accept=".csv"
                            onChange={handleFileChange}
                            ref={fileInputRef}
                            className="hidden"
                        />
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full text-left p-3 border border-dashed border-gray-400 rounded-lg text-gray-600"
                        >
                            {file ? `Selected: ${file.name}` : 'Click to choose a file...'}
                        </button>
                    </div>
                    {feedback && (
                        <div className={`p-3 rounded-md text-sm whitespace-pre-wrap ${feedback.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                            {feedback.message}
                        </div>
                    )}
                </div>
                <div className="flex justify-end space-x-3 pt-4 border-t mt-6">
                    <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 font-bold py-2 px-6 rounded-lg hover:bg-gray-300 transition-colors">Close</button>
                    <button onClick={handleUpload} className="bg-primary text-white font-bold py-2 px-6 rounded-lg hover:bg-green-800 transition-colors">
                        Upload
                    </button>
                </div>
            </div>
        </div>
    );
};

const ExpiryStatus: React.FC<{ expiryDate?: string }> = ({ expiryDate }) => {
    if (!expiryDate) return null;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const parts = expiryDate.split('-');
    if (parts.length < 3) return null;
    const expiry = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    if (isNaN(expiry.getTime())) return null;
    expiry.setHours(0, 0, 0, 0);
    const diffTime = expiry.getTime() - now.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return <span className="text-xs bg-red-100 text-red-700 font-bold px-2 py-0.5 rounded-full ml-2">Expired</span>;
    if (diffDays === 0) return <span className="text-xs bg-red-100 text-red-700 font-semibold px-2 py-0.5 rounded-full ml-2">Expires today</span>;
    if (diffDays <= 7) return <span className="text-xs bg-red-100 text-red-700 font-semibold px-2 py-0.5 rounded-full ml-2">Expires in {diffDays}d</span>;
    if (diffDays <= 14) return <span className="text-xs bg-yellow-100 text-yellow-700 font-semibold px-2 py-0.5 rounded-full ml-2">Expires in {diffDays}d</span>;
    return null;
};

const InventoryView: React.FC<{ products: Product[], setProducts: React.Dispatch<React.SetStateAction<Product[]>>, currentUser: Employee }> = ({ products, setProducts, currentUser }) => {
    type SortKey = 'name' | 'quantity' | 'expiryDate';
    type SortDirection = 'asc' | 'desc';

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false); // Renamed from isAdjustModalOpen
    const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
    const [productToEdit, setProductToEdit] = useState<Product | null>(null); // Renamed from productToAdjust
    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'name', direction: 'asc' });

    const initialFormState = {
        name: '', quantity: '', lowStockAlert: '', costPrice: '', sellingPrice: '', imageUrl: '', expiryDate: '', productCode: '',
        description: '', expirationAlert: '', wholesalePrice: '', retailPrice: '', singleUnitPrice: '', minWholesaleQuantity: '',
        category: '', brand: '', supplierName: '', supplierContact: '', supplierEmail: ''
    };
    const [newProduct, setNewProduct] = useState(initialFormState);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [errors, setErrors] = useState<{ [key: string]: string }>({});

    const canManageInventory = currentUser.role === Role.DIRECTOR || currentUser.role === Role.MANAGER;

    const sortedProducts = useMemo(() => {
        const sortableProducts = [...products];
        sortableProducts.sort((a, b) => {
            let aValue: string | number | null;
            let bValue: string | number | null;

            if (sortConfig.key === 'expiryDate') {
                aValue = a.expiryDate ? new Date(a.expiryDate).getTime() : null;
                bValue = b.expiryDate ? new Date(b.expiryDate).getTime() : null;
                if (aValue === null) return 1;
                if (bValue === null) return -1;
            } else {
                aValue = a[sortConfig.key] as (string | number);
                bValue = b[sortConfig.key] as (string | number);
            }

            if (aValue < bValue) {
                return sortConfig.direction === 'asc' ? -1 : 1;
            }
            if (aValue > bValue) {
                return sortConfig.direction === 'asc' ? 1 : -1;
            }
            return 0;
        });
        return sortableProducts;
    }, [products, sortConfig]);

    const handleSort = (key: SortKey) => {
        let direction: SortDirection = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const handleOpenModal = () => setIsAddModalOpen(true);
    const handleCloseModal = () => { setIsAddModalOpen(false); setNewProduct(initialFormState); setImagePreview(null); setErrors({}); };
    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => { const { name, value } = e.target; setNewProduct(prev => ({ ...prev, [name]: value })); };
    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onloadend = () => { const result = reader.result as string; setNewProduct(prev => ({ ...prev, imageUrl: result })); setImagePreview(result); };
            reader.readAsDataURL(file);
        }
    };
    const validateForm = (): boolean => {
        const newErrors: { [key: string]: string } = {};
        const { name, quantity: quantityVal, lowStockAlert: lowStockVal, costPrice, sellingPrice } = newProduct;
        if (!name.trim()) newErrors.name = 'Product name is required.';
        const quantityNum = Number(quantityVal);
        if (!quantityVal || isNaN(quantityNum) || quantityNum < 0 || !Number.isInteger(quantityNum)) newErrors.quantity = 'Quantity must be a positive whole number.';
        const sellingPriceNum = Number(sellingPrice);
        if (!sellingPrice || isNaN(sellingPriceNum) || sellingPriceNum < 0) newErrors.sellingPrice = 'Selling Price must be a positive number.';
        if (costPrice) {
            const costPriceNum = Number(costPrice);
            if (isNaN(costPriceNum) || costPriceNum < 0) newErrors.costPrice = 'Cost Price must be a positive number.';
        }
        if (lowStockVal) {
            const lowStockNum = Number(lowStockVal);
            if (isNaN(lowStockNum) || lowStockNum < 0 || !Number.isInteger(lowStockNum)) newErrors.lowStockAlert = 'Alert must be a positive whole number.';
            else if (!isNaN(quantityNum) && quantityNum > 0 && lowStockNum > quantityNum) newErrors.lowStockAlert = 'Alert cannot be greater than quantity.';
        }
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };
    const handleAddProduct = (e: React.FormEvent) => {
        e.preventDefault();
        if (validateForm()) {
            const productToAdd: Product = {
                id: crypto.randomUUID(), // UUID for Supabase
                name: newProduct.name,
                quantity: parseInt(newProduct.quantity, 10),
                lowStockAlert: parseInt(newProduct.lowStockAlert, 10) || 0,
                costPrice: parseFloat(newProduct.costPrice) || 0,
                sellingPrice: parseFloat(newProduct.sellingPrice) || 0,
                imageUrl: newProduct.imageUrl || undefined,
                expiryDate: newProduct.expiryDate || undefined,
                productCode: newProduct.productCode || undefined,
                // New fields
                description: newProduct.description || undefined,
                expirationAlert: newProduct.expirationAlert as any || undefined,
                wholesalePrice: newProduct.wholesalePrice ? parseFloat(newProduct.wholesalePrice) : undefined,
                retailPrice: newProduct.retailPrice ? parseFloat(newProduct.retailPrice) : undefined,
                singleUnitPrice: newProduct.singleUnitPrice ? parseFloat(newProduct.singleUnitPrice) : undefined,
                minWholesaleQuantity: newProduct.minWholesaleQuantity ? parseInt(newProduct.minWholesaleQuantity, 10) : undefined,
                category: newProduct.category || undefined,
                brand: newProduct.brand || undefined,
                supplierName: newProduct.supplierName || undefined,
                supplierContact: newProduct.supplierContact || undefined,
                supplierEmail: newProduct.supplierEmail || undefined
            };
            if (currentUser.shopId) {
                syncService.saveProducts(currentUser.shopId, [productToAdd]).then(() => {
                    setProducts(prev => [productToAdd, ...prev]);
                    handleCloseModal();
                }).catch(err => {
                    console.error("Failed to save product:", err);
                    alert("Failed to save product. Please try again.");
                });
            } else {
                alert("Error: No shop ID found.");
            }
        }
    };

    const handleUpdateProduct = (updatedProduct: Product) => {
        if (currentUser.shopId) {
            syncService.saveProducts(currentUser.shopId, [updatedProduct]).then(() => {
                setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
            }).catch(err => {
                console.error("Failed to update product:", err);
                alert("Failed to update product. Please try again.");
            });
        }
    };

    const handleExportProducts = () => {
        const headers = [
            'Product Name*', 'Quantity*', 'Product Code/Barcode*', 'Cost Price*', 'Selling Price*',
            'Product Description', 'Expiry Date (YYYY-MM-DD)', 'Low Stock Alert*',
            'Expiration Alert (1_week/2_weeks/1_month/2_months)', 'Wholesale Price', 'Retail Price',
            'Single Unit Price', 'Min Wholesale Quantity', 'Category', 'Brand',
            'Supplier Name', 'Supplier Contact', 'Supplier Email'
        ];

        const csvContent = [
            headers.join(','),
            ...products.map(p => [
                `"${p.name.replace(/"/g, '""')}"`,
                p.quantity,
                `"${(p.productCode || '').replace(/"/g, '""')}"`,
                p.costPrice,
                p.sellingPrice,
                `"${(p.description || '').replace(/"/g, '""')}"`,
                p.expiryDate || '',
                p.lowStockAlert,
                p.expirationAlert || '',
                p.wholesalePrice || '',
                p.retailPrice || '',
                p.singleUnitPrice || '',
                p.minWholesaleQuantity || '',
                `"${(p.category || '').replace(/"/g, '""')}"`,
                `"${(p.brand || '').replace(/"/g, '""')}"`,
                `"${(p.supplierName || '').replace(/"/g, '""')}"`,
                `"${(p.supplierContact || '').replace(/"/g, '""')}"`,
                `"${(p.supplierEmail || '').replace(/"/g, '""')}"`
            ].join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `Products_Export_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };
    const handleScanSuccess = (code: string) => { setNewProduct(prev => ({ ...prev, productCode: code })); setIsScannerOpen(false); };

    const handleAdjustStock = (productId: string, newQuantity: number, newCostPrice: number, newSellingPrice: number) => {
        // Deprecated, replaced by handleUpdateProduct
    };

    const handleBulkUpload = async (newProducts: Product[]) => {
        if (currentUser.shopId) {
            try {
                await syncService.saveProducts(currentUser.shopId, newProducts);
                setProducts(prev => [...newProducts, ...prev]);
                alert(`Successfully imported ${newProducts.length} products.`);
            } catch (error) {
                console.error("Failed to save imported products:", error);
                alert("Failed to save imported products to the database. Please try again.");
            }
        } else {
            alert("Error: No shop ID found. Cannot save products.");
        }
    };

    const handleDeleteProduct = (productId: string) => {
        if (window.confirm('Are you sure you want to delete this product? This action cannot be undone.')) {
            setProducts(prev => prev.filter(p => p.id !== productId));
        }
    };

    const SortButton: React.FC<{ sortKey: SortKey, label: string }> = ({ sortKey, label }) => (
        <button
            onClick={() => handleSort(sortKey)}
            className={`flex items-center space-x-1 font-semibold text-sm p-2 rounded-md transition-colors ${sortConfig.key === sortKey ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
        >
            <span>{label}</span>
            {sortConfig.key === sortKey && (
                sortConfig.direction === 'asc' ? <ArrowUpIcon className="w-4 h-4" /> : <ArrowDownIcon className="w-4 h-4" />
            )}
        </button>
    );

    return (
        <div className="space-y-4">
            <div className="flex space-x-2">
                <button onClick={handleExportProducts} className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 flex items-center">
                    <ArrowUpTrayIcon className="w-5 h-5 mr-2" /> Export
                </button>
                <button onClick={() => setIsBulkUploadModalOpen(true)} className="bg-secondary text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center">
                    <ArrowDownIcon className="w-5 h-5 mr-2" /> Import
                </button>
                <button onClick={handleOpenModal} className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-green-800 flex items-center">
                    <PlusIcon className="w-5 h-5 mr-2" /> Add Product
                </button>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-md">
                <h3 className="font-bold text-lg mb-2">All Products ({products.length})</h3>
                <div className="flex justify-end space-x-2 mb-3 border-b pb-3">
                    <SortButton sortKey="name" label="Name" />
                    <SortButton sortKey="quantity" label="Quantity" />
                    <SortButton sortKey="expiryDate" label="Expiry Date" />
                </div>
                {products.length > 0 ? (
                    <ul className="space-y-3 max-h-96 overflow-y-auto">
                        {sortedProducts.map(p => (
                            <li key={p.id} className="border-b pb-3 pt-1 flex justify-between items-center">
                                <div className="flex items-center space-x-3">
                                    {p.imageUrl ? <img src={p.imageUrl} alt={p.name} className="w-12 h-12 rounded-md object-cover shadow-sm" /> : <div className="w-12 h-12 bg-gray-100 rounded-md flex items-center justify-center text-gray-300"><ArchiveIcon className="w-6 h-6" /></div>}
                                    <div>
                                        <p className="font-semibold flex items-center"><span>{p.name}</span><ExpiryStatus expiryDate={p.expiryDate} /></p>
                                        <p className="text-sm text-gray-500">Stock: <span className={p.quantity <= p.lowStockAlert ? 'text-red-500 font-bold' : ''}>{p.quantity}</span> | Price: ₵{p.sellingPrice.toFixed(2)} | Cost: ₵{p.costPrice.toFixed(2)}</p>
                                        {p.productCode && <p className="text-xs text-gray-400 mt-1">Code: {p.productCode}</p>}
                                    </div>
                                </div>
                                <div className="flex items-center space-x-2">
                                    {canManageInventory && (
                                        <>
                                            <button onClick={() => { setProductToEdit(p); setIsEditModalOpen(true); }} className="text-blue-600 hover:text-blue-800" title="Edit">
                                                <PencilSquareIcon className="w-5 h-5" />
                                            </button>
                                            <button onClick={() => handleDeleteProduct(p.id)} className="text-gray-400 hover:text-red-600 p-1"><TrashIcon className="w-5 h-5" /></button>
                                        </>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-center text-gray-500 py-8">No products uploaded yet. Click 'Add New Product' or 'Upload CSV' to begin.</p>
                )}
            </div>
            {isScannerOpen && <BarcodeScanner onScan={handleScanSuccess} onClose={() => setIsScannerOpen(false)} />}
            {isEditModalOpen && productToEdit && (
                <EditProductModal
                    product={productToEdit}
                    onClose={() => { setIsEditModalOpen(false); setProductToEdit(null); }}
                    onUpdate={handleUpdateProduct}
                />
            )}
            {isBulkUploadModalOpen && <BulkUploadModal onClose={() => setIsBulkUploadModalOpen(false)} onUpload={handleBulkUpload} />}

            {/* Add Product Modal - Updated with new fields */}
            {isAddModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
                    <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-2xl font-bold text-text-primary">Add New Product</h2>
                            <button onClick={handleCloseModal}><XMarkIcon className="w-6 h-6 text-gray-500" /></button>
                        </div>
                        <form onSubmit={handleAddProduct} className="space-y-6">
                            {/* Basic Info */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Product Name*</label>
                                    <input type="text" name="name" value={newProduct.name} onChange={handleInputChange} required className="mt-1 block w-full p-2 border rounded-md" />
                                    {errors.name && <p className="text-red-500 text-xs">{errors.name}</p>}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Category</label>
                                    <input type="text" name="category" value={newProduct.category} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Brand</label>
                                    <input type="text" name="brand" value={newProduct.brand} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Product Code</label>
                                    <div className="flex">
                                        <input type="text" name="productCode" value={newProduct.productCode} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-l-md" />
                                        <button type="button" onClick={() => setIsScannerOpen(true)} className="mt-1 bg-gray-200 p-2 rounded-r-md hover:bg-gray-300"><BarcodeIcon className="w-5 h-5" /></button>
                                    </div>
                                </div>
                            </div>

                            {/* Description */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Description</label>
                                <textarea name="description" value={newProduct.description} onChange={handleInputChange as any} rows={2} className="mt-1 block w-full p-2 border rounded-md" />
                            </div>

                            {/* Pricing */}
                            <div className="border-t pt-4">
                                <h3 className="text-lg font-semibold mb-2">Pricing</h3>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Cost Price*</label>
                                        <input type="number" step="0.01" name="costPrice" value={newProduct.costPrice} onChange={handleInputChange} required className="mt-1 block w-full p-2 border rounded-md" />
                                        {errors.costPrice && <p className="text-red-500 text-xs">{errors.costPrice}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Selling Price*</label>
                                        <input type="number" step="0.01" name="sellingPrice" value={newProduct.sellingPrice} onChange={handleInputChange} required className="mt-1 block w-full p-2 border rounded-md" />
                                        {errors.sellingPrice && <p className="text-red-500 text-xs">{errors.sellingPrice}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Retail Price</label>
                                        <input type="number" step="0.01" name="retailPrice" value={newProduct.retailPrice} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Wholesale Price</label>
                                        <input type="number" step="0.01" name="wholesalePrice" value={newProduct.wholesalePrice} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Single Unit Price</label>
                                        <input type="number" step="0.01" name="singleUnitPrice" value={newProduct.singleUnitPrice} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Min Wholesale Qty</label>
                                        <input type="number" name="minWholesaleQuantity" value={newProduct.minWholesaleQuantity} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                </div>
                            </div>

                            {/* Stock & Expiry */}
                            <div className="border-t pt-4">
                                <h3 className="text-lg font-semibold mb-2">Stock & Expiry</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Quantity*</label>
                                        <input type="number" name="quantity" value={newProduct.quantity} onChange={handleInputChange} required className="mt-1 block w-full p-2 border rounded-md" />
                                        {errors.quantity && <p className="text-red-500 text-xs">{errors.quantity}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Low Stock Alert*</label>
                                        <input type="number" name="lowStockAlert" value={newProduct.lowStockAlert} onChange={handleInputChange} required className="mt-1 block w-full p-2 border rounded-md" />
                                        {errors.lowStockAlert && <p className="text-red-500 text-xs">{errors.lowStockAlert}</p>}
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Expiry Date</label>
                                        <input type="date" name="expiryDate" value={newProduct.expiryDate} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Expiration Alert</label>
                                        <select name="expirationAlert" value={newProduct.expirationAlert} onChange={handleInputChange as any} className="mt-1 block w-full p-2 border rounded-md">
                                            <option value="">None</option>
                                            <option value="1_week">1 Week</option>
                                            <option value="2_weeks">2 Weeks</option>
                                            <option value="1_month">1 Month</option>
                                            <option value="2_months">2 Months</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Supplier Info */}
                            <div className="border-t pt-4">
                                <h3 className="text-lg font-semibold mb-2">Supplier Info</h3>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Supplier Name</label>
                                        <input type="text" name="supplierName" value={newProduct.supplierName} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Contact</label>
                                        <input type="text" name="supplierContact" value={newProduct.supplierContact} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Email</label>
                                        <input type="email" name="supplierEmail" value={newProduct.supplierEmail} onChange={handleInputChange} className="mt-1 block w-full p-2 border rounded-md" />
                                    </div>
                                </div>
                            </div>

                            {/* Image */}
                            {/* Image */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Product Image</label>
                                <div className="mt-1 flex items-center space-x-4">
                                    <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-md border border-gray-300 flex items-center">
                                        <PhotoIcon className="w-5 h-5 mr-2 text-gray-500" />
                                        <span className="text-sm">Upload Image</span>
                                        <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                                    </label>
                                    {imagePreview && <img src={imagePreview} alt="Preview" className="h-12 w-12 object-cover rounded-md border" />}
                                </div>
                            </div>

                            <div className="flex justify-end space-x-2 pt-4">
                                <button type="button" onClick={handleCloseModal} className="px-4 py-2 bg-gray-200 rounded-md">Cancel</button>
                                <button type="submit" className="px-4 py-2 bg-primary text-white rounded-md">Add Product</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

const TeamView: React.FC<{ employees: Employee[], setEmployees: React.Dispatch<React.SetStateAction<Employee[]>>, currentUser: Employee, shopId: string }> = ({ employees, setEmployees, currentUser, shopId }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const initialFormState = { firstName: '', lastName: '', role: Role.SALES_ASSOCIATE, email: '', phone: '', password: '' };
    const [newEmployee, setNewEmployee] = useState(initialFormState);
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleOpenModal = () => { setIsModalOpen(true); setError(''); };
    const handleCloseModal = () => { setIsModalOpen(false); setNewEmployee(initialFormState); setError(''); };
    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { const { name, value } = e.target; setNewEmployee(prev => ({ ...prev, [name]: value })); };

    const handleAddEmployee = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!newEmployee.firstName.trim() || !newEmployee.lastName.trim() || !newEmployee.email.trim() || !newEmployee.phone.trim() || !newEmployee.password.trim()) {
            setError('All fields including password are required.');
            return;
        }

        // Validation
        if (!syncService.validatePhoneNumber(newEmployee.phone)) {
            setError('Phone number must be a valid 10-digit number.');
            return;
        }

        setIsSubmitting(true);
        setIsSubmitting(true);
        // We rely on Supabase Auth to enforce email uniqueness.
        // Client-side check is removed to avoid RLS/Network timeouts.

        const employeePayload: Employee & { password?: string } = {
            id: '', // Will be generated by DB/Auth
            firstName: newEmployee.firstName.trim(),
            lastName: newEmployee.lastName.trim(),
            role: newEmployee.role,
            email: newEmployee.email.trim().toLowerCase(),
            phone: newEmployee.phone.trim(),
            shopId,
            is_active: true,
            password: newEmployee.password
        };

        const result = await syncService.createEmployee(employeePayload);

        if (result.success) {
            // Refresh list
            const updatedEmployees = await syncService.getEmployees(shopId);
            setEmployees(updatedEmployees);
            handleCloseModal();
        } else {
            setError(result.message || 'Failed to create employee.');
        }
        setIsSubmitting(false);
    };

    const handleDeleteEmployee = (employeeId: string) => {
        if (employeeId === currentUser.id) {
            alert("You cannot delete your own account.");
            return;
        }
        const employeeToDelete = employees.find(e => e.id === employeeId);
        if (employeeToDelete?.role === Role.DIRECTOR) {
            alert("The Director account cannot be deleted.");
            return;
        }

        if (window.confirm(`Are you sure you want to delete ${employeeToDelete?.firstName}? This action cannot be undone.`)) {
            setEmployees(prev => prev.filter(e => e.id !== employeeId));
            // Ideally call a service method to delete from DB too
        }
    };

    const canManageTeam = currentUser.role === Role.DIRECTOR || currentUser.role === Role.MANAGER;

    return (
        <div className="space-y-4">
            {canManageTeam && (<button onClick={handleOpenModal} className="w-full bg-primary text-white font-bold py-3 px-4 rounded-lg hover:bg-green-800 transition-all">Add New Employee</button>)}
            <div className="bg-white p-4 rounded-lg shadow-md">
                <h3 className="font-bold text-lg mb-2">Team Members ({employees.length})</h3>
                <ul className="space-y-3">
                    {employees.map(e => (<li key={e.id} className="border-b pb-2 flex justify-between items-center"><div><p className="font-semibold">{e.firstName} {e.lastName}</p><p className="text-sm text-gray-500">{e.role}</p></div>{canManageTeam && <button onClick={() => handleDeleteEmployee(e.id)} className="text-gray-400 hover:text-red-600"><TrashIcon className="w-5 h-5" /></button>}</li>))}
                </ul>
            </div>
            {isModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
                    <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
                        <h2 className="text-2xl font-bold mb-4 text-text-primary">Add New Employee</h2>
                        <form onSubmit={handleAddEmployee} className="space-y-4">
                            <div className="grid grid-cols-2 gap-2">
                                <div><label htmlFor="firstName" className="block text-sm font-medium text-gray-700">First Name</label><input type="text" name="firstName" id="firstName" value={newEmployee.firstName} onChange={handleInputChange} required autoComplete="given-name" className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" /></div>
                                <div><label htmlFor="lastName" className="block text-sm font-medium text-gray-700">Last Name</label><input type="text" name="lastName" id="lastName" value={newEmployee.lastName} onChange={handleInputChange} required autoComplete="family-name" className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" /></div>
                            </div>
                            <div><label htmlFor="role" className="block text-sm font-medium text-gray-700">Role</label><select name="role" id="role" value={newEmployee.role} onChange={handleInputChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm">{Object.values(Role).filter(r => r !== Role.DIRECTOR).map(role => <option key={role} value={role}>{role}</option>)}</select></div>
                            <div><label htmlFor="phone" className="block text-sm font-medium text-gray-700">Phone</label><input type="tel" name="phone" id="phone" value={newEmployee.phone} onChange={handleInputChange} required autoComplete="tel" className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" /></div>
                            <div><label htmlFor="email" className="block text-sm font-medium text-gray-700">Email</label><input type="email" name="email" id="email" value={newEmployee.email} onChange={handleInputChange} required autoComplete="email" className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" /></div>
                            <div><label htmlFor="password" className="block text-sm font-medium text-gray-700">Password</label><input type="password" name="password" id="password" value={newEmployee.password} onChange={handleInputChange} required autoComplete="new-password" className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" /></div>
                            {error && <p className="text-red-500 text-xs mt-1 text-center bg-red-50 p-2 rounded">{error}</p>}
                            <div className="flex justify-end space-x-3 pt-4 border-t mt-6">
                                <button type="button" onClick={handleCloseModal} className="bg-gray-200 text-gray-800 font-bold py-2 px-6 rounded-lg hover:bg-gray-300 transition-colors">Cancel</button>
                                <button type="submit" disabled={isSubmitting} className="bg-primary text-white font-bold py-2 px-6 rounded-lg hover:bg-green-800 transition-colors disabled:bg-gray-400">{isSubmitting ? 'Saving...' : 'Save Employee'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

const AuditView: React.FC<{ products: Product[]; sales: Sale[]; shopDetails: ShopDetails | null }> = ({ products, sales, shopDetails }) => {
    const [isReportModalOpen, setIsReportModalOpen] = useState(false);
    const [actualCount, setActualCount] = useState('');
    const [checkResult, setCheckResult] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);

    const randomProduct = useMemo(() => {
        return products.length > 0 ? products[Math.floor(Math.random() * products.length)] : null;
    }, [products]);

    useEffect(() => {
        setActualCount('');
        setCheckResult(null);
    }, [randomProduct]);

    const handleVerifyStock = () => {
        if (!randomProduct || actualCount === '') return;
        const expected = randomProduct.quantity;
        const actual = parseInt(actualCount, 10);
        if (isNaN(actual)) {
            setCheckResult({ message: 'Please enter a valid number.', type: 'error' });
            return;
        }
        if (actual === expected) {
            setCheckResult({ message: `Stock count matches system record (${expected}).`, type: 'success' });
        } else if (actual > expected) {
            setCheckResult({ message: `Stock count is over by ${actual - expected}. Please verify recent deliveries.`, type: 'warning' });
        } else {
            setCheckResult({ message: `Stock count is under by ${expected - actual}. Please check for unrecorded sales or theft.`, type: 'error' });
        }
    };

    return (
        <div className="space-y-4">
            <button onClick={() => setIsReportModalOpen(true)} className="w-full bg-primary text-white font-bold py-3 px-4 rounded-lg hover:bg-green-800 transition-all">
                Generate Full Audit Report
            </button>
            <div className="bg-white p-4 rounded-lg shadow-md">
                <h3 className="font-bold text-lg mb-2">Quick Audit</h3>
                <p className="text-sm text-gray-600 mb-4">Perform random checks to ensure stock accuracy and reduce theft.</p>
                {randomProduct ? (
                    <div className="border-t pt-4">
                        <h4 className="font-semibold">Random Shelf Check</h4>
                        <div className="mt-2 p-3 bg-yellow-50 border border-yellow-300 rounded-lg">
                            <p>Item: <span className="font-bold">{randomProduct.name}</span></p>
                            <p>Expected Stock in System: <span className="font-bold">{randomProduct.quantity}</span></p>
                            <div className="mt-3">
                                <label htmlFor="actual-stock" className="block text-sm font-medium text-gray-700">Actual On-Shelf Count:</label>
                                <div className="mt-1 flex space-x-2">
                                    <input type="number" id="actual-stock" name="actual-stock" value={actualCount} onChange={e => { setActualCount(e.target.value); setCheckResult(null); }} className="block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary focus:border-primary" />
                                    <button onClick={handleVerifyStock} className="px-4 py-2 bg-primary text-white rounded-md hover:bg-green-800 text-sm font-semibold">Verify</button>
                                </div>
                            </div>
                            {checkResult && (
                                <div className={`mt-3 p-2 text-sm rounded-md ${checkResult.type === 'success' ? 'bg-green-100 text-green-800' :
                                    checkResult.type === 'warning' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'
                                    }`}>
                                    {checkResult.message}
                                </div>
                            )}
                        </div>
                    </div>
                ) : <p className="text-center text-gray-500 py-4">Add products to inventory to start an audit.</p>}
            </div>
            {isReportModalOpen && <FullAuditReportModal onClose={() => setIsReportModalOpen(false)} sales={sales} shopDetails={shopDetails} />}
        </div>
    );
};



interface ShopProps {
    products: Product[];
    setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
    employees: Employee[];
    setEmployees: React.Dispatch<React.SetStateAction<Employee[]>>;
    initialTab: ShopTab;
    currentUser: Employee;
    sales: Sale[];
    shopId: string;
    shopDetails: ShopDetails | null;
    onRefresh?: () => void;
}

const Shop: React.FC<ShopProps> = ({ products, setProducts, employees, setEmployees, initialTab, currentUser, sales, shopId, shopDetails, onRefresh }) => {
    const [activeTab, setActiveTab] = useState<ShopTab>(initialTab);
    useEffect(() => {
        const managementRoles: Role[] = [Role.DIRECTOR, Role.MANAGER];
        if (!managementRoles.includes(currentUser.role) && (initialTab === 'TEAM' || initialTab === 'AUDIT')) setActiveTab('INVENTORY');
        else setActiveTab(initialTab);
    }, [initialTab, currentUser.role]);

    const TabButton: React.FC<{ tab: ShopTab; label: string }> = ({ tab, label }) => (
        <button onClick={() => setActiveTab(tab)} className={`py-2 px-4 w-full text-center font-semibold transition-colors ${activeTab === tab ? 'border-b-4 border-accent text-primary' : 'text-gray-500 hover:bg-gray-100'}`}>
            {label}
        </button>
    );

    const canViewManagementTabs = currentUser.role === Role.DIRECTOR || currentUser.role === Role.MANAGER;

    return (
        <div className="space-y-4">
            <div className="flex bg-white rounded-lg shadow-md overflow-hidden">
                <TabButton tab="INVENTORY" label="Inventory" />
                {canViewManagementTabs && (<>
                    <TabButton tab="TEAM" label="Team" />
                    <TabButton tab="AUDIT" label="Audit" />
                </>)}
            </div>
            <div>
                {activeTab === 'INVENTORY' && <InventoryView products={products} setProducts={setProducts} currentUser={currentUser} />}
                {activeTab === 'TEAM' && canViewManagementTabs && <TeamView employees={employees} setEmployees={setEmployees} currentUser={currentUser} shopId={shopId} />}
                {activeTab === 'AUDIT' && canViewManagementTabs && <AuditView products={products} sales={sales} shopDetails={shopDetails} />}
            </div>
        </div>
    );
};

export default Shop;
