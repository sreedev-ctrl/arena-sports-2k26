
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyCTZCwH9MLppRzgwe1FZBqBT8A-MYjvnds",
    authDomain: "arena-sports-2k26.firebaseapp.com",
    projectId: "arena-sports-2k26",
    storageBucket: "arena-sports-2k26.firebasestorage.app",
    messagingSenderId: "986048636546",
    appId:"1:986048636546:web:fcdc705c67fff1ea9a369b"
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };