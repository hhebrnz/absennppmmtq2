import { useEffect, useRef, useState, useCallback, type FormEvent, type ChangeEvent } from 'react';
import { FaceDetector, FilesetResolver, Detection } from '@mediapipe/tasks-vision';
import { CheckCircle2, AlertCircle, Search, User, CameraOff, RefreshCw, ExternalLink, Upload, Camera, LogIn, LogOut, Sliders, Sun, Moon, Zap, Settings, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import { type AttendanceRecord } from '../types';
import { playShutterSound, playSuccessSound } from '../lib/audio';

export default function CameraAttendance() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [faceDetector, setFaceDetector] = useState<FaceDetector | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [isFaceDetected, setIsFaceDetected] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);


  // 3-Second Preparation Timer State
  const [countdown, setCountdown] = useState<number | null>(null);

  // Photo Preview & Retake State
  const [capturedPhotoBase64, setCapturedPhotoBase64] = useState<string | null>(null);
  const [retakeCount, setRetakeCount] = useState<number>(0);
  const MAX_RETAKES = 2;

  // Camera Permission & Status state
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [uploadedPhotoBase64, setUploadedPhotoBase64] = useState<string | null>(null);
  
  // Form State
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [attendanceType, setAttendanceType] = useState<'MASUK' | 'PULANG'>('MASUK');
  
  // Recent Records
  const [recentRecords, setRecentRecords] = useState<AttendanceRecord[]>([]);

  const fetchRecent = async () => {
    try {
      const response = await fetch('/api/attendance');
      if (response.ok) {
        const data = await response.json();
        setRecentRecords(data.slice(0, 5));
      }
    } catch (e) {
      console.warn(e);
    }
  };

  useEffect(() => {
    fetchRecent();
  }, []);

  // Setup MediaPipe with dynamic sensitivity confidence threshold
  useEffect(() => {
    let detector: FaceDetector | null = null;
    let isCancelled = false;
    
    const initModel = async () => {
      try {
        setIsModelLoading(true);
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        if (isCancelled) return;

        const confidence = 0.5;

        detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          minDetectionConfidence: confidence
        });

        if (!isCancelled) {
          setFaceDetector(detector);
        }
      } catch (error) {
        console.warn("Gagal memuat model pendeteksi wajah:", error);
        setErrorMessage("Gagal memuat model AI. Silakan muat ulang halaman.");
      } finally {
        if (!isCancelled) {
          setIsModelLoading(false);
        }
      }
    };

    initModel();

    return () => {
      isCancelled = true;
      if (detector) {
        detector.close();
      }
    };
  }, []);

  // Function to start camera
  const startCamera = useCallback(async () => {
    setCameraError(null);
    setUploadedPhotoBase64(null);
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch (err: any) {
      console.warn("Camera access denied or unavailable:", err.message);
      setCameraActive(false);
      if (err.name === 'NotAllowedError' || err.message === 'Permission denied') {
        setCameraError("Akses kamera ditolak. Klik 'Buka di Tab Baru' atau izinkan akses kamera di pengaturan peramban Anda.");
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError("Kamera tidak ditemukan pada perangkat ini. Gunakan opsi unggah foto di bawah.");
      } else {
        setCameraError("Tidak dapat mengakses kamera. Pastikan izin kamera telah diberikan di peramban Anda.");
      }
    }
  }, []);

  // Setup Camera & Detection Loop
  useEffect(() => {
    let animationFrameId: number;
    let lastVideoTime = -1;

    const predictWebcam = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      if (!video || !canvas || !faceDetector || !cameraActive) return;
      
      // Ensure canvas dimensions match the video
      if (video.videoWidth > 0 && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      
      let startTimeMs = performance.now();
      
      if (video.currentTime !== lastVideoTime && video.readyState >= 2) {
        lastVideoTime = video.currentTime;
        try {
          const detections = faceDetector.detectForVideo(video, startTimeMs).detections;
          drawDetections(detections, canvas);
          setIsFaceDetected(detections.length > 0);
        } catch (e) {
          console.warn(e);
        }
      }
      
      animationFrameId = requestAnimationFrame(predictWebcam);
    };

    if (faceDetector && !isModelLoading) {
      startCamera();
    }

    if (cameraActive) {
      animationFrameId = requestAnimationFrame(predictWebcam);
    }

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [faceDetector, isModelLoading, cameraActive, startCamera]);

  const drawDetections = (detections: Detection[], canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    for (const detection of detections) {
      if (detection.boundingBox) {
        const { originX, originY, width, height } = detection.boundingBox;
        
        // Draw green bounding box
        ctx.strokeStyle = '#22c55e'; // tailwind green-500
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(originX, originY, width, height, 12);
        ctx.stroke();
        
        // Add a subtle glow/shadow
        ctx.shadowColor = 'rgba(34, 197, 94, 0.5)';
        ctx.shadowBlur = 10;
        
        // Target indicators on corners
        const length = 20;
        ctx.lineWidth = 6;
        
        // Top Left
        ctx.beginPath(); ctx.moveTo(originX, originY + length); ctx.lineTo(originX, originY); ctx.lineTo(originX + length, originY); ctx.stroke();
        // Top Right
        ctx.beginPath(); ctx.moveTo(originX + width - length, originY); ctx.lineTo(originX + width, originY); ctx.lineTo(originX + width, originY + length); ctx.stroke();
        // Bottom Left
        ctx.beginPath(); ctx.moveTo(originX, originY + height - length); ctx.lineTo(originX, originY + height); ctx.lineTo(originX + length, originY + height); ctx.stroke();
        // Bottom Right
        ctx.beginPath(); ctx.moveTo(originX + width - length, originY + height); ctx.lineTo(originX + width, originY + height); ctx.lineTo(originX + width, originY + height - length); ctx.stroke();
        
        // Reset shadow
        ctx.shadowBlur = 0;
      }
    }
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setUploadedPhotoBase64(base64);
      setIsFaceDetected(true);
      setCameraError(null);
    };
    reader.readAsDataURL(file);
  };

  const playBeepSound = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 pitch
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
    } catch (e) {
      // Audio playback fallback
    }
  };

  const executeAttendanceSubmission = async (photoData: string) => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      if (!photoData) {
        throw new Error("Gagal mengambil foto sebagai bukti kehadiran.");
      }

      // Submit to backend
      const response = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          studentName,
          photoBase64: photoData,
          type: attendanceType
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Gagal menyimpan data kehadiran");
      }

      // Success handling
      setSuccessMessage(`Absen ${attendanceType === 'PULANG' ? 'Pulang' : 'Masuk'} ${studentName} berhasil dicatat!`);
      playSuccessSound();
      fetchRecent();
      
      // Optimasi Performa: Bersihkan cache foto/base64 dari memori segera setelah berhasil
      setUploadedPhotoBase64(null);
      setCapturedPhotoBase64(null);
      
      // Reset form fields after 3 seconds
      setTimeout(() => {
        setSuccessMessage(null);
        setStudentId('');
        setStudentName('');
        setRetakeCount(0);
      }, 3000);

    } catch (err: any) {
      setErrorMessage(err.message || "Terjadi kesalahan saat memproses absensi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCaptureAndSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isFaceDetected || !studentId || !studentName || isSubmitting || countdown !== null) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    // If manual uploaded photo, skip countdown timer and submit
    if (uploadedPhotoBase64) {
      executeAttendanceSubmission(uploadedPhotoBase64);
      return;
    }

    // Start 3-second preparation timer
    setCountdown(3);
    playBeepSound();

    let currentCount = 3;
    const timer = setInterval(() => {
      currentCount -= 1;
      if (currentCount > 0) {
        setCountdown(currentCount);
        playBeepSound();
      } else {
        clearInterval(timer);
        setCountdown(0);
        setTimeout(() => {
          setCountdown(null);
          playShutterSound();
          
          if (videoRef.current) {
            const canvas = document.createElement('canvas');
            canvas.width = videoRef.current.videoWidth || 640;
            canvas.height = videoRef.current.videoHeight || 480;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
              const photoData = canvas.toDataURL('image/jpeg', 0.8);
              setCapturedPhotoBase64(photoData);
            }
          }
        }, 350);
      }
    }, 1000);
  };

  const handleConfirmSubmit = () => {
    if (capturedPhotoBase64) {
      executeAttendanceSubmission(capturedPhotoBase64);
    }
  };

  const handleRetake = () => {
    if (retakeCount < MAX_RETAKES) {
      setCapturedPhotoBase64(null);
      setRetakeCount(prev => prev + 1);
    }
  };

  const isFormValid = studentId.trim().length > 0 && studentName.trim().length > 0;
  const isButtonEnabled = isFaceDetected && isFormValid && !isSubmitting && !isModelLoading && countdown === null;

  return (
    <div className="flex-1 flex gap-6 p-4 sm:p-6 overflow-hidden max-w-[1400px] w-full mx-auto">
      {/* Hidden file input for photo upload fallback */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleImageUpload} 
        accept="image/*" 
        className="hidden" 
      />

      {/* Left Column: Camera View */}
      <div className="flex-1 flex flex-col gap-4 relative">
        <div className="flex-1 bg-slate-900 rounded-3xl relative overflow-hidden ring-4 ring-slate-200 border-8 border-white shadow-2xl flex items-center justify-center">
          
          <div ref={containerRef} className="absolute inset-0 w-full h-full">
            {isModelLoading && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/80 text-white">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-white mb-4"></div>
                <p className="font-medium">Memuat Modul AI...</p>
              </div>
            )}

            {/* Camera Permission Error Overlay */}
            {cameraError && !uploadedPhotoBase64 && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/95 text-white p-6 text-center">
                <div className="w-16 h-16 bg-red-500/20 text-red-400 rounded-full flex items-center justify-center mb-4 border border-red-500/30">
                  <CameraOff className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold mb-2">Izin Kamera Diperlukan</h3>
                <p className="text-sm text-slate-300 max-w-md mb-6 leading-relaxed">
                  {cameraError}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => startCamera()}
                    className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg transition-all"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Izinkan / Coba Lagi Kamera
                  </button>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Buka di Tab Baru
                  </a>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
                  >
                    <Upload className="w-4 h-4" />
                    Unggah Foto Manual
                  </button>
                </div>
              </div>
            )}

            {/* Render uploaded image preview if user uploaded a file */}
            {uploadedPhotoBase64 ? (
              <img 
                src={uploadedPhotoBase64} 
                alt="Foto Bukti" 
                className="absolute w-full h-full object-cover z-0" 
              />
            ) : (
              <video
                ref={videoRef}
                className="absolute w-full h-full object-cover z-0"
                autoPlay
                playsInline
                muted
                style={{ transform: 'scaleX(-1)' }} // Mirror video
              />
            )}

            <canvas
              ref={canvasRef}
              className="absolute w-full h-full object-cover z-10 pointer-events-none"
              style={{ transform: 'scaleX(-1)' }} // Mirror canvas to match video
            />
          </div>

          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent z-10 pointer-events-none"></div>

          {/* AI Guide Overlays */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60%] sm:w-72 h-[60%] sm:h-96 border-2 border-white/20 rounded-[4rem] flex flex-col items-center justify-between py-8 z-10 pointer-events-none transition-colors duration-500">
            {isFaceDetected && (
              <>
                <div className="w-4 h-4 border-t-4 border-l-4 border-green-500 absolute -top-1 -left-1 rounded-tl-xl"></div>
                <div className="w-4 h-4 border-t-4 border-r-4 border-green-500 absolute -top-1 -right-1 rounded-tr-xl"></div>
                <div className="w-4 h-4 border-b-4 border-l-4 border-green-500 absolute -bottom-1 -left-1 rounded-bl-xl"></div>
                <div className="w-4 h-4 border-b-4 border-r-4 border-green-500 absolute -bottom-1 -right-1 rounded-br-xl"></div>
              </>
            )}
            
            <div className="mt-auto flex flex-col items-center">
              {isFaceDetected && (
                <div className="bg-green-500/20 px-3 py-1 rounded-full border border-green-400/30 backdrop-blur-sm animate-in fade-in zoom-in duration-300">
                  <p className="text-[10px] font-bold text-green-400 tracking-widest uppercase">
                    {uploadedPhotoBase64 ? 'Foto Siap' : 'Face Detected'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="absolute top-6 left-6 flex items-center gap-2 z-20">
            <div className={cn("w-3 h-3 rounded-full animate-pulse", cameraActive ? "bg-red-500" : "bg-amber-500")}></div>
            <span className="text-white text-xs font-medium tracking-wide uppercase drop-shadow-md">
              {uploadedPhotoBase64 ? 'Uploaded Photo' : cameraActive ? 'Live Camera' : 'Camera Standby'}
            </span>
          </div>


          {/* Input Form Overlay */}
          {(cameraActive || uploadedPhotoBase64) && !capturedPhotoBase64 && (
            <div className="absolute top-4 sm:top-6 left-4 sm:left-6 w-[calc(100%-32px)] sm:max-w-[320px] z-30">
              <form onSubmit={handleCaptureAndSubmit} className="bg-slate-900/60 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/20 shadow-xl">
              <div className="flex flex-col gap-3">
                {/* Attendance Type Switch */}
                <div className="grid grid-cols-2 gap-2 bg-slate-900/80 p-1.5 rounded-xl border border-white/10 shadow-inner">
                  <button
                    type="button"
                    onClick={() => setAttendanceType('MASUK')}
                    className={cn(
                      "py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2",
                      attendanceType === 'MASUK'
                        ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/30 ring-1 ring-emerald-400"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    )}
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Absen Masuk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceType('PULANG')}
                    className={cn(
                      "py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2",
                      attendanceType === 'PULANG'
                        ? "bg-amber-500 text-white shadow-md shadow-amber-500/30 ring-1 ring-amber-400"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    )}
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Absen Pulang</span>
                  </button>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="Masukkan NIS..." 
                    className="w-full bg-white rounded-xl py-3 px-10 text-sm shadow-inner focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800" 
                    required
                  />
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <Search className="w-5 h-5" />
                  </div>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Nama Lengkap Siswa..." 
                    className="w-full bg-white rounded-xl py-3 px-10 text-sm shadow-inner focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800" 
                    required
                  />
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <User className="w-5 h-5" />
                  </div>
                </div>
                <button 
                  type="submit"
                  disabled={!isButtonEnabled}
                  className={cn(
                    "w-full font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-3 mt-1",
                    isButtonEnabled 
                      ? attendanceType === 'PULANG'
                        ? "bg-amber-500 hover:bg-amber-600 text-white shadow-lg shadow-amber-500/30"
                        : "bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/30"
                      : "bg-white/40 text-white/70 cursor-not-allowed backdrop-blur-sm"
                  )}
                >
                  {isSubmitting ? (
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-current"></div>
                  ) : countdown !== null ? (
                    <span className="animate-pulse flex items-center gap-2 text-amber-300">
                      <span>Bersiap... ({countdown}s)</span>
                    </span>
                  ) : (
                    <>
                      <Camera className="w-5 h-5" />
                      <span>{attendanceType === 'PULANG' ? 'REKAM ABSEN PULANG' : 'REKAM ABSEN MASUK'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
          )}

          {/* Photo Preview Overlay */}
          {capturedPhotoBase64 && !isSubmitting && !successMessage && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-200">
              <div className="bg-slate-800 p-4 sm:p-6 rounded-3xl shadow-2xl border border-white/10 max-w-sm w-full mx-4">
                <h3 className="text-white font-bold text-center mb-4 text-lg">Preview Foto</h3>
                <div className="w-full aspect-[4/3] rounded-2xl overflow-hidden mb-6 ring-2 ring-white/20 shadow-inner">
                  <img src={capturedPhotoBase64} alt="Preview" className="w-full h-full object-cover scale-x-[-1]" />
                </div>
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={handleConfirmSubmit}
                    className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2 transition-all"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Kirim Absen {attendanceType === 'PULANG' ? 'Pulang' : 'Masuk'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRetake}
                    disabled={retakeCount >= MAX_RETAKES}
                    className={cn(
                      "w-full font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all",
                      retakeCount >= MAX_RETAKES 
                        ? "bg-slate-700 text-slate-500 cursor-not-allowed"
                        : "bg-slate-700/50 hover:bg-slate-700 text-white border border-white/10"
                    )}
                  >
                    <RefreshCw className="w-5 h-5" />
                    <span>Ulangi Foto {retakeCount < MAX_RETAKES ? `(Sisa: ${MAX_RETAKES - retakeCount})` : '(Habis)'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3-Second Countdown Overlay */}
          {countdown !== null && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-200 pointer-events-none">
              <div className="flex flex-col items-center gap-3">
                <div className="w-28 h-28 rounded-full bg-white/20 border-4 border-white flex items-center justify-center shadow-2xl backdrop-blur-md animate-bounce">
                  <span className="text-6xl font-black text-white drop-shadow-lg">
                    {countdown > 0 ? countdown : '📸'}
                  </span>
                </div>
                <p className="text-white font-extrabold text-lg tracking-wide uppercase drop-shadow-md">
                  {countdown > 0 ? 'Bersiap di Depan Kamera...' : 'Senyum! Mengambil Foto...'}
                </p>
                <span className="text-xs text-slate-200 font-medium bg-black/40 px-3.5 py-1 rounded-full border border-white/20">
                  Pastikan wajah pas di tengah bingkai
                </span>
              </div>
            </div>
          )}

          {/* Success Animation Overlay */}
          {successMessage && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-green-500/20 backdrop-blur-sm animate-in fade-in duration-300">
              <div className="bg-white p-6 rounded-full shadow-2xl animate-in zoom-in-50 spin-in-12 duration-500">
                <CheckCircle2 className="w-16 h-16 text-green-500" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Status and Logs */}
      <aside className="w-80 hidden lg:flex flex-col gap-6 h-full">
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 shrink-0">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">Status Sistem</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">Kamera</span>
              <span className={cn("text-xs font-bold flex items-center gap-1", cameraActive ? "text-green-500" : "text-amber-500")}>
                {cameraActive ? "READY" : "STANDBY"} <div className={cn("w-1.5 h-1.5 rounded-full", cameraActive ? "bg-green-500" : "bg-amber-500")}></div>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">MediaPipe AI</span>
              <span className="text-xs font-bold text-green-500 flex items-center gap-1">AKTIF <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div></span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">Server Sync</span>
              <span className="text-xs font-bold text-blue-500 flex items-center gap-1">STABIL <div className="w-1.5 h-1.5 bg-blue-500 rounded-full"></div></span>
            </div>
          </div>
          {cameraError && (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl text-xs font-bold transition-colors"
            >
              <Upload className="w-4 h-4" />
              Unggah Foto
            </button>
          )}
        </div>



        <div className="flex-1 bg-white rounded-3xl p-6 shadow-sm border border-slate-200 overflow-hidden flex flex-col">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4 shrink-0">Absensi Terbaru</h3>
          <div className="flex-1 space-y-4 overflow-y-auto pr-2 custom-scrollbar">
            {recentRecords.length === 0 ? (
              <div className="text-center text-sm text-slate-500 py-8">Belum ada absensi hari ini.</div>
            ) : (
              recentRecords.map((record, idx) => (
                <div key={record.id} className={cn("flex items-center gap-3 p-3 bg-slate-50 rounded-2xl transition-all", idx > 2 ? "opacity-60" : "")}>
                  <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden ring-2 ring-white shrink-0">
                    <img src={record.photoBase64} alt={record.studentName} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-800 truncate">{record.studentName}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={cn(
                        "px-1.5 py-0.5 text-[9px] font-bold rounded-md uppercase tracking-wider",
                        record.type === 'PULANG' ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                      )}>
                        {record.type || 'MASUK'}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        • {new Date(record.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          <Link to="/dashboard" className="mt-4 text-center text-xs font-semibold text-blue-600 hover:text-blue-700 shrink-0 block w-full py-2">Lihat Semua Log &rarr;</Link>
        </div>
      </aside>

      {/* Floating Notifications */}
      <div className="fixed bottom-8 right-8 flex flex-col items-end gap-3 z-50 pointer-events-none">
        {successMessage && (
          <div className="bg-white px-6 py-4 rounded-2xl shadow-2xl border-l-4 border-green-500 flex items-center gap-4 animate-in slide-in-from-right-8 fade-in">
            <div className="w-10 h-10 bg-green-100 text-green-600 rounded-full flex items-center justify-center shrink-0">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">Absensi Berhasil!</p>
              <p className="text-[11px] text-slate-500">Data kehadiran telah disimpan di server.</p>
            </div>
          </div>
        )}
        {errorMessage && (
          <div className="bg-white px-6 py-4 rounded-2xl shadow-2xl border-l-4 border-red-500 flex items-center gap-4 animate-in slide-in-from-right-8 fade-in">
            <div className="w-10 h-10 bg-red-100 text-red-600 rounded-full flex items-center justify-center shrink-0">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">Gagal Memproses</p>
              <p className="text-[11px] text-slate-500">{errorMessage}</p>
            </div>
          </div>
        )}
      </div>


    </div>
  );
}
