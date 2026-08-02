export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  timestamp: string; // ISO format
  photoBase64: string;
  type?: 'MASUK' | 'PULANG';
}

export interface Student {
  id: string;
  name: string;
}
