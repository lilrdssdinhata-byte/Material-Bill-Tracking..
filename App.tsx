/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ViewPage, User, Vendor, NewMaterialTracking, DismantledMaterialTracking, BalanceBillEntry } from './types';
import {
  DEFAULT_USERS,
  DEFAULT_VENDORS,
  DEFAULT_NEW_MATERIAL_TRACKING,
  DEFAULT_DISMANTLED_MATERIAL_TRACKING,
  DEFAULT_BALANCE_BILL_ENTRIES
} from './data/preloadedData';

// Google Drive Sync Utilities
import { 
  initAuth, 
  googleSignIn, 
  loadFromGoogleDrive, 
  saveToGoogleDrive,
  logoutGoogle
} from './lib/googleDriveSync';
import { Cloud, Lock, CheckCircle2, ChevronRight, Loader2 } from 'lucide-react';

// Component imports
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import DashboardView from './components/DashboardView';
import VendorManagementView from './components/VendorManagementView';
import UnifiedMaterialsView from './components/UnifiedMaterialsView';
import BalanceBillEntryView from './components/BalanceBillEntryView';
import ReportsView from './components/ReportsView';
import SettingsView from './components/SettingsView';

export default function App() {
  // 1. Session Storage State (with persistence)
  const [currentUser, setCurrentUser] = useState<User>(() => {
    const saved = localStorage.getItem('rdss_current_user');
    return saved ? JSON.parse(saved) : {
      id: 'default_engineer',
      username: 'engineer',
      email: 'engineer@rdss-utility.org',
      name: 'Project Engineer',
      role: 'Admin'
    };
  });

  useEffect(() => {
    localStorage.setItem('rdss_current_user', JSON.stringify(currentUser));
  }, [currentUser]);

  // 1b. Global Contrast Color Theme state
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    return (localStorage.getItem('rdss_theme') as 'light' | 'dark' | 'system') || 'light';
  });

  // Synchronize CSS class modifiers based on selected Theme presets
  useEffect(() => {
    const root = window.document.documentElement;
    
    function applyTheme() {
      root.classList.remove('light', 'dark');
      if (theme === 'system') {
        const wantsDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.classList.add(wantsDark ? 'dark' : 'light');
      } else {
        root.classList.add(theme);
      }
    }

    applyTheme();

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyTheme();
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [theme]);

  // 2. Active Screen Route State
  const [activePage, setActivePage] = useState<ViewPage>('dashboard');

  // Sidebar locked open state
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  // Google Drive Authentication & Master Database States
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => localStorage.getItem('rdss_gdrive_sync_offline_mode') !== 'true');
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<any | null>(null);
  const [isCloudLoading, setIsCloudLoading] = useState<boolean>(false);
  const [cloudStatus, setCloudStatus] = useState<'synced' | 'syncing' | 'error'>('synced');
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);

  // 3. Main Operational Registries State (Sovereign Google Drive Database - No Local Storage Caches)
  const [vendors, setVendors] = useState<Vendor[]>(() => DEFAULT_VENDORS);

  const [newMaterialTracking, setNewMaterialTracking] = useState<NewMaterialTracking[]>(() => DEFAULT_NEW_MATERIAL_TRACKING);

  const [dismantledMaterialTracking, setDismantledMaterialTracking] = useState<DismantledMaterialTracking[]>(() => DEFAULT_DISMANTLED_MATERIAL_TRACKING);

  const [balanceBillEntries, setBalanceBillEntries] = useState<BalanceBillEntry[]>(() => DEFAULT_BALANCE_BILL_ENTRIES);

  // Subscribe to Google Authentication for Google Drive API
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        localStorage.setItem('rdss_gdrive_sync_offline_mode', 'false');
        setGoogleToken(token);
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      () => {
        setGoogleToken(null);
        setGoogleUser(null);
        if (localStorage.getItem('rdss_gdrive_sync_offline_mode') === 'true') {
          setNeedsAuth(false);
        } else {
          setNeedsAuth(true);
        }
        // Restore from local cache on logout/disconnect so they don't see empty screens!
        const localVendors = localStorage.getItem('rdss_local_vendors');
        const localNewMats = localStorage.getItem('rdss_local_new_materials');
        const localDismMats = localStorage.getItem('rdss_local_dismantled_materials');
        const localBills = localStorage.getItem('rdss_local_bills');

        if (localVendors) setVendors(JSON.parse(localVendors));
        else setVendors(DEFAULT_VENDORS);

        if (localNewMats) setNewMaterialTracking(JSON.parse(localNewMats));
        else setNewMaterialTracking(DEFAULT_NEW_MATERIAL_TRACKING);

        if (localDismMats) setDismantledMaterialTracking(JSON.parse(localDismMats));
        else setDismantledMaterialTracking(DEFAULT_DISMANTLED_MATERIAL_TRACKING);

        if (localBills) setBalanceBillEntries(JSON.parse(localBills));
        else setBalanceBillEntries(DEFAULT_BALANCE_BILL_ENTRIES);
      }
    );
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // Load registries from localStorage if in offline mode (meaning googleToken is null / disconnected)
  useEffect(() => {
    if (googleToken) return; // If logged in to Google Drive, it will manage load/sync

    const localVendors = localStorage.getItem('rdss_local_vendors');
    const localNewMats = localStorage.getItem('rdss_local_new_materials');
    const localDismMats = localStorage.getItem('rdss_local_dismantled_materials');
    const localBills = localStorage.getItem('rdss_local_bills');

    if (localVendors) setVendors(JSON.parse(localVendors));
    if (localNewMats) setNewMaterialTracking(JSON.parse(localNewMats));
    if (localDismMats) setDismantledMaterialTracking(JSON.parse(localDismMats));
    if (localBills) setBalanceBillEntries(JSON.parse(localBills));
  }, [googleToken]);

  // Synchronize registries to localStorage when in local offline mode
  useEffect(() => {
    if (googleToken) return; // Only cache locally if Google Drive integration is inactive/unauthorized

    localStorage.setItem('rdss_local_vendors', JSON.stringify(vendors));
    localStorage.setItem('rdss_local_new_materials', JSON.stringify(newMaterialTracking));
    localStorage.setItem('rdss_local_dismantled_materials', JSON.stringify(dismantledMaterialTracking));
    localStorage.setItem('rdss_local_bills', JSON.stringify(balanceBillEntries));
  }, [vendors, newMaterialTracking, dismantledMaterialTracking, balanceBillEntries, googleToken]);

  // Automatically pull initial registry snapshot from Google Drive on startup
  useEffect(() => {
    if (!googleToken) return;

    const pullInitialData = async () => {
      setIsCloudLoading(true);
      setCloudStatus('syncing');
      try {
        const remoteData = await loadFromGoogleDrive(googleToken);
        if (remoteData) {
          if (remoteData.vendors) {
            // Merge missing default vendors on pull
            const mergedVendors = [...remoteData.vendors];
            DEFAULT_VENDORS.forEach(defV => {
              const exists = mergedVendors.some(v => v.code.toUpperCase() === defV.code.toUpperCase());
              if (!exists) {
                // If there is an ID collision, generate a brand new unique ID to avoid React duplicate key warnings.
                let uniqueId = defV.id;
                while (mergedVendors.some(v => v.id === uniqueId)) {
                  uniqueId = `V_REG_${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
                }
                mergedVendors.push({
                  ...defV,
                  id: uniqueId
                });
              }
            });
            setVendors(mergedVendors);
          } else {
            setVendors(DEFAULT_VENDORS);
          }
          if (remoteData.newMaterialTracking) setNewMaterialTracking(remoteData.newMaterialTracking);
          if (remoteData.dismantledMaterialTracking) setDismantledMaterialTracking(remoteData.dismantledMaterialTracking);
          if (remoteData.balanceBillEntries) setBalanceBillEntries(remoteData.balanceBillEntries);
          
          localStorage.setItem('rdss_last_synced_at', remoteData.lastSyncedAt);
          localStorage.setItem('rdss_last_synced_by', remoteData.syncedBy.name);
          setCloudStatus('synced');
          setSyncErrorMessage(null);
        } else {
          // Master registry snapshot does not exist on user's Drive yet. Publish initial default records!
          const payload = {
            vendors: DEFAULT_VENDORS,
            newMaterialTracking: DEFAULT_NEW_MATERIAL_TRACKING,
            dismantledMaterialTracking: DEFAULT_DISMANTLED_MATERIAL_TRACKING,
            balanceBillEntries: DEFAULT_BALANCE_BILL_ENTRIES,
            lastSyncedAt: new Date().toISOString(),
            syncedBy: {
              uid: 'initializer',
              name: currentUser.name,
              email: currentUser.email
            }
          };
          await saveToGoogleDrive(googleToken, payload);
          setVendors(DEFAULT_VENDORS);
          setNewMaterialTracking(DEFAULT_NEW_MATERIAL_TRACKING);
          setDismantledMaterialTracking(DEFAULT_DISMANTLED_MATERIAL_TRACKING);
          setBalanceBillEntries(DEFAULT_BALANCE_BILL_ENTRIES);
          setCloudStatus('synced');
          setSyncErrorMessage(null);
        }
      } catch (err: any) {
        if (err.message && err.message.includes('403')) {
          console.warn('Initial snapshot fetch warning (graceful offline fallback):', err.message);
          
          // Switch to offline mode
          localStorage.setItem('rdss_gdrive_sync_offline_mode', 'true');
          setNeedsAuth(false);
          setGoogleToken(null);
          setGoogleUser(null);
          localStorage.removeItem('rdss_gdrive_access_token');
          setCloudStatus('synced');
          setSyncErrorMessage(null);

          // Restore local memory registers
          const localVendors = localStorage.getItem('rdss_local_vendors');
          const localNewMats = localStorage.getItem('rdss_local_new_materials');
          const localDismMats = localStorage.getItem('rdss_local_dismantled_materials');
          const localBills = localStorage.getItem('rdss_local_bills');

          if (localVendors) setVendors(JSON.parse(localVendors));
          else setVendors(DEFAULT_VENDORS);

          if (localNewMats) setNewMaterialTracking(JSON.parse(localNewMats));
          else setNewMaterialTracking(DEFAULT_NEW_MATERIAL_TRACKING);

          if (localDismMats) setDismantledMaterialTracking(JSON.parse(localDismMats));
          else setDismantledMaterialTracking(DEFAULT_DISMANTLED_MATERIAL_TRACKING);

          if (localBills) setBalanceBillEntries(JSON.parse(localBills));
          else setBalanceBillEntries(DEFAULT_BALANCE_BILL_ENTRIES);
        } else {
          console.error('Initial snapshot fetch error:', err);
          setCloudStatus('error');
          setSyncErrorMessage(err.message || 'Failed to download data registry from Google Drive.');
          if (err.message && err.message.includes('expired')) {
            logoutGoogle();
          }
        }
      } finally {
        setIsCloudLoading(false);
      }
    };

    pullInitialData();
  }, [googleToken]);



  // Real-time automatic synchronization with Google Drive on every registry modification
  useEffect(() => {
    if (!googleToken) return;

    setCloudStatus('syncing');

    const timer = setTimeout(async () => {
      try {
        const payload = {
          vendors,
          newMaterialTracking,
          dismantledMaterialTracking,
          balanceBillEntries,
          lastSyncedAt: new Date().toISOString(),
          syncedBy: {
            uid: 'auto_sync',
            name: currentUser.name,
            email: currentUser.email
          }
        };
        await saveToGoogleDrive(googleToken, payload);
        localStorage.setItem('rdss_last_synced_at', payload.lastSyncedAt);
        localStorage.setItem('rdss_last_synced_by', currentUser.name);
        setCloudStatus('synced');
        setSyncErrorMessage(null);
        console.log('Google Drive master repository updated successfully.');
      } catch (e: any) {
        if (e.message && e.message.includes('403')) {
          console.warn('Google Drive synchronization warning (graceful offline fallback):', e.message);
          
          // Fallback to offline mode
          localStorage.setItem('rdss_gdrive_sync_offline_mode', 'true');
          setNeedsAuth(false);
          setGoogleToken(null);
          setGoogleUser(null);
          localStorage.removeItem('rdss_gdrive_access_token');
          setCloudStatus('synced');
          setSyncErrorMessage(null);
        } else {
          console.error('Google Drive synchronization failed:', e);
          setCloudStatus('error');
          setSyncErrorMessage(e.message || 'Auto-sync write failed.');
          if (e.message && e.message.includes('expired')) {
            logoutGoogle();
          }
        }
      }
    }, 2000); // 2 second auto-save response buffer

    return () => clearTimeout(timer);
  }, [vendors, newMaterialTracking, dismantledMaterialTracking, balanceBillEntries, googleToken, currentUser]);

  // Trigger oauth sign in popup flow
  const handleGoogleLogin = async () => {
    try {
      setSyncErrorMessage(null);
      const result = await googleSignIn();
      if (result) {
        localStorage.setItem('rdss_gdrive_sync_offline_mode', 'false');
        setGoogleToken(result.accessToken);
        setGoogleUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error('Google Sign-In failed:', err);
      setSyncErrorMessage(err.message || 'Google Drive authorization suspended or cancelled.');
    }
  };

  const handleProceedLocalOffline = () => {
    localStorage.setItem('rdss_gdrive_sync_offline_mode', 'true');
    setNeedsAuth(false);
    setSyncErrorMessage(null);
  };

  // ==========================================
  // OPERATIONAL ACTION HANDLERS (CRUD)
  // ==========================================

  // A. Vendor Management Actions
  const handleAddVendor = (newVendor: Omit<Vendor, 'id' | 'createdAt' | 'updatedAt'>) => {
    // Check if code duplicate exists
    const duplicate = vendors.find(v => v.code.toUpperCase() === newVendor.code.toUpperCase());
    if (duplicate) {
      return { success: false, error: `Vendor registry code '${newVendor.code}' is already assigned.` };
    }

    const payload: Vendor = {
      ...newVendor,
      id: `V_REG_${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setVendors(prev => [payload, ...prev]);
    return { success: true };
  };

  const handleEditVendor = (updatedVendor: Vendor) => {
    const duplicate = vendors.find(v => v.code.toUpperCase() === updatedVendor.code.toUpperCase() && v.id !== updatedVendor.id);
    if (duplicate) {
      return { success: false, error: `Conflict: Code '${updatedVendor.code}' is active on another registration.` };
    }

    setVendors(prev => prev.map(v => v.id === updatedVendor.id ? { ...updatedVendor, updatedAt: new Date().toISOString() } : v));
    return { success: true };
  };

  const handleDeleteVendor = (id: string) => {
    setVendors(prev => prev.filter(v => v.id !== id));
    // Cascade delete vendor balance and tracking
    setNewMaterialTracking(prev => prev.filter(item => item.vendorId !== id));
    setBalanceBillEntries(prev => prev.filter(item => item.vendorId !== id));
  };

  // B. New Material Logistics Actions
  const handleAddNewMaterialLog = (newLog: Omit<NewMaterialTracking, 'id' | 'createdAt' | 'updatedAt'>) => {
    const payload: NewMaterialTracking = {
      ...newLog,
      id: `NMT_${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setNewMaterialTracking(prev => [payload, ...prev]);
  };

  const handleEditNewMaterialLog = (updatedLog: NewMaterialTracking) => {
    setNewMaterialTracking(prev => prev.map(item => item.id === updatedLog.id ? { ...updatedLog, updatedAt: new Date().toISOString() } : item));
  };

  const handleDeleteNewMaterialLog = (id: string) => {
    setNewMaterialTracking(prev => prev.filter(item => item.id !== id));
  };

  // C. Dismantled Scrap Actions
  const handleAddDismantledLog = (newLog: Omit<DismantledMaterialTracking, 'id' | 'createdAt' | 'updatedAt'>) => {
    const payload: DismantledMaterialTracking = {
      ...newLog,
      id: `DMT_${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setDismantledMaterialTracking(prev => [payload, ...prev]);
  };

  const handleEditDismantledLog = (updatedLog: DismantledMaterialTracking) => {
    setDismantledMaterialTracking(prev => prev.map(item => item.id === updatedLog.id ? { ...updatedLog, updatedAt: new Date().toISOString() } : item));
  };

  const handleDeleteDismantledLog = (id: string) => {
    setDismantledMaterialTracking(prev => prev.filter(item => item.id !== id));
  };

  // D. Financial Reconciliation Balance Billing Actions
  const handleAddBillEntry = (newBill: Omit<BalanceBillEntry, 'id' | 'createdAt' | 'updatedAt'>) => {
    const payload: BalanceBillEntry = {
      ...newBill,
      id: `BBE_${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setBalanceBillEntries(prev => [payload, ...prev]);
  };

  const handleEditBillEntry = (updatedBill: BalanceBillEntry) => {
    setBalanceBillEntries(prev => prev.map(item => item.id === updatedBill.id ? { ...updatedBill, updatedAt: new Date().toISOString() } : item));
  };

  const handleDeleteBillEntry = (id: string) => {
    setBalanceBillEntries(prev => prev.filter(item => item.id !== id));
  };

  if (needsAuth) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-6 bg-slate-900 text-white font-sans`}>
        {/* Decorative Grid Patterns */}
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-[#1a73e8]/10 rounded-full blur-3xl" />

        <div className="max-w-md w-full bg-slate-950/85 backdrop-blur-xl border border-slate-800 p-8 rounded-3xl shadow-2xl relative z-10 text-center space-y-6">
          {/* Logo Badge */}
          <div className="flex flex-col items-center">
            <div className="h-14 w-14 rounded-2xl bg-sky-500/10 flex items-center justify-center text-sky-400 border border-sky-500/20 shadow-lg mb-4">
              <Cloud className="h-6 w-6 animate-pulse text-[#1976D2]" />
            </div>
            <span className="text-[10px] font-extrabold tracking-widest text-sky-450 uppercase">Ministry of Power</span>
            <h1 className="text-sm font-black text-white mt-1 uppercase tracking-wider">RDSS Secure Cloud Database</h1>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-bold text-slate-300">Authorized Access Required</h2>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              In absolute compliance with the RDSS security directive, all contractor records, billing sheets, and logistics registries are stored securely in your private Google Drive file locker. No third-party servers.
            </p>
          </div>

          {/* Secure Highlights Checklist */}
          <div className="bg-slate-900/60 rounded-2xl border border-slate-800 p-4 text-left space-y-2.5">
            <div className="flex items-start gap-2.5">
              <span className="text-emerald-500 font-bold text-xs mt-0.5">✔</span>
              <div>
                <strong className="text-[11px] font-bold text-slate-350 block leading-none">Total Sovereignty</strong>
                <span className="text-[10px] text-slate-550 mt-1 block leading-normal">Your files remain fully owned and hosted within your personal Google ecosystem.</span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-emerald-500 font-bold text-xs mt-0.5">✔</span>
              <div>
                <strong className="text-[11px] font-bold text-slate-350 block leading-none">Automatic Real-Time Save</strong>
                <span className="text-[10px] text-slate-550 mt-1 block leading-normal">Operational registers will auto-upload to Drive every 2 seconds on edit.</span>
              </div>
            </div>
          </div>

          {/* Error Message */}
          {syncErrorMessage && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-[11px] p-3 rounded-xl flex items-start gap-2 text-left leading-relaxed">
              <span className="mt-0.5 font-bold shrink-0">⚠️</span>
              <span>{syncErrorMessage}</span>
            </div>
          )}

          {/* Google Sign-In Button */}
          <button
            id="gdrive-sign-in-button"
            type="button"
            onClick={handleGoogleLogin}
            disabled={isCloudLoading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 bg-white hover:bg-slate-100 text-slate-900 border border-transparent rounded-xl text-xs font-black shadow-lg transition-all transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer disabled:opacity-50"
          >
            {isCloudLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
            ) : (
              <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22c-.62-.63-1.01-1.39-1.18-2.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>Authorize secure Google Drive</span>
          </button>

          <p className="text-[10px] text-slate-500">
            Secure login verified by Google Identity Services & Firebase Auth.
          </p>

          <div className="pt-4 border-t border-slate-800/60 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleProceedLocalOffline}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 hover:bg-slate-800/40 text-slate-350 border border-slate-800 rounded-xl text-xs font-semibold shadow-xs hover:text-white transition-all cursor-pointer"
            >
              <span>Work Offline (Local Storage Mode)</span>
            </button>
            <p className="text-[9px] text-slate-500 leading-normal max-w-xs">
              Note: If Google Drive API returns 403 Forbidden because it is disabled in the cloud console, run in Offline mode to host data entirely inside your browser's secure cache.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isCloudLoading) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-6 bg-slate-900 text-white font-sans`}>
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />
        <div className="flex flex-col items-center space-y-4 relative z-10">
          <Loader2 className="h-10 w-10 text-[#1976D2] animate-spin" />
          <div className="text-center space-y-1">
            <h2 className="text-sm font-black tracking-wider uppercase">Loading Secure Database</h2>
            <p className="text-[10px] text-slate-400 animate-pulse">Establishing link & reading files from Google Drive...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="rdss-app-root" className="min-h-screen flex flex-col bg-slate-50 font-sans text-slate-800 relative overflow-hidden">
      {/* Structural Sidebar Rail */}
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        currentUser={currentUser}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
      />

      {/* Primary Workspace View Panel */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Consolidated Management Topbar Header */}
        <Topbar
          activePage={activePage}
          vendorCount={vendors.length}
          newMaterialsTrackingCount={newMaterialTracking.length}
          dismantledMaterialsTrackingCount={dismantledMaterialTracking.length}
          billingCount={balanceBillEntries.length}
          sidebarCollapsed={sidebarCollapsed}
          setSidebarCollapsed={setSidebarCollapsed}
          cloudStatus={cloudStatus}
          syncErrorMessage={syncErrorMessage}
        />

        {/* Scrollable Main Screen Canvas with extra padding-bottom for the Bottom Navigation Bar */}
        <main className="flex-1 overflow-y-auto px-8 py-8 pb-32 lg:pb-24">
          <div className="max-w-7xl mx-auto">
            {activePage === 'dashboard' && (
              <DashboardView
                vendors={vendors}
                newMaterialTracking={newMaterialTracking}
                dismantledMaterialTracking={dismantledMaterialTracking}
                balanceBillEntries={balanceBillEntries}
                onPageChange={setActivePage}
              />
            )}

            {activePage === 'vendors' && (
              <VendorManagementView
                vendors={vendors}
                currentUser={currentUser}
                onAddVendor={handleAddVendor}
                onEditVendor={handleEditVendor}
                onDeleteVendor={handleDeleteVendor}
              />
            )}

            {activePage === 'materials' && (
              <UnifiedMaterialsView
                newMaterialTracking={newMaterialTracking}
                dismantledMaterialTracking={dismantledMaterialTracking}
                vendors={vendors}
                currentUser={currentUser}
                onAddEntry={handleAddNewMaterialLog}
                onEditEntry={handleEditNewMaterialLog}
                onDeleteEntry={handleDeleteNewMaterialLog}
                onAddDismantled={handleAddDismantledLog}
                onEditDismantled={handleEditDismantledLog}
                onDeleteDismantled={handleDeleteDismantledLog}
              />
            )}

            {activePage === 'billing' && (
              <BalanceBillEntryView
                balanceBillEntries={balanceBillEntries}
                vendors={vendors}
                currentUser={currentUser}
                onAddBill={handleAddBillEntry}
                onEditBill={handleEditBillEntry}
                onDeleteBill={handleDeleteBillEntry}
              />
            )}

            {activePage === 'reports' && (
              <ReportsView
                vendors={vendors}
                newMaterialTracking={newMaterialTracking}
                dismantledMaterialTracking={dismantledMaterialTracking}
                balanceBillEntries={balanceBillEntries}
                currentUser={currentUser}
              />
            )}

            {activePage === 'settings' && (
              <SettingsView
                currentUser={currentUser}
                setCurrentUser={setCurrentUser}
                theme={theme}
                setTheme={setTheme}
                vendors={vendors}
                setVendors={setVendors}
                newMaterialTracking={newMaterialTracking}
                setNewMaterialTracking={setNewMaterialTracking}
                dismantledMaterialTracking={dismantledMaterialTracking}
                setDismantledMaterialTracking={setDismantledMaterialTracking}
                balanceBillEntries={balanceBillEntries}
                setBalanceBillEntries={setBalanceBillEntries}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
