
import React, { useEffect, useState } from 'react';
import { ShopIcon } from './Icons';
import { SPLASH_CONFIG } from '../config/splashConfig';

interface SplashScreenProps {
  isHiding: boolean;
}

const SplashScreen: React.FC<SplashScreenProps> = ({ isHiding }) => {
  const [progress, setProgress] = useState(0);
  const [showContent, setShowContent] = useState(false);

  useEffect(() => {
    // Animate content fade-in
    const contentTimer = setTimeout(() => setShowContent(true), 100);
    
    // Animate progress bar to take exactly MAX_DURATION
    // We set progress to 100 immediately, but the CSS transition duration handles the timing
    const progressTimer = setTimeout(() => setProgress(100), 100);

    return () => {
        clearTimeout(contentTimer);
        clearTimeout(progressTimer);
    }
  }, []);

  return (
    <div className={`fixed inset-0 bg-primary flex flex-col justify-center items-center z-50 transition-opacity duration-500 ${isHiding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
      <div className={`text-center text-white transition-all duration-1000 ease-in-out ${showContent ? 'opacity-100 scale-100' : 'opacity-0 scale-90'}`}>
        <ShopIcon className="w-24 h-24 mx-auto text-accent" />
        <h1 className="text-4xl font-bold mt-4">EasyBiz Manager</h1>
        <p className="text-lg text-gray-300">Your Smart Shop Companion</p>
      </div>
      <div className="w-1/3 max-w-sm bg-green-900 rounded-full h-2.5 mt-8 overflow-hidden">
        <div 
          className="bg-accent h-2.5 rounded-full ease-linear"
          style={{ 
              width: `${progress}%`,
              transitionProperty: 'width',
              transitionDuration: `${SPLASH_CONFIG.MAX_DURATION}ms`
          }}
        ></div>
      </div>
    </div>
  );
};

export default SplashScreen;
