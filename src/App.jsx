import React, { useState, useEffect } from 'react';
import {
  Search,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Building2,
  FileText,
  Lock,
  ArrowRight,
  ArrowLeft
} from 'lucide-react';
import AdminPortal from './AdminPortal';

// TEMPORARY MOCK DATA
const MOCK_BUSINESSES = [
  {
    permitNumber: 'BP-2026-00142',
    businessName: 'J&C MetalWorks Fabrication',
    isReadyForRenewal: false,
    lastUpdated: 'December 15, 2026',
    offices: [
      {
        id: 'bfp',
        name: 'Bureau of Fire Protection (BFP)',
        status: 'FLAGGED',
        summary: 'Expired Fire Safety Inspection Certificate',
        missingRequirements: [
          'Updated Fire Safety Inspection Certificate (FSIC)',
          'Fire Extinguisher Refill Receipt (2026)'
        ],
        actionRequired:
          'Visit the Municipal Fire Station with your previous FSIC and latest fire extinguisher inspection receipt for re-evaluation.'
      },
      {
        id: 'menro',
        name: 'Municipal Environment & Natural Resources Office (MENRO)',
        status: 'FLAGGED',
        summary: 'Pending Solid Waste Management Compliance',
        missingRequirements: [
          'Certificate of Attendance (Solid Waste Seminar)',
          'Hazardous/Metal Scrap Disposal Logbook'
        ],
        actionRequired:
          'Submit your updated scrap disposal logbook at the MENRO Window 2 and schedule a brief compliance verification.'
      },
      {
        id: 'cho',
        name: 'Municipal Health Office (Sanitary)',
        status: 'CLEARED',
        summary: 'All sanitary permits are up to date',
        missingRequirements: [],
        actionRequired: 'No action required. Cleared for renewal.'
      },
      {
        id: 'engineering',
        name: 'Office of the Municipal Engineer / Zoning',
        status: 'CLEARED',
        summary: 'Annual building & zoning inspection passed',
        missingRequirements: [],
        actionRequired: 'No action required. Cleared for renewal.'
      }
    ]
  },
  {
    permitNumber: 'BP-2026-00889',
    businessName: 'Sunrise General Merchandise',
    isReadyForRenewal: true,
    lastUpdated: 'December 15, 2026',
    offices: [
      {
        id: 'bfp',
        name: 'Bureau of Fire Protection (BFP)',
        status: 'CLEARED',
        summary: 'Valid FSIC on file',
        missingRequirements: [],
        actionRequired: 'No action required.'
      },
      {
        id: 'menro',
        name: 'Municipal Environment & Natural Resources Office (MENRO)',
        status: 'CLEARED',
        summary: 'Environmental clearance verified',
        missingRequirements: [],
        actionRequired: 'No action required.'
      },
      {
        id: 'cho',
        name: 'Municipal Health Office (Sanitary)',
        status: 'CLEARED',
        summary: 'Valid Sanitary Permit & Health Cards',
        missingRequirements: [],
        actionRequired: 'No action required.'
      }
    ]
  }
];

export default function App() {
  const [isAdminMode, setIsAdminMode] = useState(
    window.location.hash === '#admin'
  );
  const [businessNameInput, setBusinessNameInput] = useState('');
  const [permitNumberInput, setPermitNumberInput] = useState('');
  const [searchResult, setSearchResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedOfficeId, setExpandedOfficeId] = useState(null);

  useEffect(() => {
    const handleHashChange = () => {
      setIsAdminMode(window.location.hash === '#admin');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (isAdminMode) {
    return (
      <AdminPortal
        onExitAdmin={() => {
          window.location.hash = '';
          setIsAdminMode(false);
        }}
      />
    );
  }

  const handleSearch = (e) => {
    e.preventDefault();
    setErrorMsg('');
    setExpandedOfficeId(null);

    const cleanName = businessNameInput.trim().toLowerCase();
    const cleanPermit = permitNumberInput.trim().toLowerCase();

    if (!cleanName || !cleanPermit) {
      setErrorMsg('Please enter both your Business Name and Business Permit Number.');
      return;
    }

    const matchedBusiness = MOCK_BUSINESSES.find(
      (biz) =>
        biz.businessName.toLowerCase() === cleanName &&
        biz.permitNumber.toLowerCase() === cleanPermit
    );

    if (matchedBusiness) {
      setSearchResult(matchedBusiness);
      const firstFlagged = matchedBusiness.offices.find((o) => o.status === 'FLAGGED');
      if (firstFlagged) {
        setExpandedOfficeId(firstFlagged.id);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setErrorMsg(
        'No matching record found. Please verify that both the Business Name and Permit Number match your official certificate.'
      );
    }
  };

  const handleBackToSearch = () => {
    setSearchResult(null);
    setErrorMsg('');
    setExpandedOfficeId(null);
    setBusinessNameInput('');
    setPermitNumberInput('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

 const toggleOffice = (id, e) => {
  const isOpening = expandedOfficeId !== id;
  setExpandedOfficeId(isOpening ? id : null);
  if (isOpening && e?.currentTarget) {
    setTimeout(() => {
      e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  }
};

  const sortedOffices = searchResult
    ? [...searchResult.offices].sort((a, b) => {
        if (a.status === 'FLAGGED' && b.status !== 'FLAGGED') return -1;
        if (a.status !== 'FLAGGED' && b.status === 'FLAGGED') return 1;
        return 0;
      })
    : [];

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-800 flex flex-col">
      {/* OFFICIAL LGU HEADER BAR */}
      <header className="w-full bg-blue-950 text-white border-b-4 border-amber-500 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          {/* Left: Official Seals + LGU Title */}
          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
            {/* Official Seals Cluster */}
            <div className="flex items-center gap-1.5 sm:gap-2 bg-white/95 px-2.5 py-1.5 rounded-xl shadow-sm shrink-0">
              <img
                src="/logos/angat-seal.png"
                alt="Bayan ng Angat Official Seal"
                className="w-9 h-9 sm:w-11 sm:h-11 object-contain"
              />
              <div className="h-7 w-[1px] bg-slate-200" />
              <img
                src="/logos/bplo-logo.png"
                alt="BPLO Angat Bulacan Logo"
                className="w-9 h-9 sm:w-11 sm:h-11 object-contain"
              />
            </div>

            {/* Agency Title */}
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-300 font-semibold truncate">
                Republic of the Philippines • Municipality of Angat, Bulacan
              </p>
              <h1 className="text-sm sm:text-lg font-bold tracking-tight leading-snug text-white">
                Business Permit & Licensing Office (BPLO)
              </h1>
              <p className="text-[11px] sm:text-xs text-blue-200 truncate">
                Official Business Permit Renewal & Clearance Verification Portal
              </p>
            </div>
          </div>

          {/* Right: Bagong Pilipinas Logo + Admin Portal Trigger */}
          <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t border-white/10 sm:border-t-0 shrink-0">
            <div className="bg-white/95 px-2.5 py-1 rounded-lg shadow-sm flex items-center">
              <img
                src="/logos/bagong-pilipinas.png"
                alt="Bagong Pilipinas"
                className="h-8 sm:h-10 w-auto object-contain"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                window.location.hash = 'admin';
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-100 hover:text-white bg-white/10 hover:bg-white/20 px-3 py-2 rounded-lg border border-white/15 transition cursor-pointer"
              title="Staff CSV Import Portal"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>Admin</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 sm:py-8">
        {!searchResult ? (
          /* PAGE 1: MOBILE-FRIENDLY SEARCH VIEW */
          <section className="animate-page-enter bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-8 max-w-2xl mx-auto mt-1 sm:mt-4">
            <div className="mb-5 sm:mb-6">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Check Business Renewal Status
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Enter your registered <strong>Business Name</strong> and{' '}
                <strong>Business Permit Number</strong> to verify if your business is ready for
                renewal or has pending office clearances.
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
                  placeholder="e.g., J&C MetalWorks Fabrication"
                  value={businessNameInput}
                  onChange={(e) => setBusinessNameInput(e.target.value)}
                  className="w-full px-3.5 py-3 sm:py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-base sm:text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 transition"
                />
              </div>

              <div>
                <label
                  htmlFor="permitNumber"
                  className="block text-sm font-semibold text-slate-700 mb-1.5"
                >
                  Business Permit Number <span className="text-red-600">*</span>
                </label>
                <input
                  id="permitNumber"
                  type="text"
                  required
                  autoComplete="off"
                  placeholder="e.g., BP-2026-00142"
                  value={permitNumberInput}
                  onChange={(e) => setPermitNumberInput(e.target.value)}
                  className="w-full px-3.5 py-3 sm:py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-base sm:text-sm text-slate-900 uppercase placeholder:normal-case focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 transition"
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm leading-relaxed">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-2 space-y-4">
                <button
                  type="submit"
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-900 hover:bg-blue-800 active:bg-blue-950 text-white text-sm sm:text-base font-semibold rounded-lg shadow-sm transition cursor-pointer"
                >
                  <Search className="w-4 h-4 sm:w-5 sm:h-5" />
                  Verify Business Status
                </button>

                <p className="text-[11px] sm:text-xs text-slate-500 flex items-start sm:items-center justify-center gap-1.5 text-left sm:text-center leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    For privacy, records are only displayed when both fields match exactly.
                  </span>
                </p>
              </div>
            </form>
          </section>
        ) : (
          /* PAGE 2: MOBILE-FRIENDLY DEDICATED RESULTS VIEW */
          <section className="animate-page-enter space-y-4 sm:space-y-6">
            <div>
              <button
                type="button"
                onClick={handleBackToSearch}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center sm:justify-start gap-2 px-4 py-2.5 text-sm font-semibold text-blue-900 bg-white hover:bg-blue-50 active:bg-blue-100 border border-slate-300 rounded-lg shadow-xs transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Check Another Business
              </button>
            </div>

            {/* Overall Status Banner */}
            <div
              className={`rounded-xl border p-4 sm:p-6 shadow-sm ${
                searchResult.isReadyForRenewal
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-amber-50/80 border-amber-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                      {searchResult.permitNumber}
                    </span>
                    <span className="text-xs text-slate-500">
                      Updated: {searchResult.lastUpdated}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-2xl font-bold text-slate-900 mt-2 leading-snug">
                    {searchResult.businessName}
                  </h2>
                </div>

                {/* Full-width badge on mobile for high visibility */}
                <div
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-bold text-xs sm:text-sm shrink-0 ${
                    searchResult.isReadyForRenewal
                      ? 'bg-emerald-600 text-white'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {searchResult.isReadyForRenewal ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      READY FOR RENEWAL
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-5 h-5 shrink-0" />
                      HOLD / NEGATIVE LIST
                    </>
                  )}
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 mt-4 pt-3.5 border-t border-slate-200/70 leading-relaxed">
                {searchResult.isReadyForRenewal
                  ? 'All regulatory clearances are verified. You may proceed directly to the BPLO Assessment & Payment Window for your business permit renewal.'
                  : 'Your business has pending requirements or negative flags from the offices listed below. Tap each flagged office to view the missing documents you need to submit.'}
              </p>
            </div>

            {/* Clickable Offices List */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-100/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <h3 className="font-bold text-slate-800 text-xs sm:text-sm uppercase tracking-wide">
                  Department Clearances ({sortedOffices.length})
                </h3>
                <span className="text-[11px] sm:text-xs text-slate-500">
                  Tap an office below to view requirements
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {sortedOffices.map((office) => {
                  const isFlagged = office.status === 'FLAGGED';
                  const isExpanded = expandedOfficeId === office.id;

                  return (
                    <div key={office.id} className="transition">
                      <button
                        type="button"
                        onClick={(e) => toggleOffice(office.id, e)}
                        className={`w-full px-4 sm:px-6 py-4 text-left flex items-start sm:items-center justify-between gap-3 hover:bg-slate-50 active:bg-slate-100 transition cursor-pointer ${
                          isExpanded ? 'bg-slate-50' : ''
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          {isFlagged ? (
                            <div className="p-2 rounded-lg bg-red-100 text-red-700 shrink-0 mt-0.5">
                              <XCircle className="w-5 h-5" />
                            </div>
                          ) : (
                            <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0 mt-0.5">
                              <CheckCircle2 className="w-5 h-5" />
                            </div>
                          )}

                          <div className="min-w-0">
                            {/* Visible Mobile Status Pill above office title */}
                            <span
                              className={`inline-block sm:hidden text-[10px] font-bold px-2 py-0.5 rounded-full mb-1 ${
                                isFlagged
                                  ? 'bg-red-100 text-red-800 border border-red-200'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {isFlagged ? 'ACTION REQUIRED' : 'CLEARED'}
                            </span>

                            <h4 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">
                              {office.name}
                            </h4>
                            <p
                              className={`text-xs sm:text-sm mt-1 leading-relaxed ${
                                isFlagged ? 'text-red-700 font-medium' : 'text-slate-500'
                              }`}
                            >
                              {office.summary}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 mt-1 sm:mt-0">
                          <span
                            className={`hidden sm:inline-block text-xs font-bold px-2.5 py-1 rounded-full ${
                              isFlagged
                                ? 'bg-red-100 text-red-800 border border-red-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {isFlagged ? 'ACTION REQUIRED' : 'CLEARED'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-5 h-5 text-slate-500" />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-slate-500" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="animate-panel-expand px-4 sm:px-6 pb-5 pt-2 bg-slate-50/70 border-t border-slate-100">
                          {isFlagged ? (
                            <div className="ml-0 sm:ml-12 p-4 rounded-lg bg-white border border-red-200 space-y-4">
                              <div>
                                <h5 className="text-xs font-bold uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                                  <FileText className="w-4 h-4 shrink-0" />
                                  Missing / Lacking Requirements
                                </h5>
                                <ul className="mt-2.5 space-y-2">
                                  {office.missingRequirements.map((req, idx) => (
                                    <li
                                      key={idx}
                                      className="text-xs sm:text-sm text-slate-800 flex items-start gap-2 leading-relaxed"
                                    >
                                      <span className="text-red-600 font-bold">•</span>
                                      <span>{req}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <div className="pt-3 border-t border-slate-100">
                                <h5 className="text-xs font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                                  <ArrowRight className="w-4 h-4 shrink-0" />
                                  What You Need To Do / Submit
                                </h5>
                                <p className="text-xs sm:text-sm text-slate-700 mt-1.5 leading-relaxed">
                                  {office.actionRequired}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="ml-0 sm:ml-12 p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs sm:text-sm text-emerald-900 leading-relaxed">
                              {office.actionRequired}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Compact Single-Line Footer */}
      <footer className="bg-white border-t border-slate-200 py-3 mt-auto">
        <div className="max-w-4xl mx-auto px-3 flex flex-col sm:flex-row items-center justify-between gap-1 text-center text-[10px] sm:text-xs text-slate-500">
          <span className="leading-tight">
            Business Permits and Licensing Office • Official Renewal Verification System
          </span>
          <button
            type="button"
            onClick={() => {
              window.location.hash = 'admin';
              setIsAdminMode(true);
              window.scrollTo(0, 0);
            }}
            className="text-[10px] sm:text-xs text-slate-400 hover:text-blue-800 transition cursor-pointer"
          >
            BPLO Staff Portal
          </button>
        </div>
      </footer>
    </div>
  );
}