import { useEffect, useState, useMemo, type FormEvent } from 'react';
import { format, subDays, eachDayOfInterval, isSameDay, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';
import { type AttendanceRecord } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Download, Lock, KeyRound, LogOut, Calendar as CalendarIcon, Search, Filter, RefreshCw, Trash2, CheckSquare, Square, AlertTriangle, Check, X, FileText, FileDown, Trophy, Medal } from 'lucide-react';
import { cn } from '../lib/utils';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { fetchAttendanceRecords, deleteAttendanceRecord, deleteBatchAttendanceRecords } from '../lib/db';

export default function Dashboard() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter state
  const [selectedDate, setSelectedDate] = useState<string>(''); // YYYY-MM-DD or empty for all
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'MASUK' | 'PULANG'>('ALL');

  // Deletion state
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeletingBatch, setIsDeletingBatch] = useState(false);
  const [deleteConfirmRecord, setDeleteConfirmRecord] = useState<AttendanceRecord | null>(null);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return localStorage.getItem('adminAuth') === 'true';
  });
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(false);

  // Report state
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportMonth, setReportMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [activeTab, setActiveTab] = useState<'DATA' | 'LEADERBOARD'>('DATA');

  useEffect(() => {
    if (isAuthenticated) {
      fetchRecords();
    }
  }, [isAuthenticated]);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const data = await fetchAttendanceRecords();
      setRecords(data);
    } catch (err: any) {
      setError(err.message || 'Gagal mengambil data');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e: FormEvent) => {
    e.preventDefault();
    if (password === 'admin123') {
      setIsAuthenticated(true);
      localStorage.setItem('adminAuth', 'true');
      setLoginError(false);
    } else {
      setLoginError(true);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('adminAuth');
    setPassword('');
  };

  const handleClearCacheAndRefresh = () => {
    setRecords([]);
    fetchRecords();
    setToastMessage({ type: 'success', text: 'Cache lokal dibersihkan & data diperbarui' });
  };

  // Toast auto dismissal
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Single Record Delete
  const handleDeleteSingle = async (id: string) => {
    try {
      setDeletingId(id);
      await deleteAttendanceRecord(id);
      
      setRecords(prev => prev.filter(r => r.id !== id));
      setSelectedRecordIds(prev => prev.filter(item => item !== id));
      setToastMessage({ type: 'success', text: 'Satu data presensi berhasil dihapus.' });
      setDeleteConfirmRecord(null);
    } catch (err: any) {
      setToastMessage({ type: 'error', text: err.message || 'Gagal menghapus data' });
    } finally {
      setDeletingId(null);
    }
  };

  // Batch Delete
  const handleDeleteBatch = async () => {
    if (selectedRecordIds.length === 0) return;
    try {
      setIsDeletingBatch(true);
      await deleteBatchAttendanceRecords(selectedRecordIds);

      setRecords(prev => prev.filter(r => !selectedRecordIds.includes(r.id)));
      setToastMessage({ type: 'success', text: `${selectedRecordIds.length} data presensi berhasil dihapus!` });
      setSelectedRecordIds([]);
      setShowBatchDeleteConfirm(false);
    } catch (err: any) {
      setToastMessage({ type: 'error', text: err.message || 'Gagal menghapus data terpilih' });
    } finally {
      setIsDeletingBatch(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedRecordIds.length === filteredRecords.length && filteredRecords.length > 0) {
      setSelectedRecordIds([]);
    } else {
      setSelectedRecordIds(filteredRecords.map(r => r.id));
    }
  };

  const toggleSelectRecord = (id: string) => {
    setSelectedRecordIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  // Filtered records based on selected date, search query & type filter
  const filteredRecords = useMemo(() => {
    return records.filter(record => {
      // Date filter
      if (selectedDate) {
        const recordDateStr = format(new Date(record.timestamp), 'yyyy-MM-dd');
        if (recordDateStr !== selectedDate) return false;
      }

      // Type filter (MASUK / PULANG)
      if (typeFilter !== 'ALL') {
        const recordType = record.type || 'MASUK';
        if (recordType !== typeFilter) return false;
      }

      // Search filter
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase();
        const matchName = record.studentName.toLowerCase().includes(query);
        const matchId = record.studentId.toLowerCase().includes(query);
        if (!matchName && !matchId) return false;
      }

      return true;
    });
  }, [records, selectedDate, searchQuery, typeFilter]);

  const chartData = useMemo(() => {
    const today = new Date();
    const last7Days = eachDayOfInterval({
      start: subDays(today, 6),
      end: today
    });

    return last7Days.map(date => {
      const dayRecords = records.filter(record => isSameDay(new Date(record.timestamp), date));
      const masuk = dayRecords.filter(r => (r.type || 'MASUK') === 'MASUK').length;
      const pulang = dayRecords.filter(r => r.type === 'PULANG').length;
      return {
        date: format(date, 'd MMM', { locale: id }),
        masuk,
        pulang,
        total: dayRecords.length
      };
    });
  }, [records]);

  const leaderboardData = useMemo(() => {
    // Filter records by reportMonth (current month by default) and only 'MASUK'
    const monthRecords = records.filter(r => r.timestamp.startsWith(reportMonth) && (r.type || 'MASUK') === 'MASUK');
    
    const pointsMap: Record<string, { studentId: string, studentName: string, points: number, attendanceCount: number }> = {};
    
    monthRecords.forEach(record => {
      const dateObj = new Date(record.timestamp);
      const hours = dateObj.getHours();
      const minutes = dateObj.getMinutes();
      const totalMinutes = hours * 60 + minutes;
      
      // School starts at 07:00 (420 minutes)
      // Max points at 06:00 (360 minutes) or earlier = 60 points
      // Points decrease by 1 for each minute after 06:00
      // 07:00 or later = 0 points
      let points = 0;
      if (totalMinutes < 420) {
        // Example: arrives at 06:30 (390 mins). 420 - 390 = 30 points.
        // Cap max points at 60 (for arriving at 06:00 or earlier)
        points = Math.min(60, 420 - totalMinutes);
      }
      
      if (!pointsMap[record.studentId]) {
        pointsMap[record.studentId] = {
          studentId: record.studentId,
          studentName: record.studentName,
          points: 0,
          attendanceCount: 0
        };
      }
      pointsMap[record.studentId].points += points;
      pointsMap[record.studentId].attendanceCount += 1;
    });

    // Convert to array and sort by points descending
    return Object.values(pointsMap).sort((a, b) => b.points - a.points);
  }, [records, reportMonth]);

  const handleDownloadCSV = () => {
    const dataToExport = filteredRecords;
    if (dataToExport.length === 0) return;

    const headers = ['ID', 'Nomor Induk', 'Nama Siswa', 'Tipe Presensi', 'Waktu Kehadiran', 'Tanggal'];
    const csvRows = [headers.join(',')];
    
    dataToExport.forEach(record => {
      const dateObj = new Date(record.timestamp);
      const row = [
        record.id,
        `"${record.studentId}"`,
        `"${record.studentName}"`,
        `"${record.type || 'MASUK'}"`,
        format(dateObj, 'HH:mm:ss'),
        format(dateObj, 'yyyy-MM-dd')
      ];
      csvRows.push(row.join(','));
    });
    
    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    const dateSuffix = selectedDate ? selectedDate : format(new Date(), 'yyyy-MM-dd');
    link.setAttribute('download', `laporan-kehadiran-${dateSuffix}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadMonthlyCSV = () => {
    const monthRecords = records.filter(r => r.timestamp.startsWith(reportMonth));
    if (monthRecords.length === 0) {
      setToastMessage({ type: 'error', text: 'Tidak ada data presensi pada bulan yang dipilih.' });
      return;
    }

    const headers = ['ID', 'Nomor Induk', 'Nama Siswa', 'Tipe Presensi', 'Waktu Kehadiran', 'Tanggal', 'Foto (Base64)'];
    const csvRows = [headers.join(',')];
    
    monthRecords.forEach(record => {
      const dateObj = new Date(record.timestamp);
      const row = [
        record.id,
        `"${record.studentId}"`,
        `"${record.studentName}"`,
        `"${record.type || 'MASUK'}"`,
        format(dateObj, 'HH:mm:ss'),
        format(dateObj, 'yyyy-MM-dd'),
        `"${record.photoBase64 || ''}"`
      ];
      csvRows.push(row.join(','));
    });
    
    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `laporan-bulanan-${reportMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShowReportModal(false);
  };

  const handleDownloadMonthlyPDF = () => {
    const monthRecords = records.filter(r => r.timestamp.startsWith(reportMonth));
    if (monthRecords.length === 0) {
      setToastMessage({ type: 'error', text: 'Tidak ada data presensi pada bulan yang dipilih.' });
      return;
    }

    const doc = new jsPDF();
    
    // Title
    doc.setFontSize(16);
    doc.text(`Laporan Presensi Siswa - Bulan ${reportMonth}`, 14, 22);
    
    doc.setFontSize(10);
    doc.text(`Total Kehadiran: ${monthRecords.length} record`, 14, 30);

    const tableData = monthRecords.map(record => {
      const dateObj = new Date(record.timestamp);
      return [
        record.studentId,
        record.studentName,
        record.type === 'PULANG' ? 'Absen Pulang' : 'Absen Masuk',
        format(dateObj, 'HH:mm:ss'),
        format(dateObj, 'dd/MM/yyyy'),
        '' // Placeholder for image
      ];
    });

    autoTable(doc, {
      startY: 36,
      head: [['NIS', 'Nama Siswa', 'Tipe', 'Waktu', 'Tanggal', 'Bukti Foto']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246] }, // Blue-500
      bodyStyles: { minCellHeight: 20 },
      columnStyles: {
        5: { cellWidth: 24 } // Width for image column
      },
      didDrawCell: (data) => {
        if (data.column.index === 5 && data.cell.section === 'body') {
          const base64Img = monthRecords[data.row.index].photoBase64;
          if (base64Img) {
            try {
              // Extract the format from data URL (e.g., image/jpeg or image/png)
              let format = 'JPEG';
              if (base64Img.startsWith('data:image/png')) format = 'PNG';
              if (base64Img.startsWith('data:image/webp')) format = 'WEBP';
              
              doc.addImage(base64Img, format, data.cell.x + 2, data.cell.y + 2, 16, 16);
            } catch (e) {
              console.error('Gagal menambahkan foto ke PDF:', e);
            }
          }
        }
      }
    });

    doc.save(`laporan-bulanan-${reportMonth}.pdf`);
    setShowReportModal(false);
  };

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center h-full max-w-md mx-auto py-12 px-4">
        <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 w-full">
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center border border-blue-100">
              <Lock className="w-8 h-8" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-slate-800 text-center mb-2">Login Admin</h2>
          <p className="text-sm text-slate-500 text-center mb-8">Masukkan kata sandi untuk mengakses dashboard rekapitulasi kehadiran.</p>
          
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700">Kata Sandi</label>
              <div className="relative">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setLoginError(false);
                  }}
                  placeholder="••••••••"
                  className={`w-full pl-10 pr-4 py-3 rounded-xl border ${loginError ? 'border-red-300 focus:ring-red-500' : 'border-slate-200 focus:ring-blue-500'} focus:outline-none focus:ring-2 shadow-inner text-sm`}
                />
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <KeyRound className="w-5 h-5" />
                </div>
              </div>
              {loginError && <p className="text-xs text-red-500 mt-1">Kata sandi salah. Silakan coba lagi.</p>}
            </div>
            
            <button 
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-2 mt-2"
            >
              Masuk Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 text-red-600 p-4 rounded-lg border border-red-100">
        <p className="font-medium">Terjadi kesalahan:</p>
        <p>{error}</p>
        <button 
          onClick={fetchRecords}
          className="mt-2 text-sm underline hover:text-red-700"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Rekapitulasi Kehadiran</h2>
          <p className="text-sm text-slate-500 mt-1">Daftar absensi siswa harian berdasarkan verifikasi wajah.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-4 sm:mt-0">
          <button 
            onClick={handleClearCacheAndRefresh}
            className="flex items-center gap-2 bg-white text-slate-700 px-4 py-2 rounded-full font-bold text-sm border border-slate-200 shadow-sm hover:bg-slate-50 transition-colors shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh & Clear Cache
          </button>
          <button 
            onClick={() => setShowReportModal(true)}
            disabled={records.length === 0}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-full font-bold text-sm border border-blue-600 shadow-sm shadow-blue-500/20 hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            <FileText className="w-4 h-4" />
            Laporan Bulanan
          </button>
          <button 
            onClick={handleDownloadCSV}
            disabled={records.length === 0}
            className="flex items-center gap-2 bg-white text-slate-700 px-4 py-2 rounded-full font-bold text-sm border border-slate-200 shadow-sm hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            <Download className="w-4 h-4" />
            Unduh Harian (CSV)
          </button>
          <div className="bg-blue-50 text-blue-700 px-4 py-2 rounded-full font-bold text-sm border border-blue-100 shadow-sm shrink-0">
            Total: {records.length} Siswa
          </div>
          <button 
            onClick={handleLogout}
            className="flex items-center gap-2 bg-slate-100 text-slate-600 px-4 py-2 rounded-full font-bold text-sm border border-slate-200 hover:bg-slate-200 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </div>

      <div className="flex bg-slate-100 p-1 rounded-2xl w-fit">
        <button
          onClick={() => setActiveTab('DATA')}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
            activeTab === 'DATA' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <CalendarIcon className="w-4 h-4" />
          Data Kehadiran
        </button>
        <button
          onClick={() => setActiveTab('LEADERBOARD')}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
            activeTab === 'LEADERBOARD' ? "bg-white text-amber-500 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <Trophy className="w-4 h-4" />
          Leaderboard Poin
        </button>
      </div>

      {activeTab === 'LEADERBOARD' && (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 animate-in fade-in duration-300">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                Leaderboard Kedisiplinan
              </h3>
              <p className="text-sm text-slate-500 mt-1">Siswa yang rajin datang awal waktu sebelum jam 07:00 pada bulan {format(parseISO(`${reportMonth}-01`), 'MMMM yyyy', { locale: id })}.</p>
            </div>
            
            <div>
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
          
          <div className="overflow-x-auto rounded-2xl border border-slate-100">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-100">
                <tr>
                  <th scope="col" className="px-6 py-4 font-bold rounded-tl-2xl w-16">Peringkat</th>
                  <th scope="col" className="px-6 py-4 font-bold">Nama Siswa</th>
                  <th scope="col" className="px-6 py-4 font-bold">Nomor Induk</th>
                  <th scope="col" className="px-6 py-4 font-bold text-center">Kehadiran (Masuk)</th>
                  <th scope="col" className="px-6 py-4 font-bold text-right rounded-tr-2xl">Total Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {leaderboardData.length > 0 ? leaderboardData.map((student, idx) => (
                  <tr key={student.studentId} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className={cn(
                        "w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs",
                        idx === 0 ? "bg-amber-100 text-amber-700 ring-2 ring-amber-200" :
                        idx === 1 ? "bg-slate-200 text-slate-600 ring-2 ring-slate-300" :
                        idx === 2 ? "bg-orange-100 text-orange-700 ring-2 ring-orange-200" :
                        "bg-slate-50 text-slate-500"
                      )}>
                        {idx < 3 ? <Medal className="w-4 h-4" /> : idx + 1}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap font-bold text-slate-800">
                      {student.studentName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap font-mono text-slate-500 text-xs">
                      {student.studentId}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className="bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg text-xs font-semibold">
                        {student.attendanceCount} kali
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <span className="text-amber-600 font-extrabold text-lg">
                        {student.points} <span className="text-xs text-amber-500/70 font-semibold uppercase">pts</span>
                      </span>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                      Belum ada data kedisiplinan pada bulan ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'DATA' && (
        <>

      {/* Chart Section */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h3 className="text-lg font-bold text-slate-800">Tren Kehadiran (7 Hari Terakhir)</h3>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-emerald-500 inline-block"></span>
              <span className="text-slate-600">Absen Masuk</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-amber-500 inline-block"></span>
              <span className="text-slate-600">Absen Pulang</span>
            </div>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis 
                dataKey="date" 
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: '#64748b' }}
                dy={10}
              />
              <YAxis 
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: '#64748b' }}
              />
              <Tooltip 
                cursor={{ fill: '#f1f5f9' }}
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' }}
                labelStyle={{ fontWeight: 'bold', color: '#1e293b', marginBottom: '4px' }}
              />
              <Bar 
                dataKey="masuk" 
                name="Absen Masuk" 
                fill="#10b981" 
                radius={[4, 4, 0, 0]} 
                barSize={18}
              />
              <Bar 
                dataKey="pulang" 
                name="Absen Pulang" 
                fill="#f59e0b" 
                radius={[4, 4, 0, 0]} 
                barSize={18}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter and Controls Section */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa atau Nomor Induk / ID..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          {/* Type Filter & Date Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 text-xs font-bold shrink-0">
              <button
                onClick={() => setTypeFilter('ALL')}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition-all",
                  typeFilter === 'ALL' ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                Semua
              </button>
              <button
                onClick={() => setTypeFilter('MASUK')}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5",
                  typeFilter === 'MASUK' ? "bg-emerald-500 text-white shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-200"></span>
                Masuk
              </button>
              <button
                onClick={() => setTypeFilter('PULANG')}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5",
                  typeFilter === 'PULANG' ? "bg-amber-500 text-white shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-200"></span>
                Pulang
              </button>
            </div>

            <div className="relative flex items-center">
              <CalendarIcon className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="pl-9 pr-3 py-2 rounded-2xl border border-slate-200 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-slate-50 cursor-pointer"
              />
            </div>

            <button
              onClick={() => setSelectedDate(format(new Date(), 'yyyy-MM-dd'))}
              className={`px-3 py-2 rounded-2xl text-xs font-bold transition-all border ${
                selectedDate === format(new Date(), 'yyyy-MM-dd')
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Hari Ini
            </button>

            <button
              onClick={() => setSelectedDate(format(subDays(new Date(), 1), 'yyyy-MM-dd'))}
              className={`px-3 py-2 rounded-2xl text-xs font-bold transition-all border ${
                selectedDate === format(subDays(new Date(), 1), 'yyyy-MM-dd')
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Kemarin
            </button>

            {(selectedDate || searchQuery || typeFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSelectedDate('');
                  setSearchQuery('');
                  setTypeFilter('ALL');
                }}
                className="flex items-center gap-1 px-3 py-2 rounded-2xl text-xs font-bold bg-slate-100 text-slate-500 hover:text-slate-700 hover:bg-slate-200 transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Filter Context Info */}
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <span>
            {selectedDate ? (
              <>Menampilkan log tanggal: <strong className="text-slate-800">{format(parseISO(selectedDate), 'dd MMMM yyyy', { locale: id })}</strong></>
            ) : (
              <>Menampilkan <strong className="text-slate-800">semua riwayat kehadiran</strong></>
            )}
            {typeFilter !== 'ALL' && <> • Tipe: <strong className="text-slate-800">{typeFilter === 'PULANG' ? 'Absen Pulang' : 'Absen Masuk'}</strong></>}
            {searchQuery && <> • Kata kunci: <strong className="text-blue-600">"{searchQuery}"</strong></>}
          </span>
          <span className="font-semibold text-slate-600">
            Ditemukan: {filteredRecords.length} dari {records.length} total rekaman
          </span>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Batch Deletion Toolbar */}
        {selectedRecordIds.length > 0 && (
          <div className="bg-rose-50 border-b border-rose-100 px-6 py-3.5 flex items-center justify-between animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center gap-2 text-rose-800 text-xs font-bold">
              <CheckSquare className="w-4 h-4 text-rose-600" />
              <span>{selectedRecordIds.length} data presensi terpilih</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedRecordIds([])}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
              >
                Batal Pilih
              </button>
              <button
                type="button"
                onClick={() => setShowBatchDeleteConfirm(true)}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus {selectedRecordIds.length} Terpilih</span>
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="px-4 py-5 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={filteredRecords.length > 0 && selectedRecordIds.length === filteredRecords.length}
                    onChange={handleSelectAll}
                    disabled={filteredRecords.length === 0}
                    className="w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer"
                  />
                </th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-xs">Bukti Foto</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-xs">Nama Siswa</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-xs">Nomor Induk / ID</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-xs">Tipe Presensi</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-xs">Waktu Kehadiran</th>
                <th className="px-6 py-5 font-bold uppercase tracking-wider text-xs text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center">
                         <span className="text-xl text-slate-400">📅</span>
                      </div>
                      <p className="font-semibold text-slate-700">
                        {selectedDate 
                          ? `Belum ada data kehadiran untuk tanggal ${format(parseISO(selectedDate), 'dd MMMM yyyy', { locale: id })}.`
                          : 'Tidak ada data kehadiran yang sesuai dengan kriteria pencarian.'}
                      </p>
                      <p className="text-xs text-slate-400">Gunakan filter tanggal/tipe lain atau rekam presensi baru melalui menu kamera.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => {
                  const isSelected = selectedRecordIds.includes(record.id);
                  return (
                    <tr 
                      key={record.id} 
                      className={cn(
                        "transition-colors",
                        isSelected ? "bg-rose-50/50 hover:bg-rose-50" : "hover:bg-slate-50"
                      )}
                    >
                      <td className="px-4 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRecord(record.id)}
                          className="w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div className="w-12 h-12 rounded-2xl border-2 border-white shadow-sm overflow-hidden bg-slate-100 ring-1 ring-slate-200">
                          <img 
                            src={record.photoBase64} 
                            alt={`Foto absen ${record.studentName}`}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </div>
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-800">
                        {record.studentName}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500 text-xs">
                        <div className="bg-slate-100 px-2 py-1 rounded-md inline-block border border-slate-200">
                          {record.studentId}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "px-2.5 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5",
                          record.type === 'PULANG'
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        )}>
                          <span className={cn("w-1.5 h-1.5 rounded-full", record.type === 'PULANG' ? "bg-amber-500" : "bg-emerald-500")}></span>
                          {record.type === 'PULANG' ? 'Absen Pulang' : 'Absen Masuk'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-800">
                            {format(new Date(record.timestamp), 'HH:mm:ss')}
                          </span>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {format(new Date(record.timestamp), 'dd MMMM yyyy', { locale: id })}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmRecord(record)}
                          disabled={deletingId === record.id}
                          title="Hapus rekaman ini"
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-all inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* Single Record Delete Confirmation Modal */}
      {deleteConfirmRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-rose-600 mb-4">
              <div className="p-3 bg-rose-100 rounded-2xl">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 text-base">Hapus Rekaman Absen?</h3>
                <p className="text-xs text-slate-500">Tindakan ini tidak dapat dibatalkan.</p>
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 my-4 flex items-center gap-3">
              <img src={deleteConfirmRecord.photoBase64} alt="Bukti Foto" className="w-12 h-12 rounded-xl object-cover ring-1 ring-slate-200" />
              <div className="text-xs">
                <p className="font-bold text-slate-800">{deleteConfirmRecord.studentName}</p>
                <p className="text-slate-500 font-mono">{deleteConfirmRecord.studentId}</p>
                <p className="text-slate-400 text-[10px] mt-0.5">
                  Absen {deleteConfirmRecord.type === 'PULANG' ? 'Pulang' : 'Masuk'} • {format(new Date(deleteConfirmRecord.timestamp), 'HH:mm:ss, dd MMM yyyy', { locale: id })}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmRecord(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDeleteSingle(deleteConfirmRecord.id)}
                disabled={deletingId === deleteConfirmRecord.id}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-500/20 transition-all flex items-center gap-2"
              >
                {deletingId === deleteConfirmRecord.id ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Sekarang</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Confirmation Modal */}
      {showBatchDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-rose-600 mb-4">
              <div className="p-3 bg-rose-100 rounded-2xl">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 text-base">Hapus {selectedRecordIds.length} Data Terpilih?</h3>
                <p className="text-xs text-slate-500">Semua rekaman absen yang dipilih akan dihapus permanen.</p>
              </div>
            </div>

            <div className="bg-rose-50/50 p-4 rounded-2xl border border-rose-100 my-4 text-xs text-slate-700 leading-relaxed">
              Penghapusan secara masal berguna untuk membersihkan data absensi yang tidak valid atau eror. Tindakan ini tidak dapat dikembalikan.
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowBatchDeleteConfirm(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteBatch}
                disabled={isDeletingBatch}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-500/20 transition-all flex items-center gap-2"
              >
                {isDeletingBatch ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Ya, Hapus {selectedRecordIds.length} Data</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-8 right-8 z-50 animate-in slide-in-from-bottom-5 fade-in duration-200">
          <div className={cn(
            "px-5 py-3.5 rounded-2xl shadow-2xl border flex items-center gap-3 text-xs font-bold",
            toastMessage.type === 'success' 
              ? "bg-slate-900 text-white border-slate-800" 
              : "bg-rose-600 text-white border-rose-700"
          )}>
            {toastMessage.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-200" />
            )}
            <span>{toastMessage.text}</span>
            <button 
              type="button" 
              onClick={() => setToastMessage(null)}
              className="ml-2 p-1 text-slate-400 hover:text-white rounded-lg"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Monthly Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3 text-blue-600">
                <div className="p-2.5 bg-blue-50 rounded-2xl border border-blue-100">
                  <FileText className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">Unduh Laporan</h3>
              </div>
              <button onClick={() => setShowReportModal(false)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Pilih Bulan</label>
                <input
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadMonthlyCSV}
                  className="flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition-all group"
                >
                  <FileDown className="w-6 h-6 text-emerald-500 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-bold">Format CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMonthlyPDF}
                  className="flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border border-slate-200 hover:border-rose-500 hover:bg-rose-50 text-slate-600 hover:text-rose-700 transition-all group"
                >
                  <FileDown className="w-6 h-6 text-rose-500 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-bold">Format PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
