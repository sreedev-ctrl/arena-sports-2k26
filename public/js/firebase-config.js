// ARENA SPORTS 2K26
// Firebase Configuration

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyCTZCwH9MLppRzgwe1FZBqBT8A-MYjvnds",
    authDomain: "arena-sports-2k26.firebaseapp.com",
    projectId: "arena-sports-2k26",
    storageBucket: "arena-sports-2k26.firebasestorage.app",
    messagingSenderId: "986048636546",
    appId: "1:986048636546:web:fcdc705c67fff1ea9a369b"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Authentication
const auth = getAuth(app);

// Initialize Firestore
const db = getFirestore(app);

// Export Firebase services
export { app, auth, db };