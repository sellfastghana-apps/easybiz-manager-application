
import React, { useState, useEffect } from 'react';
import { syncService } from '../services/syncService';
import { ShopDetails, Employee, SubscriptionStatus } from '../types';
import { ShopIcon, UserCircleIcon, ShieldCheckIcon, ClipboardDocumentIcon, WifiSlashIcon, CloudIcon, XMarkIcon, TrashIcon, ArrowPathIcon } from './Icons';

interface ClientData {
    shopId: string;
    details: ShopDetails;
    director: Employee | undefined;
}

interface DurationSelectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (plan: 'monthly' | 'yearly' | 'custom', months?: number) => void;
}

const DurationSelectionModal: React.FC<DurationSelectionModalProps> = ({ isOpen, onClose, onSelect }) => {
    const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly' | 'custom'>('monthly');
    const [customMonths, setCustomMonths] = useState(1);

    if (!isOpen) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSelect(selectedPlan, selectedPlan === 'custom' ? customMonths : undefined);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex justify-center items-center z-50 p-4">
            <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-md">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-bold text-gray-900">Select Subscription Duration</h2>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
                        <XMarkIcon className="w-6 h-6" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-3">
                        <label className="flex items-center p-4 border-2 rounded-lg cursor-pointer hover:bg-purple-50 transition-colors" style={{ borderColor: selectedPlan === 'monthly' ? '#9333ea' : '#e5e7eb' }}>
                            <input
                                type="radio"
                                name="plan"
                                value="monthly"
                                checked={selectedPlan === 'monthly'}
                                onChange={() => setSelectedPlan('monthly')}
                                className="mr-3"
                            />
                            <div className="flex-1">
                                <p className="font-bold text-gray-900">Monthly</p>
                                <p className="text-sm text-gray-500">1 month subscription</p>
                            </div>
                        </label>

                        <label className="flex items-center p-4 border-2 rounded-lg cursor-pointer hover:bg-purple-50 transition-colors" style={{ borderColor: selectedPlan === 'yearly' ? '#9333ea' : '#e5e7eb' }}>
                            <input
                                type="radio"
                                name="plan"
                                value="yearly"
                                checked={selectedPlan === 'yearly'}
                                onChange={() => setSelectedPlan('yearly')}
                                className="mr-3"
                            />
                            <div className="flex-1">
                                <p className="font-bold text-gray-900">Yearly</p>
                                <p className="text-sm text-gray-500">12 months subscription</p>
                            </div>
                        </label>

                        <label className="flex items-center p-4 border-2 rounded-lg cursor-pointer hover:bg-purple-50 transition-colors" style={{ borderColor: selectedPlan === 'custom' ? '#9333ea' : '#e5e7eb' }}>
                            <input
                                type="radio"
                                name="plan"
                                value="custom"
                                checked={selectedPlan === 'custom'}
                                onChange={() => setSelectedPlan('custom')}
                                className="mr-3"
                            />
                            <div className="flex-1">
                                <p className="font-bold text-gray-900">Custom Duration</p>
                                {selectedPlan === 'custom' && (
                                    <div className="mt-2">
                                        <input
                                            type="number"
                                            min="1"
                                            max="60"
                                            value={customMonths}
                                            onChange={(e) => setCustomMonths(parseInt(e.target.value) || 1)}
                                            className="w-full p-2 border border-gray-300 rounded-lg"
                                            placeholder="Number of months"
                                        />
                                    </div>
                                )}
                            </div>
                        </label>
                    </div>

                    <div className="flex space-x-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 bg-gray-200 text-gray-800 font-bold py-3 rounded-lg hover:bg-gray-300 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="flex-1 bg-purple-600 text-white font-bold py-3 rounded-lg hover:bg-purple-700 transition-colors"
                        >
                            Generate Code
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const SuperAdminPanel: React.FC = () => {
    const [clients, setClients] = useState<ClientData[]>([]);
    const [filter, setFilter] = useState('');
    const [generatedCode, setGeneratedCode] = useState<{ shopId: string, code: string } | null>(null);
    const [showDurationModal, setShowDurationModal] = useState(false);
    const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        loadClients();

        // Set up real-time subscription to shops table
        const subscription = syncService.subscribeToShopChanges(() => {
            loadClients(); // Refresh when any shop changes
        });

        return () => {
            subscription?.unsubscribe();
        };
    }, []);

    const loadClients = async () => {
        setLoading(true);
        try {
            const allShops = await syncService.getAllShops();
            setClients(allShops);
        } catch (e) {
            console.error("Failed to load shops", e);
        } finally {
            setLoading(false);
        }
    };

    const handleStatusUpdate = async (shopId: string, status: SubscriptionStatus) => {
        if (window.confirm(`Are you sure you want to set ${shopId} to ${status}?`)) {
            await syncService.updateShopSubscription(shopId, status);
            loadClients(); // Refresh list
        }
    };

    const handleResetTrial = async (shopId: string) => {
        if (window.confirm(`Reset trial for ${shopId}?`)) {
            await syncService.updateShopSubscription(shopId, 'trial');
            loadClients();
        }
    };

    const handleExpireShop = async (shopId: string) => {
        if (window.confirm(`Are you sure you want to EXPIRE ${shopId}? This will lock out all users immediately.`)) {
            await syncService.expireShop(shopId);
            loadClients();
        }
    };

    const handleDeleteClient = async (shopId: string) => {
        if (window.confirm(`Are you sure you want to PERMANENTLY DELETE shop ${shopId}? This action cannot be undone and will remove all associated data.`)) {
            const result = await syncService.deleteShop(shopId);
            if (result.success) {
                alert("Shop deleted successfully.");
                loadClients();
            } else {
                alert(`Failed to delete shop: ${result.message}`);
            }
        }
    };

    const handleGenerateCode = (shopId: string) => {
        setSelectedShopId(shopId);
        setShowDurationModal(true);
    };

    const handleDurationSelected = async (plan: 'monthly' | 'yearly' | 'custom', months?: number) => {
        if (!selectedShopId) return;

        const code = syncService.generateActivationCode(selectedShopId, plan, months);
        await syncService.savePendingActivationCode(selectedShopId, code, plan, months);
        setGeneratedCode({ shopId: selectedShopId, code });
        setShowDurationModal(false);
        setSelectedShopId(null);
    };

    const handleCopyCode = () => {
        if (generatedCode) {
            navigator.clipboard.writeText(generatedCode.code);
            alert('Code copied to clipboard!');
        }
    };

    const filteredClients = clients.filter(c =>
        c.details.name.toLowerCase().includes(filter.toLowerCase()) ||
        (c.director ? `${c.director.firstName} ${c.director.lastName}` : '').toLowerCase().includes(filter.toLowerCase()) ||
        c.shopId.toLowerCase().includes(filter.toLowerCase())
    );

    return (
        <div className="space-y-6 pb-20">
            <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-purple-600">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-3">
                        <ShieldCheckIcon className="w-10 h-10 text-purple-600" />
                        <div>
                            <h2 className="text-2xl font-bold text-gray-900">Super Admin Panel</h2>
                            <p className="text-sm text-gray-500">Centralized Management Console</p>
                        </div>
                    </div>
                    <div className="flex items-center space-x-4">
                        <button
                            onClick={loadClients}
                            className="flex items-center px-3 py-1 bg-white border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors text-sm"
                            disabled={loading}
                        >
                            <ArrowPathIcon className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />
                            Refresh
                        </button>
                        <div className="bg-purple-50 text-purple-800 px-3 py-1 rounded-full text-xs font-bold">
                            Clients: {clients.length}
                        </div>
                    </div>
                </div>

                <input
                    type="text"
                    placeholder="Search by Shop Name, Owner Name, or ID..."
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent shadow-sm"
                />
            </div>

            {generatedCode && (
                <div className="bg-purple-900 border border-purple-700 p-6 rounded-lg shadow-lg flex flex-col sm:flex-row justify-between items-center animate-pulse-once text-white">
                    <div className="mb-4 sm:mb-0 text-center sm:text-left">
                        <p className="text-xs text-purple-300 font-bold uppercase tracking-widest">ACTIVATION KEY GENERATED</p>
                        <p className="text-sm text-purple-200 mt-1">For Shop: <span className="font-mono">{generatedCode.shopId}</span></p>
                        <p className="text-3xl font-mono font-bold mt-2 tracking-wider">{generatedCode.code}</p>
                    </div>
                    <button
                        onClick={handleCopyCode}
                        className="flex items-center space-x-2 bg-white text-purple-900 px-6 py-3 rounded-lg hover:bg-gray-100 transition-colors font-bold shadow-md"
                    >
                        <ClipboardDocumentIcon className="w-6 h-6" />
                        <span>Copy Key</span>
                    </button>
                </div>
            )}

            <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
                <div className="p-4 bg-gray-50 border-b border-gray-200 font-semibold text-gray-700">
                    Client Directory
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm text-left text-gray-500">
                        <thead className="bg-gray-100 text-gray-700 uppercase font-semibold text-xs">
                            <tr>
                                <th className="px-4 py-3">Shop Info</th>
                                <th className="px-4 py-3">Owner</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-right">Management</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredClients.map((client) => {
                                const daysLeft = client.details.trialStartDate ?
                                    Math.max(0, Math.ceil(10 - (new Date().getTime() - new Date(client.details.trialStartDate).getTime()) / (1000 * 3600 * 24))) : 0;

                                return (
                                    <tr key={client.shopId} className="hover:bg-purple-50/30 transition-colors">
                                        <td className="px-4 py-4 align-top">
                                            <div className="flex items-start space-x-3">
                                                <div className="bg-white border border-gray-200 p-2 rounded-md shadow-sm flex-shrink-0">
                                                    {/* Always show default app logo for admins, not the shop's custom logo */}
                                                    <ShopIcon className="w-6 h-6 text-gray-500" />
                                                </div>
                                                <div>
                                                    <p className="font-bold text-gray-900 text-base">{client.details.name}</p>
                                                    <p className="text-xs text-gray-500 font-mono bg-gray-100 px-1 rounded w-fit mt-1">{client.shopId}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 align-top">
                                            <div className="flex items-center space-x-2 mb-1">
                                                <UserCircleIcon className="w-4 h-4 text-gray-400" />
                                                <span className="font-medium text-gray-800">{client.director ? `${client.director.firstName} ${client.director.lastName}` : 'Unknown'}</span>
                                            </div>
                                            <div className="text-xs text-gray-500 space-y-0.5 pl-6">
                                                <p>{client.details.contactPhone}</p>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 align-top">
                                            <div className="flex flex-col space-y-2">
                                                <span className={`px-2 py-1 rounded-full text-xs font-bold w-fit text-center ${client.details.subscriptionStatus === 'active' ? 'bg-green-100 text-green-800' :
                                                    client.details.subscriptionStatus === 'trial' ? 'bg-yellow-100 text-yellow-800' :
                                                        'bg-red-100 text-red-800'
                                                    }`}>
                                                    {client.details.subscriptionStatus?.toUpperCase()}
                                                </span>
                                                {client.details.subscriptionStatus === 'trial' && (
                                                    <span className="text-xs text-orange-600 font-medium">{daysLeft} days remaining</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 align-top text-right">
                                            <div className="flex flex-col items-end space-y-2">
                                                <button
                                                    onClick={() => handleGenerateCode(client.shopId)}
                                                    className="text-purple-600 hover:text-purple-900 font-bold text-xs border border-purple-200 bg-purple-50 px-3 py-1 rounded hover:bg-purple-100 transition-colors w-full sm:w-auto"
                                                >
                                                    Generate Key
                                                </button>

                                                <div className="flex space-x-2">
                                                    {client.details.subscriptionStatus !== 'active' && (
                                                        <button
                                                            onClick={() => handleStatusUpdate(client.shopId, 'active')}
                                                            className="text-green-700 hover:text-green-900 text-xs font-medium underline"
                                                        >
                                                            Activate
                                                        </button>
                                                    )}
                                                    {client.details.subscriptionStatus !== 'expired' && (
                                                        <button
                                                            onClick={() => handleExpireShop(client.shopId)}
                                                            className="text-red-600 hover:text-red-800 text-xs font-medium underline"
                                                        >
                                                            Expire
                                                        </button>
                                                    )}
                                                    {client.details.subscriptionStatus === 'expired' && (
                                                        <button
                                                            onClick={() => handleResetTrial(client.shopId)}
                                                            className="text-yellow-600 hover:text-yellow-800 text-xs font-medium underline"
                                                        >
                                                            Reset Trial
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleDeleteClient(client.shopId)}
                                                        className="text-red-500 hover:text-red-700 p-1"
                                                        title="Delete Client"
                                                    >
                                                        <TrashIcon className="w-5 h-5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <DurationSelectionModal
                isOpen={showDurationModal}
                onClose={() => setShowDurationModal(false)}
                onSelect={handleDurationSelected}
            />
        </div >
    );
};

export default SuperAdminPanel;
