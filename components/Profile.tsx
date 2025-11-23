
import React, { useState } from 'react';
import { UserCircleIcon, Cog6ToothIcon, QuestionMarkCircleIcon, ChatBubbleLeftRightIcon, BookOpenIcon, DocumentTextIcon, ArrowLeftOnRectangleIcon, ChevronRightIcon, XMarkIcon } from './Icons';
import { Employee, ShopDetails, Role } from '../types';
import { syncService } from '../services/syncService';

interface ProfileProps {
    currentUser: Employee;
    shopDetails?: ShopDetails | null;
    onLogout: () => void;
}

type InfoView = 'HELP' | 'FAQ' | 'TOS' | 'PRIVACY' | 'TUTORIAL';

const InfoModal: React.FC<{ view: InfoView; onClose: () => void }> = ({ view, onClose }) => {
    const content = {
        HELP: {
            title: 'Help Center',
            text: `Welcome to the EasyBiz Manager Help Center.\n\nIf you have any issues, please contact us via the 'Chat on WhatsApp' button. Our team is available 24/7 to assist you with sales, inventory, or any other app features.`
        },
        FAQ: {
            title: 'Frequently Asked Questions',
            text: `Q: How do I add a new product?\nA: Go to Shop > Inventory and click 'Add New Product'.\n\nQ: Can I use the app offline?\nA: Yes! EasyBiz Manager is designed to work offline. All your data will be saved on your device and will sync automatically when you reconnect to the internet.\n\nQ: How do I track my profits?\nA: Navigate to the 'Reports' tab and select 'Profit Pulse' for a detailed breakdown of your sales, costs, and profits.`
        },
        TOS: {
            title: 'Terms of Service',
            text: `By using the EasyBiz Manager application, you agree to our terms and conditions.\n\nYou are responsible for the accuracy and legality of the data you enter into the application.\n\nWe are not liable for any loss of data or business resulting from the use of this app. We recommend regular backups of your critical information.\n\nAll your data is stored securely on your device and, when synced, on our encrypted servers.\n\nWe reserve the right to suspend or terminate accounts that violate our policies or engage in illegal activities.`
        },
        PRIVACY: {
            title: 'Privacy Policy',
            text: `Your privacy is important to us.\n\nWe collect data such as sales records, inventory levels, and employee information solely to provide and improve the EasyBiz Manager service.\n\nWe do not sell, rent, or share your personal or business data with third parties for marketing purposes.\n\nAll data is encrypted both in transit and at rest to protect it from unauthorized access.`
        },
        TUTORIAL: {
            title: 'App Tour & Tutorials',
            text: `Welcome to your new smart shop assistant!\n\n1. Dashboard: Get a quick overview of your daily, weekly, and monthly sales.\n\n2. Sell: Use this screen to process customer transactions quickly by searching for or scanning products.\n\n3. Shop: Manage your Inventory, add new Team members, and perform Audits to check for discrepancies.\n\n4. Reports: Dive deep into your business performance with Profit Pulse, detailed Sales History, and an Expense Tracker.`
        }
    };

    const currentContent = content[view];

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
            <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md max-h-[80vh] flex flex-col">
                <div className="flex justify-between items-center mb-4 flex-shrink-0">
                    <h2 className="text-2xl font-bold text-text-primary">{currentContent.title}</h2>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-800"><XMarkIcon className="w-6 h-6" /></button>
                </div>
                <div className="overflow-y-auto">
                    <p className="text-text-secondary whitespace-pre-wrap">{currentContent.text}</p>
                </div>
            </div>
        </div>
    );
};


const AccountSettingsModal: React.FC<{ currentUser: Employee, onClose: () => void }> = ({ currentUser, onClose }) => {
    const [firstName, setFirstName] = useState(currentUser.firstName);
    const [lastName, setLastName] = useState(currentUser.lastName);
    const [isLoading, setIsLoading] = useState(false);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        const result = await syncService.updateEmployeeProfile(currentUser.id, { firstName, lastName });

        setIsLoading(false);

        if (result.success) {
            alert("Profile updated successfully! Please refresh to see changes.");
            onClose();
            window.location.reload(); // Simple reload to reflect changes for now
        } else {
            alert("Failed to update profile: " + result.message);
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-20 p-4">
            <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-bold text-text-primary">Account Settings</h2>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-800"><XMarkIcon className="w-6 h-6" /></button>
                </div>
                <form onSubmit={handleSave} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="firstName" className="block text-sm font-medium text-gray-700">First Name</label>
                            <input type="text" name="firstName" id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary focus:border-primary" />
                        </div>
                        <div>
                            <label htmlFor="lastName" className="block text-sm font-medium text-gray-700">Last Name</label>
                            <input type="text" name="lastName" id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-primary focus:border-primary" />
                        </div>
                    </div>
                    <div>
                        <label htmlFor="email" className="block text-sm font-medium text-gray-700">Email</label>
                        <input type="text" name="email" id="email" value={currentUser.email} disabled className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm bg-gray-100 cursor-not-allowed" />
                        <p className="text-xs text-gray-500 mt-1">Email cannot be changed. Contact support for assistance.</p>
                    </div>
                    <div className="flex justify-end space-x-3 pt-4 border-t mt-6">
                        <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 font-bold py-2 px-6 rounded-lg hover:bg-gray-300 transition-colors">Cancel</button>
                        <button type="submit" disabled={isLoading} className="bg-primary text-white font-bold py-2 px-6 rounded-lg hover:bg-green-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                            {isLoading ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};


const Profile: React.FC<ProfileProps> = ({ currentUser, shopDetails, onLogout }) => {
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
    const [infoView, setInfoView] = useState<InfoView | null>(null);

    // Calculate days until expiry if subscription is active
    const getDaysUntilExpiry = () => {
        if (!shopDetails?.subscriptionExpiryDate) return null;
        const expiry = new Date(shopDetails.subscriptionExpiryDate);
        const now = new Date();
        const diffTime = expiry.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return diffDays;
    };

    const daysUntilExpiry = getDaysUntilExpiry();
    const isDirector = currentUser.role === Role.DIRECTOR;

    const ProfileItem: React.FC<{ icon: React.ReactNode; label: string; onClick?: () => void }> = ({ icon, label, onClick }) => (
        <button onClick={onClick} className="w-full flex items-center justify-between text-left p-4 bg-white hover:bg-gray-50 transition-colors rounded-lg shadow-sm">
            <div className="flex items-center space-x-4">
                <div className="text-primary">{icon}</div>
                <span className="font-medium text-text-primary">{label}</span>
            </div>
            <ChevronRightIcon className="w-5 h-5 text-gray-400" />
        </button>
    );

    return (
        <div className="space-y-6">
            {/* User Info Header */}
            <div className="flex flex-col items-center space-y-2 bg-white p-6 rounded-lg shadow-md">
                <UserCircleIcon className="w-20 h-20 text-accent" />
                <h2 className="text-2xl font-bold text-text-primary">{currentUser.firstName} {currentUser.lastName}</h2>
                <p className="text-text-secondary">{currentUser.email}</p>
                <p className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">{currentUser.role}</p>
            </div>

            {/* Subscription Info - Only for Directors */}
            {isDirector && shopDetails && (
                <div className="bg-gradient-to-r from-purple-50 to-blue-50 p-4 rounded-lg shadow-md border border-purple-200">
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Subscription Status</h3>
                    <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-600">Plan:</span>
                            <span className="font-bold text-purple-700 capitalize">
                                {shopDetails.subscriptionPlan || 'Trial'}
                            </span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-600">Duration:</span>
                            <span className="font-bold text-purple-700">
                                {shopDetails.subscriptionMonths
                                    ? `${shopDetails.subscriptionMonths} month${shopDetails.subscriptionMonths > 1 ? 's' : ''}`
                                    : 'N/A'}
                            </span>
                        </div>
                        {daysUntilExpiry !== null && (
                            <div className="flex justify-between items-center">
                                <span className="text-sm text-gray-600">Expires in:</span>
                                <span className={`font-bold ${daysUntilExpiry <= 7 ? 'text-red-600' : 'text-green-600'}`}>
                                    {daysUntilExpiry > 0 ? `${daysUntilExpiry} days` : 'Expired'}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-600">Status:</span>
                            <span className={`px-2 py-1 rounded-full text-xs font-bold ${shopDetails.subscriptionStatus === 'active' ? 'bg-green-100 text-green-800' :
                                shopDetails.subscriptionStatus === 'trial' ? 'bg-yellow-100 text-yellow-800' :
                                    'bg-red-100 text-red-800'
                                }`}>
                                {shopDetails.subscriptionStatus?.toUpperCase()}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* Settings */}
            <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-500 px-2 uppercase">Account</h3>
                <ProfileItem icon={<Cog6ToothIcon className="w-6 h-6" />} label="Account Settings" onClick={() => setIsSettingsModalOpen(true)} />
            </div>

            {/* Support */}
            <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-500 px-2 uppercase">Support</h3>
                <ProfileItem icon={<QuestionMarkCircleIcon className="w-6 h-6" />} label="Help Center" onClick={() => setInfoView('HELP')} />
                <ProfileItem icon={<ChatBubbleLeftRightIcon className="w-6 h-6" />} label="Chat on WhatsApp" onClick={() => window.open('https://wa.me/233000000000', '_blank')} />
                <ProfileItem icon={<BookOpenIcon className="w-6 h-6" />} label="Tutorials & App Tour" onClick={() => setInfoView('TUTORIAL')} />
            </div>

            {/* App Info */}
            <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-500 px-2 uppercase">Information</h3>
                <ProfileItem icon={<QuestionMarkCircleIcon className="w-6 h-6" />} label="FAQs" onClick={() => setInfoView('FAQ')} />
                <ProfileItem icon={<DocumentTextIcon className="w-6 h-6" />} label="Terms of Service" onClick={() => setInfoView('TOS')} />
                <ProfileItem icon={<DocumentTextIcon className="w-6 h-6" />} label="Privacy Policy" onClick={() => setInfoView('PRIVACY')} />
            </div>

            {/* Logout */}
            <div className="pt-4">
                <button onClick={onLogout} className="w-full flex items-center justify-center space-x-2 text-left p-4 bg-secondary bg-opacity-10 text-secondary hover:bg-opacity-20 transition-colors rounded-lg">
                    <ArrowLeftOnRectangleIcon className="w-6 h-6" />
                    <span className="font-bold">Logout</span>
                </button>
            </div>

            {isSettingsModalOpen && <AccountSettingsModal currentUser={currentUser} onClose={() => setIsSettingsModalOpen(false)} />}
            {infoView && <InfoModal view={infoView} onClose={() => setInfoView(null)} />}
        </div>
    );
};

export default Profile;
