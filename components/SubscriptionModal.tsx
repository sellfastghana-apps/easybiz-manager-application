
import React, { useState } from 'react';
import { XMarkIcon, SparklesIcon, ChatBubbleLeftRightIcon } from './Icons';
import { SubscriptionPlan } from '../types';
import { syncService } from '../services/syncService';

interface SubscriptionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubscribe: (plan: SubscriptionPlan) => void;
    shopId: string;
}

const SubscriptionModal: React.FC<SubscriptionModalProps> = ({ isOpen, onClose, onSubscribe, shopId }) => {
    const [activationCode, setActivationCode] = useState('');
    const [codeError, setCodeError] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    if (!isOpen) return null;

    const handleWhatsAppPay = () => {
        // The plan is determined by the activation code, so the message only needs to identify the shop.
        const message = encodeURIComponent(`Hello, I want to activate my EasyBiz subscription. My Shop ID is: ${shopId}`);
        const whatsappUrl = `https://wa.me/2330000000?text=${message}`; // Replace with actual number
        window.open(whatsappUrl, '_blank');
    };

    const handleActivateCode = async () => {
        setCodeError('');
        if (!activationCode.trim()) {
            setCodeError('Please enter a code.');
            return;
        }

        setIsProcessing(true);

        try {
            // Validate the code first
            const isValid = await syncService.validateActivationCode(activationCode, shopId);

            if (!isValid) {
                setCodeError('Invalid activation code.');
                setIsProcessing(false);
                return;
            }

            // Parse the activation code to extract plan and duration
            // Format: XXXX-M01-NNNN-EBM or XXXX-Y12-NNNN-EBM or XXXX-C06-NNNN-EBM
            const parts = activationCode.split('-');
            if (parts.length >= 2) {
                const planPart = parts[1]; // e.g., "M01", "Y12", "C06"
                const planCode = planPart[0]; // M, Y, or C
                const months = parseInt(planPart.substring(1)); // 01, 12, 06, etc.

                let plan: SubscriptionPlan = 'monthly';
                if (planCode === 'Y') plan = 'yearly';
                else if (planCode === 'C') plan = 'custom';

                // Calculate expiry date
                const now = new Date();
                const expiryDate = new Date(now);
                expiryDate.setMonth(expiryDate.getMonth() + months);

                // Update shop with subscription details
                await syncService.activateSubscription(shopId, plan, months, expiryDate.toISOString());

                onSubscribe(plan);
                onClose();
            } else {
                setCodeError('Invalid code format.');
            }
        } catch (error) {
            setCodeError('Failed to activate code. Please try again.');
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-50 p-4">
            <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-md relative max-h-[90vh] overflow-y-auto">
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-gray-800">
                    <XMarkIcon className="w-6 h-6" />
                </button>

                <div className="text-center mb-6">
                    <div className="bg-accent/20 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                        <SparklesIcon className="w-10 h-10 text-yellow-600" />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-900">Upgrade to Premium</h2>
                    <p className="text-gray-600 mt-2 text-sm">Unlock advanced features like Inventory, Reports, and Team Management.</p>
                    <p className="text-gray-500 mt-1 text-xs italic">The subscription plan and duration are encoded in your activation code.</p>
                </div>

                {/* Payment Step 1: WhatsApp */}
                <div className="mb-6 text-center">
                    <p className="text-sm font-medium text-gray-700 mb-2">Step 1: Make Payment</p>
                    <button
                        onClick={handleWhatsAppPay}
                        className="w-full bg-green-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-green-700 transition-all flex items-center justify-center space-x-2 shadow-sm"
                    >
                        <ChatBubbleLeftRightIcon className="w-5 h-5" />
                        <span>Pay Now via WhatsApp</span>
                    </button>
                </div>

                <div className="relative flex py-2 items-center mb-6">
                    <div className="flex-grow border-t border-gray-300"></div>
                    <span className="flex-shrink-0 mx-4 text-gray-400 text-xs uppercase">Then</span>
                    <div className="flex-grow border-t border-gray-300"></div>
                </div>

                {/* Payment Step 2: Activation Code */}
                <div className="text-center">
                    <p className="text-sm font-medium text-gray-700 mb-2">Step 2: Enter Activation Code</p>
                    <div className="flex space-x-2">
                        <input
                            type="text"
                            value={activationCode}
                            onChange={(e) => setActivationCode(e.target.value)}
                            placeholder="e.g. EASYBIZ-2025"
                            className="flex-grow p-3 border border-gray-300 rounded-lg focus:ring-primary focus:border-primary"
                        />
                        <button
                            onClick={handleActivateCode}
                            disabled={isProcessing}
                            className="bg-primary text-white font-bold px-4 rounded-lg hover:bg-green-800 transition-all disabled:bg-gray-400"
                        >
                            {isProcessing ? '...' : 'Activate'}
                        </button>
                    </div>
                    {codeError && <p className="text-red-500 text-xs mt-1 text-left">{codeError}</p>}
                </div>

            </div>
        </div>
    );
};

export default SubscriptionModal;
