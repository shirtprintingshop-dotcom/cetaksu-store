import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAdIzxqerh5tLBNDyoec2hYKjvhrXpr7jA",
  authDomain: "cetaksu-84639.firebaseapp.com",
  projectId: "cetaksu-84639",
  storageBucket: "cetaksu-84639.firebasestorage.app",
  messagingSenderId: "575257334775",
  appId: "1:575257334775:web:356baed85f33d0ec6c54f2",
  measurementId: "G-B9SBD4Q3N5",
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export const CLOUDINARY_CLOUD_NAME = "hwmn9oh6";
export const CLOUDINARY_UPLOAD_PRESET = "cetaksu_unsigned";

export default app;