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
    addDoc,
    setDoc,
    deleteDoc,
    onSnapshot,
    getDocs,
    writeBatch,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


// ==========================================
// ARENA ADMIN CONFIGURATION
// ==========================================

const ADMIN_UIDS = [
    "EEtN4LyE6KUMeLht7NIPSr6iQGv2",
    "iwPoGKq5bocF88dLjV0oZ31riq23"
];

const TEAMS = {
    titans: "TITANS",
    phoenix: "PHOENIX",
    spectra: "SPECTRA"
};

const INDIVIDUAL_POINTS = [5, 3, 1];
const GROUP_POINTS = [10, 5, 3];

let events = [];
let participants = [];
let results = [];

let calculatedResults = [];
let currentEvent = null;

let listenersStarted = false;


// ==========================================
// HTML ELEMENTS
// ==========================================

const loginSection = document.getElementById("loginSection");
const adminDashboard = document.getElementById("adminDashboard");

const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");

// ==========================================
// TEMPORARY FORGOT PASSWORD FEATURE
// ==========================================

const forgotPasswordButton = document.createElement("button");

forgotPasswordButton.type = "button";
forgotPasswordButton.textContent = "Forgot Password?";
forgotPasswordButton.style.cssText = `
    display: block;
    margin-top: 15px;
    background: transparent;
    border: none;
    color: #39e58c;
    cursor: pointer;
    font-size: 14px;
`;

loginForm.appendChild(forgotPasswordButton);


forgotPasswordButton.addEventListener("click", async () => {

    const email = document
        .getElementById("adminEmail")
        .value.trim();

    if (!email) {
        loginError.textContent =
            "Please enter your registered email address first.";
        return;
    }

    try {

        forgotPasswordButton.disabled = true;

        loginError.textContent = "Sending password reset email...";

        await sendPasswordResetEmail(auth, email);

        loginError.textContent =
            "Password reset email sent! Check your inbox.";

    } catch (error) {

        console.error("Password reset error:", error);

        loginError.textContent =
            "Reset failed: " + error.message;

    } finally {

        forgotPasswordButton.disabled = false;

    }

});

const logoutButton = document.getElementById("logoutButton");

const eventForm = document.getElementById("eventForm");
const participantForm = document.getElementById("participantForm");

const eventName = document.getElementById("eventName");
const eventCategory = document.getElementById("eventCategory");
const eventType = document.getElementById("eventType");
const eventGender = document.getElementById("eventGender");
const measurementType = document.getElementById("measurementType");

const participantName = document.getElementById("participantName");
const participantTeam = document.getElementById("participantTeam");
const participantEvent = document.getElementById("participantEvent");

const resultEvent = document.getElementById("resultEvent");
const resultParticipants = document.getElementById("resultParticipants");

const calculateButton = document.getElementById("calculateButton");
const saveDraftButton = document.getElementById("saveDraftButton");
const publishButton = document.getElementById("publishButton");


// ==========================================
// SAFE HTML
// ==========================================

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);

}


// ==========================================
// MESSAGE DISPLAY
// ==========================================

function showMessage(elementId, message) {

    const element = document.getElementById(elementId);

    if (element) {
        element.textContent = message;
    }

}


// ==========================================
// ADMIN LOGIN
// ==========================================

loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    loginError.textContent = "Signing in...";

    const email = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;

    if (!email || !password) {
        loginError.textContent = "Please enter email and password.";
        return;
    }

    try {
        const userCredential = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        const user = userCredential.user;

        if (!ADMIN_UIDS.includes(user.uid)) {
            await signOut(auth);
            loginError.textContent =
                "You are not authorized as an administrator.";
            return;
        }

        loginError.textContent = "Login successful!";

        loginSection.style.display = "none";
        adminDashboard.style.display = "block";

    } catch (error) {
        console.error("Login error:", error);
        loginError.textContent = "Login failed: " + error.message;
    }
});


// ==========================================
// AUTHENTICATION STATE
// ==========================================

onAuthStateChanged(auth, (user) => {

    if (user && ADMIN_UIDS.includes(user.uid)) {

        loginSection.hidden = true;

        adminDashboard.hidden = false;

        startAdminListeners();

    } else {

        loginSection.hidden = false;

        adminDashboard.hidden = true;

    }

});


// ==========================================
// LOGOUT
// ==========================================

logoutButton.addEventListener("click", async () => {

    try {

        await signOut(auth);

        listenersStarted = false;

    } catch (error) {

        alert("Logout failed: " + error.message);

    }

});


// ==========================================
// FIREBASE LISTENERS
// ==========================================

function startAdminListeners() {

    if (listenersStarted) return;

    listenersStarted = true;


    // EVENTS

    onSnapshot(
        collection(db, "events"),

        snapshot => {

            events = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            renderEvents();

            updateEventDropdowns();

            updateStatistics();

        },

        error => {
            console.error("Events error:", error);
        }
    );


    // PARTICIPANTS

    onSnapshot(
        collection(db, "participants"),

        snapshot => {

            participants = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            renderParticipants();

            updateStatistics();

        },

        error => {
            console.error("Participants error:", error);
        }
    );


    // RESULTS

    onSnapshot(
        collection(db, "results"),

        snapshot => {

            results = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            updatePublishedData();

            updateStatistics();

        },

        error => {
            console.error("Results error:", error);
        }
    );

}


// ==========================================
// CREATE EVENT
// ==========================================

eventForm.addEventListener("submit", async (e) => {

    e.preventDefault();

    const name = eventName.value.trim();

    if (!name) return;

    try {

        await addDoc(collection(db, "events"), {

            name: name,

            category: eventCategory.value,

            type: eventType.value,

            gender: eventGender.value,

            measurement: measurementType.value,

            status: "published",

            createdAt: serverTimestamp()

        });

        eventForm.reset();

        showMessage(
            "eventMessage",
            "Event created successfully!"
        );

    } catch (error) {

        showMessage(
            "eventMessage",
            "Could not create event: " + error.message
        );

    }

});


// ==========================================
// DISPLAY EVENTS
// ==========================================

function renderEvents() {

    const container = document.getElementById("eventsList");

    if (!container) return;

    if (!events.length) {

        container.innerHTML = "No events created yet.";

        return;

    }

    container.innerHTML = events.map(event => `

        <div class="admin-item">

            <div>

                <h4>${escapeHTML(event.name)}</h4>

                <p>
                    ${escapeHTML(event.category)}
                    · ${escapeHTML(event.gender)}
                    · ${escapeHTML(event.type)}
                </p>

            </div>

            <button
                class="delete-button"
                data-delete-event="${escapeHTML(event.id)}">

                DELETE

            </button>

        </div>

    `).join("");

}


// ==========================================
// DELETE EVENT
// ==========================================

document
    .getElementById("eventsList")
    .addEventListener("click", async (e) => {

        const button = e.target.closest("[data-delete-event]");

        if (!button) return;

        const id = button.dataset.deleteEvent;

        if (!confirm(
            "Delete this event? Its participants and results will remain."
        )) return;

        try {

            await deleteDoc(doc(db, "events", id));

        } catch (error) {

            alert("Delete failed: " + error.message);

        }

    });


// ==========================================
// UPDATE EVENT DROPDOWNS
// ==========================================

function updateEventDropdowns() {

    const options = events.map(event => `

        <option value="${escapeHTML(event.id)}">
            ${escapeHTML(event.name)}
        </option>

    `).join("");

    participantEvent.innerHTML =
        '<option value="">Select Event</option>' + options;

    resultEvent.innerHTML =
        '<option value="">Select Event</option>' + options;

}


// ==========================================
// REGISTER PARTICIPANT
// ==========================================

participantForm.addEventListener("submit", async (e) => {

    e.preventDefault();

    const name = participantName.value.trim();

    const team = participantTeam.value;

    const eventId = participantEvent.value;

    if (!name || !team || !eventId) return;

    const event = events.find(item => item.id === eventId);

    if (!event) return;

    try {

        await addDoc(collection(db, "participants"), {

            name: name,

            team: team,

            teamName: TEAMS[team],

            eventId: eventId,

            eventName: event.name,

            createdAt: serverTimestamp()

        });

        participantForm.reset();

        showMessage(
            "participantMessage",
            "Participant registered successfully!"
        );

    } catch (error) {

        showMessage(
            "participantMessage",
            "Registration failed: " + error.message
        );

    }

});


// ==========================================
// DISPLAY PARTICIPANTS
// ==========================================

function renderParticipants() {

    const container = document.getElementById("participantsList");

    if (!container) return;

    if (!participants.length) {

        container.innerHTML = "No participants registered yet.";

        return;

    }

    container.innerHTML = participants.map(person => `

        <div class="admin-item">

            <div>

                <h4>${escapeHTML(person.name)}</h4>

                <p>
                    ${escapeHTML(TEAMS[person.team] || person.team)}
                    · ${escapeHTML(person.eventName)}
                </p>

            </div>

            <button
                class="delete-button"
                data-delete-participant="${escapeHTML(person.id)}">

                DELETE

            </button>

        </div>

    `).join("");

}


// ==========================================
// DELETE PARTICIPANT
// ==========================================

document
    .getElementById("participantsList")
    .addEventListener("click", async (e) => {

        const button = e.target.closest(
            "[data-delete-participant]"
        );

        if (!button) return;

        const id = button.dataset.deleteParticipant;

        if (!confirm("Delete this participant?")) return;

        try {

            await deleteDoc(doc(db, "participants", id));

        } catch (error) {

            alert("Delete failed: " + error.message);

        }

    });


// ==========================================
// SELECT RESULT EVENT
// ==========================================

resultEvent.addEventListener("change", () => {

    const eventId = resultEvent.value;

    currentEvent = events.find(
        event => event.id === eventId
    );

    calculatedResults = [];

    document.getElementById("calculatedResults").innerHTML = "";

    if (!currentEvent) {

        resultParticipants.innerHTML = "";

        return;

    }

    const eventParticipants = participants.filter(
        person => person.eventId === eventId
    );

    if (!eventParticipants.length) {

        resultParticipants.innerHTML =
            "<p>No participants registered for this event.</p>";

        return;

    }

    resultParticipants.innerHTML = eventParticipants.map(person => `

        <div class="result-entry">

            <div>

                <strong>${escapeHTML(person.name)}</strong>

                <p>
                    ${escapeHTML(TEAMS[person.team] || person.team)}
                </p>

            </div>

            <input
                type="number"
                step="any"
                min="0"
                class="performance-input"
                data-participant="${escapeHTML(person.id)}"
                placeholder="${
                    currentEvent.measurement === "time"
                        ? "Time in seconds"
                        : currentEvent.measurement === "distance"
                        ? "Distance in metres"
                        : "Points"
                }"
            >

        </div>

    `).join("");

});


// ==========================================
// CALCULATE RANKINGS
// ==========================================

calculateButton.addEventListener("click", () => {

    if (!currentEvent) {

        alert("Please select an event.");

        return;

    }

    const inputs = [
        ...document.querySelectorAll(".performance-input")
    ];

    const entries = [];

    for (const input of inputs) {

        if (input.value.trim() === "") {

            alert("Enter the performance of every participant.");

            return;

        }

        const performance = Number(input.value);

        if (!Number.isFinite(performance) || performance < 0) {

            alert("Enter valid performance values.");

            return;

        }

        const person = participants.find(
            item => item.id === input.dataset.participant
        );

        if (!person) continue;

        entries.push({

            participantId: person.id,

            name: person.name,

            team: person.team,

            teamName: TEAMS[person.team],

            performance: performance

        });

    }

    if (!entries.length) return;


    // Lower time wins.
    // Higher distance or points wins.

    if (currentEvent.measurement === "time") {

        entries.sort(
            (a, b) => a.performance - b.performance
        );

    } else {

        entries.sort(
            (a, b) => b.performance - a.performance
        );

    }


    const pointTable =
        currentEvent.type === "group"
            ? GROUP_POINTS
            : INDIVIDUAL_POINTS;


    // Competition ranking for ties.

    let previousPerformance = null;

    let previousRank = 0;

    calculatedResults = entries.map((entry, index) => {

        let rank;

        if (entry.performance === previousPerformance) {

            rank = previousRank;

        } else {

            rank = index + 1;

        }

        previousPerformance = entry.performance;

        previousRank = rank;

        return {

            ...entry,

            position: rank,

            points: pointTable[rank - 1] || 0

        };

    });


    renderCalculatedResults();

});


// ==========================================
// DISPLAY CALCULATED RESULTS
// ==========================================

function renderCalculatedResults() {

    const container = document.getElementById("calculatedResults");

    container.innerHTML = `

        <h3>CALCULATED RANKINGS</h3>

        ${calculatedResults.map(item => `

            <div class="calculated-row">

                <span>

                    ${
                        item.position === 1 ? "🥇" :
                        item.position === 2 ? "🥈" :
                        item.position === 3 ? "🥉" :
                        item.position
                    }

                    ${escapeHTML(item.name)}

                    (${escapeHTML(item.teamName)})

                </span>

                <strong>

                    ${item.performance}
                    · ${item.points} pts

                </strong>

            </div>

        `).join("")}

    `;

}


// ==========================================
// SAVE RESULTS AS DRAFT
// ==========================================

saveDraftButton.addEventListener("click", async () => {

    if (!currentEvent || !calculatedResults.length) {

        alert("Calculate rankings before saving.");

        return;

    }

    try {

        await setDoc(
            doc(db, "results", currentEvent.id),
            {

                eventId: currentEvent.id,

                eventName: currentEvent.name,

                category: currentEvent.category,

                type: currentEvent.type,

                measurement: currentEvent.measurement,

                status: "draft",

                entries: calculatedResults,

                updatedAt: serverTimestamp()

            }
        );

        showMessage(
            "resultMessage",
            "Results saved as draft."
        );

    } catch (error) {

        showMessage(
            "resultMessage",
            "Draft saving failed: " + error.message
        );

    }

});


// ==========================================
// PUBLISH RESULTS
// ==========================================

publishButton.addEventListener("click", async () => {

    if (!currentEvent || !calculatedResults.length) {

        alert("Calculate rankings before publishing.");

        return;

    }

    if (!confirm("Publish these official results?")) return;

    try {

        const existingResults = await getDocs(
            collection(db, "results")
        );

        const allPublished = existingResults.docs

            .map(item => ({
                id: item.id,
                ...item.data()
            }))

            .filter(item =>
                item.status === "published" &&
                item.id !== currentEvent.id
            );


        const newResult = {

            eventId: currentEvent.id,

            eventName: currentEvent.name,

            category: currentEvent.category,

            type: currentEvent.type,

            measurement: currentEvent.measurement,

            status: "published",

            entries: calculatedResults,

            publishedAt: serverTimestamp(),

            updatedAt: serverTimestamp()

        };


        allPublished.push({

            ...newResult,

            entries: calculatedResults

        });


        // Recalculate team totals.

        const totals = {

            titans: 0,

            phoenix: 0,

            spectra: 0

        };


        allPublished.forEach(result => {

            (result.entries || []).forEach(entry => {

                if (Object.hasOwn(totals, entry.team)) {

                    totals[entry.team] +=
                        Number(entry.points) || 0;

                }

            });

        });


        // Save result and team totals together.

        const batch = writeBatch(db);

        batch.set(
            doc(db, "results", currentEvent.id),
            newResult
        );


        for (const teamId of Object.keys(TEAMS)) {

            batch.set(
                doc(db, "teams", teamId),
                {

                    name: TEAMS[teamId],

                    points: totals[teamId],

                    updatedAt: serverTimestamp()

                },
                { merge: true }
            );

        }


        await batch.commit();


        showMessage(
            "resultMessage",
            "Results published successfully!"
        );

    } catch (error) {

        console.error("Publishing error:", error);

        showMessage(
            "resultMessage",
            "Publishing failed: " + error.message
        );

    }

});


// ==========================================
// DASHBOARD STATISTICS
// ==========================================

function updateStatistics() {

    document.getElementById("totalEvents").textContent =
        events.length;

    document.getElementById("totalParticipants").textContent =
        participants.length;

    document.getElementById("publishedResults").textContent =
        results.filter(
            item => item.status === "published"
        ).length;

    document.getElementById("draftResults").textContent =
        results.filter(
            item => item.status === "draft"
        ).length;

}


// ==========================================
// PUBLISHED DATA
// ==========================================

function updatePublishedData() {

    const container = document.getElementById("publishedList");

    const published = results.filter(
        item => item.status === "published"
    );

    if (!published.length) {

        container.innerHTML =
            "<p>No published results yet.</p>";

        return;

    }

    container.innerHTML = published.map(result => `

        <div class="admin-item">

            <div>

                <h4>${escapeHTML(result.eventName)}</h4>

                <p>

                    ${escapeHTML(result.category)}

                    · ${result.entries?.length || 0} entries

                </p>

            </div>

            <strong style="color:#39e58c;">
                PUBLISHED
            </strong>

        </div>

    `).join("");

}


// ==========================================
// GET PUBLISHED ENTRIES
// ==========================================

function getPublishedEntries() {

    return results

        .filter(result => result.status === "published")

        .flatMap(result =>
            (result.entries || []).map(entry => ({

                Event: result.eventName,

                Category: result.category,

                Position: entry.position,

                Participant: entry.name,

                Team: entry.teamName,

                Performance: entry.performance,

                Points: entry.points

            }))
        );

}


// ==========================================
// DOWNLOAD FILE
// ==========================================

function downloadFile(content, filename, type) {

    const blob = new Blob([content], {
        type: type
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = filename;

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);

}


// ==========================================
// DOWNLOAD CSV
// ==========================================

document.getElementById("downloadCSV").addEventListener("click", () => {

    const data = getPublishedEntries();

    if (!data.length) {

        alert("No published data available.");

        return;

    }

    const headers = Object.keys(data[0]);

    const rows = data.map(row =>

        headers.map(header =>

            `"${String(row[header] ?? "").replace(/"/g, '""')}"`

        ).join(",")

    );

    const csv = [

        headers.join(","),

        ...rows

    ].join("\n");


    downloadFile(

        "\uFEFF" + csv,

        "ARENA-2K26-Results.csv",

        "text/csv;charset=utf-8;"

    );

});


// ==========================================
// DOWNLOAD JSON
// ==========================================

document.getElementById("downloadJSON").addEventListener("click", () => {

    const published = results.filter(
        item => item.status === "published"
    );

    if (!published.length) {

        alert("No published data available.");

        return;

    }

    downloadFile(

        JSON.stringify(published, null, 2),

        "ARENA-2K26-Results.json",

        "application/json"

    );

});


// ==========================================
// DOWNLOAD EXCEL
// ==========================================

document.getElementById("downloadExcel").addEventListener("click", async () => {

    const data = getPublishedEntries();

    if (!data.length) {

        alert("No published data available.");

        return;

    }

    try {

        const XLSX = await import(
            "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm"
        );

        const workbook = XLSX.utils.book_new();

        const categories = [

            "Track",

            "Walking",

            "Relay",

            "Throwing",

            "Jumping",

            "March Past"

        ];


        categories.forEach(category => {

            const categoryData = data.filter(
                item => item.Category === category
            );

            if (categoryData.length) {

                const worksheet =
                    XLSX.utils.json_to_sheet(categoryData);

                XLSX.utils.book_append_sheet(
                    workbook,
                    worksheet,
                    category
                );

            }

        });


        XLSX.writeFile(
            workbook,
            "ARENA-2K26-Results.xlsx"
        );

    } catch (error) {

        console.error("Excel error:", error);

        alert("Excel download failed: " + error.message);

    }

});


// ==========================================
// ARENA ADMIN SYSTEM READY
// ==========================================

console.log("ARENA Admin System Loaded Successfully.");
