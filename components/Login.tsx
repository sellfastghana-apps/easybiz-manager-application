
import React, { useState, useEffect } from 'react';
import { AuthResult, syncService } from '../services/syncService';
import { checkConnection } from '../services/supabaseClient';
import { ShopIcon, CloudIcon, WifiSlashIcon, ArrowLeftIcon } from './Icons';

interface LoginProps {
  onLogin: (email: string, password: string) => Promise<AuthResult>;
  onGoToSetup: () => void;
}

const Login: React.FC<LoginProps> = ({ onLogin, onGoToSetup }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<{ connected: boolean; latency?: number } | null>(null);

  useEffect(() => {
    const check = async () => {
      const status = await checkConnection();
      setConnectionStatus(status);
    };
    check();
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    const result = await onLogin(email, password);
    setIsLoading(false);
    if (!result.success) {
      setError(result.message || 'Invalid email or password.');
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsLoading(true);

    const result = await syncService.sendPasswordResetEmail(email);
    setIsLoading(false);

    if (result.success) {
      setSuccessMessage('Check your email for the password reset link.');
    } else {
      setError(result.message || 'Failed to send reset email.');
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-green-900 to-primary p-4 font-sans">
      <div className="w-full max-w-md bg-white/10 backdrop-blur-md rounded-2xl shadow-2xl overflow-hidden border border-white/20 relative">

        {/* Connection Status Indicator */}
        <div className="absolute top-4 right-4 flex items-center space-x-1.5 bg-black/20 px-2 py-1 rounded-full backdrop-blur-sm">
          {connectionStatus === null ? (
            <div className="animate-pulse flex items-center space-x-1">
              <div className="w-2 h-2 bg-yellow-400 rounded-full"></div>
              <span className="text-[10px] text-yellow-100 font-medium">Connecting...</span>
            </div>
          ) : connectionStatus.connected ? (
            <div className="flex items-center space-x-1">
              <CloudIcon className="w-3 h-3 text-green-400" />
              <span className="text-[10px] text-green-100 font-medium">{Math.round(connectionStatus.latency || 0)}ms</span>
            </div>
          ) : (
            <div className="flex items-center space-x-1">
              <WifiSlashIcon className="w-3 h-3 text-red-400" />
              <span className="text-[10px] text-red-100 font-medium">Offline</span>
            </div>
          )}
        </div>

        <div className="p-8 space-y-6">
          <div className="flex flex-col items-center text-center text-white">
            <div className="bg-white/20 p-4 rounded-full mb-3 shadow-inner">
              <ShopIcon className="w-12 h-12 text-accent" />
            </div>
            <h1 className="text-3xl font-bold text-white tracking-tight">EasyBiz Manager</h1>
            <p className="text-green-100 mt-1 text-sm">Your Shop, Digitized & Simplified.</p>
          </div>

          {isResettingPassword ? (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-5">
              <div className="text-center">
                <h2 className="text-xl font-bold text-white">Reset Password</h2>
                <p className="text-sm text-green-100">Enter your email to receive a reset link.</p>
              </div>
              {error && <div className="bg-red-500/20 border border-red-500/50 text-red-100 p-3 rounded-lg text-sm text-center">{error}</div>}
              {successMessage && <div className="bg-green-500/20 border border-green-500/50 text-green-100 p-3 rounded-lg text-sm text-center">{successMessage}</div>}

              <div>
                <label htmlFor="reset-email" className="block text-xs font-medium text-green-100 uppercase tracking-wider ml-1 mb-1">Email Address</label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  className="block w-full px-4 py-3 bg-white/80 border border-transparent rounded-xl shadow-sm placeholder-gray-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition duration-200 text-gray-900"
                  placeholder="director@easybiz.app"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-bold text-primary bg-accent hover:bg-yellow-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Sending...' : 'Send Reset Link'}
              </button>

              <button
                type="button"
                onClick={() => { setIsResettingPassword(false); setError(''); setSuccessMessage(''); }}
                className="w-full flex items-center justify-center py-2 text-sm font-medium text-green-100 hover:text-white transition-colors"
              >
                <ArrowLeftIcon className="w-4 h-4 mr-2" /> Back to Login
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-5">
              {error && <div className="bg-red-500/20 border border-red-500/50 text-red-100 p-3 rounded-lg text-sm text-center">{error}</div>}
              <div>
                <label htmlFor="email" className="block text-xs font-medium text-green-100 uppercase tracking-wider ml-1 mb-1">Email Address</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full px-4 py-3 bg-white/80 border border-transparent rounded-xl shadow-sm placeholder-gray-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition duration-200 text-gray-900"
                  placeholder="director@easybiz.app"
                />
              </div>
              <div>
                <label htmlFor="password" className="block text-xs font-medium text-green-100 uppercase tracking-wider ml-1 mb-1">Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full px-4 py-3 bg-white/80 border border-transparent rounded-xl shadow-sm placeholder-gray-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition duration-200 text-gray-900"
                  placeholder="••••••••"
                />
                <div className="flex justify-end mt-1">
                  <button
                    type="button"
                    onClick={() => setIsResettingPassword(true)}
                    className="text-xs text-green-200 hover:text-white transition-colors"
                  >
                    Forgot Password?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-bold text-primary bg-accent hover:bg-yellow-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? 'Signing In...' : 'Sign In'}
              </button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/20"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-transparent text-green-100">New to EasyBiz?</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onGoToSetup}
                className="w-full flex justify-center py-3 px-4 border-2 border-white/30 rounded-xl shadow-sm text-sm font-bold text-white hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-white transition-all duration-200"
              >
                Create Director Account
              </button>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="bg-black/20 p-4 text-center backdrop-blur-sm">
          <p className="text-xs text-green-200/60">© 2024 EasyBiz Manager. All rights reserved.</p>
        </div>
      </div>
    </div>
  );
};

export default Login;

