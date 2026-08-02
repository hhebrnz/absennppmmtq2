import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';

const DATA_FILE = path.join(process.cwd(), 'attendance_data.json');

// Initialize data file if it doesn't exist
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify([]));
}

const getRecords = () => {
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.warn("Error reading data:", error);
    return [];
  }
};

const saveRecord = (record: any) => {
  const records = getRecords();
  records.push(record);
  fs.writeFileSync(DATA_FILE, JSON.stringify(records, null, 2));
};

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Increase payload limit for base64 images
  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Get all attendance records
  app.get('/api/attendance', (req, res) => {
    const records = getRecords();
    // Sort by newest first
    records.sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    res.json(records);
  });

  // Submit attendance with duplicate check
  app.post('/api/attendance', (req, res) => {
    const { studentId, studentName, photoBase64, type } = req.body;
    
    if (!studentId || !studentName || !photoBase64) {
      return res.status(400).json({ error: 'Data tidak lengkap (ID, nama, dan foto wajib ada)' });
    }

    const attendanceType = type === 'PULANG' ? 'PULANG' : 'MASUK';
    const records = getRecords();
    const todayStr = new Date().toISOString().split('T')[0];

    // Check if student already recorded attendance of the same type today
    const alreadyAttended = records.find((r: any) => {
      const isSameStudent = r.studentId.trim().toLowerCase() === studentId.trim().toLowerCase();
      const rType = r.type || 'MASUK';
      const isSameType = rType === attendanceType;
      const isToday = r.timestamp && r.timestamp.startsWith(todayStr);
      return isSameStudent && isSameType && isToday;
    });

    if (alreadyAttended) {
      return res.status(400).json({ 
        error: `Siswa "${studentName}" (${studentId}) sudah melakukan Absen ${attendanceType === 'PULANG' ? 'Pulang' : 'Masuk'} hari ini!` 
      });
    }

    const newRecord = {
      id: crypto.randomUUID(),
      studentId: studentId.trim(),
      studentName: studentName.trim(),
      timestamp: new Date().toISOString(),
      photoBase64,
      type: attendanceType
    };

    saveRecord(newRecord);
    res.status(201).json(newRecord);
  });

  // Delete a single attendance record by ID
  app.delete('/api/attendance/:id', (req, res) => {
    const { id } = req.params;
    let records = getRecords();
    const initialLength = records.length;
    records = records.filter((r: any) => r.id !== id);

    if (records.length === initialLength) {
      return res.status(404).json({ error: 'Data presensi tidak ditemukan' });
    }

    fs.writeFileSync(DATA_FILE, JSON.stringify(records, null, 2));
    res.json({ success: true, message: 'Data presensi berhasil dihapus' });
  });

  // Delete batch attendance records
  app.post('/api/attendance/delete-batch', (req, res) => {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ID records tidak valid' });
    }

    let records = getRecords();
    const initialLength = records.length;
    const idSet = new Set(ids);
    records = records.filter((r: any) => !idSet.has(r.id));

    const deletedCount = initialLength - records.length;
    fs.writeFileSync(DATA_FILE, JSON.stringify(records, null, 2));

    res.json({ success: true, deletedCount, message: `${deletedCount} data presensi berhasil dihapus` });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production serving
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
