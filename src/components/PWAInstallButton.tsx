import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export const PWAInstallButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showBrowserHint, setShowBrowserHint] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={`nb-btn bg-[#B7F7A8] text-[#171717] px-4 py-2 text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 ${className}`}
      >
        <Download className="w-4 h-4" /> Install App
      </button>
    );
  }

  return (
    <>
      <button
        onClick={() => (isIOS ? setShowIOSGuide(true) : setShowBrowserHint(true))}
        className={`nb-btn bg-white text-[#171717] px-4 py-2 text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 ${className}`}
      >
        <Download className="w-4 h-4" /> {isIOS ? 'Install on iOS' : 'Install PWA'}
      </button>

      {(showIOSGuide || showBrowserHint) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171717]/60 p-4">
          <div className="nb-card max-w-sm w-full p-6 bg-[#FFFDF5]">
            <h3 className="font-display text-lg mb-2">
              {showIOSGuide ? 'Install on iPhone or iPad' : 'Install ARCADEHUB App'}
            </h3>
            {showIOSGuide ? (
              <p className="text-sm leading-relaxed mb-4">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="text-sm leading-relaxed mb-4">
                Use your browser&apos;s address bar install icon or menu (<strong>Install ARCADEHUB</strong>) to launch ARCADEHUB as a standalone offline desktop or mobile app.
              </p>
            )}
            <button
              onClick={() => {
                setShowIOSGuide(false);
                setShowBrowserHint(false);
              }}
              className="nb-btn bg-[#FFE14D] w-full py-2 font-bold text-sm"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
