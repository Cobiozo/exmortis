 import { useState, useEffect } from 'react';
 
interface DeviceInfo {
  isIOS: boolean;
  isAndroid: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isPWA: boolean;
  isSafari: boolean;
  isChrome: boolean;
  isFirefox: boolean;
  isBrave: boolean;
  isOpera: boolean;
  isEdge: boolean;
  isSamsungInternet: boolean;
  isArc: boolean;
  isMacOS: boolean;
  isMacOSSafari: boolean;
  // iOS-specific browser detection (all use WebKit but only Safari supports Push)
  isIOSChrome: boolean;
  isIOSFirefox: boolean;
  isIOSEdge: boolean;
  isIOSSafari: boolean;
  isIOSGoogleApp: boolean;
  supportsWebPush: boolean;
  requiresShieldsOff: boolean;
  iosVersion: number | null;
  safariVersion: number | null;
  deviceName: string;
  browserName: string;
  userAgent: string;
}
 
function getIOSVersion(): number | null {
  const match = navigator.userAgent.match(/OS (\d+)_(\d+)/);
  if (match) {
    return parseFloat(`${match[1]}.${match[2]}`);
  }
  return null;
}

function getSafariVersion(): number | null {
  const match = navigator.userAgent.match(/Version\/(\d+)\.(\d+)/);
  if (match) {
    return parseFloat(`${match[1]}.${match[2]}`);
  }
  return null;
}
 
 function detectDevice(): DeviceInfo {
   const ua = navigator.userAgent;
   
   // Platform detection
   const isIOS = /iPad|iPhone|iPod/.test(ua) || 
     (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
   const isAndroid = /Android/.test(ua);
   const isMobile = /Mobile|Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
   const isTablet = /iPad|Android(?!.*Mobile)|Tablet/i.test(ua) || 
     (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
   const isDesktop = !isMobile && !isTablet;
   
   // PWA detection
   const isPWA = window.matchMedia('(display-mode: standalone)').matches ||
     (window.navigator as any).standalone === true ||
     document.referrer.includes('android-app://');
   
  // Browser detection - rozszerzone
  const isSafari = /^((?!chrome|android).)*safari/i.test(ua);
  const isBrave = 'brave' in navigator && typeof (navigator as any).brave?.isBrave === 'function';
  const isOpera = /OPR\/|Opera/.test(ua);
  const isEdge = /Edg\//.test(ua);
  const isSamsungInternet = /SamsungBrowser/.test(ua);
  const isArc = /Arc\//.test(ua);
  const isChrome = /Chrome/.test(ua) && !isOpera && !isEdge && !isBrave && !isSamsungInternet && !isArc && !/Chromium/.test(ua);
  const isFirefox = /Firefox/.test(ua) && !/Seamonkey/.test(ua);
  
  // macOS detection
  const isMacOS = /Macintosh/.test(ua);
  const isMacOSSafari = isMacOS && isSafari;
  
   // iOS-specific browser detection - extended for Blink Chrome (EU iOS 17.4+), Google App, WebViews
   // CriOS = Chrome on iOS (WebKit), Chrome/ on iOS = Chrome Blink (EU)
   const isIOSChrome = isIOS && (/CriOS/.test(ua) || (/Chrome\//.test(ua) && !isOpera && !isEdge && !isSamsungInternet));
   const isIOSFirefox = isIOS && /FxiOS/.test(ua);
   const isIOSEdge = isIOS && (/EdgiOS/.test(ua) || (isEdge));
   const isIOSGoogleApp = isIOS && /GSA\//.test(ua);
   // Real Safari on iOS has "Version/" AND "Safari/" and NONE of the other browser identifiers
    const isIOSSafari = isIOS && /Version\//.test(ua) && /Safari\//.test(ua)
      && !isIOSChrome && !isIOSFirefox && !isIOSEdge && !isIOSGoogleApp && !isBrave
      && !/CriOS/.test(ua) && !/FxiOS/.test(ua) && !/EdgiOS/.test(ua) && !/GSA\//.test(ua);
   
  // iOS version
  const iosVersion = isIOS ? getIOSVersion() : null;
  
  // Safari version (for macOS Safari Web Push support check)
  const safariVersion = isSafari ? getSafariVersion() : null;
    
  // Web Push support
  const supportsNotificationAPI = 'Notification' in window;
  const supportsPushManager = 'PushManager' in window;
  const supportsServiceWorker = 'serviceWorker' in navigator;
  
  // CRITICAL: Only iOS Safari can support Web Push (when installed as PWA + iOS 16.4+)
  // iOS Chrome/Firefox/Edge CANNOT support Push even as PWA - they use WebKit but don't have Push API
  const iosSupportsWebPush = isIOSSafari && isPWA && iosVersion !== null && iosVersion >= 16.4;
  
  // macOS Safari requires Safari 16+ for Web Push
  const macOSSafariSupportsWebPush = isMacOSSafari && safariVersion !== null && safariVersion >= 16;
  
  const nonIOSSupportsWebPush = !isIOS && supportsNotificationAPI && supportsPushManager && supportsServiceWorker;
  const supportsWebPush = iosSupportsWebPush || nonIOSSupportsWebPush;
   
  // Brave requires Shields disabled for push
  const requiresShieldsOff = isBrave;
  
   // Device name
   let deviceName = 'Unknown Device';
   if (isIOS) {
     if (isTablet) deviceName = 'iPad';
     else deviceName = 'iPhone';
   } else if (isAndroid) {
     if (isTablet) deviceName = 'Android Tablet';
     else deviceName = 'Android Phone';
   } else if (isDesktop) {
     if (/Mac/.test(ua)) deviceName = 'Mac';
     else if (/Win/.test(ua)) deviceName = 'Windows PC';
     else if (/Linux/.test(ua)) deviceName = 'Linux PC';
     else deviceName = 'Desktop';
   }
   
   // Browser name - iOS browsers first (they contain "Safari" in UA but are not Safari)
   let browserName = 'Unknown Browser';
   if (isIOSChrome) browserName = 'Chrome';
   else if (isIOSFirefox) browserName = 'Firefox';
   else if (isIOSEdge) browserName = 'Edge';
   else if (isIOSGoogleApp) browserName = 'Google App';
   else if (isBrave) browserName = 'Brave';
   else if (isArc) browserName = 'Arc';
   else if (isSamsungInternet) browserName = 'Samsung Internet';
   else if (isOpera) browserName = 'Opera';
   else if (isEdge) browserName = 'Edge';
   else if (isSafari) browserName = 'Safari';
   else if (isChrome) browserName = 'Chrome';
   else if (isFirefox) browserName = 'Firefox';
   
   return {
     isIOS,
     isAndroid,
     isMobile,
     isTablet,
     isDesktop,
     isPWA,
     isSafari,
     isChrome,
     isFirefox,
     isBrave,
     isOpera,
     isEdge,
     isSamsungInternet,
     isArc,
     isMacOS,
     isMacOSSafari,
     isIOSChrome,
     isIOSFirefox,
     isIOSEdge,
     isIOSSafari,
     isIOSGoogleApp,
     supportsWebPush,
     requiresShieldsOff,
     iosVersion,
     safariVersion,
     deviceName,
     browserName,
     userAgent: ua,
   };
}
 
export function useDeviceInfo(): DeviceInfo {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo>(detectDevice);
   
   useEffect(() => {
     // Re-detect on display mode change (PWA install)
     const mediaQuery = window.matchMedia('(display-mode: standalone)');
     const handleChange = () => {
       setDeviceInfo(detectDevice());
     };
     
     mediaQuery.addEventListener('change', handleChange);
     return () => mediaQuery.removeEventListener('change', handleChange);
   }, []);
   
   return deviceInfo;
 }
 
 export function getDeviceType(): 'ios' | 'android' | 'desktop' | 'tablet' {
   const info = detectDevice();
   if (info.isIOS) return info.isTablet ? 'tablet' : 'ios';
   if (info.isAndroid) return info.isTablet ? 'tablet' : 'android';
   return 'desktop';
 }