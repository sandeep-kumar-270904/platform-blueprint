import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./i18n";
import "./index.css";

// Global fetch interceptor to automatically include credentials (cookies) for all requests
const originalFetch = window.fetch;
window.fetch = async (...args) => {
  const [resource, initialConfig] = args;
  const config: RequestInit = { ...(initialConfig || {}), credentials: 'include' };
  return originalFetch(resource, config);
};

import { registerSW } from 'virtual:pwa-register';

if ('serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

if (import.meta.env.PROD) {
  console.log('%cSTOP!', 'color: #ef4444; font-size: 36px; font-weight: bold;');
  console.log(
    '%cThis browser feature is intended for developers. If someone told you to paste code here to unlock a feature or bypass security, it is a scam (Self-XSS) and could grant attackers access to your StudentHub account.',
    'font-size: 14px;'
  );
}

createRoot(document.getElementById("root")!).render(<App />);
