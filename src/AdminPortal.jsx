import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Building2,
  ShieldAlert,
  Upload,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  RefreshCw,
  Download,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  LogOut,
  ArrowLeft,
  Info,
  Loader2,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  XCircle,
  Clock,
  History,
  Printer,
  Eye,
} from 'lucide-react';
import { supabase } from './supabaseClient';

// Auto-pad business plate number to 4 digits (e.g., "26-1" -> "26-0001")
const formatPlateNo = (value) => {
  const clean = String(value || '').trim().toUpperCase();
  const match = clean.match(/^(\d{2})-(\d{1,3})$/);
  if (match) {
    return `${match[1]}-${match[2].padStart(4, '0')}`;
  }
  return clean;
};

const DEPARTMENTS = ['MENRO', 'MHO', 'OME', 'BFP', 'MPDO'];

const DEPARTMENT_OPTIONS = [
  {
    value: 'MENRO',
    label: 'Municipal Environment and Natural Resources Office (MENRO)',
  },
  {
    value: 'MHO',
    label: 'Municipal Health Office (MHO)',
  },
  {
    value: 'OME',
    label: 'Office of the Municipal Engineer (OME)',
  },
  {
    value: 'BFP',
    label: 'Bureau of Fire Protection (BFP)',
  },
  {
    value: 'MPDO',
    label: 'Municipal Planning and Development Office (MPDO)',
  },
];

const getDepartmentLabel = (code) => {
  const found = DEPARTMENT_OPTIONS.find(
    (d) => d.value === String(code || '').toUpperCase()
  );
  return found ? found.label : String(code || '—');
};

const DEFAULT_PERMIT_STATUSES = ['RENEWED', 'NEW', 'PENDING', 'RETIRED'];
const PAGE_SIZE = 25;
const FETCH_BATCH_SIZE = 1000;
const UPSERT_BATCH_SIZE = 400;

const EMPTY_BUSINESS_FORM = {
  business_name: '',
  plate_no: '',
  barangay: '',
  status: 'RENEWED',
  sticker_no: '',
  fsic_no: '',
  or_no: '',
  date_issued: '',
};

const EMPTY_NEGATIVE_FORM = {
  department: 'MENRO',
  business_name: '',
  owner_name: '',
  barangay: '',
  remarks: '',
};

// -------------------- Reusable Custom White Dropdown --------------------

function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Select option',
  className = '',
  buttonClassName = '',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 flex items-center justify-between gap-2 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 cursor-pointer ${buttonClassName}`}
      >
        <span className={`truncate ${selectedOption ? 'text-slate-900' : 'text-slate-400'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute z-40 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-2 transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="w-4 h-4 text-blue-900 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// -------------------- Normalization & Parsing Helpers --------------------

function normalizeText(value) {
  return String(value ?? '')
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripParentheses(value) {
  return normalizeText(String(value ?? '').replace(/\([^)]*\)/g, ' '));
}

function isBlanketEntry(name) {
  return /^ALL\s+.+/i.test(String(name ?? '').trim());
}

function getBlanketKeyword(name) {
  const cleaned = String(name ?? '')
    .trim()
    .replace(/^ALL\s+/i, '');
  return stripParentheses(cleaned);
}

function isRecordResolved(record) {
  if (!record) return false;
  if (record.is_resolved === true) return true;
  const st = String(record.status || '').toUpperCase();
  return st === 'RESOLVED' || st === 'CLEARED';
}

function normalizeHeaderKey(key) {
  return String(key ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickField(normalizedRow, aliases) {
  for (const alias of aliases) {
    const val = normalizedRow[alias];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function formatDateValue(value) {
  if (value === undefined || value === null || value === '') return '';

  if (typeof value === 'number' && XLSX?.SSF?.parse_date_code) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const mm = String(parsed.m).padStart(2, '0');
      const dd = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${mm}-${dd}`;
    }
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const dd = String(value.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  const str = String(value).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const slashMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slashMatch) {
    const [, m, d, y] = slashMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const dObj = new Date(str);
  if (!Number.isNaN(dObj.getTime())) {
    const yyyy = dObj.getFullYear();
    const mm = String(dObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dObj.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  return '';
}

function getFriendlyError(err, context = 'record') {
  if (!err) return `Failed to process ${context}.`;
  if (err.code === '23505') {
    return 'A business with the same Business Name and Plate No. already exists in the Masterlist.';
  }
  if (err.code === '42501') {
    return 'Permission denied (RLS policy). Please run the GRANT and RLS policy SQL for the authenticated role in Supabase.';
  }
  if (err.code === '22P02') {
    return 'Invalid input format (e.g., Date Issued). Please provide a valid date or leave it blank.';
  }
  return err.message || `Unexpected error while processing ${context}.`;
}

function sortBusinesses(list) {
  return [...list].sort((a, b) => {
    const nameDiff = String(a.business_name || '').localeCompare(
      String(b.business_name || ''),
      undefined,
      { sensitivity: 'base' }
    );
    if (nameDiff !== 0) return nameDiff;
    return String(a.plate_no || '').localeCompare(String(b.plate_no || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

function getBusinessKey(row) {
  return row.id !== undefined && row.id !== null
    ? `id:${row.id}`
    : `np:${row.business_name}__${row.plate_no}`;
}

function matchBusinessNameToNegative(businessName, negName) {
  const bStrict = normalizeText(businessName);
  const bLoose = stripParentheses(businessName);
  if (!bStrict || !negName) return false;

  if (isBlanketEntry(negName)) {
    const kw = getBlanketKeyword(negName);
    return kw.length >= 2 && bStrict.includes(kw);
  }

  const nStrict = normalizeText(negName);
  const nLoose = stripParentheses(negName);
  if (!nStrict) return false;

  if (bStrict === nStrict) return true;
  if (bLoose && nLoose && bLoose === nLoose) return true;
  return false;
}

// -------------------- Main Component --------------------

export default function AdminPortal({ session, userEmail, onLogout, onBack }) {
  const [activeTab, setActiveTab] = useState('masterlist');
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Core data from Supabase
  const [businesses, setBusinesses] = useState([]);
  const [negativeList, setNegativeList] = useState([]);
  const [totalVisits, setTotalVisits] = useState(0);

  // Toast / Alert feedback
  const [notice, setNotice] = useState(null);

  // Masterlist Directory controls
  const [showImporter, setShowImporter] = useState(false);
  const [showImportGuide, setShowImportGuide] = useState(true);
  const [isUploadingMaster, setIsUploadingMaster] = useState(false);
  const [masterImportReport, setMasterImportReport] = useState(null);
  const [lastMasterSync, setLastMasterSync] = useState(() => {
    try {
      const saved = localStorage.getItem('bplo_last_master_sync');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [importLogs, setImportLogs] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [historyTab, setHistoryTab] = useState('imports'); // 'imports' | 'audit'
  const [showImportLogsModal, setShowImportLogsModal] = useState(false);
  const [importConflictModal, setImportConflictModal] = useState(null);
  const [masterSearch, setMasterSearch] = useState('');
  const [barangayFilter, setBarangayFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  const formatSyncTimestamp = (isoString) => {
    if (!isoString) return 'No bulk sync recorded yet';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return 'Unknown date';
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  // Add / Edit Business Modal
  const [businessModalOpen, setBusinessModalOpen] = useState(false);
  const [editingBusiness, setEditingBusiness] = useState(null);
  const [businessForm, setBusinessForm] = useState(EMPTY_BUSINESS_FORM);
  const [isCustomStatus, setIsCustomStatus] = useState(false);
  const [customStatusText, setCustomStatusText] = useState('');
  const [businessFormError, setBusinessFormError] = useState('');
  const [isSavingBusiness, setIsSavingBusiness] = useState(false);
  const [showBarangayDropdown, setShowBarangayDropdown] = useState(false);

  // Negative List controls
  const [negativeForm, setNegativeForm] = useState(EMPTY_NEGATIVE_FORM);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSavingNegative, setIsSavingNegative] = useState(false);
  const [isUploadingNegative, setIsUploadingNegative] = useState(false);
  const [negSearch, setNegSearch] = useState('');
  const [negDeptFilter, setNegDeptFilter] = useState('ALL');
  const [negStatusFilter, setNegStatusFilter] = useState('ACTIVE');

  // Confirmation Modal for destructive/sensitive actions
  const [confirmModal, setConfirmModal] = useState(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState(false);

  const masterFileRef = useRef(null);
  const negFileRef = useRef(null);

  const adminLabel = userEmail || session?.user?.email || 'BPLO Admin';

  const showNotice = useCallback((type, text) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!notice || notice.type === 'error') return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  // -------------------- Data Fetching (Paginated) --------------------

  const fetchAllBusinesses = useCallback(async () => {
    let allRows = [];
    let from = 0;

    while (true) {
      const to = from + FETCH_BATCH_SIZE - 1;
      const { data, error } = await supabase
        .from('businesses')
        .select('*')
        .order('business_name', { ascending: true })
        .order('plate_no', { ascending: true })
        .range(from, to);

      if (error) throw error;
      if (!data || data.length === 0) break;

      allRows = allRows.concat(data);
      if (data.length < FETCH_BATCH_SIZE) break;
      from += FETCH_BATCH_SIZE;
    }

    return allRows;
  }, []);

  const fetchAllNegativeList = useCallback(async () => {
    let allRows = [];
    let from = 0;

    while (true) {
      const to = from + FETCH_BATCH_SIZE - 1;
      const { data, error } = await supabase
        .from('negative_list')
        .select('*')
        .order('id', { ascending: false })
        .range(from, to);

      if (error) throw error;
      if (!data || data.length === 0) break;

      allRows = allRows.concat(data);
      if (data.length < FETCH_BATCH_SIZE) break;
      from += FETCH_BATCH_SIZE;
    }

    return allRows;
  }, []);

  const fetchImportLogs = useCallback(async () => {
    const { data, error } = await supabase
      .from('import_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    return data || [];
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;
    return data || [];
  }, []);

  const fetchSiteVisits = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('site_stats')
        .select('total_visits')
        .eq('id', 1)
        .single();

      if (error) return 0;
      return data?.total_visits || 0;
    } catch {
      return 0;
    }
  }, []);

  const logAuditAction = useCallback(
    async ({ module, action, target_name, details }) => {
      try {
        const { data } = await supabase
          .from('audit_logs')
          .insert([
            {
              module,
              action,
              target_name: String(target_name || '').trim() || 'Unknown',
              details: details || '',
              performed_by: adminLabel,
            },
          ])
          .select();

        if (data && data.length > 0) {
          setAuditLogs((prev) => [data[0], ...prev].slice(0, 100));
        }
      } catch (err) {
        console.error('Audit log error:', err);
      }
    },
    [adminLabel]
  );

  const loadAllData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoadingData(true);
      }

      try {
        const [bizRows, negRows, logRows, auditRows, visitCount] = await Promise.all([
          fetchAllBusinesses(),
          fetchAllNegativeList(),
          fetchImportLogs(),
          fetchAuditLogs(),
          fetchSiteVisits(),
        ]);
        setBusinesses(sortBusinesses(bizRows));
        setNegativeList(negRows);
        setImportLogs(logRows);
        setAuditLogs(auditRows);
        setTotalVisits(visitCount);

        if (logRows.length > 0) {
          setLastMasterSync({
            timestamp: logRows[0].created_at,
            fileName: logRows[0].file_name,
            synced: logRows[0].synced_count,
          });
        }
      } catch (err) {
        console.error('AdminPortal load error:', err);
        showNotice('error', getFriendlyError(err, 'database records'));
      } finally {
        setIsLoadingData(false);
        setIsRefreshing(false);
      }
    },
    [fetchAllBusinesses, fetchAllNegativeList, fetchImportLogs, fetchAuditLogs, fetchSiteVisits, showNotice]
  );

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // -------------------- Derived Stats & Filtering --------------------

  const barangayOptions = useMemo(() => {
    const set = new Set();
    businesses.forEach((b) => {
      if (b.barangay && String(b.barangay).trim()) {
        set.add(String(b.barangay).trim().toUpperCase());
      }
    });
    return Array.from(set).sort();
  }, [businesses]);

  const statusOptions = useMemo(() => {
    const set = new Set(DEFAULT_PERMIT_STATUSES);
    businesses.forEach((b) => {
      if (b.status && String(b.status).trim()) {
        set.add(String(b.status).trim().toUpperCase());
      }
    });
    return Array.from(set).sort();
  }, [businesses]);

  const activeNegativeList = useMemo(
    () => negativeList.filter((r) => !isRecordResolved(r)),
    [negativeList]
  );

  const negDeptCounts = useMemo(() => {
    const counts = { ALL: 0 };
    DEPARTMENTS.forEach((d) => {
      counts[d] = 0;
    });

    negativeList.forEach((r) => {
      if (isRecordResolved(r)) return;
      counts.ALL += 1;
      const dept = String(r.department || '').toUpperCase();
      counts[dept] = (counts[dept] || 0) + 1;
    });

    return counts;
  }, [negativeList]);

  const statusCounts = useMemo(() => {
    const acc = { total: businesses.length, new: 0, renewal: 0, closed: 0 };
    businesses.forEach((b) => {
      const s = String(b.status || '').trim().toUpperCase();
      if (s === 'NEW') acc.new += 1;
      else if (s === 'RENEWAL' || s === 'RENEWED') acc.renewal += 1;
      else if (s === 'CLOSED' || s === 'RETIRED') acc.closed += 1;
    });
    return acc;
  }, [businesses]);

  const filteredBusinesses = useMemo(() => {
    const q = masterSearch.trim().toLowerCase();
    return businesses.filter((b) => {
      if (
        barangayFilter !== 'ALL' &&
        String(b.barangay || '').trim().toUpperCase() !== barangayFilter
      ) {
        return false;
      }
      if (
        statusFilter !== 'ALL' &&
        String(b.status || '').trim().toUpperCase() !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;

      return (
        String(b.business_name || '').toLowerCase().includes(q) ||
        String(b.plate_no || '').toLowerCase().includes(q) ||
        String(b.sticker_no || '').toLowerCase().includes(q) ||
        String(b.fsic_no || '').toLowerCase().includes(q) ||
        String(b.or_no || '').toLowerCase().includes(q) ||
        String(b.barangay || '').toLowerCase().includes(q)
      );
    });
  }, [businesses, masterSearch, barangayFilter, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [masterSearch, barangayFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredBusinesses.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedBusinesses = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBusinesses.slice(start, start + PAGE_SIZE);
  }, [filteredBusinesses, safePage]);

  const holdsByBusinessKey = useMemo(() => {
    const map = new Map();
    if (activeNegativeList.length === 0) return map;

    paginatedBusinesses.forEach((biz) => {
      const matchedDepts = new Set();
      activeNegativeList.forEach((neg) => {
        if (matchBusinessNameToNegative(biz.business_name, neg.business_name)) {
          matchedDepts.add(String(neg.department || 'HOLD').toUpperCase());
        }
      });
      if (matchedDepts.size > 0) {
        map.set(getBusinessKey(biz), Array.from(matchedDepts));
      }
    });
    return map;
  }, [paginatedBusinesses, activeNegativeList]);

  // -------------------- Negative List Cross-Check & Suggestions --------------------

  const autocompleteSuggestions = useMemo(() => {
    const raw = negativeForm.business_name.trim();
    if (!raw || raw.length < 2 || isBlanketEntry(raw)) return [];
    const normQuery = normalizeText(raw);
    if (!normQuery) return [];

    return businesses
      .filter((b) => {
        const bNorm = normalizeText(b.business_name);
        const bPlate = normalizeText(b.plate_no);
        return bNorm.includes(normQuery) || bPlate.includes(normQuery);
      })
      .slice(0, 8);
  }, [negativeForm.business_name, businesses]);

  const crossCheckInfo = useMemo(() => {
    const raw = negativeForm.business_name.trim();
    if (!raw) return null;

    const normInput = normalizeText(raw);
    const looseInput = stripParentheses(raw);
    const isBlanket = isBlanketEntry(raw);

    let matchedRecords = [];
    if (isBlanket) {
      const kw = getBlanketKeyword(raw);
      if (kw.length >= 2) {
        matchedRecords = businesses.filter((b) =>
          normalizeText(b.business_name).includes(kw)
        );
      }
    } else if (normInput) {
      const exact = businesses.filter(
        (b) =>
          normalizeText(b.business_name) === normInput ||
          (looseInput && stripParentheses(b.business_name) === looseInput)
      );
      if (exact.length > 0) {
        matchedRecords = exact;
      } else {
        matchedRecords = businesses.filter((b) =>
          normalizeText(b.business_name).includes(normInput)
        );
      }
    }

    const activeDuplicates = activeNegativeList.filter((neg) => {
      const negNorm = normalizeText(neg.business_name);
      return negNorm && negNorm === normInput;
    });

    const sameDeptDuplicate = activeDuplicates.find(
      (d) =>
        String(d.department || '').toUpperCase() ===
        String(negativeForm.department || '').toUpperCase()
    );

    const otherDeptDuplicates = Array.from(
      new Set(
        activeDuplicates
          .filter(
            (d) =>
              String(d.department || '').toUpperCase() !==
              String(negativeForm.department || '').toUpperCase()
          )
          .map((d) => String(d.department || '').toUpperCase())
      )
    );

    return {
      isBlanket,
      matchCount: matchedRecords.length,
      exactMatch: !isBlanket && matchedRecords.length > 0,
      sampleMatches: matchedRecords.slice(0, 3),
      sameDeptDuplicate,
      otherDeptDuplicates,
    };
  }, [negativeForm.business_name, negativeForm.department, businesses, activeNegativeList]);

  const filteredNegativeList = useMemo(() => {
    const q = negSearch.trim().toLowerCase();
    return negativeList.filter((r) => {
      const resolved = isRecordResolved(r);
      if (negStatusFilter === 'ACTIVE' && resolved) return false;
      if (negStatusFilter === 'RESOLVED' && !resolved) return false;
      if (
        negDeptFilter !== 'ALL' &&
        String(r.department || '').toUpperCase() !== negDeptFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.business_name || '').toLowerCase().includes(q) ||
        String(r.owner_name || '').toLowerCase().includes(q) ||
        String(r.barangay || '').toLowerCase().includes(q) ||
        String(r.remarks || '').toLowerCase().includes(q) ||
        String(r.department || '').toLowerCase().includes(q)
      );
    });
  }, [negativeList, negSearch, negDeptFilter, negStatusFilter]);

  // -------------------- Masterlist Add / Edit / Delete --------------------

  const openAddBusinessModal = () => {
    setEditingBusiness(null);
    setBusinessForm(EMPTY_BUSINESS_FORM);
    setIsCustomStatus(false);
    setCustomStatusText('');
    setBusinessFormError('');
    setShowBarangayDropdown(false);
    setBusinessModalOpen(true);
  };

  const openEditBusinessModal = (row) => {
    const currentStatus = String(row.status || 'RENEWED').trim().toUpperCase();
    const isStandard = DEFAULT_PERMIT_STATUSES.includes(currentStatus);

    setEditingBusiness(row);
    setBusinessForm({
      business_name: row.business_name || '',
      plate_no: row.plate_no || '',
      barangay: row.barangay || '',
      status: isStandard ? currentStatus : '__CUSTOM__',
      sticker_no: row.sticker_no || '',
      fsic_no: row.fsic_no || '',
      or_no: row.or_no || '',
      date_issued: formatDateValue(row.date_issued),
    });
    setIsCustomStatus(!isStandard);
    setCustomStatusText(isStandard ? '' : currentStatus);
    setBusinessFormError('');
    setShowBarangayDropdown(false);
    setBusinessModalOpen(true);
  };

  const handleSaveBusiness = async (e) => {
    e.preventDefault();
    setBusinessFormError('');

    const finalStatus = isCustomStatus
      ? customStatusText.trim().toUpperCase()
      : businessForm.status.trim().toUpperCase();

    if (isCustomStatus && !finalStatus) {
      setBusinessFormError('Please enter a custom Permit Status.');
      return;
    }

    const payload = {
      business_name: businessForm.business_name.trim(),
      plate_no: businessForm.plate_no.trim(),
      barangay: businessForm.barangay.trim(),
      status: finalStatus || 'RENEWED',
      sticker_no: businessForm.sticker_no.trim(),
      fsic_no: businessForm.fsic_no.trim(),
      or_no: businessForm.or_no.trim(),
      date_issued: businessForm.date_issued.trim() || null,
    };

    if (!payload.business_name || !payload.plate_no) {
      setBusinessFormError('Business Name and Business Plate No. are required.');
      return;
    }

    setIsSavingBusiness(true);
    try {
      if (editingBusiness) {
        let query = supabase.from('businesses').update(payload);
        if (editingBusiness.id !== undefined && editingBusiness.id !== null) {
          query = query.eq('id', editingBusiness.id);
        } else {
          query = query
            .eq('business_name', editingBusiness.business_name)
            .eq('plate_no', editingBusiness.plate_no);
        }

        const { data, error } = await query.select();
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error(
            'No record was updated. Please check the UPDATE RLS policy for the businesses table in Supabase.'
          );
        }

        const updatedRow = data[0];
        const targetKey = getBusinessKey(editingBusiness);
        setBusinesses((prev) =>
          sortBusinesses(
            prev.map((item) => (getBusinessKey(item) === targetKey ? updatedRow : item))
          )
        );

        const changes = [];
        if (
          String(editingBusiness.status || '').toUpperCase() !==
          String(updatedRow.status || '').toUpperCase()
        ) {
          changes.push(`Status: ${editingBusiness.status || '—'} → ${updatedRow.status}`);
        }
        if (String(editingBusiness.plate_no || '') !== String(updatedRow.plate_no || '')) {
          changes.push(`Plate: ${editingBusiness.plate_no || '—'} → ${updatedRow.plate_no}`);
        }
        if (String(editingBusiness.barangay || '') !== String(updatedRow.barangay || '')) {
          changes.push(`Brgy: ${editingBusiness.barangay || '—'} → ${updatedRow.barangay}`);
        }
        await logAuditAction({
          module: 'MASTERLIST',
          action: 'UPDATE',
          target_name: updatedRow.business_name,
          details:
            changes.length > 0
              ? changes.join(' | ')
              : `Updated record (Plate ${updatedRow.plate_no})`,
        });

        showNotice(
          'success',
          `Successfully updated "${updatedRow.business_name}" (Plate No. ${updatedRow.plate_no}).`
        );
      } else {
        const { data, error } = await supabase
          .from('businesses')
          .insert([payload])
          .select();

        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error(
            'Failed to save record. Please check the INSERT RLS policy for the businesses table in Supabase.'
          );
        }

        const insertedRow = data[0];
        setBusinesses((prev) => sortBusinesses([...prev, insertedRow]));

        await logAuditAction({
          module: 'MASTERLIST',
          action: 'CREATE',
          target_name: insertedRow.business_name,
          details: `Added Plate ${insertedRow.plate_no} • Status: ${insertedRow.status}`,
        });

        showNotice(
          'success',
          `Successfully added "${insertedRow.business_name}" to the Masterlist.`
        );
      }

      setBusinessModalOpen(false);
      setEditingBusiness(null);
      setBusinessForm(EMPTY_BUSINESS_FORM);
      setIsCustomStatus(false);
      setCustomStatusText('');
    } catch (err) {
      console.error('Save business error:', err);
      setBusinessFormError(getFriendlyError(err, 'business record'));
    } finally {
      setIsSavingBusiness(false);
    }
  };

  const requestDeleteBusiness = (row) => {
    setConfirmModal({
      title: 'Delete Business Record?',
      description: `Are you sure you want to delete "${row.business_name}" (Plate No: ${row.plate_no || 'N/A'}) from the Masterlist? This action cannot be undone.`,
      confirmLabel: 'Yes, Delete Record',
      variant: 'danger',
      onConfirm: async () => {
        let query = supabase.from('businesses').delete();
        if (row.id !== undefined && row.id !== null) {
          query = query.eq('id', row.id);
        } else {
          query = query
            .eq('business_name', row.business_name)
            .eq('plate_no', row.plate_no);
        }

        const { data, error } = await query.select();
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error(
            'No record was deleted. Please check the DELETE RLS policy for the businesses table in Supabase.'
          );
        }

        const targetKey = getBusinessKey(row);
        setBusinesses((prev) => prev.filter((item) => getBusinessKey(item) !== targetKey));

        await logAuditAction({
          module: 'MASTERLIST',
          action: 'DELETE',
          target_name: row.business_name,
          details: `Deleted record (Plate ${row.plate_no || 'N/A'})`,
        });

        showNotice('success', `Successfully deleted "${row.business_name}" from the Masterlist.`);
      },
    });
  };

  // -------------------- Masterlist Excel Bulk Import & Conflict Resolution --------------------

  const runMasterUpsert = async (
    rowsToSync,
    fileName,
    skippedCount,
    resolvedConflictsCount = 0
  ) => {
    setIsUploadingMaster(true);
    try {
      const cleanPayload = rowsToSync.map(({ _tempId, _include, _conflictTypes, ...rest }) => ({
        ...rest,
        plate_no: formatPlateNo(rest.plate_no),
      }));

      for (let i = 0; i < cleanPayload.length; i += UPSERT_BATCH_SIZE) {
        const batch = cleanPayload.slice(i, i + UPSERT_BATCH_SIZE);
        const { error } = await supabase
          .from('businesses')
          .upsert(batch, { onConflict: 'business_name,plate_no' });

        if (error) throw error;
      }

      const syncMeta = {
        timestamp: new Date().toISOString(),
        fileName,
        synced: cleanPayload.length,
      };
      setLastMasterSync(syncMeta);
      try {
        localStorage.setItem('bplo_last_master_sync', JSON.stringify(syncMeta));
      } catch {
        // ignore storage quota errors
      }

      await supabase.from('import_logs').insert([
        {
          file_name: fileName,
          synced_count: cleanPayload.length,
          skipped_count: skippedCount,
          conflicts_resolved: resolvedConflictsCount,
          uploaded_by: adminLabel,
        },
      ]);

      await loadAllData({ silent: true });
      setMasterImportReport({
        synced: cleanPayload.length,
        skipped: skippedCount,
        conflicts: resolvedConflictsCount,
        fileName,
      });

      setImportConflictModal(null);
      showNotice(
        'success',
        `Successfully synced ${cleanPayload.length.toLocaleString()} records from "${fileName}".`
      );
    } catch (err) {
      console.error('Masterlist import error:', err);
      showNotice('error', getFriendlyError(err, 'Masterlist import'));
    } finally {
      setIsUploadingMaster(false);
    }
  };

  const updateConflictRow = (tempId, patch) => {
    setImportConflictModal((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        allRows: prev.allRows.map((row) =>
          row._tempId === tempId ? { ...row, ...patch } : row
        ),
      };
    });
  };

  const handleMasterlistUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploadingMaster(true);
    setMasterImportReport(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

      if (!rawRows.length) {
        throw new Error('The selected Excel/CSV file is empty.');
      }

      const dedupeMap = new Map();
      const plateCounts = new Map();
      const stickerCounts = new Map();
      let skipped = 0;

      rawRows.forEach((raw) => {
        const normalizedRow = {};
        Object.keys(raw).forEach((k) => {
          normalizedRow[normalizeHeaderKey(k)] = raw[k];
        });

        const businessName = pickField(normalizedRow, [
          'businessname',
          'registeredbusinessname',
          'tradename',
          'nameofbusiness',
          'establishment',
          'name',
        ]);
        const plateNo = pickField(normalizedRow, [
          'plateno',
          'platenumber',
          'businessplateno',
          'businessplatenumber',
          'plate',
          'permitno',
        ]);

        if (!businessName || !plateNo) {
          skipped += 1;
          return;
        }

        const dateRaw = pickField(normalizedRow, [
          'dateissued',
          'issueddate',
          'date',
          'paymentdate',
          'ordate',
        ]);
        const stickerNo = pickField(normalizedRow, ['stickerno', 'stickernumber', 'sticker']);

        const record = {
          business_name: businessName,
          plate_no: formatPlateNo(plateNo),
          barangay: pickField(normalizedRow, ['barangay', 'brgy', 'address']),
          sticker_no: stickerNo,
          fsic_no: pickField(normalizedRow, ['fsicno', 'fsicnumber', 'fsic']),
          or_no: pickField(normalizedRow, ['orno', 'ornumber', 'officialreceipt', 'or']),
          status: pickField(normalizedRow, ['status', 'permitstatus', 'type']) || 'RENEWED',
          date_issued: formatDateValue(dateRaw) || null,
        };

        const plateKey = record.plate_no.toUpperCase();
        plateCounts.set(plateKey, (plateCounts.get(plateKey) || 0) + 1);

        if (stickerNo) {
          const stickerKey = stickerNo.toUpperCase();
          stickerCounts.set(stickerKey, (stickerCounts.get(stickerKey) || 0) + 1);
        }

        const key = `${businessName.toUpperCase()}|||${plateKey}`;
        dedupeMap.set(key, record);
      });

      const cleanRows = Array.from(dedupeMap.values()).map((row, idx) => {
        const conflicts = [];
        if ((plateCounts.get(row.plate_no.toUpperCase()) || 0) > 1) {
          conflicts.push('PLATE');
        }
        if (row.sticker_no && (stickerCounts.get(row.sticker_no.toUpperCase()) || 0) > 1) {
          conflicts.push('STICKER');
        }
        return {
          ...row,
          _tempId: idx,
          _include: true,
          _conflictTypes: conflicts,
        };
      });

      if (!cleanRows.length) {
        throw new Error(
          'No valid rows found. Please ensure the file has Business Name and Plate No. columns.'
        );
      }

      const conflictRows = cleanRows.filter((r) => r._conflictTypes.length > 0);

      if (conflictRows.length > 0) {
        setIsUploadingMaster(false);
        setImportConflictModal({
          fileName: file.name,
          skipped,
          allRows: cleanRows,
        });
        return;
      }

      await runMasterUpsert(cleanRows, file.name, skipped, 0);
    } catch (err) {
      console.error('Masterlist import error:', err);
      showNotice('error', getFriendlyError(err, 'Masterlist import'));
      setIsUploadingMaster(false);
    }
  };

  // -------------------- Export Masterlist (.xlsx) --------------------

  const handleExportMasterlist = () => {
    const exportRows = filteredBusinesses.map((b) => ({
      'Business Name': b.business_name || '',
      'Plate No.': b.plate_no || '',
      Barangay: b.barangay || '',
      Status: b.status || '',
      'Sticker No.': b.sticker_no || '',
      'FSIC No.': b.fsic_no || '',
      'OR No.': b.or_no || '',
      'Date Issued': formatDateValue(b.date_issued) || '',
    }));

    const safePart = (str) =>
      String(str || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');

    const nameParts = ['BPLO_MASTERLIST_2026'];
    if (barangayFilter !== 'ALL') nameParts.push(safePart(barangayFilter));
    if (statusFilter !== 'ALL') nameParts.push(safePart(statusFilter));
    if (barangayFilter === 'ALL' && statusFilter === 'ALL') {
      nameParts.push(new Date().toISOString().slice(0, 10));
    }

    const fileName = `${nameParts.join('_')}.xlsx`;
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Masterlist');
    XLSX.writeFile(wb, fileName);

    showNotice(
      'success',
      `Exported ${exportRows.length.toLocaleString()} record(s) to ${fileName}.`
    );
  };

  // -------------------- Printable Summary Report --------------------

  const handlePrintSummaryReport = () => {
    const generatedAt = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });

    const brgyMap = new Map();
    businesses.forEach((b) => {
      const brgy = String(b.barangay || 'UNSPECIFIED').trim().toUpperCase();
      const s = String(b.status || '').trim().toUpperCase();
      const entry = brgyMap.get(brgy) || { brgy, total: 0, new: 0, renewal: 0, closed: 0 };
      entry.total += 1;
      if (s === 'NEW') entry.new += 1;
      else if (s === 'RENEWAL' || s === 'RENEWED') entry.renewal += 1;
      else if (s === 'CLOSED' || s === 'RETIRED') entry.closed += 1;
      brgyMap.set(brgy, entry);
    });

    const brgyRows = Array.from(brgyMap.values()).sort((a, b) =>
      a.brgy.localeCompare(b.brgy)
    );

    const brgyTableHtml = brgyRows
      .map(
        (r) => `
        <tr>
          <td>${r.brgy}</td>
          <td style="text-align:right;font-weight:600;">${r.total.toLocaleString()}</td>
          <td style="text-align:right;">${r.new.toLocaleString()}</td>
          <td style="text-align:right;">${r.renewal.toLocaleString()}</td>
          <td style="text-align:right;">${r.closed.toLocaleString()}</td>
        </tr>`
      )
      .join('');

    const deptRowsHtml = DEPARTMENTS.map(
      (dept) => `
      <tr>
        <td><strong>${dept}</strong> — ${getDepartmentLabel(dept)}</td>
        <td style="text-align:right;font-weight:600;">${(negDeptCounts[dept] || 0).toLocaleString()}</td>
      </tr>`
    ).join('');

    const lastSyncText = lastMasterSync
      ? `${formatSyncTimestamp(lastMasterSync.timestamp)}${
          lastMasterSync.fileName ? ` (${lastMasterSync.fileName})` : ''
        }`
      : 'No bulk sync recorded yet';

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>BPLO Angat 2026 — Summary Report</title>
          <style>
            * { box-sizing: border-box; }
            body {
              font-family: Arial, Helvetica, sans-serif;
              color: #0f172a;
              margin: 24px;
              font-size: 12px;
              line-height: 1.4;
            }
            .header {
              border-bottom: 3px solid #172554;
              padding-bottom: 12px;
              margin-bottom: 18px;
            }
            .header .eyebrow {
              font-size: 10px;
              text-transform: uppercase;
              letter-spacing: 0.08em;
              color: #b45309;
              font-weight: 700;
              margin: 0 0 4px 0;
            }
            .header h1 {
              margin: 0;
              font-size: 20px;
              color: #172554;
            }
            .meta {
              margin-top: 6px;
              font-size: 11px;
              color: #475569;
            }
            .kpi-grid {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 10px;
              margin-bottom: 18px;
            }
            .kpi {
              border: 1px solid #cbd5e1;
              border-radius: 8px;
              padding: 10px 12px;
              background: #f8fafc;
            }
            .kpi .label {
              font-size: 10px;
              text-transform: uppercase;
              color: #64748b;
              font-weight: 700;
            }
            .kpi .value {
              font-size: 22px;
              font-weight: 700;
              margin-top: 2px;
              color: #0f172a;
            }
            h2 {
              font-size: 13px;
              color: #172554;
              margin: 18px 0 8px 0;
              border-left: 3px solid #172554;
              padding-left: 8px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              font-size: 11px;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 6px 8px;
            }
            th {
              background: #e2e8f0;
              text-align: left;
              font-weight: 700;
            }
            .footer {
              margin-top: 22px;
              font-size: 10px;
              color: #64748b;
              border-top: 1px solid #cbd5e1;
              padding-top: 8px;
            }
            @media print {
              body { margin: 12mm; }
              .kpi { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <p class="eyebrow">Municipality of Angat, Bulacan • BPLO</p>
            <h1>2026 Business Permit Masterlist &amp; Negative List Summary</h1>
            <div class="meta">
              <strong>Generated:</strong> ${generatedAt} &nbsp;|&nbsp;
              <strong>Prepared by:</strong> ${adminLabel} &nbsp;|&nbsp;
              <strong>Last Bulk Import:</strong> ${lastSyncText}
            </div>
          </div>

          <div class="kpi-grid">
            <div class="kpi">
              <div class="label">Total Records</div>
              <div class="value">${statusCounts.total.toLocaleString()}</div>
            </div>
            <div class="kpi">
              <div class="label">New</div>
              <div class="value">${statusCounts.new.toLocaleString()}</div>
            </div>
            <div class="kpi">
              <div class="label">Renewal</div>
              <div class="value">${statusCounts.renewal.toLocaleString()}</div>
            </div>
            <div class="kpi">
              <div class="label">Closed / Retired</div>
              <div class="value">${statusCounts.closed.toLocaleString()}</div>
            </div>
          </div>

          <h2>Active Negative List Holds by Department (Total: ${negDeptCounts.ALL.toLocaleString()})</h2>
          <table>
            <thead>
              <tr>
                <th>Department</th>
                <th style="text-align:right;width:120px;">Active Holds</th>
              </tr>
            </thead>
            <tbody>
              ${deptRowsHtml}
            </tbody>
          </table>

          <h2>Masterlist Breakdown by Barangay</h2>
          <table>
            <thead>
              <tr>
                <th>Barangay</th>
                <th style="text-align:right;">Total</th>
                <th style="text-align:right;">New</th>
                <th style="text-align:right;">Renewal</th>
                <th style="text-align:right;">Closed</th>
              </tr>
            </thead>
            <tbody>
              ${brgyTableHtml}
            </tbody>
          </table>

          <div class="footer">
            BPLO Angat 2026 Admin Management Console — Official Summary Report
          </div>
        </body>
      </html>
    `;

    const printWin = window.open('', '_blank', 'width=900,height=700');
    if (!printWin) {
      showNotice(
        'warning',
        'Pop-up blocked. Please allow pop-ups for this site to print the report.'
      );
      return;
    }
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  // -------------------- Negative List CRUD & Bulk Upload --------------------

  const handleSelectSuggestion = (biz) => {
    setNegativeForm((prev) => ({
      ...prev,
      business_name: biz.business_name || '',
      barangay: biz.barangay || prev.barangay,
    }));
    setShowSuggestions(false);
  };

  const handleAddNegativeRecord = async (e) => {
    e.preventDefault();
    const businessName = negativeForm.business_name.trim();
    if (!businessName) {
      showNotice('warning', 'Please enter a Business Name or Blanket Rule (e.g., All ALFAMART).');
      return;
    }

    setIsSavingNegative(true);
    try {
      const payload = {
        department: negativeForm.department,
        business_name: businessName,
        owner_name: negativeForm.owner_name.trim(),
        barangay: negativeForm.barangay.trim(),
        remarks: negativeForm.remarks.trim(),
        status: 'ACTIVE',
        is_resolved: false,
      };

      const { data, error } = await supabase
        .from('negative_list')
        .insert([payload])
        .select();

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error(
          'Failed to save record. Please check the INSERT RLS policy for the negative_list table.'
        );
      }

      setNegativeList((prev) => [data[0], ...prev]);
      setNegativeForm((prev) => ({
        ...EMPTY_NEGATIVE_FORM,
        department: prev.department,
      }));

      await logAuditAction({
        module: 'NEGATIVE_LIST',
        action: 'CREATE',
        target_name: businessName,
        details: `${payload.department} Hold${payload.remarks ? ` • Remarks: ${payload.remarks}` : ''}`,
      });

      showNotice(
        'success',
        `Added Negative List hold for "${businessName}" (${payload.department}).`
      );
    } catch (err) {
      console.error('Add negative record error:', err);
      showNotice('error', getFriendlyError(err, 'Negative List record'));
    } finally {
      setIsSavingNegative(false);
    }
  };

  const handleNegativeUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploadingNegative(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

      const cleanRows = [];
      rawRows.forEach((raw) => {
        const normalizedRow = {};
        Object.keys(raw).forEach((k) => {
          normalizedRow[normalizeHeaderKey(k)] = raw[k];
        });

        const businessName = pickField(normalizedRow, [
          'businessname',
          'establishment',
          'tradename',
          'name',
        ]);
        if (!businessName) return;

        const deptRaw = pickField(normalizedRow, [
          'department',
          'office',
          'dept',
          'agency',
        ]).toUpperCase();
        const department = DEPARTMENTS.includes(deptRaw)
        ? deptRaw
        : negativeForm.department || 'MENRO';

        cleanRows.push({
          department,
          business_name: businessName,
          owner_name: pickField(normalizedRow, ['ownername', 'owner', 'taxpayer']),
          barangay: pickField(normalizedRow, ['barangay', 'brgy', 'address']),
          remarks: pickField(normalizedRow, [
            'remarks',
            'reason',
            'violation',
            'deficiency',
            'notes',
          ]),
          status: 'ACTIVE',
          is_resolved: false,
        });
      });

      if (!cleanRows.length) {
        throw new Error('No valid rows found in the Negative List file.');
      }

      for (let i = 0; i < cleanRows.length; i += UPSERT_BATCH_SIZE) {
        const batch = cleanRows.slice(i, i + UPSERT_BATCH_SIZE);
        const { error } = await supabase.from('negative_list').insert(batch);
        if (error) throw error;
      }

            for (let i = 0; i < cleanRows.length; i += UPSERT_BATCH_SIZE) {
        const batch = cleanRows.slice(i, i + UPSERT_BATCH_SIZE);
        const { error } = await supabase.from('negative_list').insert(batch);
        if (error) throw error;
      }

      // Idagdag ito para lumabas sa Bulk Imports tab
      await supabase.from('import_logs').insert([
        {
          file_name: `[NEG LIST] ${file.name}`,
          synced_count: cleanRows.length,
          skipped_count: rawRows.length - cleanRows.length,
          conflicts_resolved: 0,
          uploaded_by: adminLabel,
        },
      ]);

      await loadAllData({ silent: true });
      showNotice('success', `Successfully uploaded ${cleanRows.length} Negative List entries.`);
    } catch (err) {
      console.error('Negative bulk upload error:', err);
      showNotice('error', getFriendlyError(err, 'Negative List upload'));
    } finally {
      setIsUploadingNegative(false);
    }
  };

  const requestResolveNegative = (row) => {
    setConfirmModal({
      title: 'Clear / Resolve Hold?',
      description: `Mark the hold for "${row.business_name}" from ${row.department} as cleared/resolved? It will no longer appear as an active blocker on the public verification portal.`,
      confirmLabel: 'Mark as Cleared',
      variant: 'success',
      onConfirm: async () => {
        const { data, error } = await supabase
          .from('negative_list')
          .update({ is_resolved: true, status: 'RESOLVED' })
          .eq('id', row.id)
          .select();

        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('No record was updated. Please check the UPDATE RLS policy for negative_list.');
        }

        setNegativeList((prev) => prev.map((item) => (item.id === row.id ? data[0] : item)));

        await logAuditAction({
          module: 'NEGATIVE_LIST',
          action: 'CLEAR',
          target_name: row.business_name,
          details: `Cleared ${row.department} hold`,
        });

        showNotice('success', `Cleared hold for "${row.business_name}" (${row.department}).`);
      },
    });
  };

  const requestReopenNegative = (row) => {
    setConfirmModal({
      title: 'Reopen Hold Record?',
      description: `Restore "${row.business_name}" (${row.department}) to ACTIVE hold status? It will once again be flagged on the public verification portal.`,
      confirmLabel: 'Reopen Hold',
      variant: 'warning',
      onConfirm: async () => {
        const { data, error } = await supabase
          .from('negative_list')
          .update({ is_resolved: false, status: 'ACTIVE' })
          .eq('id', row.id)
          .select();

        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('No record was updated. Please check the UPDATE RLS policy for negative_list.');
        }

        setNegativeList((prev) => prev.map((item) => (item.id === row.id ? data[0] : item)));

        await logAuditAction({
          module: 'NEGATIVE_LIST',
          action: 'REOPEN',
          target_name: row.business_name,
          details: `Reopened ${row.department} hold`,
        });

        showNotice('success', `Reopened active hold for "${row.business_name}".`);
      },
    });
  };

  const requestDeleteNegative = (row) => {
    setConfirmModal({
      title: 'Permanently Delete Hold?',
      description: `Are you sure you want to permanently delete the ${row.department} entry for "${row.business_name}"?`,
      confirmLabel: 'Yes, Delete Permanently',
      variant: 'danger',
      onConfirm: async () => {
        const { data, error } = await supabase
          .from('negative_list')
          .delete()
          .eq('id', row.id)
          .select();

        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('No record was deleted. Please check the DELETE RLS policy for negative_list.');
        }

        setNegativeList((prev) => prev.filter((item) => item.id !== row.id));

        await logAuditAction({
          module: 'NEGATIVE_LIST',
          action: 'DELETE',
          target_name: row.business_name,
          details: `Deleted ${row.department} hold entry`,
        });

        showNotice('success', `Deleted Negative List entry for "${row.business_name}".`);
      },
    });
  };

  const executeConfirmModal = async () => {
    if (!confirmModal?.onConfirm) return;
    setIsConfirmLoading(true);
    try {
      await confirmModal.onConfirm();
      setConfirmModal(null);
    } catch (err) {
      console.error('Confirm action error:', err);
      showNotice('error', getFriendlyError(err, 'action'));
      setConfirmModal(null);
    } finally {
      setIsConfirmLoading(false);
    }
  };

  // -------------------- FORCE-CLEAR LOGOUT --------------------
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

      if (onLogout) {
        await onLogout();
      }
      window.location.hash = '';
      window.location.reload();
    }
  };

  const filteredBarangayOptions = useMemo(() => {
    const q = businessForm.barangay.trim().toLowerCase();
    if (!q) return barangayOptions;
    return barangayOptions.filter((brgy) => brgy.toLowerCase().includes(q));
  }, [barangayOptions, businessForm.barangay]);

  const permitStatusSelectOptions = [
    ...DEFAULT_PERMIT_STATUSES.map((s) => ({ value: s, label: s })),
    { value: '__CUSTOM__', label: 'OTHER (Custom Status)' },
  ];

  // -------------------- Render --------------------

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-14">
      {/* Floating Toast Notification */}
      {notice && (
        <div
          className={`fixed top-5 right-5 z-50 max-w-md w-[calc(100%-2.5rem)] flex items-start justify-between gap-3 rounded-xl px-4 py-3.5 text-sm font-medium shadow-xl border transition-all ${
            notice.type === 'success'
              ? 'bg-emerald-600 border-emerald-700 text-white'
              : notice.type === 'warning'
              ? 'bg-amber-500 border-amber-600 text-white'
              : 'bg-rose-600 border-rose-700 text-white'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-white" />
            ) : (
              <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-white" />
            )}
            <span className="leading-snug">{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-white/80 hover:text-white cursor-pointer shrink-0"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin Top Header */}
      <div className="bg-blue-950 text-white border-b-4 border-amber-500 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-amber-400">
              BPLO Angat • Admin Management Console
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Masterlist &amp; Negative List Portal
            </h1>
            <p className="text-xs text-blue-200 mt-0.5">Signed in as {adminLabel}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 text-xs font-medium text-white border border-blue-700 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Public Portal
              </button>
            )}
            <button
              type="button"
              onClick={() => loadAllData({ silent: true })}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 text-xs font-medium text-white border border-blue-700 transition disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh Data
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-6 space-y-5">
        {/* Summary Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            {
              key: 'ALL',
              label: 'Total Records',
              value: statusCounts.total,
              icon: Building2,
              iconBg: 'bg-blue-50 text-blue-900',
              valueColor: 'text-slate-900',
              activeRing: 'border-blue-900 ring-2 ring-blue-900/15',
            },
            {
              key: 'NEW',
              label: 'New',
              value: statusCounts.new,
              icon: Sparkles,
              iconBg: 'bg-sky-50 text-sky-700',
              valueColor: 'text-sky-700',
              activeRing: 'border-sky-600 ring-2 ring-sky-600/15',
            },
            {
              key: 'RENEWAL',
              label: 'Renewal',
              value: statusCounts.renewal,
              icon: RefreshCw,
              iconBg: 'bg-emerald-50 text-emerald-700',
              valueColor: 'text-emerald-700',
              activeRing: 'border-emerald-600 ring-2 ring-emerald-600/15',
            },
            {
              key: 'CLOSED',
              label: 'Closed',
              value: statusCounts.closed,
              icon: XCircle,
              iconBg: 'bg-rose-50 text-rose-700',
              valueColor: 'text-rose-700',
              activeRing: 'border-rose-600 ring-2 ring-rose-600/15',
            },
          ].map(({ key, label, value, icon: Icon, iconBg, valueColor, activeRing }) => {
            const isActive = statusFilter === key && activeTab === 'masterlist';
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveTab('masterlist');
                  setStatusFilter((prev) => (prev === key && key !== 'ALL' ? 'ALL' : key));
                }}
                className={`bg-white rounded-xl border p-4 shadow-xs flex items-center justify-between text-left transition cursor-pointer hover:border-slate-300 ${
                  isActive ? activeRing : 'border-slate-200'
                }`}
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                    {label}
                  </p>
                  <p className={`text-2xl font-bold mt-1 tabular-nums ${valueColor}`}>
                    {isLoadingData ? '—' : value.toLocaleString()}
                  </p>
                </div>
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </button>
            );
          })}

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between text-left col-span-2 lg:col-span-1">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                Portal Visits
              </p>
              <p className="text-2xl font-bold mt-1 tabular-nums text-indigo-700">
                {isLoadingData ? '—' : totalVisits.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('masterlist')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 transition cursor-pointer ${
              activeTab === 'masterlist'
                ? 'border-blue-900 text-blue-900 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            1. Masterlist Directory &amp; Importer
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('negative')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 transition cursor-pointer ${
              activeTab === 'negative'
                ? 'border-blue-900 text-blue-900 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            2. Negative List Manager
            {activeNegativeList.length > 0 && (
              <span className="ml-1 px-2 py-0.5 text-[11px] font-bold rounded-full bg-rose-100 text-rose-700">
                {activeNegativeList.length}
              </span>
            )}
          </button>
        </div>

        {/* Loading State */}
        {isLoadingData ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center text-slate-500 gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-blue-900" />
            <p className="text-sm font-medium">Loading BPLO records from Supabase...</p>
          </div>
        ) : activeTab === 'masterlist' ? (
          /* ======================= TAB 1: MASTERLIST ======================= */
          <div className="space-y-5">
            {/* Collapsible Bulk Excel Importer */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <button
                type="button"
                onClick={() => setShowImporter((prev) => !prev)}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Bulk Import Masterlist (.xlsx / .csv)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Sync or update multiple records from an Excel/CSV file (auto-upsert by Business Name + Plate No.)
                      {lastMasterSync ? ` • Last sync: ${formatSyncTimestamp(lastMasterSync.timestamp)}` : ''}
                    </p>
                  </div>
                </div>
                {showImporter ? (
                  <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                )}
              </button>

              {showImporter && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 p-4">
                    <div className="text-xs text-slate-600 space-y-1">
                      <p className="font-semibold text-slate-800">Supported Columns:</p>
                      <p>
                        <span className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          Business Name
                        </span>{' '}
                        <span className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          Plate No.
                        </span>{' '}
                        (required), plus optional Barangay, Sticker No., FSIC No., OR No., Status, Date Issued.
                      </p>
                    </div>
                    <div>
                      <input
                        ref={masterFileRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={handleMasterlistUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => masterFileRef.current?.click()}
                        disabled={isUploadingMaster}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        {isUploadingMaster ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Upload className="w-4 h-4" />
                        )}
                        {isUploadingMaster ? 'Importing...' : 'Choose Excel / CSV'}
                      </button>
                    </div>
                  </div>

                  {/* Bulk Import Safety Guide */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowImportGuide((prev) => !prev)}
                      className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-100/70 transition cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                        <Info className="w-4 h-4 text-blue-900 shrink-0" />
                        Bulk Import Safety Guide (Expected Headers &amp; Format)
                      </span>
                      {showImportGuide ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {showImportGuide && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 text-xs text-slate-600 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1.5">
                            <p className="font-semibold text-slate-800">Required Headers</p>
                            <ul className="space-y-1 list-disc list-inside text-[11px] leading-relaxed">
                              <li>
                                <span className="font-mono font-semibold text-slate-800">Business Name</span>{' '}
                                — Exact registered name (ex. <span className="font-mono">ALPHA TEST TRADING</span>).
                              </li>
                              <li>
                                <span className="font-mono font-semibold text-slate-800">Plate No.</span>{' '}
                                — Format <span className="font-mono">YY-NNNN</span> (ex. <span className="font-mono">26-0001</span>). Auto-pads 1–3 digits.
                              </li>
                            </ul>
                          </div>

                          <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1.5">
                            <p className="font-semibold text-slate-800">Optional Headers</p>
                            <ul className="space-y-1 list-disc list-inside text-[11px] leading-relaxed">
                              <li>
                                <span className="font-mono text-slate-800">Barangay</span>,{' '}
                                <span className="font-mono text-slate-800">Sticker No.</span>,{' '}
                                <span className="font-mono text-slate-800">FSIC No.</span>,{' '}
                                <span className="font-mono text-slate-800">OR No.</span>
                              </li>
                              <li>
                                <span className="font-mono text-slate-800">Status</span> — Use{' '}
                                <span className="font-mono">NEW</span>, <span className="font-mono">RENEWED</span>,{' '}
                                <span className="font-mono">PENDING</span>, or <span className="font-mono">RETIRED</span> / <span className="font-mono">CLOSED</span> (defaults to <span className="font-mono">RENEWED</span> if blank).
                              </li>
                              <li>
                                <span className="font-mono text-slate-800">Date Issued</span> — <span className="font-mono">YYYY-MM-DD</span> or <span className="font-mono">MM/DD/YYYY</span>.
                              </li>
                            </ul>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div className="space-y-0.5 leading-relaxed">
                            <p>
                              <strong>Renewal / Closure Updates:</strong> Matching{' '}
                              <span className="font-mono">Business Name</span> +{' '}
                              <span className="font-mono">Plate No.</span> overwrites the existing row; new pairs are inserted. Blank Plate No. rows will be skipped.
                            </p>
                            <p>
                              <strong>Duplicate Guard:</strong> Rows sharing the same Plate No. or Sticker No. will pause in the Conflict Resolution Modal so you can keep, skip, or edit them before syncing.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Live Searchable & Editable Masterlist Directory */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Live Masterlist Directory
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Showing{' '}
                      <span className="font-semibold text-slate-700">
                        {filteredBusinesses.length.toLocaleString()}
                      </span>{' '}
                      of {businesses.length.toLocaleString()} registered businesses.
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1 inline-flex flex-wrap items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                      <span>
                        Last Bulk Import:{' '}
                        <strong className="text-slate-700">
                          {lastMasterSync ? formatSyncTimestamp(lastMasterSync.timestamp) : 'No sync yet'}
                        </strong>
                        {lastMasterSync?.fileName ? ` (${lastMasterSync.fileName})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowImportLogsModal(true)}
                        className="ml-1 inline-flex items-center gap-1 text-blue-900 hover:underline font-semibold cursor-pointer"
                      >
                        <History className="w-3 h-3" />
                        View History ({importLogs.length + auditLogs.length})
                      </button>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportMasterlist}
                      disabled={filteredBusinesses.length === 0}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {barangayFilter !== 'ALL'
                        ? `Export ${barangayFilter} (.xlsx)`
                        : statusFilter !== 'ALL'
                        ? `Export ${statusFilter} (.xlsx)`
                        : 'Export .xlsx'}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintSummaryReport}
                      disabled={businesses.length === 0}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Summary
                    </button>
                    <button
                      type="button"
                      onClick={openAddBusinessModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-xs font-semibold text-white transition shadow-xs cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add Business
                    </button>
                  </div>
                </div>

                {/* Search & Custom White Dropdown Filters */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="relative md:col-span-6">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={masterSearch}
                      onChange={(e) => setMasterSearch(e.target.value)}
                      placeholder="Search Business Name, Plate No., Sticker, FSIC, OR, or Barangay..."
                      className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 transition"
                    />
                    {masterSearch && (
                      <button
                        type="button"
                        onClick={() => setMasterSearch('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="md:col-span-3">
                    <CustomSelect
                      value={barangayFilter}
                      onChange={setBarangayFilter}
                      options={[
                        { value: 'ALL', label: 'All Barangays' },
                        ...barangayOptions.map((brgy) => ({ value: brgy, label: brgy })),
                      ]}
                      buttonClassName="bg-slate-50 hover:bg-white"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <CustomSelect
                      value={statusFilter}
                      onChange={setStatusFilter}
                      options={[
                        { value: 'ALL', label: 'All Statuses' },
                        ...statusOptions.map((st) => ({ value: st, label: st })),
                      ]}
                      buttonClassName="bg-slate-50 hover:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Masterlist Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Business Name</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Plate No.</th>
                      <th className="px-4 py-3 font-semibold">Barangay</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">
                        Sticker / FSIC / OR
                      </th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">
                        Status / Issued
                      </th>
                      <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedBusinesses.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                          No business records found matching your search or filter.
                        </td>
                      </tr>
                    ) : (
                      paginatedBusinesses.map((row) => {
                        const key = getBusinessKey(row);
                        const holds = holdsByBusinessKey.get(key) || [];
                        return (
                          <tr key={key} className="hover:bg-blue-50/30 transition">
                            <td className="px-4 py-3 min-w-[230px]">
                              <div className="font-semibold text-slate-900">
                                {row.business_name}
                              </div>
                              {holds.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {holds.map((dept) => (
                                    <span
                                      key={dept}
                                      title={getDepartmentLabel(dept)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200"
                                    >
                                      <AlertTriangle className="w-2.5 h-2.5" />
                                      HOLD: {dept}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-900 whitespace-nowrap">
                              {row.plate_no || '—'}
                            </td>

                            <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                              {row.barangay || '—'}
                            </td>

                            <td className="px-4 py-3 text-[11px] text-slate-600 space-y-0.5 whitespace-nowrap">
                              <div>
                                <span className="text-slate-400">Sticker:</span>{' '}
                                <span className="font-medium text-slate-800">
                                  {row.sticker_no || '—'}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">FSIC:</span>{' '}
                                <span className="font-medium text-slate-800">
                                  {row.fsic_no || '—'}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">OR:</span>{' '}
                                <span className="font-medium text-slate-800">
                                  {row.or_no || '—'}
                                </span>
                              </div>
                            </td>

                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  String(row.status || '').toUpperCase().includes('NEW')
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {row.status || 'RENEWED'}
                              </span>
                              <div className="text-[11px] text-slate-500 mt-1">
                                {formatDateValue(row.date_issued) || 'No date'}
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditBusinessModal(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 text-xs font-medium text-slate-700 hover:text-blue-900 transition cursor-pointer"
                                  title="Edit record"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => requestDeleteBusiness(row)}
                                  className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-700 transition cursor-pointer"
                                  title="Delete record"
                                  aria-label={`Delete ${row.business_name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600">
                <div>
                  {filteredBusinesses.length > 0 ? (
                    <>
                      Showing{' '}
                      <strong>{((safePage - 1) * PAGE_SIZE + 1).toLocaleString()}</strong>–
                      <strong>
                        {Math.min(
                          safePage * PAGE_SIZE,
                          filteredBusinesses.length
                        ).toLocaleString()}
                      </strong>{' '}
                      of <strong>{filteredBusinesses.length.toLocaleString()}</strong> records
                    </>
                  ) : (
                    '0 records'
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <span className="font-semibold text-slate-800 px-2">
                    Page {safePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ======================= TAB 2: NEGATIVE LIST ======================= */
          <div className="space-y-5">
            {/* Smart Encoder Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Encode Negative List Hold
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Connected to {businesses.length.toLocaleString()} Masterlist records for auto-fill and soft cross-checking. Blanket rules (e.g., <span className="font-mono">All ALFAMART</span>) and unlisted entries are supported.
                  </p>
                </div>

                <div>
                  <input
                    ref={negFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleNegativeUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => negFileRef.current?.click()}
                    disabled={isUploadingNegative}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-60 cursor-pointer"
                  >
                    {isUploadingNegative ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    Bulk Upload (.xlsx/.csv)
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddNegativeRecord} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department *
                    </label>
                    <CustomSelect
                      value={negativeForm.department}
                      onChange={(val) =>
                        setNegativeForm((prev) => ({ ...prev, department: val }))
                      }
                      options={DEPARTMENT_OPTIONS}
                      buttonClassName="bg-slate-50 hover:bg-white"
                    />
                  </div>

                  <div className="md:col-span-4 relative">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Business Name / Blanket Rule *
                    </label>
                    <input
                      type="text"
                      value={negativeForm.business_name}
                      onFocus={() => setShowSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowSuggestions(false), 120)}
                      onChange={(e) => {
                        setNegativeForm((prev) => ({
                          ...prev,
                          business_name: e.target.value,
                        }));
                        setShowSuggestions(true);
                      }}
                      placeholder="Type to search Masterlist or enter rule (e.g. All ALFAMART)"
                      className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />

                    {/* Autocomplete Suggestions */}
                    {showSuggestions && autocompleteSuggestions.length > 0 && (
                      <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                        {autocompleteSuggestions.map((biz) => (
                          <button
                            key={getBusinessKey(biz)}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSuggestion(biz);
                            }}
                            className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 border-b last:border-b-0 border-slate-100 transition cursor-pointer"
                          >
                            <div className="text-sm font-semibold text-slate-900">
                              {biz.business_name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Plate: <span className="font-mono">{biz.plate_no || '—'}</span>
                              {biz.barangay ? ` • Brgy. ${biz.barangay}` : ''}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Barangay (Optional)
                    </label>
                    <input
                      type="text"
                      value={negativeForm.barangay}
                      onChange={(e) =>
                        setNegativeForm((prev) => ({ ...prev, barangay: e.target.value }))
                      }
                      placeholder="Auto-filled from Masterlist or type manually"
                      className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />
                  </div>
                </div>

                {/* Soft Cross-Check Badges */}
                {crossCheckInfo && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {crossCheckInfo.isBlanket ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-medium">
                        <Info className="w-3.5 h-3.5" />
                        Blanket Rule — matches {crossCheckInfo.matchCount} Masterlist record(s)
                      </span>
                    ) : crossCheckInfo.exactMatch ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Matched in Masterlist ({crossCheckInfo.matchCount})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Unlisted in Masterlist (can still be saved)
                      </span>
                    )}

                    {crossCheckInfo.sameDeptDuplicate && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Warning: Already has an active {negativeForm.department} hold
                      </span>
                    )}

                    {crossCheckInfo.otherDeptDuplicates.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 text-orange-800 border border-orange-200 font-medium">
                        Also has active hold in: {crossCheckInfo.otherDeptDuplicates.join(', ')}
                      </span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Owner Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={negativeForm.owner_name}
                      onChange={(e) =>
                        setNegativeForm((prev) => ({ ...prev, owner_name: e.target.value }))
                      }
                      placeholder="Registered owner / representative"
                      className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />
                  </div>

                  <div className="md:col-span-5">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Remarks / Deficiency
                    </label>
                    <input
                      type="text"
                      value={negativeForm.remarks}
                      onChange={(e) =>
                        setNegativeForm((prev) => ({ ...prev, remarks: e.target.value }))
                      }
                      placeholder="e.g. Pending sanitary inspection, lacking FSIC"
                      className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <button
                      type="submit"
                      disabled={isSavingNegative}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-sm font-semibold text-white transition disabled:opacity-60 cursor-pointer"
                    >
                      {isSavingNegative ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      Add to Negative List
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Negative List Records Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              {/* Department Active Hold Counts (Clickable Quick Filter) */}
              <div className="px-5 pt-4 pb-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setNegDeptFilter('ALL')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                    negDeptFilter === 'ALL'
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  All Departments ({negDeptCounts.ALL})
                </button>

                {DEPARTMENTS.map((dept) => {
                  const isActive = negDeptFilter === dept;
                  const count = negDeptCounts[dept] || 0;
                  return (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => setNegDeptFilter(isActive ? 'ALL' : dept)}
                      title={getDepartmentLabel(dept)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                        isActive
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {dept} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="p-5 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="relative md:col-span-5">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={negSearch}
                    onChange={(e) => setNegSearch(e.target.value)}
                    placeholder="Search Negative List by business, owner, barangay, or remarks..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
                <div className="md:col-span-4">
                  <CustomSelect
                    value={negDeptFilter}
                    onChange={setNegDeptFilter}
                    options={[
                      { value: 'ALL', label: `All Departments (${negDeptCounts.ALL})` },
                      ...DEPARTMENT_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: `${opt.label} (${negDeptCounts[opt.value] || 0})`,
                      })),
                    ]}
                    buttonClassName="bg-slate-50 hover:bg-white"
                  />
                </div>
                <div className="md:col-span-3">
                  <CustomSelect
                    value={negStatusFilter}
                    onChange={setNegStatusFilter}
                    options={[
                      { value: 'ACTIVE', label: 'Active Holds Only' },
                      { value: 'RESOLVED', label: 'Cleared / Resolved Only' },
                      { value: 'ALL', label: 'All Records' },
                    ]}
                    buttonClassName="bg-slate-50 hover:bg-white"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Department</th>
                      <th className="px-4 py-3 font-semibold">Business / Rule</th>
                      <th className="px-4 py-3 font-semibold">Owner / Brgy</th>
                      <th className="px-4 py-3 font-semibold">Remarks</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredNegativeList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                          No Negative List entries found for the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredNegativeList.map((row, idx) => {
                        const resolved = isRecordResolved(row);
                        return (
                          <tr
                            key={row.id ?? `${row.department}-${row.business_name}-${idx}`}
                            className={`hover:bg-slate-50/80 transition ${
                              resolved ? 'opacity-75' : ''
                            }`}
                          >
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                title={getDepartmentLabel(row.department)}
                                className="inline-flex px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-100 text-blue-900"
                              >
                                {row.department}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-900">
                              {row.business_name}
                              {isBlanketEntry(row.business_name) && (
                                <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-indigo-100 text-indigo-800">
                                  BLANKET
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              <div>{row.owner_name || '—'}</div>
                              <div className="text-slate-400">{row.barangay || ''}</div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                              {row.remarks || '—'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {resolved ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                  <Check className="w-3 h-3" />
                                  Cleared
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                                  <AlertTriangle className="w-3 h-3" />
                                  Active Hold
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {resolved ? (
                                  <button
                                    type="button"
                                    onClick={() => requestReopenNegative(row)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-900 transition cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Reopen
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => requestResolveNegative(row)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-medium text-emerald-900 transition cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Clear
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => requestDeleteNegative(row)}
                                  className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-700 transition cursor-pointer"
                                  title="Delete entry"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ======================= ADD / EDIT BUSINESS MODAL ======================= */}
      {businessModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 bg-blue-950 text-white flex items-center justify-between rounded-t-2xl">
              <div>
                <h3 className="text-base font-bold">
                  {editingBusiness ? 'Edit Business Record' : 'Add New Business to Masterlist'}
                </h3>
                <p className="text-xs text-blue-200 mt-0.5">
                  Changes will be saved directly to the Supabase Masterlist table.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBusinessModalOpen(false)}
                className="p-1 rounded-lg hover:bg-blue-900 text-blue-200 hover:text-white transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBusiness} className="p-6 space-y-4">
              {businessFormError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{businessFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Registered Business Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={businessForm.business_name}
                    onChange={(e) =>
                      setBusinessForm((prev) => ({
                        ...prev,
                        business_name: e.target.value,
                      }))
                    }
                    placeholder="Enter registered business name"
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Plate No. <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={businessForm.plate_no}
                    onChange={(e) =>
                      setBusinessForm((prev) => ({ ...prev, plate_no: e.target.value }))
                    }
                    placeholder="Enter business plate number"
                    className="w-full px-3 py-2.5 text-sm font-mono rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                {/* Custom Styled Barangay Dropdown */}
                <div className="relative">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Barangay
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={businessForm.barangay}
                      onFocus={() => setShowBarangayDropdown(true)}
                      onBlur={() => setTimeout(() => setShowBarangayDropdown(false), 150)}
                      onChange={(e) => {
                        setBusinessForm((prev) => ({ ...prev, barangay: e.target.value }));
                        setShowBarangayDropdown(true);
                      }}
                      placeholder="Select or type barangay"
                      className="w-full px-3 pr-9 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>

                  {showBarangayDropdown && (
                    <div className="absolute z-40 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                      {filteredBarangayOptions.map((brgy) => {
                        const isSelected =
                          brgy.toUpperCase() === businessForm.barangay.trim().toUpperCase();
                        return (
                          <button
                            key={brgy}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setBusinessForm((prev) => ({ ...prev, barangay: brgy }));
                              setShowBarangayDropdown(false);
                            }}
                            className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between transition cursor-pointer ${
                              isSelected
                                ? 'bg-blue-50 text-blue-900 font-semibold'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>{brgy}</span>
                            {isSelected && <Check className="w-4 h-4 text-blue-900" />}
                          </button>
                        );
                      })}

                      {filteredBarangayOptions.length === 0 && (
                        <div className="px-3.5 py-2.5 text-xs text-slate-500">
                          No matching barangay. Keep typing to add a new one.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Custom Permit Status Dropdown + Custom Input */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Permit Status
                  </label>
                  <CustomSelect
                    value={isCustomStatus ? '__CUSTOM__' : businessForm.status}
                    onChange={(val) => {
                      if (val === '__CUSTOM__') {
                        setIsCustomStatus(true);
                        setBusinessForm((prev) => ({ ...prev, status: '__CUSTOM__' }));
                      } else {
                        setIsCustomStatus(false);
                        setCustomStatusText('');
                        setBusinessForm((prev) => ({ ...prev, status: val }));
                      }
                    }}
                    options={permitStatusSelectOptions}
                  />
                  {isCustomStatus && (
                    <input
                      type="text"
                      required
                      value={customStatusText}
                      onChange={(e) => setCustomStatusText(e.target.value)}
                      placeholder="Enter custom status (e.g. DELINQUENT, CLOSED)"
                      className="w-full px-3 py-2 text-sm rounded-xl border border-blue-300 bg-blue-50/40 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date Issued
                  </label>
                  <input
                    type="date"
                    value={businessForm.date_issued}
                    onChange={(e) =>
                      setBusinessForm((prev) => ({
                        ...prev,
                        date_issued: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sticker No.
                  </label>
                  <input
                    type="text"
                    value={businessForm.sticker_no}
                    onChange={(e) =>
                      setBusinessForm((prev) => ({
                        ...prev,
                        sticker_no: e.target.value,
                      }))
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    FSIC No.
                  </label>
                  <input
                    type="text"
                    value={businessForm.fsic_no}
                    onChange={(e) =>
                      setBusinessForm((prev) => ({ ...prev, fsic_no: e.target.value }))
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    OR No.
                  </label>
                  <input
                    type="text"
                    value={businessForm.or_no}
                    onChange={(e) =>
                      setBusinessForm((prev) => ({ ...prev, or_no: e.target.value }))
                    }
                    placeholder="Official Receipt number (optional)"
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBusinessModalOpen(false)}
                  disabled={isSavingBusiness}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBusiness}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-sm font-semibold text-white transition disabled:opacity-60 cursor-pointer"
                >
                  {isSavingBusiness && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingBusiness ? 'Save Changes' : 'Add Business'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================= IMPORT CONFLICT RESOLUTION MODAL ======================= */}
      {importConflictModal && (() => {
        const conflictRows = importConflictModal.allRows.filter(
          (r) => r._conflictTypes.length > 0
        );
        const includedRows = importConflictModal.allRows.filter((r) => r._include);
        const includedConflicts = conflictRows.filter((r) => r._include);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
              {/* Header */}
              <div className="px-6 py-4 bg-amber-500 text-white flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-bold">
                      Resolve Duplicate Plate / Sticker ({conflictRows.length} rows flagged)
                    </h3>
                    <p className="text-xs text-amber-50 mt-0.5">
                      File: <strong>{importConflictModal.fileName}</strong> — Check/uncheck rows to keep or skip, or edit Plate No. / Sticker No. directly before syncing.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setImportConflictModal(null)}
                  disabled={isUploadingMaster}
                  className="p-1 rounded-lg hover:bg-amber-600/50 text-white transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Table Body */}
              <div className="overflow-y-auto overflow-x-auto flex-1 p-4">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold w-10 text-center">Keep</th>
                      <th className="px-3 py-2.5 font-semibold">Business Name</th>
                      <th className="px-3 py-2.5 font-semibold">Barangay</th>
                      <th className="px-3 py-2.5 font-semibold">Plate No.</th>
                      <th className="px-3 py-2.5 font-semibold">Sticker No.</th>
                      <th className="px-3 py-2.5 font-semibold">Conflict</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {conflictRows.map((row) => (
                      <tr
                        key={row._tempId}
                        className={row._include ? 'bg-white' : 'bg-slate-50 opacity-60'}
                      >
                        <td className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={row._include}
                            onChange={(e) =>
                              updateConflictRow(row._tempId, { _include: e.target.checked })
                            }
                            className="w-4 h-4 accent-blue-900 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900 min-w-[180px]">
                          {row.business_name}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                          {row.barangay || '—'}
                        </td>
                        <td className="px-3 py-2.5 min-w-[140px]">
                          <input
                            type="text"
                            value={row.plate_no}
                            disabled={!row._include}
                            onChange={(e) =>
                              updateConflictRow(row._tempId, { plate_no: e.target.value })
                            }
                            className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-900/20 ${
                              row._conflictTypes.includes('PLATE')
                                ? 'border-amber-400 bg-amber-50/50 text-amber-950'
                                : 'border-slate-300 bg-white'
                            }`}
                          />
                        </td>
                        <td className="px-3 py-2.5 min-w-[150px]">
                          <input
                            type="text"
                            value={row.sticker_no}
                            disabled={!row._include}
                            onChange={(e) =>
                              updateConflictRow(row._tempId, { sticker_no: e.target.value })
                            }
                            placeholder="Optional"
                            className={`w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-900/20 ${
                              row._conflictTypes.includes('STICKER')
                                ? 'border-amber-400 bg-amber-50/50 text-amber-950'
                                : 'border-slate-300 bg-white'
                            }`}
                          />
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex flex-wrap gap-1">
                            {row._conflictTypes.map((type) => (
                              <span
                                key={type}
                                className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200"
                              >
                                DUP {type}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
                <p className="text-xs text-slate-600">
                  Will sync <strong>{includedRows.length.toLocaleString()}</strong> total row(s)
                  {includedConflicts.length < conflictRows.length && (
                    <span>
                      {' '}
                      ({conflictRows.length - includedConflicts.length} skipped)
                    </span>
                  )}
                  .
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImportConflictModal(null)}
                    disabled={isUploadingMaster}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isUploadingMaster || includedRows.length === 0}
                    onClick={() =>
                      runMasterUpsert(
                        includedRows,
                        importConflictModal.fileName,
                        importConflictModal.skipped +
                          (importConflictModal.allRows.length - includedRows.length),
                        includedConflicts.length
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-xs font-semibold text-white transition disabled:opacity-60 cursor-pointer"
                  >
                    {isUploadingMaster && <Loader2 className="w-4 h-4 animate-spin" />}
                    Sync Selected ({includedRows.length})
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======================= SYSTEM HISTORY & AUDIT LOG MODAL ======================= */}
      {showImportLogsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-blue-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-base font-bold">System History &amp; Audit Log</h3>
                  <p className="text-xs text-blue-200">
                    Bulk imports and manual record changes shared across all admin devices
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowImportLogsModal(false)}
                className="p-1 rounded-lg hover:bg-blue-900 text-blue-200 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-3 border-b border-slate-200 flex gap-2 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={() => setHistoryTab('imports')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition cursor-pointer ${
                  historyTab === 'imports'
                    ? 'border-blue-900 text-blue-900 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Bulk Imports ({importLogs.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('audit')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition cursor-pointer ${
                  historyTab === 'audit'
                    ? 'border-blue-900 text-blue-900 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Record Audit Log ({auditLogs.length})
              </button>
            </div>

            <div className="overflow-y-auto overflow-x-auto flex-1 p-4">
              {historyTab === 'imports' ? (
                importLogs.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    No bulk import logs recorded yet.
                  </div>
                ) : (
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Date &amp; Time</th>
                        <th className="px-3 py-2.5 font-semibold">File Name</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Synced</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Skipped</th>
                        <th className="px-3 py-2.5 font-semibold">Uploaded By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 text-xs text-slate-700 whitespace-nowrap">
                            {formatSyncTimestamp(log.created_at)}
                          </td>
                          <td className="px-3 py-2.5 text-xs font-medium text-slate-900">
                            {log.file_name}
                          </td>
                          <td className="px-3 py-2.5 text-xs font-semibold text-emerald-700 text-right tabular-nums">
                            {log.synced_count.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600 text-right tabular-nums">
                            {log.skipped_count.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600 truncate max-w-[180px]">
                            {log.uploaded_by || 'BPLO Admin'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : auditLogs.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  No manual record changes recorded yet.
                </div>
              ) : (
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Date &amp; Time</th>
                      <th className="px-3 py-2.5 font-semibold">Action</th>
                      <th className="px-3 py-2.5 font-semibold">Business / Rule</th>
                      <th className="px-3 py-2.5 font-semibold">Details</th>
                      <th className="px-3 py-2.5 font-semibold">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 text-xs text-slate-700 whitespace-nowrap">
                          {formatSyncTimestamp(log.created_at)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-900 border border-blue-200">
                            {log.module === 'NEGATIVE_LIST' ? 'NEG' : 'MASTER'} • {log.action}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs font-semibold text-slate-900">
                          {log.target_name}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {log.details || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600 truncate max-w-[150px]">
                          {log.performed_by || 'BPLO Admin'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowImportLogsModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================= CONFIRMATION MODAL ======================= */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  confirmModal.variant === 'success'
                    ? 'bg-emerald-100 text-emerald-700'
                    : confirmModal.variant === 'warning'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {confirmModal.variant === 'success' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {confirmModal.title}
                </h3>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  {confirmModal.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                disabled={isConfirmLoading}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmModal}
                disabled={isConfirmLoading}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition disabled:opacity-60 cursor-pointer ${
                  confirmModal.variant === 'success'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : confirmModal.variant === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isConfirmLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {confirmModal.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}