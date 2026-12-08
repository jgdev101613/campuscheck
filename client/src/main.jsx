import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import App from './App.jsx';
import { ConfirmProvider } from './components/Confirm.jsx';
import { initTheme, useTheme } from './lib/theme.jsx';
import './index.css';

const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5 * 60_000, gcTime: 30 * 60_000, refetchOnWindowFocus: true } } });
initTheme();
function Toasts() { const { theme } = useTheme(); return <Toaster theme={theme} position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'Manrope, sans-serif' } }} />; }

createRoot(document.getElementById('root')).render(<QueryClientProvider client={qc}><BrowserRouter><ConfirmProvider><App /></ConfirmProvider><Toasts /></BrowserRouter></QueryClientProvider>);

if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
