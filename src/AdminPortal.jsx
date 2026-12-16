import React, { useState } from 'react';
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
  Search
} from 'lucide-react';

const DEMO_ADMIN_EMAIL = 'admin@bplo.gov.ph';
const DEMO_ADMIN_PASS = 'BPLO2026!';

export default function AdminPortal({ onExitAdmin }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);

  const [selectedFile, setSelectedFile] = useState(null);
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvRows, setCsvRows] = useState([]);
  const [parseError, setParseError] = useState('');
  const [importSuccess, setImportSuccess] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const handleLogin = (e) => {
    e.preventDefault();
    setLoginError('');

    if (failedAttempts >= 5) {
      setLoginError('Too many failed attempts. Please wait before trying again.');
      return;
    }

    if (email.trim().toLowerCase() === DEMO_ADMIN_EMAIL && password === DEMO_ADMIN_PASS) {
      setIsAuthenticated(true);
      setFailedAttempts(0);
    } else {
      setFailedAttempts((prev) => prev + 1);
      setLoginError('Invalid administrator credentials. Access denied.');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setEmail('');
    setPassword('');
    setSelectedFile(null);
    setCsvHeaders([]);
    setCsvRows([]);
    setImportSuccess(false);
  };

  const processCSVFile = (file) => {
    setParseError('');
    setImportSuccess(false);

    if (!file) return;
    if (!file.name.endsWith('.csv')) {
      setParseError('Invalid file format. Please upload a valid .CSV file.');
      return;
    }

    setSelectedFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target.result;
        const lines = text
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0);

        if (lines.length < 2) {
          setParseError('The CSV file appears to be empty or has no data rows.');
          return;
        }

        const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
        const rows = lines.slice(1).map((line) => {
          const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
          const rowObj = {};
          headers.forEach((header, idx) => {
            rowObj[header] = values[idx] || '';
          });
          return rowObj;
        });

        setCsvHeaders(headers);
        setCsvRows(rows);
      } catch (err) {
        setParseError('Failed to read CSV structure. Please check the file encoding.');
      }
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    processCSVFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    processCSVFile(file);
  };

  const handleConfirmImport = () => {
    setImportSuccess(true);
  };

  // VIEW 1: ADMIN LOGIN SCREEN
  if (!isAuthenticated) {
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
                  Official Email Address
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
                className="w-full min-h-[48px] py-3 px-4 bg-blue-900 hover:bg-blue-800 text-white font-semibold text-sm sm:text-base rounded-lg shadow-sm transition cursor-pointer"
              >
                Sign In to Admin Dashboard
              </button>

              <div className="pt-3 border-t border-slate-100 text-center">
                <p className="text-[11px] text-slate-400">
                  Demo Login: <strong>admin@bplo.gov.ph</strong> / <strong>BPLO2026!</strong>
                </p>
              </div>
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
                BPLO Data Console
              </span>
              <h1 className="text-sm sm:text-lg font-bold truncate">
                CSV Masterlist Importer
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition cursor-pointer"
              title="Public View"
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

      <main className="animate-page-enter flex-1 max-w-6xl w-full mx-auto px-4 py-6 sm:py-8 space-y-5 sm:space-y-6">
        <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Upload Business Clearance Masterlist (.CSV)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
              Select or drag the exported CSV file from the BPLO system to inspect and sync
              records.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center transition ${
              isDragging
                ? 'border-blue-600 bg-blue-50/60'
                : 'border-slate-300 bg-slate-50/60 hover:border-blue-500'
            }`}
          >
            <UploadCloud className="w-9 h-9 sm:w-10 sm:h-10 text-blue-800 mx-auto mb-3" />
            <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed">
              Drag and drop your CSV file here, or{' '}
              <label className="text-blue-700 underline cursor-pointer hover:text-blue-900">
                browse from device
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </p>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-1">
              Supports standard UTF-8 Comma-Separated Values (.csv)
            </p>

            {selectedFile && (
              <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-100 text-blue-900 text-xs font-semibold max-w-full">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </span>
              </div>
            )}
          </div>

          {parseError && (
            <div className="mt-4 flex items-start gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}
        </section>

        {csvRows.length > 0 && (
          <section className="animate-page-enter bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-4 sm:px-6 py-4 bg-slate-100 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                  CSV Data Preview ({csvRows.length} Records)
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                  Showing up to the first 10 rows before database sync.
                </p>
              </div>

              <button
                type="button"
                onClick={handleConfirmImport}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirm & Sync to Database
              </button>
            </div>

            {importSuccess && (
              <div className="m-4 p-3.5 sm:p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-start gap-2.5 leading-relaxed">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Preview Validated!</strong> Ready to connect this {csvRows.length}-row
                  dataset to Supabase once final column mapping is confirmed.
                </span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                    <th className="py-3 px-3 sm:px-4 border-r border-slate-200">#</th>
                    {csvHeaders.map((header, idx) => (
                      <th key={idx} className="py-3 px-3 sm:px-4 whitespace-nowrap">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {csvRows.slice(0, 10).map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 sm:px-4 text-slate-400 font-mono border-r border-slate-200">
                        {rowIdx + 1}
                      </td>
                      {csvHeaders.map((header, colIdx) => (
                        <td
                          key={colIdx}
                          className="py-2.5 px-3 sm:px-4 text-slate-700 whitespace-nowrap max-w-[200px] sm:max-w-xs truncate"
                        >
                          {row[header] || <span className="text-slate-300">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}