import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCUyTmnYhpo3emPZI6AHUG_5RA3Ojcxaq8",
  authDomain: "gen-lang-client-0079099079.firebaseapp.com",
  projectId: "gen-lang-client-0079099079",
  storageBucket: "gen-lang-client-0079099079.firebasestorage.app",
  messagingSenderId: "496678962583",
  appId: "1:496678962583:web:b3fdd5907fac821d1ff0d2",
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, "ai-studio-sistemabsensiwaj-dfeb862c-fd9d-4383-b567-4bff1af82d63");
