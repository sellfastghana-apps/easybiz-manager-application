
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Sale, Employee, Role } from '../types';
import { PlusIcon, ShoppingCartIcon, UserGroupIcon, SparklesIcon, GiftIcon, Squares2X2Icon, MegaphoneIcon, ArrowPathIcon } from './Icons';
import { generateInsights, isGeminiAvailable } from '../services/geminiService';
import { syncService } from '../services/syncService';
import { ShopTab } from '../types';

interface DashboardProps {
  sales: Sale[]; // Kept for backward compatibility if needed, but mostly unused for stats now
  onNavigate: (view: 'DASHBOARD' | 'SALES' | 'SHOP' | 'REPORTS' | 'PROFILE', tab?: ShopTab) => void;
  currentUser: Employee;
  shopId: string;
  onRefresh?: () => void;
}

interface DashboardStats {
  totalSales: number;
  transactionCount: number;
  topProducts: { name: string; quantity: number }[];
}

const StatCard: React.FC<{ title: string; value: string; items: string }> = ({ title, value, items }) => (
  <div className="bg-white p-3 sm:p-5 rounded-xl shadow-md text-center hover:shadow-lg transition-shadow">
    <h3 className="text-xs sm:text-sm font-semibold text-gray-600 mb-1">{title}</h3>
    <p className="text-lg sm:text-2xl md:text-3xl font-bold text-primary mb-0.5">₵{value}</p>
    <p className="text-[10px] sm:text-xs text-gray-500">{items} transactions</p>
  </div>
);

const TrendingProductsWidget: React.FC<{ products: { name: string; quantity: number }[] }> = ({ products }) => {
  if (products.length === 0) return null;

  return (
    <div className="bg-white p-4 rounded-lg shadow-md mb-6">
      <h3 className="font-bold text-lg mb-3 text-text-primary flex items-center">
        <span className="mr-2">🔥</span> Trending This Week
      </h3>
      <ul className="space-y-2">
        {products.map((item, idx) => (
          <li key={item.name} className="flex items-center justify-between border-b border-gray-100 pb-1 last:border-0">
            <div className="flex items-center">
              <span className="font-bold text-gray-400 mr-3 w-4">#{idx + 1}</span>
              <span className="text-sm font-medium">{item.name}</span>
            </div>
            <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded-full font-bold">
              {item.quantity} sold
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const QuickActionButton: React.FC<{ label: string; icon: React.ReactNode; onClick: () => void; }> = ({ label, icon, onClick }) => (
  <button onClick={onClick} className="flex flex-col items-center space-y-2 text-primary hover:text-green-700 transition-colors">
    <div className="bg-green-100 p-4 rounded-full">{icon}</div>
    <span className="text-sm font-medium">{label}</span>
  </button>
);

const Dashboard: React.FC<DashboardProps> = ({ sales, onNavigate, currentUser, shopId, onRefresh }) => {
  const [insights, setInsights] = useState<string>('');
  const [isLoadingInsights, setIsLoadingInsights] = useState<boolean>(false);
  const [todayStats, setTodayStats] = useState<DashboardStats>({ totalSales: 0, transactionCount: 0, topProducts: [] });
  const [weekStats, setWeekStats] = useState<DashboardStats>({ totalSales: 0, transactionCount: 0, topProducts: [] });
  const [monthStats, setMonthStats] = useState<DashboardStats>({ totalSales: 0, transactionCount: 0, topProducts: [] });


  useEffect(() => {
    const fetchStats = async () => {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(todayStart);
      weekStart.setDate(todayStart.getDate() - todayStart.getDay());
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const [today, week, month] = await Promise.all([
        syncService.getDashboardStats(shopId, todayStart, now),
        syncService.getDashboardStats(shopId, weekStart, now),
        syncService.getDashboardStats(shopId, monthStart, now)
      ]);

      if (today) setTodayStats(today);
      if (week) setWeekStats(week);
      if (month) setMonthStats(month);
    };

    fetchStats();
  }, [shopId]);


  const handleGenerateInsights = useCallback(async () => {
    setIsLoadingInsights(true);
    const result = await generateInsights(sales); // Note: Insights still use client-side sales for now, could be optimized later
    setInsights(result);
    setIsLoadingInsights(false);
  }, [sales]);

  const recentActivities = sales.slice(0, 3).map(sale => ({
    id: sale.id,
    action: `Sale of ₵${sale.total.toFixed(2)} `,
    details: `${(sale.items || []).reduce((sum, item) => sum + item.quantity, 0)} items via ${sale.paymentMethod} `,
    timestamp: sale.timestamp,
  }));

  const canManageShop = currentUser.role === Role.DIRECTOR || currentUser.role === Role.MANAGER;

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-4 sm:space-y-6 pb-20 px-3 sm:px-4">
      {/* Modern Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center bg-gradient-to-r from-primary to-green-700 p-4 sm:p-6 rounded-2xl shadow-lg text-white">
        <div className="mb-3 sm:mb-0">
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold mb-1">Welcome back, {currentUser.firstName}! 👋</h2>
          <p className="text-sm sm:text-base text-green-100">Here's your shop's performance summary</p>
        </div>
        {onRefresh && (
          <button onClick={onRefresh} className="self-start sm:self-auto p-2.5 bg-white/20 backdrop-blur-sm rounded-xl text-white hover:bg-white/30 transition-all" title="Refresh Data">
            <ArrowPathIcon className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Stats Cards - Responsive Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 w-full">
        <StatCard title="Today's Sales" value={todayStats.totalSales.toFixed(2)} items={todayStats.transactionCount.toString()} />
        <StatCard title="This Week" value={weekStats.totalSales.toFixed(2)} items={weekStats.transactionCount.toString()} />
        <StatCard title="This Month" value={monthStats.totalSales.toFixed(2)} items={monthStats.transactionCount.toString()} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Trending Products Widget */}
        <TrendingProductsWidget products={weekStats.topProducts} />
      </div>

      {/* Feature Cards - Responsive Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 w-full">
        <div className="bg-gradient-to-br from-green-600 to-green-500 p-4 sm:p-5 rounded-xl shadow-lg text-white flex items-start space-x-3 hover:shadow-xl transition-shadow">
          <GiftIcon className="w-8 h-8 sm:w-10 sm:h-10 text-accent flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-sm sm:text-base leading-tight mb-1">Loyalty Points</h3>
            <p className="text-xs text-green-100 leading-relaxed">Reward your best customers. Setup in Shop settings!</p>
          </div>
        </div>
        <div className="bg-gradient-to-br from-yellow-500 to-yellow-400 p-4 sm:p-5 rounded-xl shadow-lg text-white flex items-start space-x-3 hover:shadow-xl transition-shadow">
          <MegaphoneIcon className="w-8 h-8 sm:w-10 sm:h-10 text-primary flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-sm sm:text-base text-primary leading-tight mb-1">Weekend Boost!</h3>
            <p className="text-xs text-yellow-900 leading-relaxed">Offer discounts on Saturdays. Check Reports for busy days.</p>
          </div>
        </div>
        <div className="bg-gradient-to-br from-red-500 to-secondary p-4 sm:p-5 rounded-xl shadow-lg text-white flex items-start space-x-3 hover:shadow-xl transition-shadow">
          <Squares2X2Icon className="w-8 h-8 sm:w-10 sm:h-10 text-yellow-200 flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-sm sm:text-base leading-tight mb-1">Bulk Upload</h3>
            <p className="text-xs text-red-100 leading-relaxed">Add all products at once via CSV in Shop tab.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Quick Actions */}
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="font-bold text-lg mb-4">Quick Actions</h3>
          <div className="grid grid-cols-3 gap-4 sm:gap-6 text-center">
            <QuickActionButton label="New Sale" icon={<PlusIcon className="w-6 h-6" />} onClick={() => onNavigate('SALES')} />
            <QuickActionButton label="Add Stock" icon={<ShoppingCartIcon className="w-6 h-6" />} onClick={() => onNavigate('SHOP', 'INVENTORY')} />
            {canManageShop && <QuickActionButton label="Add Team" icon={<UserGroupIcon className="w-6 h-6" />} onClick={() => onNavigate('SHOP', 'TEAM')} />}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="font-bold text-lg mb-4">Recent Activity</h3>
          {sales.length > 0 ? (
            <ul className="space-y-3">
              {recentActivities.map(activity => (
                <li key={activity.id} className="flex justify-between items-center border-b pb-2">
                  <div>
                    <p className="font-semibold">{activity.action}</p>
                    <p className="text-sm text-gray-500">{activity.details}</p>
                  </div>
                  <span className="text-xs text-gray-400">{new Date(activity.timestamp).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-center text-gray-500 py-4">No sales recorded yet today.</p>
          )}
        </div>
      </div>

      {/* AI Insights - Only show if Gemini API key is configured */}
      {isGeminiAvailable() && (
        <div className="bg-white p-6 rounded-lg shadow-md text-center">
          <SparklesIcon className="w-10 h-10 text-accent mx-auto mb-2" />
          <h3 className="font-bold text-lg">EasyBiz AI Assistant</h3>
          <p className="text-text-secondary mb-4">Get smart insights from your recent sales data.</p>

          {insights ? (
            <div className="text-left bg-green-50 p-4 rounded-lg border border-green-200">
              <p className="text-sm whitespace-pre-wrap">{insights}</p>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                onClick={handleGenerateInsights}
                disabled={isLoadingInsights || sales.length < 3}
                className="inline-flex items-center justify-center bg-accent text-primary font-bold py-3 px-6 rounded-lg hover:bg-yellow-400 transition-all duration-300 disabled:bg-gray-400 disabled:cursor-not-allowed shadow-sm hover:shadow-md"
              >
                {isLoadingInsights ? 'Thinking...' : 'Get Smart Insights'}
              </button>
            </div>
          )}
          {sales.length < 3 && !insights && (
            <p className="text-xs text-gray-500 mt-2">Make at least 3 sales to enable AI insights.</p>
          )}
        </div>
      )}
    </div>
  );
};

export default Dashboard;
