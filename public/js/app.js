// ============================================
// ARENA 2K26 – FIREBASE PUBLIC WEBSITE
// ============================================

import { db } from "./firebase-config.js";

import {
    collection,
    onSnapshot,
    query,
    where
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


// ============================================
// CONFIGURATION
// ============================================

const TEAM_INFO = {
    titans: {
        name: "TITANS",
        courses: "BSc Food Technology & BBA",
        pointsId: "titansPoints",
        rankId: "titansRank"
    },

    phoenix: {
        name: "PHOENIX",
        courses: "BCom",
        pointsId: "phoenixPoints",
        rankId: "phoenixRank"
    },

    spectra: {
        name: "SPECTRA",
        courses: "Psychology, BCA & BA Malayalam",
        pointsId: "spectraPoints",
        rankId: "spectraRank"
    }
};


// ============================================
// SAFE HTML ELEMENT ACCESS
// ============================================

function getElement(id) {

    const element = document.getElementById(id);

    if (!element) {
        console.warn(`HTML element not found: ${id}`);
    }

    return element;
}


// ============================================
// TEAM STANDINGS
// ============================================

let teamsData = {
    titans: { points: 0 },
    phoenix: { points: 0 },
    spectra: { points: 0 }
};


// ============================================
// RENDER TEAM STANDINGS
// ============================================

function renderTeamStandings() {

    const leaderboardBody = getElement("leaderboardBody");

    const teams = Object.keys(TEAM_INFO).map(id => {

        return {
            id,
            name: TEAM_INFO[id].name,
            points: Number(teamsData[id]?.points) || 0
        };

    });

    teams.sort((a, b) => b.points - a.points);


    // UPDATE TEAM CARDS

    teams.forEach((team, index) => {

        const info = TEAM_INFO[team.id];

        const pointsElement = getElement(info.pointsId);
        const rankElement = getElement(info.rankId);

        if (pointsElement) {
            pointsElement.textContent = team.points;
        }

        if (rankElement) {

            const previousTeam = teams[index - 1];

            const rank = previousTeam &&
                previousTeam.points === team.points
                ? previousTeam.rank
                : index + 1;

            team.rank = rank;

            rankElement.textContent = `RANK ${rank}`;

        } else {

            team.rank = index + 1;

        }

    });


    // UPDATE LEADERBOARD

    if (!leaderboardBody) return;

    leaderboardBody.replaceChildren();

    const medals = ["🥇", "🥈", "🥉"];

    teams.forEach((team, index) => {

        const row = document.createElement("div");

        row.className = "leaderboard-row";

        const rank = document.createElement("span");
        rank.textContent = medals[index] || `#${index + 1}`;

        const name = document.createElement("span");
        name.textContent = team.name;

        const points = document.createElement("span");
        points.textContent = team.points;

        row.append(rank, name, points);

        leaderboardBody.appendChild(row);

    });

}


// ============================================
// FIRESTORE TEAM LISTENER
// ============================================

onSnapshot(
    collection(db, "teams"),

    snapshot => {

        teamsData = {
            titans: { points: 0 },
            phoenix: { points: 0 },
            spectra: { points: 0 }
        };

        snapshot.forEach(documentSnapshot => {

            const teamId = documentSnapshot.id.toLowerCase();

            const teamData = documentSnapshot.data();

            if (TEAM_INFO[teamId]) {

                teamsData[teamId] = {
                    ...teamData,
                    points: Number(teamData.points) || 0
                };

            }

        });

        renderTeamStandings();

    },

    error => {

        console.error(
            "Team standings loading error:",
            error
        );

    }
);


// ============================================
// DATE FORMAT
// ============================================

function formatDate(timestamp) {

    try {

        const date = timestamp?.toDate
            ? timestamp.toDate()
            : new Date(timestamp);

        if (isNaN(date.getTime())) {
            return "";
        }

        return date.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });

    } catch (error) {

        console.error("Date formatting error:", error);

        return "";

    }

}


// ============================================
// PUBLISHED RESULTS
// ============================================

let publishedResultsData = [];


// SHOW 4 RESULTS INITIALLY

const RESULTS_PREVIEW_COUNT = 4;

let showAllResults = false;


// ============================================
// PARTICIPANT NAME
// ============================================

function getResultParticipantName(student) {

    return (
        student.studentName ||
        student.name ||
        student.participantName ||
        "Unknown Participant"
    );

}


// ============================================
// TEAM NAME
// ============================================

function getResultTeamName(student) {

    const teamId = String(
        student.team || ""
    ).trim().toLowerCase();

    return (
        student.teamName ||
        TEAM_INFO[teamId]?.name ||
        teamId.toUpperCase() ||
        "Unknown Team"
    );

}


// ============================================
// GET POINTS
// ============================================

function getResultPoints(student, eventType) {

    if (
        student.points !== undefined &&
        student.points !== null &&
        student.points !== ""
    ) {

        return Number(student.points) || 0;

    }

    const position = Number(student.position);

    const type = String(eventType || "").toLowerCase();

    const pointsTable = {

        individual: {
            1: 5,
            2: 3,
            3: 1
        },

        group: {
            1: 10,
            2: 5,
            3: 3
        }

    };

    return pointsTable[type]?.[position] || 0;

}


// ============================================
// RENDER LATEST RESULTS
// SHOW 4 + VIEW ALL
// ============================================

function renderPublishedResults() {

    console.log("LATEST RESULTS FUNCTION RUNNING");

    console.log(
        "TOTAL PUBLISHED RESULTS:",
        publishedResultsData.length
    );

    console.log(
        "SHOW ALL:",
        showAllResults
    );


    const container = getElement("eventsList");

    if (!container) return;

    container.replaceChildren();


    // NO RESULTS

    if (publishedResultsData.length === 0) {

        const empty = document.createElement("div");

        empty.className = "empty-state";

        empty.textContent =
            "No results have been published yet.";

        container.appendChild(empty);

        return;

    }


    // SORT RESULTS - LATEST FIRST

    const results = [...publishedResultsData].sort((a, b) => {

        const timeA = a.createdAt?.toMillis?.() || 0;

        const timeB = b.createdAt?.toMillis?.() || 0;

        return timeB - timeA;

    });


    // SHOW 4 OR ALL RESULTS

    const visibleResults = showAllResults
        ? results
        : results.slice(0, RESULTS_PREVIEW_COUNT);


    console.log(
        "RESULTS CURRENTLY DISPLAYED:",
        visibleResults.length
    );


    // CREATE RESULT CARDS

    visibleResults.forEach(result => {

        const card = document.createElement("div");

        card.className = "event-card";


        // EVENT NAME

        const title = document.createElement("h3");

        title.textContent =
            result.eventName ||
            result.name ||
            "Sports Event";


        // EVENT DETAILS

        const details = document.createElement("p");

        details.className = "event-meta";

        details.textContent = [
            result.category,
            result.type,
            result.gender
        ].filter(Boolean).join(" · ");


        // RESULT STATUS

        const status = document.createElement("span");

        status.className = "event-status";

        status.textContent = "RESULT PUBLISHED";

        card.append(title, details, status);


        // PARTICIPANTS

        const students = Array.isArray(result.students)
            ? [...result.students]
            : [];


        // SORT BY POSITION

        students.sort((a, b) => {

            return Number(a.position || 999) -
                Number(b.position || 999);

        });


        // NO PARTICIPANTS

        if (students.length === 0) {

            const empty = document.createElement("p");

            empty.className = "event-meta";

            empty.textContent =
                "No participant details available.";

            card.appendChild(empty);

        }


        // PARTICIPANT DETAILS

        students.forEach(student => {

            const row = document.createElement("div");

            row.className = "result-participant";

            const position = Number(student.position);

            const medals = {
                1: "🥇",
                2: "🥈",
                3: "🥉"
            };


            // PARTICIPANT NAME AND TEAM

            const participant = document.createElement("span");

            participant.className = "participant-info";

            const name = getResultParticipantName(student);

            const team = getResultTeamName(student);

            participant.textContent =
                `${medals[position] || `#${position || "-"}`} ${name}` +
                (team ? ` · ${team}` : "");


            // POINTS

            const points = document.createElement("span");

            points.className = "result-points";

            points.textContent =
                `${getResultPoints(student, result.type)} PTS`;


            row.append(participant, points);

            card.appendChild(row);

        });


        // COMPETITION DATE

        const date = formatDate(result.createdAt);

        if (date) {

            const dateElement = document.createElement("p");

            dateElement.className = "event-date";

            dateElement.textContent = date;

            card.appendChild(dateElement);

        }


        container.appendChild(card);

    });


    // VIEW ALL / SHOW LESS BUTTON

    if (results.length > RESULTS_PREVIEW_COUNT) {

        const button = document.createElement("button");

        button.type = "button";

        button.className = "view-all-results";

        button.textContent = showAllResults
            ? "SHOW LESS"
            : `VIEW ALL RESULTS (${results.length})`;


        button.addEventListener("click", () => {

            showAllResults = !showAllResults;

            renderPublishedResults();

        });


        container.appendChild(button);

    }

}


// ============================================
// FIRESTORE RESULTS LISTENER
// ============================================

const resultsStartTime = performance.now();

let firstResultsSnapshot = true;


const publishedResultsQuery = query(
    collection(db, "results"),
    where("status", "==", "published")
);


console.log("FIRESTORE RESULTS LISTENER STARTING");


onSnapshot(
    publishedResultsQuery,

    snapshot => {

        console.log("FIRESTORE RESULTS LISTENER RUNNING");

        console.log(
            "NUMBER OF RESULTS:",
            snapshot.size
        );


        const fetchTime =
            (performance.now() - resultsStartTime) / 1000;


        console.log(
            "ARENA RESULTS FETCHED:",
            snapshot.size
        );

        console.log(
            "RESULT FETCH TIME:",
            fetchTime.toFixed(2),
            "seconds"
        );

        console.log(
            "FROM CACHE:",
            snapshot.metadata.fromCache
        );


        // SAVE RESULTS

        publishedResultsData = snapshot.docs.map(docSnapshot => ({
            id: docSnapshot.id,
            ...docSnapshot.data()
        }));


        // MEASURE RENDERING TIME

        const renderStartTime = performance.now();

        renderPublishedResults();

        const renderTime =
            (performance.now() - renderStartTime) / 1000;


        console.log(
            "RESULT RENDER TIME:",
            renderTime.toFixed(2),
            "seconds"
        );


        // FIRST SNAPSHOT INFORMATION

        if (firstResultsSnapshot) {

            console.log(
                "FIRST RESULTS SNAPSHOT RECEIVED."
            );

            firstResultsSnapshot = false;

        }

    },

    error => {

        console.error(
            "Published results loading error:",
            error
        );

    }
);


// ============================================
// ARENA 2K26 – APP INITIALIZED
// ============================================

console.log(
    "ARENA 2K26 public scoreboard initialized."
);