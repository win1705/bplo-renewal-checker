import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  Building2,
  MapPin,
  Hash,
  FileCheck2,
  ArrowLeft,
  ShieldCheck,
  XCircle,
  Loader2,
  Lock
} from 'lucide-react';
import { supabase } from './supabaseClient';
import AdminPortal from './AdminPortal';

// Auto-pad business plate number to 4 digits (e.g., "26-1" -> "26-0001")
const formatPlateNo = (value) => {
  const clean = String(value || '').trim().toUpperCase();
  const match = clean.match(/^(\d{2})-(\d{1,3})$/);
  if (match) {
    return `${match[1]}-${match[2].padStart(4, '0')}`;
  }
  return clean;
};

const OFFICES = [
  { code: 'MENRO', name: 'Municipal Environment & Natural Resources Office (MENRO)' },
  { code: 'MHO', name: 'Municipal Health Office (MHO)' },
  { code: 'OME', name: 'Office of the Municipal Engineer (OME)' },
  { code: 'BFP', name: 'Bureau of Fire Protection (BFP)' }
];

// Normalize business names para mag-match kahit may parentheses o punctuation differences
const normalizeText = (str) =>
  String(str || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Helper para tanggalin ang quotes, backticks, symbols, at extra spaces sa Masterlist matching
const normalizeName = (str) =>
  (str || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, ''); // Tinatanggal lahat ng symbols, hyphens, apostrophes, at spaces


    const maskBusinessName = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 2) return word[0] + '*';
      return word[0] + '*'.repeat(word.length - 2) + word[word.length - 1];
    })
    .join(' ');


const isNegativeMatch = (businessName, negItem) => {
  const normBiz = normalizeText(businessName);
  const normNegBiz = normalizeText(negItem.business_name);
  const normNegOwner = normalizeText(negItem.owner_name);

  if (!normBiz) return false;

  // 1. Exact normalized match sa business_name o owner_name
  if (normNegBiz && normBiz === normNegBiz) return true;
  if (normNegOwner && normBiz === normNegOwner) return true;

  // 2. Blanket entry match (e.g., "All ALFAMART" sa MHO negative list)
  if (normNegBiz.startsWith('all ')) {
    const brand = normNegBiz.slice(4).trim();
    if (brand.length >= 3) {
      const words = normBiz.split(' ');
      if (words.includes(brand) || normBiz.startsWith(brand)) {
        return true;
      }
    }
  }

  return false;
};

// ==================== ADMIN LOGIN COMPONENT ====================

function AdminLogin({ onLoginSuccess, onBack }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });

      if (error) throw error;
      if (!data?.session) {
        throw new Error('Failed to create admin session. Please try again.');
      }

      onLoginSuccess(data.session);
    } catch (err) {
      console.error('Admin login error:', err);
      setErrorMsg(err.message || 'Invalid email or password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-100 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="bg-blue-950 text-white px-6 py-6 border-b-4 border-amber-500 text-center">
          <div className="w-12 h-12 rounded-xl bg-blue-900 border border-blue-700 flex items-center justify-center mx-auto mb-3">
            <Lock className="w-6 h-6 text-amber-400" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-amber-400">
            BPLO Angat • Staff Portal
          </p>
          <h1 className="text-xl font-bold mt-1">Admin Sign In</h1>
          <p className="text-xs text-blue-200 mt-1">
            Authorized personnel only. Please sign in to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@bploangat.gov.ph"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 transition"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-sm font-semibold text-white transition disabled:opacity-60 cursor-pointer"
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            {isLoading ? 'Signing in...' : 'Sign In to Admin Portal'}
          </button>

          <button
            type="button"
            onClick={onBack}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Public Verification Portal
          </button>
        </form>
      </div>
    </div>
  );
}

// ==================== MAIN APP ====================

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => window.location.hash === '#admin'
  );
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [businessNameInput, setBusinessNameInput] = useState('');
  const [plateNoInput, setPlateNoInput] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [matchedBusiness, setMatchedBusiness] = useState(null);
  const [officeHits, setOfficeHits] = useState([]);

  const resultRef = useRef(null);

  // Supabase Auth Session Listener
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      if (mounted) {
        setSession(currentSession);
        setAuthReady(true);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        setSession(nextSession);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Listen to URL hash (#admin)
  useEffect(() => {
    const handleHashChange = () => {
      setIsAdminRoute(window.location.hash === '#admin');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleExitAdmin = () => {
    window.location.hash = '';
    setIsAdminRoute(false);
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
          localStorage.removeItem(key);
        }
      });
      setSession(null);
      window.location.hash = '';
      setIsAdminRoute(false);
    }
  };

  // ==================== AUTH-GUARDED ADMIN ROUTE ====================
  if (isAdminRoute) {
    if (!authReady) {
      return (
        <div className="min-h-[100dvh] bg-slate-100 flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-900" />
        </div>
      );
    }

    if (!session) {
      return (
        <AdminLogin
          onLoginSuccess={(newSession) => setSession(newSession)}
          onBack={handleExitAdmin}
        />
      );
    }

    return (
      <AdminPortal
        session={session}
        userEmail={session?.user?.email}
        onBack={handleExitAdmin}
        onExitAdmin={handleExitAdmin}
        onLogout={handleLogout}
      />
    );
  }

  // ==================== PUBLIC SEARCH ====================
  const handleSearch = async (e) => {
    e.preventDefault();
    setSearchError('');
    setMatchedBusiness(null);
    setOfficeHits([]);

    const cleanName = businessNameInput.trim();
    const cleanPlate = formatPlateNo(plateNoInput);

    if (!cleanName || !cleanPlate) {
      setSearchError('Please fill out both Registered Business Name and Plate Number.');
      return;
    }

    setIsSearching(true);

    try {
      // 1. Hanapin sa Masterlist gamit muna ang Plate No.
      const { data: plateMatches, error: bizError } = await supabase
        .from('businesses')
        .select('*')
        .ilike('plate_no', cleanPlate);

      if (bizError) throw bizError;

      // 2. I-compare ang normalized business name (ignored ang ' ` " - . , atbp.)
      const inputClean = normalizeName(cleanName);
      const bizData = (plateMatches || []).find(
        (row) => normalizeName(row.business_name) === inputClean
      );

            if (!bizData) {
        if (plateMatches && plateMatches.length > 0) {
          const hints = plateMatches
            .map((row) => maskBusinessName(row.business_name))
            .join(' / ');
          setSearchError(
            `Plate No. ${cleanPlate} was found, but the Business Name does not match. Hint: ${hints}. Please check the exact spelling on your official BPLO permit.`
          );
        } else {
          setSearchError(
            'No matching record found. Please verify that your Registered Business Name and Plate No. match your official BPLO permit.'
          );
        }
        setIsSearching(false);
        return;
      }


      // 3. Kunin ang active negative list records at i-apply ang smart matching
      const { data: activeNegatives, error: negError } = await supabase
        .from('negative_list')
        .select('*')
        .eq('is_resolved', false);

      if (negError) throw negError;

      const hits = (activeNegatives || []).filter((item) =>
        isNegativeMatch(bizData.business_name, item)
      );

      setMatchedBusiness(bizData);
      setOfficeHits(hits);

      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } catch (err) {
      setSearchError(err.message || 'Unable to verify business status right now.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleReset = () => {
    setMatchedBusiness(null);
    setOfficeHits([]);
    setSearchError('');
  };

  const hasDeficiencies = officeHits.length > 0;

  return (
    <div className="min-h-[100dvh] w-full bg-slate-100 text-slate-800 flex flex-col">
      {/* OFFICIAL LGU HEADER BAR */}
      <header className="w-full bg-blue-950 text-white border-b-4 border-amber-500 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-3.5 sm:py-4 flex items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <img
                src="/logos/angat-seal.png"
                alt="Bayan ng Angat Official Seal"
                className="w-12 h-12 sm:w-16 sm:h-16 object-contain drop-shadow-sm"
              />
              <img
                src="/logos/bplo-logo.png"
                alt="BPLO Angat Bulacan Logo"
                className="w-12 h-12 sm:w-16 sm:h-16 object-contain drop-shadow-sm"
              />
            </div>

            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-300 font-semibold truncate">
                Republic of the Philippines • Municipality of Angat, Bulacan
              </p>
              <h1 className="text-sm sm:text-lg font-bold tracking-tight leading-snug text-white">
                Business Permit &amp; Licensing Office (BPLO)
              </h1>
              <p className="text-[11px] sm:text-xs text-blue-200 truncate">
                Official Business Permit Renewal &amp; Clearance Verification Portal
              </p>
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-end">
            <img
              src="/logos/bagong-pilipinas.png"
              alt="Bagong Pilipinas"
              className="w-12 h-12 sm:w-16 sm:h-16 object-contain drop-shadow-md"
            />
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-4 sm:py-6">
        {!matchedBusiness ? (
          <div className="animate-page-enter bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8">
            <div className="mb-5 sm:mb-6">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Check Business Renewal Status
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Enter your registered <strong>Business Name</strong> and{' '}
                <strong>Plate Number</strong> to verify if your business is cleared for renewal or
                has pending office clearances.
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-2">
                Fields marked with <span className="text-red-600 font-bold">*</span> are required.
              </p>
            </div>

            <form onSubmit={handleSearch} className="space-y-4">
              <div>
                <label
                  htmlFor="businessName"
                  className="block text-sm font-semibold text-slate-700 mb-1.5"
                >
                  Registered Business Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="businessName"
                  type="text"
                  required
                  autoComplete="off"
                  placeholder="Enter registered business name"
                  value={businessNameInput}
                  onChange={(e) => setBusinessNameInput(e.target.value)}
                  className="w-full px-3.5 py-3 sm:py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-base sm:text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 transition"
                />
                <p className="text-[11px] sm:text-xs text-slate-500 mt-1.5">
                  Please enter the exact Registered Business Name and Plate No. printed on your
                  latest Mayor&apos;s Permit.
                </p>
              </div>

              <div>
                <label
                  htmlFor="plateNo"
                  className="block text-sm font-semibold text-slate-700 mb-1.5"
                >
                  Business Plate No. <span className="text-red-600">*</span>
                </label>
                <input
                  id="plateNo"
                  type="text"
                  required
                  autoComplete="off"
                  placeholder="Enter business plate number"
                  value={plateNoInput}
                  onChange={(e) => setPlateNoInput(e.target.value)}
                  className="w-full px-3.5 py-3 sm:py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-base sm:text-sm text-slate-900 uppercase placeholder:normal-case focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 transition"
                />
              </div>

              {searchError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm leading-relaxed">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <span>{searchError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSearching}
                className="w-full min-h-[48px] py-3 px-4 bg-blue-900 hover:bg-blue-800 disabled:bg-blue-400 text-white font-semibold text-sm sm:text-base rounded-lg shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isSearching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Record...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Verify Business Status</span>
                  </>
                )}
              </button>

              <p className="text-center text-[11px] sm:text-xs text-slate-500 pt-1 flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                <span>For privacy, records are only displayed when both fields match.</span>
              </p>
            </form>
          </div>
        ) : (
          /* VERIFICATION RESULT CARD */
          <div ref={resultRef} className="animate-page-enter space-y-5">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-900 hover:text-blue-700 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Check Another Business
            </button>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              {/* Status Banner */}
              <div
                className={`px-5 sm:px-7 py-5 border-b ${
                  hasDeficiencies
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {hasDeficiencies ? (
                    <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span
                      className={`inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-1.5 ${
                        hasDeficiencies
                          ? 'bg-amber-200/70 text-amber-900'
                          : 'bg-emerald-200/70 text-emerald-900'
                      }`}
                    >
                      {hasDeficiencies
                        ? 'Action Required • On Negative List'
                        : 'All Clearances Verified'}
                    </span>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                      {hasDeficiencies
                        ? 'Pending Office Clearance / Compliance Required'
                        : 'Cleared & Ready for Business Permit Renewal'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                      {hasDeficiencies
                        ? 'Please settle the pending requirements listed below at the respective municipal office before proceeding to BPLO renewal.'
                        : 'Your business has no negative findings across MENRO, MHO, Municipal Engineer, and BFP.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Business Details Grid */}
              <div className="p-5 sm:p-7 border-b border-slate-200 bg-slate-50/50">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Registered Establishment Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                  <div className="flex items-start gap-2.5">
                    <Building2 className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
                    <div>
                      <span className="block text-xs text-slate-500">Business Name</span>
                      <span className="font-bold text-slate-900">
                        {matchedBusiness.business_name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Hash className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
                    <div>
                      <span className="block text-xs text-slate-500">Plate No. / Sticker No.</span>
                      <span className="font-bold text-slate-900">
                        {matchedBusiness.plate_no}
                        {matchedBusiness.sticker_no
                          ? ` (Sticker: ${matchedBusiness.sticker_no})`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
                    <div>
                      <span className="block text-xs text-slate-500">Barangay</span>
                      <span className="font-semibold text-slate-800">
                        {matchedBusiness.barangay || 'Angat, Bulacan'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <FileCheck2 className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
                    <div>
                      <span className="block text-xs text-slate-500">
                        Previous Record / Date Issued
                      </span>
                      <span className="font-semibold text-slate-800">
                        {matchedBusiness.status || 'RENEWAL'}
                        {matchedBusiness.date_issued ? ` • ${matchedBusiness.date_issued}` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-Department Clearance Breakdown */}
              <div className="p-5 sm:p-7">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3.5">
                  Departmental Clearance Checklist
                </h3>

                <div className="space-y-3">
                  {OFFICES.map((office) => {
                    const hits = officeHits.filter((item) => item.department === office.code);
                    const hasHit = hits.length > 0;

                    return (
                      <div
                        key={office.code}
                        className={`p-3.5 sm:p-4 rounded-xl border ${
                          hasHit
                            ? 'bg-red-50/70 border-red-200'
                            : 'bg-emerald-50/40 border-emerald-200/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs sm:text-sm text-slate-900">
                            {office.name}
                          </span>
                          {hasHit ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 shrink-0">
                              <XCircle className="w-3.5 h-3.5" />
                              Pending / Hold
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Cleared
                            </span>
                          )}
                        </div>

                        {hasHit && (
                          <div className="mt-2 pt-2 border-t border-red-200/70 space-y-1.5 text-xs sm:text-sm text-red-900">
                            {hits.map((h, i) => (
                              <div key={h.id || i}>
                                <strong>Findings / Remarks:</strong> {h.remarks}
                                {h.status && h.status !== 'Pending'
                                  ? ` (Status: ${h.status})`
                                  : ''}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="w-full border-t border-slate-200 bg-white py-4 px-4 text-xs text-slate-500">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Business Permit and Licensing Office • Official Renewal Verification System</span>
          <button
            type="button"
            onClick={() => {
              window.location.hash = 'admin';
            }}
            className="text-slate-500 hover:text-blue-900 font-medium transition cursor-pointer"
          >
            BPLO Staff Portal
          </button>
        </div>
      </footer>
    </div>
  );
}
