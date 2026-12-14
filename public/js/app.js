import { db } from "./firebase-config.js";

import {
    collection,
    onSnapshot,
    query,
    where
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const teamInfo = {
    titans: {
        name: "TITANS",
        courses: "BSc Food Technology & BBA",
        points: 0
    },

    phoenix: {
        name: "PHOENIX",
        courses: "BCom",
        points: 0
    },

    spectra: {
        name: "SPECTRA",
        courses: "Psychology, BCA & BA Malayalam",
        points: 0
    }
};


// DISPLAY LEADERBOARD

function updateLeaderboard() {

    const teams = Object.entries(teamInfo)
        .map(([id, team]) => ({
            id,
            ...team
        }))
        .sort((a, b) => b.points - a.points);

    const body = document.getElementById("leaderboardBody");

    body.innerHTML = "";

    teams.forEach((team, index) => {

        const medals = ["🥇", "🥈", "🥉"];

        body.innerHTML += `
            <div class="leaderboard-row">

                <span class="rank-number">
                    ${medals[index] || index + 1}
                </span>

                <span class="team-name">
                    ${team.name}
                </span>

                <span class="points">
                    ${team.points}
                </span>

            </div>
        `;

        document.getElementById(
            team.id + "Points"
        ).textContent = team.points;

        document.getElementById(
            team.id + "Rank"
        ).textContent = `RANK ${index + 1}`;

    });

}


// LOAD TEAMS

onSnapshot(
    collection(db, "teams"),

    snapshot => {

        snapshot.forEach(document => {

            const data = document.data();

            const id = document.id.toLowerCase();

            if (teamInfo[id]) {
                teamInfo[id].points = Number(data.points) || 0;
            }

        });

        updateLeaderboard();

    },

    error => {
        console.error("Team loading error:", error);
    }
);


// LOAD PUBLISHED EVENTS

const publishedEventsQuery = query(
    collection(db, "events"),
    where("status", "==", "published")
);

onSnapshot(
    publishedEventsQuery,

    snapshot => {

        const container = document.getElementById("liveEventsList");

        container.innerHTML = "";

        if (snapshot.empty) {

            container.innerHTML = `
                <div class="empty-state">
                    No published events available yet.
                </div>
            `;

            return;
        }

        snapshot.forEach(document => {

            const event = document.data();

            const name = event.name || event.eventName || "Sports Event";

            const category = event.category || "Competition";

            const status = event.eventStatus || "UPCOMING";

            container.innerHTML += `

                <div class="event-row">

                    <div>
                        <h4>${escapeHTML(name)}</h4>
                        <p>${escapeHTML(category)}</p>
                    </div>

                    <span class="event-status">
                        ${escapeHTML(status.toUpperCase())}
                    </span>

                </div>

            `;

        });

    },

    error => {
        console.error("Event loading error:", error);
    }

);


// LOAD PUBLISHED RESULTS

const publishedResultsQuery = query(
    collection(db, "results"),
    where("status", "==", "published")
);

onSnapshot(
    publishedResultsQuery,

    snapshot => {

        const container = document.getElementById("resultsContainer");

        container.innerHTML = "";

        if (snapshot.empty) {

            container.innerHTML = `
                <div class="empty-state">
                    No results have been published yet.
                </div>
            `;

            return;
        }

        const results = snapshot.docs.map(document => ({
            id: document.id,
            ...document.data()
        }));

        results.sort((a, b) => {

            const timeA = a.publishedAt?.toMillis?.() || 0;
            const timeB = b.publishedAt?.toMillis?.() || 0;

            return timeB - timeA;

        });

        results.forEach(result => {

            const eventName = result.eventName || "Sports Event";

            const winner = result.winner || result.participantName || "Participant";

            const team = result.teamName || result.team || "";

            const points = Number(result.points) || 0;

            container.innerHTML += `

                <div class="result-card">

                    <div>
                        <h3>${escapeHTML(eventName)}</h3>

                        <p>
                            ${escapeHTML(winner)}
                            ${team ? " · " + escapeHTML(team) : ""}
                        </p>
                    </div>

                    <span class="result-points">
                        ${points} PTS
                    </span>

                </div>

            `;

        });

    },

    error => {
        console.error("Results loading error:", error);
    }

);


// BROADCAST MESSAGE

function escapeHTML(value) {

    return String(value).replace(/[&<>"']/g, character => {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];

    });

}