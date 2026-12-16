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

// Temporary Admin Credentials for UI Testing (Papalitan ng Supabase Auth later)
const DEMO_ADMIN_EMAIL = 'admin@bplo.gov.ph';
const DEMO_ADMIN_PASS = 'BPLO2026!';

export default function AdminPortal({ onExitAdmin }) {
  // Auth States
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);

  // CSV Upload & Preview States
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

  // Basic CSV Parser for UI Preview (Papalitan ng PapaParse for complex CSVs later)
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
    // Placeholder para sa database upsert logic pag na-finalize na ang CSV columns
    setImportSuccess(true);
  };

  // VIEW 1: SECURE ADMIN LOGIN SCREEN
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full mx-auto">
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-900 mb-6 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Public Verification Portal
          </button>

          <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
            <div className="bg-blue-950 px-6 py-6 text-white border-b-4 border-amber-500">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/10 rounded-lg border border-white/20">
                  <Lock className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-blue-200 font-semibold">
                    Restricted Access
                  </p>
                  <h2 className="text-lg font-bold">BPLO Staff & Admin Login</h2>
                </div>
              </div>
            </div>

            <form onSubmit={handleLogin} className="p-6 sm:p-8 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Official Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@bplo.gov.ph"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-blue-900 hover:bg-blue-800 text-white font-semibold text-sm rounded-lg shadow-sm transition"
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

  // VIEW 2: AUTHENTICATED ADMIN DASHBOARD (CSV IMPORTER)
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      {/* Admin Header */}
      <header className="bg-slate-900 text-white border-b-4 border-amber-500 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-amber-500/20 p-2 rounded-lg border border-amber-400/30">
              <Database className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                BPLO Data Management Console
              </span>
              <h1 className="text-base sm:text-lg font-bold">
                Negative List & Renewal CSV Importer
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExitAdmin}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition"
            >
              <Search className="w-3.5 h-3.5" />
              Public View
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Admin Main Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Upload Box */}
        <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              Upload Business Clearance Masterlist (.CSV)
            </h2>
            <p className="text-sm text-slate-600">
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
            className={`border-2 border-dashed rounded-xl p-8 text-center transition ${
              isDragging
                ? 'border-blue-600 bg-blue-50/60'
                : 'border-slate-300 bg-slate-50/60 hover:border-blue-500'
            }`}
          >
            <UploadCloud className="w-10 h-10 text-blue-800 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-800">
              Drag and drop your CSV file here, or{' '}
              <label className="text-blue-700 underline cursor-pointer hover:text-blue-900">
                browse from computer
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supports standard UTF-8 Comma-Separated Values (.csv)
            </p>

            {selectedFile && (
              <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-100 text-blue-900 text-xs font-semibold">
                <FileSpreadsheet className="w-4 h-4" />
                <span>
                  {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </span>
              </div>
            )}
          </div>

          {parseError && (
            <div className="mt-4 flex items-center gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}
        </section>

        {/* CSV Data Preview Table */}
        {csvRows.length > 0 && (
          <section className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-100 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wide">
                  CSV Data Preview ({csvRows.length} Records Detected)
                </h3>
                <p className="text-xs text-slate-500">
                  Showing up to the first 10 rows for structure verification before database sync.
                </p>
              </div>

              <button
                type="button"
                onClick={handleConfirmImport}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirm & Sync to Database
              </button>
            </div>

            {importSuccess && (
              <div className="m-4 p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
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
                    <th className="py-3 px-4 border-r border-slate-200">#</th>
                    {csvHeaders.map((header, idx) => (
                      <th key={idx} className="py-3 px-4 whitespace-nowrap">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {csvRows.slice(0, 10).map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 text-slate-400 font-mono border-r border-slate-200">
                        {rowIdx + 1}
                      </td>
                      {csvHeaders.map((header, colIdx) => (
                        <td
                          key={colIdx}
                          className="py-2.5 px-4 text-slate-700 whitespace-nowrap max-w-xs truncate"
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