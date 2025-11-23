
import React, { useState } from 'react';
import { Employee } from '../types';
import { syncService } from '../services/syncService';

interface SetupWizardProps {
  onSetupComplete: (director: Employee) => void;
  onBackToLogin: () => void;
  isFirstRun?: boolean;
}

const InputField: React.FC<{ id: string; label: string; type: string; value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; required?: boolean; autoComplete?: string; }> =
  ({ id, label, type, value, onChange, required, autoComplete }) => (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">{label}</label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        autoComplete={autoComplete}
        className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary"
      />
    </div>
  );

const SetupWizard: React.FC<SetupWizardProps> = ({ onSetupComplete, onBackToLogin }) => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Director Fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');

  const [error, setError] = useState('');

  const handleDirectorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!firstName || !lastName || !email || !password || !phone) {
      setError('All fields are required.');
      return;
    }
    if (!syncService.validatePhoneNumber(phone)) {
      setError('Phone number must be a valid 10-digit number.');
      return;
    }

    setIsSubmitting(true);

    // Director Signup Only - Shop creation happens later
    const directorPayload: Employee & { password?: string } = {
      id: crypto.randomUUID(), // Temporary ID, syncService handles backend ID
      firstName: firstName,
      lastName: lastName,
      email: email.toLowerCase(),
      phone: phone,
      role: "Director" as any, // Forced fixed role
      shopId: '', // No shop yet
      password: password
    };

    const result = await syncService.signUpDirector(directorPayload);
    setIsSubmitting(false);

    if (result.success && result.user) {
      onSetupComplete(result.user);
    } else {
      setError(result.message || "Registration failed.");
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100 p-4">
      <div className="w-full max-w-md p-8 space-y-4 bg-white rounded-xl shadow-lg border-2 border-primary">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-primary">Welcome to EasyBiz!</h1>
          <h2 className="text-xl font-semibold text-gray-800 mt-6">Director Registration</h2>
          <p className="text-sm text-gray-500">Create your account to get started.</p>
          <hr className="mt-4" />
        </div>
        <form onSubmit={handleDirectorSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <InputField id="firstName" label="First Name" type="text" value={firstName} onChange={e => setFirstName(e.target.value)} required autoComplete="given-name" />
            <InputField id="lastName" label="Last Name" type="text" value={lastName} onChange={e => setLastName(e.target.value)} required autoComplete="family-name" />
          </div>
          <InputField id="email" label="Email Address" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
          <InputField id="password" label="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="new-password" />
          <InputField id="phone" label="Phone Number" type="tel" value={phone} onChange={e => setPhone(e.target.value.trim())} required autoComplete="tel" />
          {error && <p className="text-sm text-center text-red-600 bg-red-50 p-2 rounded border border-red-200">{error}</p>}
          <div className="space-y-3 pt-4">
            <button type="submit" disabled={isSubmitting} className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-primary bg-accent hover:bg-yellow-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500 transition-colors disabled:bg-gray-300">
              {isSubmitting ? 'Creating Account...' : 'Register Account'}
            </button>
            <button type="button" onClick={onBackToLogin} className="w-full flex justify-center py-3 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none transition-colors">
              &larr; Back to Login
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SetupWizard;
