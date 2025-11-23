
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import { HomeIcon, ShoppingCartIcon, ArchiveIcon, ChartBarIcon, UserCircleIcon, BellIcon, CloudIcon, WifiSlashIcon, ShopIcon, ShieldCheckIcon } from './components/Icons';
import Dashboard from './components/Dashboard';
import Sales from './components/Sales';
import Shop from './components/Shop';
import Reports from './components/Reports';
import Profile from './components/Profile';
import Login from './components/Login';
import SplashScreen from './components/SplashScreen';
import SetupWizard from './components/SetupWizard';
import ShopRegistration from './components/ShopRegistration';
import SubscriptionModal from './components/SubscriptionModal';
import SuperAdminPanel from './components/SuperAdminPanel';
import SuperAdminLoginModal from './components/SuperAdminLoginModal';
import { Product, Sale, Expense, Employee, ShopDetails, Role, SubscriptionPlan, ShopTab } from './types';
import { syncService, AuthResult } from './services/syncService';
import { SPLASH_CONFIG } from './config/splashConfig';

type View = 'DASHBOARD' | 'SALES' | 'SHOP' | 'REPORTS' | 'PROFILE' | 'SUPER_ADMIN';

type SyncStatus = 'synced' | 'syncing' | 'offline';
type InitializationStatus = 'LOADING' | 'NEEDS_SETUP' | 'READY';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>('DASHBOARD');
  const [initialShopTab, setInitialShopTab] = useState<ShopTab>('INVENTORY');

  const [currentUser, setCurrentUser] = useState<Employee | null>(null);
  const [currentShopId, setCurrentShopId] = useState<string | null>(null);
  const [shopDetails, setShopDetails] = useState<ShopDetails | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const [initializationStatus, setInitializationStatus] = useState<InitializationStatus>('LOADING');
  const [showSplash, setShowSplash] = useState(true);

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');

  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [lastViewedNotificationCount, setLastViewedNotificationCount] = useState(0);
  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) {
        setIsNotificationsOpen(false);
      }
    };

    if (isNotificationsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isNotificationsOpen]);

  // Subscription State
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [trialDaysLeft, setTrialDaysLeft] = useState<number | null>(null);

  // Hidden Super Admin State
  const [showSuperAdminLogin, setShowSuperAdminLogin] = useState(false);
  const tapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [taps, setTaps] = useState(0);

  const validProducts = useMemo(() =>
    products.filter(p => p && typeof p.quantity === 'number'), [products]
  );
  const validSales = useMemo(() => sales.filter(s => s), [sales]);
  const validExpenses = useMemo(() => expenses.filter(e => e), [expenses]);
  const validEmployees = useMemo(() => employees.filter(e => e), [employees]);

  // Effect for initial load
  useEffect(() => {
    const initializeApp = async () => {
      try {
        // 1. Try to restore session from Supabase Auth
        const sessionResult = await syncService.restoreSession();

        if (sessionResult.success && sessionResult.user) {
          setCurrentUser(sessionResult.user);
          // Handle potential null shopId from session (New Director Flow)
          // If shopId is present, it means setup is complete.
          setCurrentShopId(sessionResult.shopId || null);
          setInitializationStatus('READY');
        } else {
          // 2. If no session, check if DB is empty (fresh install logic can rely on employees table)
          const firstRun = await syncService.isFirstRun();
          setInitializationStatus(firstRun ? 'NEEDS_SETUP' : 'READY');
        }
      } catch (e) {
        console.error("Init Error", e);
        setInitializationStatus('READY');
      }

      // Fade out splash after configuration duration
      // Splash screen component handles its own animation, this just removes it from DOM
      setTimeout(() => setShowSplash(false), SPLASH_CONFIG.MAX_DURATION);
    };

    // Start initialization immediately, but splash will overlay
    initializeApp();

    const handleOnline = () => {
      setIsOnline(true);
      syncService.trySyncQueued?.();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Load shop data when shopId changes
  // Load shop data when shopId changes
  const refreshData = useCallback(async () => {
    if (currentShopId && currentUser) {
      setSyncStatus('syncing');
      console.log("[RefreshData] Starting refresh for shop:", currentShopId);
      try {
        const details = await syncService.getShopDetails(currentShopId);
        setShopDetails(details);

        const [prods, sls, exps, emps] = await Promise.all([
          syncService.getProducts(currentShopId),
          syncService.getSales(currentShopId),
          syncService.getExpenses(currentShopId),
          syncService.getEmployees(currentShopId)
        ]);

        setProducts(prods);
        setSales(sls);
        setExpenses(exps);
        setEmployees(emps);

        if (currentUser.role !== Role.SUPER_ADMIN && details && details.subscriptionStatus === 'trial' && details.trialStartDate) {
          const start = new Date(details.trialStartDate).getTime();
          const now = new Date().getTime();
          const diff = now - start;
          const daysPassed = diff / (1000 * 3600 * 24);
          const daysLeft = Math.max(0, Math.ceil(10 - daysPassed));
          setTrialDaysLeft(daysLeft);

          if (daysPassed > 10) {
            setTrialDaysLeft(0);
          }
        } else {
          setTrialDaysLeft(null);
        }
      } catch (e) {
        console.error("Failed to load shop data", e);
      } finally {
        setSyncStatus(isOnline ? 'synced' : 'offline');
      }
    } else {
      if (currentUser?.role !== Role.SUPER_ADMIN) {
        setShopDetails(null);
        setProducts([]);
        setSales([]);
        setExpenses([]);
        setEmployees([]);
        setTrialDaysLeft(null);
      }
    }
  }, [currentShopId, currentUser, isOnline]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    setSyncStatus(isOnline ? 'synced' : 'offline');
  }, [isOnline]);

  // Secret tap listener
  useEffect(() => {
    if (taps >= 3) {
      setShowSuperAdminLogin(true);
      setTaps(0);
    }
  }, [taps]);

  const handleHeaderTap = () => {
    setTaps(prev => prev + 1);
    if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
    tapTimeoutRef.current = setTimeout(() => setTaps(0), 1500);
  };

  const createSyncedSetter = <T,>(
    stateSetter: React.Dispatch<React.SetStateAction<T[]>>,
    saveFunction: (shopId: string, data: T[]) => void
  ) => useCallback((valueOrFn: React.SetStateAction<T[]>) => {
    if (!currentShopId) return;
    const shopId = currentShopId;

    setSyncStatus('syncing');
    stateSetter(currentValue => {
      const isFunction = (fn: any): fn is (prevState: T[]) => T[] => typeof fn === 'function';
      const newValue = isFunction(valueOrFn) ? valueOrFn(currentValue) : valueOrFn;

      setTimeout(async () => {
        await saveFunction(shopId, newValue);
        setSyncStatus(isOnline ? 'synced' : 'offline');
      }, 0);

      return newValue;
    });
  }, [currentShopId, isOnline]);



  const setSyncedProducts = createSyncedSetter(setProducts, syncService.saveProducts);

  // Adapter for saveSales to match (shopId, data) signature and inject employeeId
  const saveSalesAdapter = (shopId: string, sales: Sale[]) => {
    if (currentUser) {
      syncService.saveSales(sales, shopId, currentUser.id);
    }
  };
  const setSyncedSales = createSyncedSetter(setSales, saveSalesAdapter);

  const setSyncedExpenses = createSyncedSetter(setExpenses, syncService.saveExpenses);
  const setSyncedEmployees = createSyncedSetter(setEmployees, syncService.saveEmployees);

  const handleAddSale = (sale: Sale) => setSyncedSales(prev => [sale, ...prev]);
  const lowStockProducts = useMemo(() => validProducts.filter(p => p.quantity <= p.lowStockAlert), [validProducts]);

  const isDirector = currentUser?.role === Role.DIRECTOR;
  const isTrialWarning = trialDaysLeft !== null && trialDaysLeft <= 2 && trialDaysLeft > 0 && shopDetails?.subscriptionStatus === 'trial';
  const notificationCount = (lowStockProducts.length) + (isTrialWarning && isDirector ? 1 : 0);

  useEffect(() => {
    if (notificationCount === 0) setLastViewedNotificationCount(0);
  }, [notificationCount]);

  const handleSubscriptionActivation = (plan: SubscriptionPlan) => {
    if (!currentShopId || !shopDetails) return;
    const updatedDetails = {
      ...shopDetails,
      subscriptionStatus: 'active' as const,
      subscriptionPlan: plan
    };
    syncService.saveShopDetails(currentShopId, updatedDetails);
    setShopDetails(updatedDetails);
    setShowSubscriptionModal(false);
    alert(`Subscription activated! Thank you for choosing EasyBiz.`);
  };

  const handleNavigation = (view: View, tab?: ShopTab) => {
    const isSubscriptionExpired = shopDetails?.subscriptionStatus === 'expired';
    const restrictedViews: View[] = ['SHOP', 'REPORTS'];

    if (currentUser?.role !== Role.SUPER_ADMIN && isSubscriptionExpired && restrictedViews.includes(view)) {
      if (isDirector) {
        setShowSubscriptionModal(true);
      } else {
        alert("Subscription expired. Restricted features are unavailable. Please contact your Director.");
      }
      return;
    }

    if (view === 'SHOP' && tab) setInitialShopTab(tab);
    setCurrentView(view);
  };

  const handleLogin = async (email: string, password: string): Promise<AuthResult> => {
    const result = await syncService.authenticateUser(email, password);
    if (result.success && result.user) {
      setCurrentUser(result.user);
      // Critical: Set shopId to null if undefined so UI knows to show Shop Registration
      setCurrentShopId(result.shopId || null);
      setCurrentView('DASHBOARD');
    }
    return result;
  };

  const handleSuperAdminLoginSuccess = (adminUser: Employee) => {
    setCurrentUser(adminUser);
    setCurrentShopId(null);
    setCurrentView('SUPER_ADMIN');
    setShowSuperAdminLogin(false);
  };

  const handleLogout = async () => {
    await syncService.logout();
    setCurrentUser(null);
    setCurrentShopId(null);
    setInitializationStatus('READY');
  }

  const handleSetupComplete = (director: Employee) => {
    // Director account created, but no shop yet
    setCurrentUser(director);
    setCurrentShopId(null);
    setInitializationStatus('READY');
    setCurrentView('DASHBOARD');
  };

  const handleShopRegistrationComplete = (shopId: string, details: ShopDetails) => {
    setCurrentShopId(shopId);
    setShopDetails(details);
    // Update current user to reflect new shop attachment if needed
    if (currentUser) {
      setCurrentUser({ ...currentUser, shopId });
    }
  };

  const renderContent = () => {
    if (initializationStatus === 'NEEDS_SETUP') {
      // This now specifically refers to Director Signup
      return <SetupWizard onSetupComplete={handleSetupComplete} onBackToLogin={() => setInitializationStatus('READY')} isFirstRun={true} />;
    }

    if (!currentUser) {
      return (
        <>
          <Login onLogin={handleLogin} onGoToSetup={() => setInitializationStatus('NEEDS_SETUP')} />
          {showSuperAdminLogin && (
            <SuperAdminLoginModal
              isOpen={showSuperAdminLogin}
              onClose={() => setShowSuperAdminLogin(false)}
              onLoginSuccess={handleSuperAdminLoginSuccess}
            />
          )}
        </>
      );
    }

    // Locked Dashboard State: Logged in but no Shop ID (Post-Director Signup)
    if (currentUser && !currentShopId && currentUser.role !== Role.SUPER_ADMIN) {
      return (
        <ShopRegistration
          currentUser={currentUser}
          onShopRegistered={handleShopRegistrationComplete}
          onLogout={handleLogout}
        />
      );
    }

    // STRICT SUBSCRIPTION ENFORCEMENT
    // If shop is expired, BLOCK EVERYTHING for non-Super Admins
    if (currentUser && currentShopId && shopDetails?.subscriptionStatus === 'expired' && currentUser.role !== Role.SUPER_ADMIN) {
      return (
        <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col items-center justify-center p-4 text-center">
          <div className="bg-white p-8 rounded-xl shadow-2xl max-w-md w-full">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <ShieldCheckIcon className="w-8 h-8 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Account Suspended</h2>
            <p className="text-gray-600 mb-6">
              {currentUser.role === Role.DIRECTOR
                ? "Your subscription has expired. Please renew to continue using EasyBiz Manager."
                : "This shop's account has been suspended. Please contact your Director."}
            </p>

            {currentUser.role === Role.DIRECTOR ? (
              <button
                onClick={() => setShowSubscriptionModal(true)}
                className="w-full bg-purple-600 text-white font-bold py-3 rounded-lg hover:bg-purple-700 transition-colors mb-3"
              >
                Renew Subscription
              </button>
            ) : (
              <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg mb-4 text-sm text-yellow-800">
                Access is restricted until the subscription is renewed.
              </div>
            )}

            <button
              onClick={handleLogout}
              className="text-gray-500 hover:text-gray-700 text-sm font-medium underline"
            >
              Log Out
            </button>
          </div>
          <SubscriptionModal
            isOpen={showSubscriptionModal}
            onClose={() => { }} // Prevent closing without paying
            onSubscribe={handleSubscriptionActivation}
            shopId={currentShopId}
          />
        </div>
      );
    }

    // Normal Authenticated Flow
    const managementRoles: Role[] = [Role.DIRECTOR, Role.MANAGER];
    const canViewManagementTabs = managementRoles.includes(currentUser.role) || currentUser.role === Role.SUPER_ADMIN;

    const handleToggleNotifications = () => {
      setIsNotificationsOpen(prevIsOpen => {
        if (!prevIsOpen) setLastViewedNotificationCount(notificationCount);
        return !prevIsOpen;
      });
    };

    const shouldShowBadge = notificationCount > lastViewedNotificationCount || (notificationCount > 0 && !isNotificationsOpen && lastViewedNotificationCount === 0);

    const renderMainView = () => {
      if (currentView === 'SUPER_ADMIN' && currentUser.role === Role.SUPER_ADMIN) {
        return <SuperAdminPanel />;
      }
      switch (currentView) {
        case 'DASHBOARD': return <Dashboard sales={validSales} onNavigate={handleNavigation} currentUser={currentUser} shopId={currentShopId || ''} onRefresh={refreshData} />;
        case 'SALES': return <Sales products={validProducts} setProducts={setSyncedProducts} addSale={handleAddSale} currentUser={currentUser} shopDetails={shopDetails} onRefresh={refreshData} />;
        case 'SHOP': return <Shop products={validProducts} setProducts={setSyncedProducts} employees={validEmployees} setEmployees={setSyncedEmployees} initialTab={initialShopTab} currentUser={currentUser} sales={validSales} shopId={currentShopId || ''} shopDetails={shopDetails} onRefresh={refreshData} />;
        case 'REPORTS': return <Reports sales={validSales} expenses={validExpenses} setExpenses={setSyncedExpenses} products={validProducts} employees={validEmployees} currentUser={currentUser} shopDetails={shopDetails} onRefresh={refreshData} />;
        case 'PROFILE': return <Profile currentUser={currentUser} shopDetails={shopDetails} onLogout={handleLogout} />;
        default: return <Dashboard sales={validSales} onNavigate={handleNavigation} currentUser={currentUser} shopId={currentShopId || ''} onRefresh={refreshData} />;
      }
    };

    const NavItem: React.FC<{ view: View; label: string; icon: React.ReactNode }> = ({ view, label, icon }) => (
      <button onClick={() => handleNavigation(view)} className={`flex flex-col items-center justify-center px-2 pt-2 pb-1 transition-colors duration-200 ${currentView === view ? 'text-accent' : 'text-gray-300 hover:text-white'}`}>
        {icon}
        <span className="text-xs mt-1">{label}</span>
      </button>
    );

    const SyncStatusIndicator: React.FC = () => {
      switch (syncStatus) {
        case 'offline': return <div className="flex items-center space-x-2 text-yellow-300"><WifiSlashIcon className="w-5 h-5" /><span className="text-xs font-semibold">Offline</span></div>;
        case 'syncing': return <div className="flex items-center space-x-2 text-white animate-pulse"><CloudIcon className="w-5 h-5" /><span className="text-xs font-semibold">Syncing...</span></div>;
        default: return <div className="flex items-center space-x-2 text-green-300"><CloudIcon className="w-5 h-5" /><span className="text-xs font-semibold">Synced</span></div>;
      }
    };

    const showTrialBadge = isDirector && trialDaysLeft !== null && trialDaysLeft >= 0 && shopDetails?.subscriptionStatus === 'trial' && currentUser.role !== Role.SUPER_ADMIN;

    return (
      <div className="bg-background min-h-screen font-sans text-text-primary flex flex-col">
        <header className="bg-primary shadow-md text-white sticky top-0 z-10">
          <div className="max-w-4xl mx-auto p-4 flex justify-between items-center">
            <div className="flex items-center space-x-3 cursor-pointer select-none active:opacity-80" onClick={handleHeaderTap}>
              <div className="flex items-center justify-center bg-white text-primary rounded-md overflow-hidden w-6 h-6 md:w-8 md:h-8 lg:w-10 lg:h-10 shadow-sm flex-shrink-0">
                {shopDetails?.logo ? <img src={shopDetails.logo} alt="Shop Logo" className="w-full h-full object-contain" /> : <ShopIcon className="w-4 h-4 md:w-5 md:h-5 lg:w-6 lg:h-6" />}
              </div>
              <div>
                <h1 className="text-xl font-bold leading-tight">EasyBiz Manager</h1>
                {currentUser.role === Role.SUPER_ADMIN ? (
                  <p className="text-sm text-purple-300 font-bold">Super Admin Mode</p>
                ) : (
                  <p className="text-sm text-gray-300 leading-tight">{shopDetails?.name || 'Your Shop'}</p>
                )}
              </div>
            </div>
            <div className="flex items-center space-x-4">
              {showTrialBadge && <div className="hidden sm:block bg-accent text-primary px-3 py-1 rounded-full text-xs font-bold shadow-sm">Free Trial: {trialDaysLeft} days left</div>}
              <SyncStatusIndicator />
              {canViewManagementTabs && currentUser.role !== Role.SUPER_ADMIN && (
                <div className="relative" ref={notificationRef}>
                  <button onClick={handleToggleNotifications} className="relative transition-transform duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-accent rounded-full p-1">
                    <BellIcon className="w-7 h-7 text-accent" />
                    {shouldShowBadge && <span className="absolute top-0 right-0 block h-5 w-5 rounded-full bg-secondary ring-2 ring-primary text-white text-xs flex items-center justify-center">{notificationCount}</span>}
                  </button>
                  {isNotificationsOpen && (
                    <div className="absolute right-0 mt-2 w-72 bg-white rounded-lg shadow-xl z-20 text-text-primary p-4 max-h-80 overflow-y-auto">
                      <div className="flex justify-between items-center border-b pb-2 mb-2">
                        <h4 className="font-bold text-md">Notifications</h4>
                        <span className="text-xs text-gray-500">{notificationCount} new</span>
                      </div>
                      {isDirector && isTrialWarning && (
                        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-3 shadow-sm">
                          <p className="text-sm font-bold text-yellow-800 mb-1">Trial Ends Soon!</p>
                          <button onClick={() => { setShowSubscriptionModal(true); setIsNotificationsOpen(false); }} className="w-full bg-yellow-500 text-white text-xs font-bold py-1.5 rounded hover:bg-yellow-600 transition-colors">Pay Now</button>
                        </div>
                      )}
                      {lowStockProducts.length > 0 && (
                        <div>
                          <h5 className="text-xs font-semibold text-gray-500 uppercase mb-2">Low Stock Alerts</h5>
                          <ul className="space-y-2">
                            {lowStockProducts.map(p => (
                              <li key={p.id} className="text-sm flex justify-between border-b pb-1 last:border-0">
                                <span>{p.name}</span>
                                <span className="font-semibold">Stock: <span className="text-red-600">{p.quantity}</span>/{p.lowStockAlert}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {notificationCount === 0 && <p className="text-sm text-gray-500 text-center py-2">No new notifications.</p>}
                    </div>
                  )}
                </div>
              )}
              <button onClick={() => setCurrentView('PROFILE')} className="transition-transform duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-accent rounded-full">
                <UserCircleIcon className="w-8 h-8 text-accent" />
              </button>
            </div>
          </div>
          {showTrialBadge && <div className="sm:hidden bg-accent/20 text-center py-1 text-xs font-semibold text-accent border-b border-white/10">Free Trial: {trialDaysLeft} days left</div>}
        </header>
        <main className="flex-grow mb-16 overflow-y-auto">
          <div className="max-w-4xl mx-auto p-4">
            {renderMainView()}
          </div>
        </main>
        {currentUser.role !== Role.SUPER_ADMIN && (
          <nav className="fixed bottom-0 left-0 right-0 bg-primary shadow-lg flex justify-center gap-x-10 z-10 border-t border-green-700 pb-1">
            <NavItem view="DASHBOARD" label="Home" icon={<HomeIcon className="w-6 h-6" />} />
            <NavItem view="SALES" label="Sell" icon={<ShoppingCartIcon className="w-6 h-6" />} />
            <NavItem view="SHOP" label="Shop" icon={<ArchiveIcon className="w-6 h-6" />} />
            {canViewManagementTabs && (<NavItem view="REPORTS" label="Reports" icon={<ChartBarIcon className="w-6 h-6" />} />)}
          </nav>
        )}
        {isDirector && currentUser.role !== Role.SUPER_ADMIN && (
          <SubscriptionModal isOpen={showSubscriptionModal} onClose={() => setShowSubscriptionModal(false)} onSubscribe={handleSubscriptionActivation} shopId={currentShopId || ''} />
        )}
        {showSuperAdminLogin && (
          <SuperAdminLoginModal isOpen={showSuperAdminLogin} onClose={() => setShowSuperAdminLogin(false)} onLoginSuccess={handleSuperAdminLoginSuccess} />
        )}
      </div>
    );
  };

  return (
    <>
      {showSplash && <SplashScreen isHiding={false} />}
      {renderContent()}
    </>
  );
};
export default App;
