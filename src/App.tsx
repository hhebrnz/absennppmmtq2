import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Camera, LayoutDashboard, Trophy } from 'lucide-react';
import CameraAttendance from './components/CameraAttendance';
import Dashboard from './components/Dashboard';
import Leaderboard from './components/Leaderboard';

function Navigation() {
  const [time, setTime] = useState(new Date());
  
  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const location = useLocation();

  return (
    <header className="h-16 flex items-center justify-between px-4 md:px-8 bg-white border-b border-slate-200 shadow-sm z-10 shrink-0">
      <div className="flex items-center gap-3">
        <Link to="/" className="w-9 h-9 rounded-lg flex items-center justify-center hover:opacity-80 transition-opacity cursor-pointer overflow-hidden bg-white">
          <img src="/logo.svg" alt="Logo" className="w-full h-full object-contain" />
        </Link>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900 flex items-center">
          <Link to="/">SmartAbsensi</Link>
          <span className="text-slate-400 font-normal ml-2 hidden sm:inline">| PPMMTQ</span>
        </h1>
      </div>

      <div className="flex items-center gap-4 md:gap-6">
        <div className="text-right hidden sm:block">
          <p className="text-sm font-medium leading-none">
            {time.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {time.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB
          </p>
        </div>

        <div className="h-8 w-px bg-slate-200 hidden sm:block"></div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link 
            to="/leaderboard"
            className={`flex items-center gap-2 px-3 py-2 sm:px-4 sm:py-2 text-sm font-bold rounded-full transition-colors ${location.pathname === '/leaderboard' ? 'bg-amber-100 text-amber-700 border border-amber-200' : 'text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
          >
            <Trophy className="w-4 h-4" />
            <span className="hidden sm:inline">Leaderboard</span>
          </Link>

          {location.pathname !== '/' && (
            <Link 
              to="/"
              className="px-4 py-2 text-sm font-bold text-blue-600 border border-blue-100 bg-blue-50 rounded-full hover:bg-blue-100 transition-colors"
            >
              Kembali ke Kamera
            </Link>
          )}

          {location.pathname !== '/dashboard' && (
            <Link 
              to="/dashboard"
              className="px-4 py-2 text-sm font-bold text-slate-600 border border-slate-200 bg-white rounded-full hover:bg-slate-50 transition-colors hidden sm:block"
            >
              Dashboard Admin
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="h-screen bg-slate-50 flex flex-col font-sans overflow-hidden">
        <Navigation />
        
        {/* Main Content Area */}
        <main className="flex-1 flex overflow-hidden">
          <Routes>
            <Route path="/" element={<CameraAttendance />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/dashboard" element={<div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full"><Dashboard /></div>} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
