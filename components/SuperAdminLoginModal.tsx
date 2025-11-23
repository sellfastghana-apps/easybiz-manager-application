
import React, { useState } from 'react';
import { ShopIcon, ShieldCheckIcon } from './Icons';
import { syncService } from '../services/syncService';
import { Employee, Role } from '../types';

interface SuperAdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (adminUser: Employee) => void;
}

const SuperAdminLoginModal: React.FC<SuperAdminLoginModalProps> = ({ isOpen, onClose, onLoginSuccess }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsProcessing(true);

    try {
        // Use syncService authentication
        const isValid = await syncService.authenticateSuperAdmin(password);
        
        if (isValid) {
             const superAdminUser: Employee = {
                id: 'admin-001',
                firstName: 'Super',
                lastName: 'Admin',
                role: Role.SUPER_ADMIN,
                email: 'admin@easybiz.com',
                phone: '0000000000',
                shopId: 'ADMIN_DASHBOARD'
            };
            onLoginSuccess(superAdminUser);
        } else {
            setError('Access Denied. Invalid Key.');
        }
    } catch (e) {
        setError('Authentication Error.');
    } finally {
        setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-90 flex justify-center items-center z-50 p-4 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 p-8 rounded-2xl shadow-2xl w-full max-w-sm relative">
        <div className="flex flex-col items-center mb-6 text-white">
            <div className="bg-purple-600/20 p-3 rounded-full mb-2 ring-1 ring-purple-500/50">
                 <ShieldCheckIcon className="w-10 h-10 text-purple-400" />
            </div>
            <h2 className="text-xl font-bold tracking-wider">SYSTEM ACCESS</h2>
            <p className="text-xs text-gray-400 uppercase mt-1">Restricted Area</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
            <div>
                <label className="block text-xs font-mono text-gray-500 mb-1">ACCESS KEY</label>
                <input 
                    type="password" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-gray-800 border border-gray-700 text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent font-mono tracking-widest text-center placeholder-gray-600"
                    placeholder="••••••••"
                    autoFocus
                />
            </div>
            
            {error && <p className="text-red-400 text-xs text-center font-bold bg-red-900/20 py-2 rounded border border-red-900/50 animate-pulse">{error}</p>}

            <div className="space-y-3 pt-2">
                <button 
                    type="submit"
                    disabled={isProcessing}
                    className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 px-4 rounded-lg transition-colors shadow-lg shadow-purple-900/20 flex justify-center items-center"
                >
                    {isProcessing ? <span className="animate-pulse">VERIFYING...</span> : 'AUTHENTICATE'}
                </button>
            </div>
        </form>
        
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-600 hover:text-gray-400">
            <span className="text-xs font-mono">ESC</span>
        </button>
      </div>
    </div>
  );
};

export default SuperAdminLoginModal;
