import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  Lock,
  Mail,
  KeyRound,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  ShieldAlert,
  ArrowLeft,
  Eye,
  EyeOff,
  Database,
  Search,
  PlusCircle,
  Trash2,
  Loader2,
  ListChecks,
  RotateCcw,
  Check
} from 'lucide-react';
import { supabase } from './supabaseClient';

export default function AdminPortal({ onExitAdmin }) {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState('masterlist'); // 'masterlist' | 'negative'
  const [totalBusinessesCount, setTotalBusinessesCount] = useState(0);

  // Masterlist Importer State
  const [selectedFile, setSelectedFile] = useState(null);
  const [parsedRecords, setParsedRecords] = useState([]);
  const [parseError, setParseError] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Negative List Encoder & Filter State
  const [department, setDepartment] = useState('MENRO');
  const [negBusinessName, setNegBusinessName] = useState('');
  const [negOwnerName, setNegOwnerName] = useState('');
  const [negBarangay, setNegBarangay] = useState('');
  const [negRemarks, setNegRemarks] = useState('');
  const [negStatus, setNegStatus] = useState('Pending');
  const [isSavingNeg, setIsSavingNeg] = useState(false);
  const [negFeedback, setNegFeedback] = useState('');
  const [negativeRecords, setNegativeRecords] = useState([]);
  const [filterOffice, setFilterOffice] = useState('ALL');
  const [searchNegQuery, setSearchNegQuery] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
      if (session) {
        fetchNegativeList();
        fetchBusinessCount();
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        fetchNegativeList();
        fetchBusinessCount();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchBusinessCount = async () => {
    const { count } = await supabase
      .from('businesses')
      .select('*', { count: 'exact', head: true });
    if (typeof count === 'number') setTotalBusinessesCount(count);
  };

  const fetchNegativeList = async () => {
    const { data } = await supabase
      .from('negative_list')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setNegativeRecords(data);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      setLoginError(error.message || 'Invalid administrator credentials.');
    }
    setIsLoggingIn(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
  };

  // Smart Excel/CSV Parser (raw: false preserves formatted dates like 1/5/2026)
  const processSpreadsheetFile = (file) => {
    setParseError('');
    setSyncMessage('');
    setParsedRecords([]);

    if (!file) return;
    setSelectedFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json(worksheet, {
          header: 1,
          defval: '',
          raw: false
        });

        const headerRowIndex = rawRows.findIndex((row) =>
          row.some((cell) => String(cell).trim().toUpperCase() === 'BUSINESS NAME')
        );

        if (headerRowIndex === -1) {
          setParseError(
            'Could not find a "BUSINESS NAME" column header in the uploaded file.'
          );
          return;
        }

        const headers = rawRows[headerRowIndex].map((h) => String(h).trim().toUpperCase());
        const idxName = headers.findIndex((h) => h.includes('BUSINESS NAME'));
        const idxBrgy = headers.findIndex((h) => h.includes('BARANGAY'));
        const idxPlate = headers.findIndex((h) => h.includes('PLATE'));
        const idxSticker = headers.findIndex((h) => h.includes('STICKER'));
        const idxFsic = headers.findIndex((h) => h.includes('FSIC'));
        const idxOr = headers.findIndex((h) => h.includes('OR NO'));
        const idxStatus = headers.findIndex((h) => h === 'STATUS');
        const idxDate = headers.findIndex((h) => h.includes('DATE ISSUED'));

        const cleanData = [];
        for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
          const row = rawRows[i];
          const bName = String(row[idxName] || '').trim();
          const pNo = String(row[idxPlate] || '').trim();

          if (!bName || !pNo) continue;

          cleanData.push({
            business_name: bName,
            barangay: idxBrgy !== -1 ? String(row[idxBrgy] || '').trim() : '',
            plate_no: pNo,
            sticker_no: idxSticker !== -1 ? String(row[idxSticker] || '').trim() : '',
            fsic_no: idxFsic !== -1 ? String(row[idxFsic] || '').trim() : '',
            or_no: idxOr !== -1 ? String(row[idxOr] || '').trim() : '',
            status: idxStatus !== -1 ? String(row[idxStatus] || '').trim() : 'RENEWAL',
            date_issued: idxDate !== -1 ? String(row[idxDate] || '').trim() : ''
          });
        }

        if (cleanData.length === 0) {
          setParseError('No valid business rows with both Business Name and Plate No. were found.');
          return;
        }

        setParsedRecords(cleanData);
      } catch (err) {
        setParseError('Error reading spreadsheet. Please upload a valid .xlsx or .csv file.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSyncToSupabase = async () => {
    if (parsedRecords.length === 0) return;
    setIsSyncing(true);
    setParseError('');
    setSyncMessage('');

    try {
      const uniqueMap = new Map();
      parsedRecords.forEach((item) => {
        const key = `${item.business_name.toLowerCase()}__${item.plate_no.toLowerCase()}`;
        uniqueMap.set(key, item);
      });
      const deduped = Array.from(uniqueMap.values());

      const chunkSize = 500;
      for (let i = 0; i < deduped.length; i += chunkSize) {
        const chunk = deduped.slice(i, i + chunkSize);
        const { error } = await supabase
          .from('businesses')
          .upsert(chunk, { onConflict: 'business_name,plate_no' });

        if (error) throw error;
      }

      setSyncMessage(`Successfully synced ${deduped.length} business records to Supabase!`);
      fetchBusinessCount();
    } catch (err) {
      setParseError(err.message || 'Database sync failed.');
    } finally {
      setIsSyncing(false);
    }
  };

  // Bulk Excel/CSV Upload for a selected Department's Negative List
  const handleBulkNegativeUpload = (file) => {
    if (!file) return;
    setNegFeedback('');

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = new Uint8Array(event.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });

        const mapped = rows
          .map((r) => {
            const keys = Object.keys(r);
            const getVal = (patterns) => {
              const foundKey = keys.find((k) =>
                patterns.some((p) => k.trim().toLowerCase().includes(p))
              );
              return foundKey ? String(r[foundKey] || '').trim() : '';
            };

            const bName = getVal(['business name', 'establishment', 'name of owner']);
            const owner = getVal(['owner', 'name of owner']);
            const brgy = getVal(['barangay', 'address']);
            const remarks = getVal(['remarks', 'findings', 'violation']);
            const status = getVal(['status']) || 'Pending';

            if (!bName || !remarks) return null;

            return {
              department,
              business_name: bName,
              owner_name: owner !== bName ? owner : '',
              barangay: brgy,
              remarks,
              status,
              is_resolved: false
            };
          })
          .filter(Boolean);

        if (mapped.length === 0) {
          setNegFeedback(
            'Error: No valid rows found. Ensure columns include Business Name/Establishment and Remarks/Findings.'
          );
          return;
        }

        const { error } = await supabase.from('negative_list').insert(mapped);
        if (error) throw error;

        setNegFeedback(`Imported ${mapped.length} records into ${department} Negative List!`);
        fetchNegativeList();
      } catch (err) {
        setNegFeedback(`Bulk import error: ${err.message}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleAddNegativeEntry = async (e) => {
    e.preventDefault();
    setNegFeedback('');
    setIsSavingNeg(true);

    const { error } = await supabase.from('negative_list').insert([
      {
        department,
        business_name: negBusinessName.trim(),
        owner_name: negOwnerName.trim(),
        barangay: negBarangay.trim(),
        remarks: negRemarks.trim(),
        status: negStatus.trim() || 'Pending',
        is_resolved: false
      }
    ]);

    if (error) {
      setNegFeedback(`Error: ${error.message}`);
    } else {
      setNegFeedback(`Added "${negBusinessName}" to ${department} Negative List.`);
      setNegBusinessName('');
      setNegOwnerName('');
      setNegBarangay('');
      setNegRemarks('');
      setNegStatus('Pending');
      fetchNegativeList();
    }
    setIsSavingNeg(false);
  };

  const handleToggleResolved = async (item) => {
    await supabase
      .from('negative_list')
      .update({ is_resolved: !item.is_resolved })
      .eq('id', item.id);
    fetchNegativeList();
  };

  const handleDeleteNegativeEntry = async (id) => {
    await supabase.from('negative_list').delete().eq('id', id);
    fetchNegativeList();
  };

  const filteredNegativeRecords = negativeRecords.filter((item) => {
    const matchesOffice = filterOffice === 'ALL' || item.department === filterOffice;
    const q = searchNegQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      (item.business_name && item.business_name.toLowerCase().includes(q)) ||
      (item.owner_name && item.owner_name.toLowerCase().includes(q)) ||
      (item.remarks && item.remarks.toLowerCase().includes(q));
    return matchesOffice && matchesQuery;
  });

  if (authLoading) {
    return (
      <div className="min-h-[100dvh] w-full bg-slate-100 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-blue-900" />
      </div>
    );
  }

  // VIEW 1: ADMIN LOGIN
  if (!session) {
    return (
      <div className="min-h-[100dvh] w-full bg-slate-100 flex flex-col justify-center py-6 px-4 sm:px-6 lg:px-8">
        <div className="animate-page-enter max-w-md w-full mx-auto">
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-900 mb-5 py-1 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Public Verification Portal
          </button>

          <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
            <div className="bg-blue-950 px-5 sm:px-6 py-5 sm:py-6 text-white border-b-4 border-amber-500">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/10 rounded-lg border border-white/20 shrink-0">
                  <Lock className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <p className="text-[11px] sm:text-xs uppercase tracking-wider text-blue-200 font-semibold">
                    Restricted Access
                  </p>
                  <h2 className="text-base sm:text-lg font-bold">BPLO Staff & Admin Login</h2>
                </div>
              </div>
            </div>

            <form onSubmit={handleLogin} className="p-5 sm:p-8 space-y-4 sm:space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Admin Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 sm:top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@bplo.gov.ph"
                    className="w-full pl-10 pr-3.5 py-3 sm:py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-base sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 sm:top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-11 py-3 sm:py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-base sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 sm:top-2.5 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs leading-relaxed">
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full min-h-[48px] py-3 px-4 bg-blue-900 hover:bg-blue-800 text-white font-semibold text-sm sm:text-base rounded-lg shadow-sm transition cursor-pointer"
              >
                {isLoggingIn ? 'Signing in...' : 'Sign In to Admin Dashboard'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // VIEW 2: ADMIN DASHBOARD
  return (
    <div className="min-h-[100dvh] w-full bg-slate-50 text-slate-800 flex flex-col">
      <header className="w-full bg-slate-900 text-white border-b-4 border-amber-500 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-3.5 sm:py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-amber-500/20 p-2 rounded-lg border border-amber-400/30 shrink-0">
              <Database className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-400 font-bold truncate">
                BPLO Angat Database Console
              </span>
              <h1 className="text-sm sm:text-lg font-bold truncate">
                Masterlist & Negative List Manager
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Public View</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="animate-page-enter flex-1 max-w-6xl w-full mx-auto px-4 py-6 sm:py-8 space-y-6">
        {/* TABS */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('masterlist')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'masterlist'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              1. Masterlist Importer ({totalBusinessesCount} Live)
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('negative')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'negative'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <ListChecks className="w-4 h-4" />
              2. Negative List ({negativeRecords.filter((r) => !r.is_resolved).length} Active)
            </button>
          </div>
        </div>

        {/* TAB 1: EXCEL MASTERLIST IMPORTER */}
        {activeTab === 'masterlist' && (
          <div className="space-y-6">
            <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Upload Business Permit 2026 Masterlist
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Upload the official BPLO Excel file (<code>.xlsx</code> or <code>.csv</code>).
                  Automatically detects <code>BUSINESS NAME</code>, <code>BARANGAY</code>,{' '}
                  <code>PLATE NO</code>, <code>STICKER NO</code>, <code>STATUS</code>, and{' '}
                  <code>DATE ISSUED</code>.
                </p>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  processSpreadsheetFile(e.dataTransfer.files?.[0]);
                }}
                className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center transition ${
                  isDragging
                    ? 'border-blue-600 bg-blue-50/60'
                    : 'border-slate-300 bg-slate-50/60 hover:border-blue-500'
                }`}
              >
                <UploadCloud className="w-10 h-10 text-blue-800 mx-auto mb-3" />
                <p className="text-xs sm:text-sm font-semibold text-slate-800">
                  Drag and drop your Excel/CSV file here, or{' '}
                  <label className="text-blue-700 underline cursor-pointer hover:text-blue-900">
                    browse from device
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => processSpreadsheetFile(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </p>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-1">
                  Supports .xlsx, .xls, and .csv files
                </p>

                {selectedFile && (
                  <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-100 text-blue-900 text-xs font-semibold">
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>{selectedFile.name}</span>
                  </div>
                )}
              </div>

              {parseError && (
                <div className="mt-4 flex items-start gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}

              {syncMessage && (
                <div className="mt-4 flex items-start gap-2 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{syncMessage}</span>
                </div>
              )}
            </section>

            {parsedRecords.length > 0 && (
              <section className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-4 sm:px-6 py-4 bg-slate-100 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                      Extracted Masterlist ({parsedRecords.length} Businesses)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Previewing first 10 rows before saving to live database.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={handleSyncToSupabase}
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition cursor-pointer"
                  >
                    {isSyncing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Syncing to Supabase...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Upload & Sync to Live Database</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                        <th className="py-3 px-4">#</th>
                        <th className="py-3 px-4">Business Name</th>
                        <th className="py-3 px-4">Barangay</th>
                        <th className="py-3 px-4">Plate No.</th>
                        <th className="py-3 px-4">Sticker No.</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Date Issued</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {parsedRecords.slice(0, 10).map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 text-slate-400 font-mono">{idx + 1}</td>
                          <td className="py-2.5 px-4 font-semibold text-slate-900">
                            {row.business_name}
                          </td>
                          <td className="py-2.5 px-4">{row.barangay}</td>
                          <td className="py-2.5 px-4 font-mono">{row.plate_no}</td>
                          <td className="py-2.5 px-4 font-mono">{row.sticker_no}</td>
                          <td className="py-2.5 px-4">{row.status}</td>
                          <td className="py-2.5 px-4">{row.date_issued}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: NEGATIVE LIST ENCODER */}
        {activeTab === 'negative' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Encoder Form */}
            <div className="space-y-4 h-fit">
              <form
                onSubmit={handleAddNegativeEntry}
                className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">
                    Encode Negative Record
                  </h2>
                  <label className="text-xs font-semibold text-blue-700 hover:text-blue-900 underline cursor-pointer">
                    Bulk .XLSX/.CSV
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => handleBulkNegativeUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Department / Office <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  >
                    <option value="MENRO">MENRO (Environment)</option>
                    <option value="MHO">MHO (Municipal Health Office)</option>
                    <option value="OME">OME (Municipal Engineer)</option>
                    <option value="BFP">BFP (Bureau of Fire Protection)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Business / Establishment Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Marshall Poultry Farm 1 or All ALFAMART"
                    value={negBusinessName}
                    onChange={(e) => setNegBusinessName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Owner Name (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Ruben C. Tan"
                    value={negOwnerName}
                    onChange={(e) => setNegOwnerName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                      Barangay
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Sta. Cruz"
                      value={negBarangay}
                      onChange={(e) => setNegBarangay(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                      Status
                    </label>
                    <input
                      type="text"
                      placeholder="Pending / Closed"
                      value={negStatus}
                      onChange={(e) => setNegStatus(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Findings / Remarks <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    rows="3"
                    required
                    placeholder="e.g., Expired DP, PCO / Non-Payment of FSI Fee / No health card"
                    value={negRemarks}
                    onChange={(e) => setNegRemarks(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>

                {negFeedback && (
                  <p className="text-xs font-semibold text-blue-900 bg-blue-50 p-2.5 rounded-lg border border-blue-200">
                    {negFeedback}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSavingNeg}
                  className="w-full py-2.5 px-4 bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{isSavingNeg ? 'Saving...' : 'Save to Negative List'}</span>
                </button>
              </form>
            </div>

            {/* Encoded Negative List Table */}
            <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
              <div className="px-5 py-4 bg-slate-100 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-bold text-slate-900 text-sm">
                  Negative List Records ({filteredNegativeRecords.length})
                </h3>

                <div className="flex items-center gap-2">
                  <select
                    value={filterOffice}
                    onChange={(e) => setFilterOffice(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
                  >
                    <option value="ALL">All Offices</option>
                    <option value="MENRO">MENRO</option>
                    <option value="MHO">MHO</option>
                    <option value="OME">OME</option>
                    <option value="BFP">BFP</option>
                  </select>

                  <input
                    type="text"
                    placeholder="Search business or remarks..."
                    value={searchNegQuery}
                    onChange={(e) => setSearchNegQuery(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs w-44 sm:w-52"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-3 px-4">Office</th>
                      <th className="py-3 px-4">Business / Establishment</th>
                      <th className="py-3 px-4">Findings / Remarks</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredNegativeRecords.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="py-8 text-center text-slate-400">
                          No matching negative list entries found.
                        </td>
                      </tr>
                    ) : (
                      filteredNegativeRecords.map((item) => (
                        <tr
                          key={item.id}
                          className={
                            item.is_resolved ? 'bg-slate-50/70 opacity-60' : 'hover:bg-slate-50'
                          }
                        >
                          <td className="py-3 px-4 font-bold text-blue-900 align-top">
                            {item.department}
                            {item.is_resolved && (
                              <span className="block text-[10px] font-semibold text-emerald-700">
                                CLEARED
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 align-top">
                            <div className="font-semibold text-slate-900">
                              {item.business_name}
                            </div>
                            {item.owner_name && (
                              <div className="text-xs text-slate-500">
                                Owner: {item.owner_name}
                              </div>
                            )}
                            {item.barangay && (
                              <div className="text-[11px] text-slate-400">{item.barangay}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-red-800 align-top">{item.remarks}</td>
                          <td className="py-3 px-4 text-right align-top whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleResolved(item)}
                              className={`p-1.5 rounded transition cursor-pointer mr-1 ${
                                item.is_resolved
                                  ? 'text-amber-600 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                              title={
                                item.is_resolved ? 'Reopen Negative Hold' : 'Mark as Cleared'
                              }
                            >
                              {item.is_resolved ? (
                                <RotateCcw className="w-4 h-4" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNegativeEntry(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 transition cursor-pointer"
                              title="Delete Record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}