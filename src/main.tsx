import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Only register Service Worker on HTTP/HTTPS web (never inside native offline Android WebView)
const isNativeAndroidWebView =
  typeof window !== 'undefined' && Boolean((window as unknown as { AndroidBridge?: unknown }).AndroidBridge);

if (
  typeof window !== 'undefined' &&
  !isNativeAndroidWebView &&
  (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
) {
  try {
    registerSW({ immediate: true });
  } catch {
    // Ignore SW registration failure on unsupported WebViews
  }
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'خطای غیرمنتظره در اجرای برنامه',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 text-center"
        >
          <div className="max-w-sm w-full rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
            <img
              src="./pwa-192x192.png"
              alt="حسابداری کوچک من"
              className="w-16 h-16 rounded-2xl mx-auto shadow-lg"
            />
            <h1 className="text-lg font-extrabold text-white">خطا در نمایش صفحه</h1>
            <p className="text-xs text-slate-400 leading-6 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold transition-colors"
            >
              بارگذاری مجدد برنامه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
