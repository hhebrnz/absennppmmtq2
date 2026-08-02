import { db } from '../firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, where } from 'firebase/firestore';
import { type AttendanceRecord } from '../types';

const ATTENDANCE_COLLECTION = 'attendance_records';

export const fetchAttendanceRecords = async (): Promise<AttendanceRecord[]> => {
  const q = query(collection(db, ATTENDANCE_COLLECTION), orderBy('timestamp', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({
    ...doc.data(),
    id: doc.id,
  })) as AttendanceRecord[];
};

export const addAttendanceRecord = async (
  studentId: string,
  studentName: string,
  photoBase64: string,
  type: 'MASUK' | 'PULANG'
): Promise<AttendanceRecord> => {
  const todayStr = new Date().toISOString().split('T')[0];
  
  // check duplicates
  const q = query(collection(db, ATTENDANCE_COLLECTION));
  const snapshot = await getDocs(q);
  const records = snapshot.docs.map(d => ({ ...d.data(), id: d.id })) as AttendanceRecord[];
  
  const alreadyAttended = records.find(r => {
    const isSameStudent = r.studentId.trim().toLowerCase() === studentId.trim().toLowerCase();
    const rType = r.type || 'MASUK';
    const isSameType = rType === type;
    const isToday = r.timestamp && r.timestamp.startsWith(todayStr);
    return isSameStudent && isSameType && isToday;
  });

  if (alreadyAttended) {
    throw new Error(`Siswa "${studentName}" (${studentId}) sudah melakukan Absen ${type === 'PULANG' ? 'Pulang' : 'Masuk'} hari ini!`);
  }

  const newRecord = {
    studentId: studentId.trim(),
    studentName: studentName.trim(),
    timestamp: new Date().toISOString(),
    photoBase64,
    type
  };
  
  const docRef = await addDoc(collection(db, ATTENDANCE_COLLECTION), newRecord);
  return { ...newRecord, id: docRef.id };
};

export const deleteAttendanceRecord = async (id: string): Promise<void> => {
  await deleteDoc(doc(db, ATTENDANCE_COLLECTION, id));
};

export const deleteBatchAttendanceRecords = async (ids: string[]): Promise<void> => {
  const deletePromises = ids.map(id => deleteDoc(doc(db, ATTENDANCE_COLLECTION, id)));
  await Promise.all(deletePromises);
};
