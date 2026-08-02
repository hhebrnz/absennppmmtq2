import { useState, useEffect, useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';
import { Trophy, Medal, Star, Crown } from 'lucide-react';
import { type AttendanceRecord } from '../types';
import { cn } from '../lib/utils';

export default function Leaderboard() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [reportMonth, setReportMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRecords = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/attendance');
        if (!response.ok) {
          throw new Error('Gagal mengambil data dari server');
        }
        const data = await response.json();
        setRecords(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecords();
  }, []);

  const leaderboardData = useMemo(() => {
    const monthRecords = records.filter(r => r.timestamp.startsWith(reportMonth) && (r.type || 'MASUK') === 'MASUK');
    
    const pointsMap: Record<string, { studentId: string, studentName: string, points: number, attendanceCount: number }> = {};
    
    monthRecords.forEach(record => {
      const dateObj = new Date(record.timestamp);
      const hours = dateObj.getHours();
      const minutes = dateObj.getMinutes();
      const totalMinutes = hours * 60 + minutes;
      
      let points = 0;
      if (totalMinutes < 420) {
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

    return Object.values(pointsMap).sort((a, b) => b.points - a.points);
  }, [records, reportMonth]);

  const monthName = format(parseISO(`${reportMonth}-01`), 'MMMM yyyy', { locale: id });
  const topStudent = leaderboardData.length > 0 ? leaderboardData[0] : null;

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
      <div className="space-y-6 animate-in fade-in duration-300">
        
        {/* Top Student Appreciation Banner */}
        {topStudent && (
          <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-white/10 rounded-full blur-3xl mix-blend-overlay"></div>
            <div className="relative z-10 flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
              <div className="w-24 h-24 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center shrink-0 border-4 border-white/30 shadow-inner">
                <Crown className="w-12 h-12 text-amber-100 drop-shadow-md" />
              </div>
              <div className="flex-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-bold uppercase tracking-widest text-amber-50 mb-3 border border-white/20">
                  <Star className="w-3.5 h-3.5" />
                  <span>Siswa Terajin Bulan {monthName}</span>
                </div>
                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-2 drop-shadow-md">
                  {topStudent.studentName}
                </h2>
                <p className="text-amber-100 font-medium max-w-lg leading-relaxed">
                  Luar biasa! Berhasil mengumpulkan <span className="font-bold text-white bg-black/10 px-2 py-0.5 rounded-md">{topStudent.points} poin kedisiplinan</span> dari {topStudent.attendanceCount} kehadiran tepat waktu sebelum jam 07:00.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
            <div>
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2.5">
                <Trophy className="w-6 h-6 text-amber-500" />
                Leaderboard Kedisiplinan
              </h3>
              <p className="text-sm text-slate-500 mt-1">Peringkat siswa berdasarkan waktu kehadiran tercepat.</p>
            </div>
            
            <div className="shrink-0 w-full sm:w-auto">
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-slate-50 transition-all hover:bg-slate-100 cursor-pointer"
              />
            </div>
          </div>
          
          <div className="overflow-x-auto rounded-2xl border border-slate-100 shadow-inner bg-slate-50/50">
            {loading ? (
              <div className="flex justify-center items-center h-48">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500"></div>
              </div>
            ) : (
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-100/80 text-xs uppercase text-slate-500 border-b border-slate-200/80">
                  <tr>
                    <th scope="col" className="px-6 py-4 font-bold rounded-tl-2xl w-16">Peringkat</th>
                    <th scope="col" className="px-6 py-4 font-bold">Nama Siswa</th>
                    <th scope="col" className="px-6 py-4 font-bold">Nomor Induk</th>
                    <th scope="col" className="px-6 py-4 font-bold text-center">Kehadiran (Masuk)</th>
                    <th scope="col" className="px-6 py-4 font-bold text-right rounded-tr-2xl">Total Poin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {leaderboardData.length > 0 ? leaderboardData.map((student, idx) => (
                    <tr key={student.studentId} className="hover:bg-slate-50/80 transition-colors group">
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className={cn(
                          "w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shadow-sm",
                          idx === 0 ? "bg-amber-100 text-amber-700 ring-2 ring-amber-200 shadow-amber-500/20" :
                          idx === 1 ? "bg-slate-200 text-slate-600 ring-2 ring-slate-300" :
                          idx === 2 ? "bg-orange-100 text-orange-700 ring-2 ring-orange-200" :
                          "bg-slate-50 text-slate-500 border border-slate-200"
                        )}>
                          {idx < 3 ? <Medal className="w-4.5 h-4.5" /> : idx + 1}
                        </div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap font-bold text-slate-800 text-base">
                        {student.studentName}
                        {idx === 0 && <span className="ml-2 inline-block w-2 h-2 rounded-full bg-amber-500" title="Peringkat 1"></span>}
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap font-mono text-slate-500 text-xs">
                        {student.studentId}
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap text-center">
                        <span className="bg-slate-50 border border-slate-100 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-semibold">
                          {student.attendanceCount} kali
                        </span>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap text-right">
                        <span className={cn(
                          "font-extrabold text-lg",
                          idx === 0 ? "text-amber-600" : "text-slate-700"
                        )}>
                          {student.points} <span className="text-[10px] text-slate-400 font-semibold uppercase ml-0.5">pts</span>
                        </span>
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={5} className="px-6 py-16 text-center text-slate-400 bg-slate-50/50">
                        <div className="flex flex-col items-center justify-center gap-3">
                          <Trophy className="w-10 h-10 text-slate-300" />
                          <p>Belum ada data kedisiplinan pada bulan ini.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
