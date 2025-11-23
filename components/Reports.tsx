
import React, { useState, useMemo, useEffect } from 'react';
import { Sale, Expense, Product, Employee, Role, ShopDetails } from '../types';
import { XMarkIcon, ChevronLeftIcon, ChevronRightIcon, TrashIcon, ArrowPathIcon } from './Icons'; // Added ArrowPathIcon
import { syncService } from '../services/syncService';

interface ReportsProps {
    sales: Sale[];
    expenses: Expense[];
    setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
    products: Product[];
    employees: Employee[];
    currentUser: Employee;
    shopDetails: ShopDetails | null;
    onRefresh?: () => void; // Added onRefresh prop
}

type ReportsTab = 'SALES' | 'EXPENSES' | 'PROFIT' | 'EMPLOYEES';

interface DailySummaryItem {
    name: string;
    quantity: number;
}

// Modified ReportHeader to accept onRefresh prop and render the button
const ReportHeader: React.FC<{ shopDetails: ShopDetails | null; onRefresh?: () => void }> = ({ shopDetails, onRefresh }) => (
    <div className="mb-6 p-4 bg-white rounded-lg shadow-sm border-b-2 border-dashed">
        <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold uppercase text-primary">{shopDetails?.name || 'Shop Name'}</h2>
            {onRefresh && (
                <button onClick={onRefresh} className="p-2 bg-gray-100 rounded-full text-gray-600 hover:bg-gray-200 hover:text-primary transition-colors" title="Refresh Data">
                    <ArrowPathIcon className="w-5 h-5" />
                </button>
            )}
        </div>
        <p className="text-sm text-gray-600 text-center">{shopDetails?.contactPhone}</p>
        <p className="text-sm text-gray-600 text-center">{shopDetails?.address}</p>
        <p className="text-xs text-gray-400 mt-1 text-center">------------------------------------</p>
    </div>
);

const TodaySalesSummaryModal: React.FC<{ summary: DailySummaryItem[]; onClose: () => void; shopDetails: ShopDetails | null }> = ({ summary, onClose, shopDetails }) => (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
        <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 flex-shrink-0">
                <h2 className="text-xl font-bold text-text-primary">
                    Today's Sales Summary
                </h2>
                <button onClick={onClose} className="text-gray-500 hover:text-gray-800"><XMarkIcon className="w-6 h-6" /></button>
            </div>
            <div className="text-center border-b pb-2 mb-4">
                <p className="font-bold">{shopDetails?.name}</p>
                <p className="text-xs text-gray-500">{new Date().toLocaleDateString('en-GH')}</p>
            </div>
            <div className="overflow-y-auto">
                {summary.length > 0 ? (
                    <ul className="space-y-3">
                        {summary.map(item => (
                            <li key={item.name} className="flex justify-between items-center border-b pb-2 text-sm">
                                <span className="text-text-secondary">{item.name}</span>
                                <span className="font-bold text-primary">{item.quantity} sold</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-center text-gray-600 py-8">No items sold today.</p>
                )}
            </div>
        </div>
    </div>
);

const EmployeePerformanceView: React.FC<{ sales: Sale[], employees: Employee[] }> = ({ sales, employees }) => {
    const performance = useMemo(() => {
        const stats = new Map<string, { name: string, totalSales: number, transactionCount: number }>();

        // Initialize with all employees
        employees.forEach(emp => {
            stats.set(emp.id, { name: `${emp.firstName} ${emp.lastName} `, totalSales: 0, transactionCount: 0 });
        });

        // Aggregate sales
        sales.forEach(sale => {
            if (sale.employeeId) {
                const current = stats.get(sale.employeeId) || { name: sale.employeeName || 'Unknown', totalSales: 0, transactionCount: 0 };
                current.totalSales += sale.total;
                current.transactionCount += 1;
                stats.set(sale.employeeId, current);
            }
        });

        return Array.from(stats.values()).sort((a, b) => b.totalSales - a.totalSales);
    }, [sales, employees]);

    return (
        <div className="bg-white p-4 rounded-lg shadow-md">
            <h3 className="font-bold text-lg mb-4">Sales by Employee</h3>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm text-left">
                    <thead className="bg-gray-50 text-gray-700 uppercase font-semibold">
                        <tr>
                            <th className="px-4 py-2">Employee</th>
                            <th className="px-4 py-2 text-right">Transactions</th>
                            <th className="px-4 py-2 text-right">Total Sales</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {performance.map((p) => (
                            <tr key={p.name} className="hover:bg-gray-50">
                                <td className="px-4 py-2 font-medium">{p.name}</td>
                                <td className="px-4 py-2 text-right">{p.transactionCount}</td>
                                <td className="px-4 py-2 text-right font-bold text-primary">₵{p.totalSales.toFixed(2)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

const SalesHistoryView: React.FC<{ shopDetails: ShopDetails | null }> = ({ shopDetails }) => {
    const [sales, setSales] = useState<Sale[]>([]);
    const [page, setPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
    const [todaysSummary, setTodaysSummary] = useState<DailySummaryItem[]>([]);
    const pageSize = 20;

    useEffect(() => {
        if (shopDetails?.id) {
            fetchSales();
        }
    }, [shopDetails?.id, page]);

    const fetchSales = async () => {
        if (!shopDetails?.id) return;
        setIsLoading(true);
        const { sales: newSales, count } = await syncService.getSalesPaginated(shopDetails.id, page, pageSize);
        setSales(newSales);
        setTotalCount(count);
        setIsLoading(false);
    };

    const handleGenerateSummary = async () => {
        if (!shopDetails?.id) return;
        setIsLoading(true);
        const allSales = await syncService.getSales(shopDetails.id);

        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const todaySales = allSales.filter(s => new Date(s.timestamp) >= todayStart);

        const summary = new Map<string, { name: string, quantity: number }>();
        for (const sale of todaySales) {
            for (const item of (sale.items || [])) {
                const existing = summary.get(item.productId);
                if (existing) {
                    existing.quantity += item.quantity;
                } else {
                    summary.set(item.productId, { name: item.name, quantity: item.quantity });
                }
            }
        }
        setTodaysSummary(Array.from(summary.values()).sort((a, b) => b.quantity - a.quantity));
        setIsLoading(false);
        setIsSummaryModalOpen(true);
    };

    const totalPages = Math.ceil(totalCount / pageSize);

    return (
        <>
            <div className="bg-white p-4 rounded-lg shadow-md">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-lg">Transaction History</h3>
                    <span className="text-xs text-gray-500">Total: {totalCount}</span>
                </div>

                {isLoading && <p className="text-center py-4">Loading...</p>}

                {!isLoading && (
                    <>
                        <ul className="space-y-3 max-h-[60vh] overflow-y-auto">
                            {sales.map(sale => (
                                <li key={sale.id} className="border-b pb-2">
                                    <div className="flex justify-between items-center">
                                        <span className="font-semibold">Sale #{sale.id.slice(-4)}</span>
                                        <span className="font-bold text-primary">₵{sale.total.toFixed(2)}</span>
                                    </div>
                                    <div className="text-sm text-gray-500">
                                        <span>{new Date(sale.timestamp).toLocaleString('en-GH')}</span> | <span>{sale.paymentMethod}</span>
                                        {sale.employeeName && <span className="ml-2 text-xs bg-gray-100 px-1 rounded text-gray-600">By: {sale.employeeName}</span>}
                                    </div>
                                </li>
                            ))}
                            {sales.length === 0 && <p className="text-center text-gray-500 py-8">No sales recorded.</p>}
                        </ul>

                        {/* Pagination Controls */}
                        <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-200">
                            <button
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                disabled={page === 1}
                                className="p-2 rounded-full hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronLeftIcon className="w-5 h-5" />
                            </button>
                            <span className="text-sm text-gray-600">Page {page} of {totalPages || 1}</span>
                            <button
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                disabled={page >= totalPages}
                                className="p-2 rounded-full hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRightIcon className="w-5 h-5" />
                            </button>
                        </div>
                    </>
                )}

                <div className="mt-4 pt-4 border-t border-gray-200 flex justify-center">
                    <button
                        onClick={handleGenerateSummary}
                        disabled={isLoading}
                        className="bg-accent text-primary font-semibold py-2 px-4 rounded-lg hover:bg-yellow-400 transition-colors text-sm shadow-sm disabled:opacity-50"
                    >
                        Generate Today's Sales Summary
                    </button>
                </div>
            </div>
            {isSummaryModalOpen && <TodaySalesSummaryModal summary={todaysSummary} onClose={() => setIsSummaryModalOpen(false)} shopDetails={shopDetails} />}
        </>
    );
};

const ExpenseTrackerView: React.FC<{ expenses: Expense[], setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>, employees: Employee[], currentUser: Employee }> = ({ expenses, setExpenses, employees, currentUser }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const initialFormState = { description: '', category: 'Utilities', amount: '', employeeId: '' };
    const [newExpense, setNewExpense] = useState(initialFormState);
    const [timePeriod, setTimePeriod] = useState<TimePeriod>('month');

    const filteredExpenses = useMemo(() => {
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

        return expenses.filter(e => new Date(e.timestamp) >= startDate);
    }, [expenses, timePeriod]);

    const totalExpenses = useMemo(() => filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0), [filteredExpenses]);
    const expenseCategories = ['Utilities', 'Logistics', 'Rent', 'Supplies', 'Payroll', 'Other'];

    const canManageExpenses = currentUser.role === Role.DIRECTOR || currentUser.role === Role.MANAGER;

    const handleOpenModal = () => setIsModalOpen(true);
    const handleCloseModal = () => {
        setIsModalOpen(false);
        setNewExpense(initialFormState);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        const updatedExpense = { ...newExpense, [name]: value };

        if (name === 'category' && value === 'Payroll') {
            if (updatedExpense.employeeId) {
                const employee = employees.find(e => e.id === updatedExpense.employeeId);
                if (employee) updatedExpense.description = `Salary for ${employee.firstName} ${employee.lastName} `;
            }
        } else if (name === 'category' && value !== 'Payroll') {
            updatedExpense.employeeId = '';
            if (newExpense.description.startsWith('Salary for')) {
                updatedExpense.description = '';
            }
        }

        if (name === 'employeeId' && value) {
            const employee = employees.find(e => e.id === value);
            if (employee) {
                updatedExpense.description = `Salary for ${employee.firstName} ${employee.lastName} `;
            }
        }
        setNewExpense(updatedExpense);
    };

    const handleAddExpense = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newExpense.description.trim() || !newExpense.amount) return;

        const expenseToAdd: Expense = {
            id: crypto.randomUUID(), // UUID for Supabase
            description: newExpense.description.trim(),
            category: newExpense.category,
            amount: parseFloat(newExpense.amount),
            timestamp: new Date().toISOString(),
        };

        setExpenses(prev => [expenseToAdd, ...prev].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
        handleCloseModal();
    };

    const handleDeleteExpense = (expenseId: string) => {
        if (window.confirm('Are you sure you want to delete this expense? This action cannot be undone.')) {
            setExpenses(prev => prev.filter(exp => exp.id !== expenseId));
        }
    };

    const timePeriods: { id: TimePeriod; label: string }[] = [
        { id: 'today', label: 'Today' },
        { id: 'week', label: 'Week' },
        { id: 'month', label: 'Month' },
        { id: 'year', label: 'Year' },
    ];
    const periodLabel = `This ${timePeriod.charAt(0).toUpperCase() + timePeriod.slice(1)} `;

    return (
        <>
            <div className="space-y-4">
                <button onClick={handleOpenModal} className="w-full bg-primary text-white font-bold py-3 px-4 rounded-lg hover:bg-green-800 transition-all">
                    Add New Expense
                </button>
                <div className="flex justify-center bg-gray-100 rounded-lg p-1">
                    {timePeriods.map(({ id, label }) => (
                        <button
                            key={id}
                            onClick={() => setTimePeriod(id)}
                            className={`w - full py - 2 px - 1 text - sm font - semibold rounded - md transition - colors ${timePeriod === id
                                    ? 'bg-primary text-white shadow'
                                    : 'text-gray-600 hover:bg-gray-200'
                                } `}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="bg-white p-4 rounded-lg shadow-md">
                    <div className="flex justify-between items-baseline mb-2">
                        <h3 className="font-bold text-lg">Expenses ({periodLabel})</h3>
                        <p className="font-bold text-secondary text-xl">Total: ₵{totalExpenses.toFixed(2)}</p>
                    </div>
                    <ul className="space-y-3 max-h-96 overflow-y-auto">
                        {filteredExpenses.map(exp => (
                            <li key={exp.id} className="border-b pb-2 flex justify-between items-start">
                                <div>
                                    <p className="font-semibold">{exp.description}</p>
                                    <p className="text-sm text-gray-500">{exp.category}</p>
                                    <p className="text-xs text-gray-400">{new Date(exp.timestamp).toLocaleDateString('en-GH')}</p>
                                </div>
                                <div className="flex items-center space-x-3">
                                    <p className="font-medium text-red-600">₵{exp.amount.toFixed(2)}</p>
                                    {canManageExpenses && (
                                        <button onClick={() => handleDeleteExpense(exp.id)} className="text-gray-400 hover:text-red-600 p-1">
                                            <TrashIcon className="w-5 h-5" />
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                        {filteredExpenses.length === 0 && (
                            <p className="text-center text-gray-500 py-8">No expenses recorded for this period.</p>
                        )}
                    </ul>
                </div>
            </div>
            {isModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
                    <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
                        <h2 className="text-2xl font-bold mb-4 text-text-primary">Add New Expense</h2>
                        <form onSubmit={handleAddExpense} className="space-y-4">
                            <div>
                                <label htmlFor="category" className="block text-sm font-medium text-gray-700">Category</label>
                                <select name="category" id="category" value={newExpense.category} onChange={handleInputChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm">
                                    {expenseCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                                </select>
                            </div>
                            {newExpense.category === 'Payroll' && (
                                <div>
                                    <label htmlFor="employeeId" className="block text-sm font-medium text-gray-700">Employee</label>
                                    <select name="employeeId" id="employeeId" value={newExpense.employeeId} onChange={handleInputChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm">
                                        <option value="">Select an employee...</option>
                                        {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</option>)}
                                    </select>
                                </div>
                            )}
                            <div>
                                <label htmlFor="description" className="block text-sm font-medium text-gray-700">Description</label>
                                <input type="text" name="description" id="description" value={newExpense.description} onChange={handleInputChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" />
                            </div>
                            <div>
                                <label htmlFor="amount" className="block text-sm font-medium text-gray-700">Amount (₵)</label>
                                <input type="number" step="0.01" name="amount" id="amount" value={newExpense.amount} onChange={handleInputChange} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm" />
                            </div>
                            <div className="flex justify-end space-x-3 pt-4 border-t mt-6">
                                <button type="button" onClick={handleCloseModal} className="bg-gray-200 text-gray-800 font-bold py-2 px-6 rounded-lg hover:bg-gray-300 transition-colors">Cancel</button>
                                <button type="submit" className="bg-primary text-white font-bold py-2 px-6 rounded-lg hover:bg-green-800 transition-colors">Save Expense</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}

type TimePeriod = 'today' | 'week' | 'month' | 'year';

interface FinancialMetrics {
    totalSales: number;
    costOfGoods: number;
    totalExpenses: number;
    grossProfit: number;
    netProfit: number;
}

const calculateMetricsForDateRange = (startDate: Date, endDate: Date, sales: Sale[], products: Product[], expenses: Expense[]): FinancialMetrics => {
    const filteredSales = sales.filter(s => {
        const saleDate = new Date(s.timestamp);
        return saleDate >= startDate && saleDate <= endDate;
    });
    const filteredExpenses = expenses.filter(e => {
        const expenseDate = new Date(e.timestamp);
        return expenseDate >= startDate && expenseDate <= endDate;
    });

    const productCostMap: Map<string, number> = new Map(products.map(p => [p.id, p.costPrice]));

    let totalSales = 0;
    let costOfGoods = 0;

    for (const sale of filteredSales) {
        totalSales += sale.total;
        for (const item of (sale.items || [])) {
            const itemCost = productCostMap.get(item.productId) || 0;
            costOfGoods += itemCost * item.quantity;
        }
    }

    const totalExpenses = filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    const grossProfit = totalSales - costOfGoods;
    const netProfit = grossProfit - totalExpenses;

    return { totalSales, costOfGoods, totalExpenses, grossProfit, netProfit };
};

const DailyReportModal: React.FC<{ metrics: FinancialMetrics | null; date: Date; onClose: () => void; shopDetails: ShopDetails | null }> = ({ metrics, date, onClose, shopDetails }) => (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
        <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-text-primary">
                    Report for {date.toLocaleDateString('en-GH', { year: 'numeric', month: 'long', day: 'numeric' })}
                </h2>
                <button onClick={onClose} className="text-gray-500 hover:text-gray-800"><XMarkIcon className="w-6 h-6" /></button>
            </div>
            <div className="text-center border-b pb-2 mb-4">
                <p className="font-bold text-sm">{shopDetails?.name}</p>
                <p className="text-xs text-gray-500">{shopDetails?.address}</p>
            </div>
            {metrics ? (
                <div className="space-y-4">
                    <div className="text-center p-4 bg-green-50 rounded-lg">
                        <p className="text-sm text-text-secondary">Net Profit</p>
                        <p className={`text - 3xl font - bold ${metrics.netProfit >= 0 ? 'text-primary' : 'text-secondary'} `}>
                            ₵{metrics.netProfit.toFixed(2)}
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-center">
                        <div className="bg-gray-100 p-3 rounded-lg">
                            <p className="text-xs text-gray-600">Total Sales</p>
                            <p className="font-bold text-lg text-green-700">₵{metrics.totalSales.toFixed(2)}</p>
                        </div>
                        <div className="bg-red-50 p-3 rounded-lg">
                            <p className="text-xs text-red-600">Expenses</p>
                            <p className="font-bold text-lg text-red-700">₵{metrics.totalExpenses.toFixed(2)}</p>
                        </div>
                    </div>
                </div>
            ) : (
                <p className="text-center text-gray-600 py-8">No sales or expenses recorded on this day.</p>
            )}
        </div>
    </div>
);


const ProfitPulseView: React.FC<{ shopId: string }> = ({ shopId }) => {
    const [timePeriod, setTimePeriod] = useState<TimePeriod>('month');
    const [metrics, setMetrics] = useState({
        totalSales: 0,
        grossProfit: 0,
        totalExpenses: 0,
        netProfit: 0
    });
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        const fetchMetrics = async () => {
            setIsLoading(true);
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

            const data = await syncService.getDashboardStats(shopId, startDate, now);
            if (data) {
                setMetrics({
                    totalSales: data.totalSales,
                    grossProfit: data.grossProfit || 0,
                    totalExpenses: data.totalExpenses || 0,
                    netProfit: data.netProfit || 0
                });
            }
            setIsLoading(false);
        };

        fetchMetrics();
    }, [shopId, timePeriod]);

    const timePeriods: { id: TimePeriod; label: string }[] = [
        { id: 'today', label: 'Today' },
        { id: 'week', label: 'Week' },
        { id: 'month', label: 'Month' },
        { id: 'year', label: 'Year' },
    ];
    const periodLabel = `This ${timePeriod.charAt(0).toUpperCase() + timePeriod.slice(1)} `;

    return (
        <div className="bg-white p-4 rounded-lg shadow-md space-y-4">
            <div className="flex justify-center bg-gray-100 rounded-lg p-1 mb-2">
                {timePeriods.map(({ id, label }) => (
                    <button
                        key={id}
                        onClick={() => setTimePeriod(id)}
                        className={`w - full py - 2 px - 1 text - sm font - semibold rounded - md transition - colors ${timePeriod === id
                                ? 'bg-primary text-white shadow'
                                : 'text-gray-600 hover:bg-gray-200'
                            } `}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {isLoading ? (
                <div className="text-center py-10 text-gray-500">Loading stats...</div>
            ) : (
                <>
                    <h3 className="font-bold text-lg text-center">Profit Pulse ({periodLabel})</h3>
                    <div className="text-center p-4 bg-green-50 rounded-lg">
                        <p className="text-sm text-text-secondary">Net Profit</p>
                        <p className={`text - 4xl font - bold ${metrics.netProfit >= 0 ? 'text-primary' : 'text-secondary'} `}>
                            ₵{metrics.netProfit.toFixed(2)}
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-center">
                        <div className="bg-gray-100 p-3 rounded-lg">
                            <p className="text-xs text-gray-600">Total Sales</p>
                            <p className="font-bold text-lg text-green-700">₵{metrics.totalSales.toFixed(2)}</p>
                        </div>
                        <div className="bg-gray-100 p-3 rounded-lg">
                            <p className="text-xs text-gray-600">Gross Profit</p>
                            <p className="font-bold text-lg text-green-700">₵{metrics.grossProfit.toFixed(2)}</p>
                        </div>
                        <div className="bg-red-50 p-3 rounded-lg">
                            <p className="text-xs text-red-600">Expenses</p>
                            <p className="font-bold text-lg text-red-700">₵{metrics.totalExpenses.toFixed(2)}</p>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}

const Reports: React.FC<ReportsProps> = ({ sales, expenses, setExpenses, products, employees, currentUser, shopDetails, onRefresh }) => {
    const [activeTab, setActiveTab] = useState<ReportsTab>('PROFIT');

    const canViewSensitiveReports = currentUser.role === Role.DIRECTOR || currentUser.role === Role.MANAGER;

    const TabButton: React.FC<{ tab: ReportsTab; label: string }> = ({ tab, label }) => (
        <button
            onClick={() => setActiveTab(tab)}
            className={`py - 2 px - 4 w - full text - center font - semibold transition - colors ${activeTab === tab
                    ? 'border-b-4 border-accent text-primary'
                    : 'text-gray-500 hover:bg-gray-100'
                } `}
        >
            {label}
        </button>
    );

    return (
        <div className="space-y-4">
            <div className="flex bg-white rounded-lg shadow-md overflow-hidden">
                <TabButton tab="PROFIT" label="Profit" />
                <TabButton tab="SALES" label="Sales" />
                <TabButton tab="EXPENSES" label="Expenses" />
                {canViewSensitiveReports && <TabButton tab="EMPLOYEES" label="Staff" />}
            </div>

            <ReportHeader shopDetails={shopDetails} onRefresh={onRefresh} />

            <div>
                {activeTab === 'SALES' && <SalesHistoryView shopDetails={shopDetails} />}
                {activeTab === 'EXPENSES' && <ExpenseTrackerView expenses={expenses} setExpenses={setExpenses} employees={employees} currentUser={currentUser} />}
                {activeTab === 'PROFIT' && shopDetails?.id && <ProfitPulseView shopId={shopDetails.id} />}
                {activeTab === 'EMPLOYEES' && canViewSensitiveReports && <EmployeePerformanceView sales={sales} employees={employees} />}
            </div>
        </div>
    );
};

export default Reports;
