import { auth, db } from "./firebase-config.js";

import {
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    collection,
    doc,
    getDocs,
    onSnapshot,
    writeBatch,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


/* =====================================
   CONFIGURATION
===================================== */

const ADMIN_UIDS = [
    "EEtN4LyE6KUMeLht7NIPSr6iQGv2",
    "iwPoGKq5bocF88dLjV0oZ31riq23"
];

const TEAM_NAMES = {
    titans: "TITANS",
    phoenix: "PHOENIX",
    spectra: "SPECTRA"
};

const TEAM_IDS = Object.keys(TEAM_NAMES);

const POINTS = {
    Individual: {
        1: 5,
        2: 3,
        3: 1
    },

    Group: {
        1: 10,
        2: 5,
        3: 3
    }
};

let currentResults = [];
let unsubscribeResults = null;


/* =====================================
   ELEMENTS
===================================== */

const loginSection = document.getElementById("loginSection");
const adminDashboard = document.getElementById("adminDashboard");

const loginForm = document.getElementById("loginForm");
const loginStatus = document.getElementById("loginStatus");

const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");

const togglePassword = document.getElementById("togglePassword");
const forgotPassword = document.getElementById("forgotPassword");
const logoutButton = document.getElementById("logoutButton");

const resultForm = document.getElementById("resultForm");

const eventName = document.getElementById("eventName");
const eventCategory = document.getElementById("eventCategory");
const eventType = document.getElementById("eventType");
const eventGender = document.getElementById("eventGender");

const studentEntries = document.getElementById("studentEntries");
const addStudentButton = document.getElementById("addStudentButton");
const publishEventButton = document.getElementById("publishEventButton");
const resultMessage = document.getElementById("resultMessage");

const backupButton = document.getElementById("backupButton");
const backupStatus = document.getElementById("backupStatus");

const syncButton = document.getElementById("syncButton");
const syncStatus = document.getElementById("syncStatus");

const adminResults = document.getElementById("adminResults");


/* =====================================
   HELPER FUNCTIONS
===================================== */

function normalizeTeam(value) {

    const team = String(value || "").trim().toLowerCase();

    if (TEAM_IDS.includes(team)) {
        return team;
    }

    const normalizedName = team.toUpperCase();

    const matchingTeam = Object.keys(TEAM_NAMES).find(
        id => TEAM_NAMES[id] === normalizedName
    );

    return matchingTeam || "";

}


function getEventPoints(type, position) {

    const normalizedType = String(type || "").toLowerCase();

    let pointCategory;

    if (normalizedType.includes("group")) {

        pointCategory = "Group";

    } else if (normalizedType.includes("individual")) {

        pointCategory = "Individual";

    } else {

        return 0;

    }

    return POINTS[pointCategory][Number(position)] || 0;

}


function getParticipantName(student) {

    return (
        student.studentName ||
        student.name ||
        student.participantName ||
        "Unknown"
    );

}


function getParticipantTeam(student) {

    return normalizeTeam(
        student.team || student.teamName
    );

}


function getParticipantPoints(student, eventTypeValue) {

    const storedPoints = Number(student.points);

    if (Number.isFinite(storedPoints) && storedPoints > 0) {

        return storedPoints;

    }

    return getEventPoints(
        eventTypeValue,
        student.position
    );

}


function getResultStudents(result) {

    if (Array.isArray(result.students)) {

        return result.students;

    }

    // Support older individual participant-shaped result documents.

    if (result.name || result.studentName || result.participantName) {

        return [result];

    }

    return [];

}


function getParticipantKey(student, eventId) {

    return [

        String(eventId || student.eventId || ""),

        String(student.position || ""),

        getParticipantName(student).trim().toLowerCase(),

        getParticipantTeam(student)

    ].join("|");

}


/* =====================================
   LOGIN
===================================== */

loginForm.addEventListener("submit", async (e) => {

    e.preventDefault();

    loginStatus.textContent = "Signing in...";

    try {

        await signInWithEmailAndPassword(
            auth,
            loginEmail.value.trim(),
            loginPassword.value
        );

    } catch (error) {

        loginStatus.textContent = "Login failed: " + error.message;

    }

});


/* PASSWORD VISIBILITY */

togglePassword.addEventListener("click", () => {

    const isPassword = loginPassword.type === "password";

    loginPassword.type = isPassword ? "text" : "password";

    togglePassword.textContent = isPassword ? "🙈" : "👁";

});


/* FORGOT PASSWORD */

forgotPassword.addEventListener("click", async () => {

    const email = loginEmail.value.trim();

    if (!email) {

        loginStatus.textContent = "Enter your email address first.";

        return;

    }

    try {

        await sendPasswordResetEmail(auth, email);

        loginStatus.style.color = "#35d6a0";

        loginStatus.textContent = "Password reset email sent.";

    } catch (error) {

        loginStatus.style.color = "#ff8b8b";

        loginStatus.textContent = error.message;

    }

});


/* AUTH STATE */

onAuthStateChanged(auth, async (user) => {

    if (user && ADMIN_UIDS.includes(user.uid)) {

        loginSection.classList.add("hidden");

        adminDashboard.classList.remove("hidden");

        startResultsListener();

        if (!studentEntries.children.length) {

            addStudentCard();

        }

    } else {

        if (user) {

            await signOut(auth);

            loginStatus.textContent =
                "This account is not authorized.";

        }

        loginSection.classList.remove("hidden");

        adminDashboard.classList.add("hidden");

        if (unsubscribeResults) {

            unsubscribeResults();

            unsubscribeResults = null;

        }

    }

});


/* LOGOUT */

logoutButton.addEventListener("click", async () => {

    await signOut(auth);

});


/* =====================================
   STUDENT ENTRY
===================================== */

function addStudentCard() {

    const count = studentEntries.children.length + 1;

    const card = document.createElement("div");

    card.className = "student-card";

    card.innerHTML = `

        <div class="student-card-heading">

            <span class="student-number">
                PARTICIPANT ${count}
            </span>

            <button type="button" class="remove-student">
                Remove ✕
            </button>

        </div>

        <div class="student-fields">

            <div>

                <label>Position</label>

                <select class="student-position" required>

                    <option value="">Select position</option>
                    <option value="1">1st Place</option>
                    <option value="2">2nd Place</option>
                    <option value="3">3rd Place</option>

                </select>

            </div>

            <div>

                <label>Student Name</label>

                <input
                    type="text"
                    class="student-name"
                    placeholder="Enter student name"
                    required
                >

            </div>

            <div>

                <label>Leadership Group</label>

                <select class="student-team" required>

                    <option value="">Select group</option>
                    <option value="titans">TITANS</option>
                    <option value="phoenix">PHOENIX</option>
                    <option value="spectra">SPECTRA</option>

                </select>

            </div>

        </div>

    `;


    card.querySelector(".remove-student").addEventListener("click", () => {

        card.remove();

        updateStudentNumbers();

    });


    studentEntries.appendChild(card);

}


function updateStudentNumbers() {

    [...studentEntries.children].forEach((card, index) => {

        card.querySelector(".student-number").textContent =
            `PARTICIPANT ${index + 1}`;

    });

}


addStudentButton.addEventListener("click", addStudentCard);


/* =====================================
   GET STUDENTS
===================================== */

function getStudents() {

    const cards = [
        ...studentEntries.querySelectorAll(".student-card")
    ];

    if (!cards.length) {

        throw new Error("Add at least one participant.");

    }

    const students = cards.map((card) => {

        const position =
            card.querySelector(".student-position").value;

        const name =
            card.querySelector(".student-name").value.trim();

        const team =
            card.querySelector(".student-team").value;

        if (!position || !name || !team) {

            throw new Error("Complete all participant details.");

        }

        return {

            position: Number(position),

            studentName: name,

            name,

            team,

            teamName: TEAM_NAMES[team],

            points: getEventPoints(eventType.value, position)

        };

    });

    const positions = students.map(student => student.position);

    if (new Set(positions).size !== positions.length) {

        throw new Error(
            "Each participant must have a different position."
        );

    }

    return students;

}


/* =====================================
   PUBLISH EVENT
===================================== */

resultForm.addEventListener("submit", async (e) => {

    e.preventDefault();

    resultMessage.textContent = "";

    try {

        const name = eventName.value.trim();

        const category = eventCategory.value;

        const type = eventType.value;

        const gender = eventGender.value;

        if (!name || !category || !type || !gender) {

            throw new Error("Complete all event details.");

        }

        const students = getStudents();

        publishEventButton.disabled = true;

        publishEventButton.textContent = "Publishing...";


        const batch = writeBatch(db);

        const eventRef = doc(collection(db, "events"));

        const resultRef = doc(collection(db, "results"));


        const eventData = {

            eventName: name,

            category,

            type,

            gender,

            students,

            status: "published",

            eventStatus: "UPCOMING",

            createdAt: serverTimestamp()

        };


        const resultData = {

            ...eventData,

            eventId: eventRef.id

        };


        batch.set(eventRef, {

            ...eventData,

            eventId: eventRef.id

        });


        batch.set(resultRef, resultData);


        // SAVE INDIVIDUAL PARTICIPANTS

        students.forEach(student => {

            const participantRef = doc(
                collection(db, "participants")
            );

            batch.set(participantRef, {

                ...student,

                eventId: eventRef.id,

                eventName: name,

                category,

                type,

                gender,

                status: "published",

                createdAt: serverTimestamp()

            });

        });


        await batch.commit();

        await synchronizeScores();


        resultMessage.style.color = "#35d6a0";

        resultMessage.textContent =
            "Competition results published successfully!";


        resultForm.reset();

        studentEntries.innerHTML = "";

        addStudentCard();

    } catch (error) {

        resultMessage.style.color = "#ff8b8b";

        resultMessage.textContent = error.message;

    } finally {

        publishEventButton.disabled = false;

        publishEventButton.textContent =
            "Publish Event Results";

    }

});


/* =====================================
   RESULTS LISTENER
===================================== */

function startResultsListener() {

    if (unsubscribeResults) {

        unsubscribeResults();

    }

    unsubscribeResults = onSnapshot(

        collection(db, "results"),

        (snapshot) => {

            currentResults = snapshot.docs.map(document => ({

                id: document.id,

                ...document.data()

            }));

            currentResults.sort((a, b) => {

                const dateA = a.createdAt?.toMillis?.() || 0;

                const dateB = b.createdAt?.toMillis?.() || 0;

                return dateB - dateA;

            });

            displayResults();

        },

        (error) => {

            adminResults.textContent =
                "Unable to load results: " + error.message;

        }

    );

}


/* =====================================
   DISPLAY RESULTS
===================================== */

function displayResults() {

    adminResults.innerHTML = "";

    if (!currentResults.length) {

        adminResults.innerHTML =
            `<p class="empty-message">No published results available.</p>`;

        return;

    }


    currentResults.forEach((result) => {

        const card = document.createElement("div");

        card.className = "result-card";


        const title = document.createElement("h3");

        title.textContent =
            result.eventName || "Untitled Event";


        const meta = document.createElement("p");

        meta.className = "result-meta";

        meta.textContent =
            `${result.category || ""} · ${result.type || ""} · ${result.gender || ""}`;


        const deleteButton = document.createElement("button");

        deleteButton.className = "delete-event-button";

        deleteButton.textContent = "Delete Complete Event";


        deleteButton.addEventListener("click", async () => {

            await deleteCompleteEvent(result, deleteButton);

        });


        card.append(title, meta, deleteButton);


        const students = getResultStudents(result).slice();


        students.sort((a, b) =>
            Number(a.position) - Number(b.position)
        );


        students.forEach((student) => {

            const row = document.createElement("div");

            row.className = "result-winner";


            const left = document.createElement("span");

            const medal = {

                1: "🥇",

                2: "🥈",

                3: "🥉"

            }[student.position] || "";


            const team = getParticipantTeam(student);

            left.textContent =
                `${medal} ${getParticipantName(student)} · ${TEAM_NAMES[team] || student.teamName || ""}`;


            const right = document.createElement("span");

            right.textContent =
                `${getParticipantPoints(student, result.type)} pts`;


            row.append(left, right);

            card.appendChild(row);

        });


        adminResults.appendChild(card);

    });

}


/* =====================================
   DELETE COMPLETE EVENT
===================================== */

async function deleteCompleteEvent(result, button) {

    const confirmed = confirm(

        `DELETE COMPLETE EVENT?\n\n` +

        `Event: ${result.eventName}\n\n` +

        "This action will permanently delete this event, " +

        "its result and its participant records.\n\n" +

        "This action cannot be undone."

    );

    if (!confirmed) return;


    button.disabled = true;

    button.textContent = "Deleting...";


    try {

        const batch = writeBatch(db);


        batch.delete(doc(db, "results", result.id));


        const eventsSnapshot = await getDocs(
            collection(db, "events")
        );


        const linkedEvent = eventsSnapshot.docs.find(eventDoc => {

            const event = eventDoc.data();

            return (

                eventDoc.id === result.eventId ||

                event.eventId === result.eventId

            );

        });


        if (linkedEvent) {

            batch.delete(linkedEvent.ref);

        }


        // DELETE ASSOCIATED PARTICIPANTS

        const participantsSnapshot = await getDocs(
            collection(db, "participants")
        );


        participantsSnapshot.docs.forEach(participantDoc => {

            const participant = participantDoc.data();

            if (

                participant.eventId === result.eventId ||

                (linkedEvent && participant.eventId === linkedEvent.id)

            ) {

                batch.delete(participantDoc.ref);

            }

        });


        await batch.commit();


        await synchronizeScores();


        alert("Complete event deleted successfully!");


    } catch (error) {

        alert("Delete failed: " + error.message);

        button.disabled = false;

        button.textContent = "Delete Complete Event";

    }

}


/* =====================================
   SCORE CALCULATION
===================================== */

function calculateTeamScores(results, participants = [], events = []) {

    const totals = {

        titans: 0,

        phoenix: 0,

        spectra: 0

    };


    const countedParticipants = new Set();


    // EVENT TYPE LOOKUP

    const eventTypes = new Map();


    events.forEach(event => {

        const data = event.data || event;

        const id = event.id || data.eventId;

        if (id) {

            eventTypes.set(id, data.type);

        }

    });


    // FIRST: READ RESULTS COLLECTION

    results.forEach(result => {

        const students = getResultStudents(result);

        students.forEach(student => {

            const team = getParticipantTeam(student);

            if (!team) return;


            const points = getParticipantPoints(
                student,
                result.type
            );


            const key = getParticipantKey(
                student,
                result.eventId || result.id
            );


            if (countedParticipants.has(key)) return;


            countedParticipants.add(key);

            totals[team] += points;

        });

    });


    // SECOND: READ SEPARATE PARTICIPANTS COLLECTION
    // Only count records not already included in results.

    participants.forEach(participant => {

        if (
            participant.status &&
            participant.status !== "published"
        ) {

            return;

        }


        const team = getParticipantTeam(participant);

        if (!team) return;


        const eventId = participant.eventId || "";

        const key = getParticipantKey(
            participant,
            eventId
        );


        if (countedParticipants.has(key)) return;


        const type =
            participant.type ||
            eventTypes.get(eventId);


        const points = getParticipantPoints(
            participant,
            type
        );


        // A record without points or a valid position
        // cannot contribute to a score.

        if (points <= 0) return;


        countedParticipants.add(key);

        totals[team] += points;

    });


    return totals;

}


/* =====================================
   SYNCHRONIZE SCORES
===================================== */

async function synchronizeScores() {

    const [

        resultsSnapshot,

        participantsSnapshot,

        eventsSnapshot

    ] = await Promise.all([

        getDocs(collection(db, "results")),

        getDocs(collection(db, "participants")),

        getDocs(collection(db, "events"))

    ]);


    const results = resultsSnapshot.docs.map(document => ({

        id: document.id,

        ...document.data()

    }));


    const participants = participantsSnapshot.docs.map(document => ({

        id: document.id,

        ...document.data()

    }));


    const events = eventsSnapshot.docs.map(document => ({

        id: document.id,

        ...document.data()

    }));


    const totals = calculateTeamScores(

        results,

        participants,

        events

    );


    const batch = writeBatch(db);


    TEAM_IDS.forEach(teamId => {

        batch.set(

            doc(db, "teams", teamId),

            {

                name: TEAM_NAMES[teamId],

                points: totals[teamId],

                updatedAt: serverTimestamp()

            },

            { merge: true }

        );

    });


    await batch.commit();


    return totals;

}


/* =====================================
   MANUAL SCORE SYNCHRONIZATION
===================================== */

syncButton.addEventListener("click", async () => {

    syncStatus.textContent = "Synchronizing scores...";

    syncButton.disabled = true;

    try {

        const totals = await synchronizeScores();

        syncStatus.style.color = "#35d6a0";

        syncStatus.textContent =

            `Synchronized successfully! TITANS: ${totals.titans} | ` +

            `PHOENIX: ${totals.phoenix} | ` +

            `SPECTRA: ${totals.spectra}`;


    } catch (error) {

        syncStatus.style.color = "#ff8b8b";

        syncStatus.textContent =
            "Synchronization failed: " + error.message;

        console.error("Score synchronization error:", error);

    } finally {

        syncButton.disabled = false;

    }

});


/* =====================================
   DATABASE BACKUP
===================================== */

backupButton.addEventListener("click", async () => {

    backupStatus.textContent = "Preparing backup...";

    backupButton.disabled = true;


    try {

        const collections = [

            "events",

            "participants",

            "results",

            "teams"

        ];


        const backup = {

            project: "ARENA SPORTS 2K26",

            exportedAt: new Date().toISOString(),

            collections: {}

        };


        for (const collectionName of collections) {

            const snapshot = await getDocs(
                collection(db, collectionName)
            );


            backup.collections[collectionName] =
                snapshot.docs.map(document => ({

                    id: document.id,

                    ...document.data()

                }));

        }


        const blob = new Blob(

            [JSON.stringify(backup, null, 2)],

            { type: "application/json" }

        );


        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download =
            `ARENA-SPORTS-2K26-Backup-${new Date().toISOString().slice(0, 10)}.json`;


        document.body.appendChild(link);

        link.click();

        link.remove();

        URL.revokeObjectURL(url);


        backupStatus.style.color = "#35d6a0";

        backupStatus.textContent =
            "Database JSON export downloaded successfully.";


    } catch (error) {

        backupStatus.style.color = "#ff8b8b";

        backupStatus.textContent =
            "Backup failed: " + error.message;

    } finally {

        backupButton.disabled = false;

    }

});


/* =====================================
   EXPORT HELPERS
===================================== */

function downloadFile(content, filename, type) {

    const blob = new Blob([content], { type });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = filename;

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);

}


/* =====================================
   GET EXPORT DATA
===================================== */

function getExportData() {

    return currentResults.map(result => ({

        eventName: result.eventName || "",

        category: result.category || "",

        type: result.type || "",

        gender: result.gender || "",

        students: getResultStudents(result).map(student => {

            const team = getParticipantTeam(student);

            return {

                studentName: getParticipantName(student),

                team,

                teamName: TEAM_NAMES[team] || student.teamName || "",

                position: student.position || "",

                points: getParticipantPoints(student, result.type)

            };

        })

    }));

}


/* =====================================
   JSON EXPORT
===================================== */

document.getElementById("downloadJSON").addEventListener("click", () => {

    downloadFile(

        JSON.stringify(getExportData(), null, 2),

        "ARENA-Results.json",

        "application/json"

    );

});


/* =====================================
   CSV EXPORT
===================================== */

document.getElementById("downloadCSV").addEventListener("click", () => {

    const rows = [

        [

            "Event",

            "Category",

            "Type",

            "Gender",

            "Position",

            "Student",

            "Team",

            "Points"

        ]

    ];


    getExportData().forEach(result => {

        result.students.forEach(student => {

            rows.push([

                result.eventName,

                result.category,

                result.type,

                result.gender,

                student.position,

                student.studentName,

                student.teamName,

                student.points

            ]);

        });

    });


    const csv = rows.map(row =>

        row.map(value =>

            `"${String(value ?? "").replace(/"/g, '""')}"`

        ).join(",")

    ).join("\n");


    downloadFile(

        csv,

        "ARENA-Results.csv",

        "text/csv;charset=utf-8"

    );

});


/* =====================================
   EXCEL EXPORT
===================================== */

document.getElementById("downloadExcel").addEventListener("click", () => {

    const rows = [

        [

            "Event",

            "Category",

            "Type",

            "Gender",

            "Position",

            "Student",

            "Team",

            "Points"

        ]

    ];


    getExportData().forEach(result => {

        result.students.forEach(student => {

            rows.push([

                result.eventName,

                result.category,

                result.type,

                result.gender,

                student.position,

                student.studentName,

                student.teamName,

                student.points

            ]);

        });

    });


    const escapeHTML = value => {

        return String(value ?? "").replace(/[&<>"]/g, char => ({

            "&": "&amp;",

            "<": "&lt;",

            ">": "&gt;",

            '"': "&quot;"

        }[char]));

    };


    const table = `

        <table>

            ${rows.map(row => `

                <tr>

                    ${row.map(value =>

                        `<td>${escapeHTML(value)}</td>`

                    ).join("")}

                </tr>

            `).join("")}

        </table>

    `;


    downloadFile(

        table,

        "ARENA-Results.xls",

        "application/vnd.ms-excel"

    );

});