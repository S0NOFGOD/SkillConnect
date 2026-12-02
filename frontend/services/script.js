"use strict";

/* 1. ENDPOINTS */

const SERVICES_ENDPOINT = "/api/services";
const LOGOUT_ENDPOINT = "/api/auth/logout";

/* 2. DOM ELEMENTS */

const $ = id => document.getElementById(id);

const skillFilter = $("skillFilter");
const workerSearch = $("workerSearch");
const workersContainer = $("workersContainer");
const workersLoading = $("workersLoading");
const workersEmpty = $("workersEmpty");
const workersEmptyText = $("workersEmptyText");

const notificationOverlay = $("notificationOverlay");
const notificationCard = $("notificationCard");
const notificationIcon = $("notificationIcon");
const notificationTitle = $("notificationTitle");
const notificationText = $("notificationText");
const notificationButton = $("notificationButton");
const notificationCancelButtonMobile = $("notificationCancelButtonMobile");

const menuToggle = $("menuToggle");
const sidebar = $("mobileSidebar");
const sidebarOverlay = $("sidebarOverlay");
const sidebarClose = $("sidebarClose");

/* 3. STATE */

let workers = [];
let notificationCallback = null;

/* 4. API REQUEST */

async function apiRequest(endpoint, options = {}) {
    if (typeof API_REQUEST === "function") {
        return API_REQUEST(endpoint, options);
    }

    const response = await fetch(endpoint, {
        credentials: "include",
        ...options,
        headers: { ...(options.headers || {}) }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) throw new Error(data.message || "Something went wrong.");

    return data;
}

async function readResponse(response) {
    if (response && typeof response.json === "function") {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Something went wrong.");
        return data;
    }

    if (response?.success === false) {
        throw new Error(response.message || "Something went wrong.");
    }

    return response;
}

/* 5. MOBILE SIDEBAR */

function openSidebar() {
    if (window.innerWidth > 900) return;

    sidebar.classList.add("open");
    sidebarOverlay.classList.add("show");

    sidebar.setAttribute("aria-hidden", "false");
    sidebar.removeAttribute("inert");

    menuToggle.setAttribute("aria-expanded", "true");

    document.body.style.overflow = "hidden";
}

function closeSidebar() {
    sidebar.classList.remove("open");
    sidebarOverlay.classList.remove("show");

    sidebar.setAttribute("aria-hidden", "true");
    sidebar.setAttribute("inert", "");

    menuToggle.setAttribute("aria-expanded", "false");

    if (!notificationOverlay.hidden) {
        document.body.style.overflow = "hidden";
    } else {
        document.body.style.overflow = "";
    }
}

menuToggle.addEventListener("click", openSidebar);
sidebarClose.addEventListener("click", closeSidebar);
sidebarOverlay.addEventListener("click", closeSidebar);

sidebar.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", closeSidebar);
});

window.addEventListener("resize", () => {
    if (window.innerWidth > 900 && sidebar.classList.contains("open")) {
        closeSidebar();
    }
});

/* 6. NOTIFICATION */

function showNotification(message, type = "error", callback = null) {
    notificationCard.className = `notification-card ${type}`;
    notificationIcon.textContent = type === "success" ? "✓" : "!";
    notificationTitle.textContent = type === "success" ? "Success" : "Notification";
    notificationText.textContent = message;
    notificationCallback = callback;
    notificationButton.textContent = callback ? "Continue" : "Okay";
    notificationCancelButtonMobile.style.display = callback ? "block" : "none";
    notificationOverlay.hidden = false;

    document.body.style.overflow = "hidden";
}

function closeNotification(runCallback = false) {
    notificationOverlay.hidden = true;

    const callback = notificationCallback;
    notificationCallback = null;

    if (sidebar.classList.contains("open")) {
        document.body.style.overflow = "hidden";
    } else {
        document.body.style.overflow = "";
    }

    if (runCallback && callback) callback();
}

notificationButton.addEventListener("click", () => closeNotification(true));

notificationCancelButtonMobile.addEventListener("click", () => closeNotification(false));

notificationOverlay.addEventListener("click", event => {
    if (event.target === notificationOverlay) closeNotification(false);
});

/* 7. LOADING AND EMPTY STATES */

function showLoading(show) {
    workersLoading.hidden = !show;
    workersContainer.hidden = show;
    workersEmpty.hidden = true;
}

function showEmpty(message) {
    workersContainer.hidden = true;
    workersEmpty.hidden = false;
    workersEmptyText.textContent = message;
}

function showWorkers() {
    workersContainer.hidden = false;
    workersEmpty.hidden = true;
}

/* 8. BROWSER LOCATION */

function getDeviceLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Your browser does not support location services."));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            position => {
                const latitude = position.coords.latitude;
                const longitude = position.coords.longitude;

                if (
                    !Number.isFinite(latitude) ||
                    !Number.isFinite(longitude) ||
                    latitude < -90 || latitude > 90 ||
                    longitude < -180 || longitude > 180
                ) {
                    reject(new Error("Your device returned invalid coordinates."));
                    return;
                }

                console.log("DEVICE LOCATION:", { latitude, longitude });
                resolve({ latitude, longitude });
            },

            error => {
                let message = "Unable to retrieve your location.";

                if (error.code === error.PERMISSION_DENIED) {
                    message = "Location permission denied. Please allow location access to find nearby workers.";
                } else if (error.code === error.POSITION_UNAVAILABLE) {
                    message = "Your device location is currently unavailable. Please try again.";
                } else if (error.code === error.TIMEOUT) {
                    message = "Location request timed out. Please try again.";
                }

                console.error("GEOLOCATION ERROR:", {
                    code: error.code,
                    message: error.message
                });

                reject(new Error(message));
            },

            {
                enableHighAccuracy: false,
                timeout: 30000,
                maximumAge: 60000
            }
        );
    });
}

/* 9. REQUEST NEARBY WORKERS */

async function loadWorkers() {
    showLoading(true);
    workers = [];

    try {
        const { latitude, longitude } = await getDeviceLocation();

        const response = await apiRequest(SERVICES_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ latitude, longitude })
        });

        console.log("API RESPONSE STATUS:", response.status);

        const data = await readResponse(response);

        console.log("WORKERS RESPONSE:", JSON.stringify(data, null, 2));

        if (!Array.isArray(data.workers)) {
            throw new Error("Invalid workers response from server.");
        }

        workers = data.workers;

        if (!workers.length) {
            showEmpty("No workers found within your location.");
            return;
        }

        populateSkillFilter();
        renderWorkers();

    } catch (error) {
        console.error("SERVICES PAGE ERROR:", error);
        workers = [];
        showEmpty(error.message || "Unable to load nearby workers.");

    } finally {
        workersLoading.hidden = true;
    }
}

/* 10. SKILL DROPDOWN */

function populateSkillFilter() {
    const skills = [...new Set(
        workers.map(worker => String(worker.skill || "").trim()).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));

    skillFilter.replaceChildren();

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "All Skills";
    skillFilter.appendChild(defaultOption);

    skills.forEach(skill => {
        const option = document.createElement("option");
        option.value = skill;
        option.textContent = skill;
        skillFilter.appendChild(option);
    });
}

/* 11. FILTER AND SEARCH WORKERS */

function getFilteredWorkers() {
    const selectedSkill = skillFilter.value.toLowerCase();
    const searchValue = workerSearch.value.trim().toLowerCase();

    return workers.filter(worker => {
        const skill = String(worker.skill || "").toLowerCase();
        const fullName = String(worker.fullName || "").toLowerCase();

        const matchesFilter = !selectedSkill || skill === selectedSkill;
        const matchesSearch = !searchValue || fullName.includes(searchValue);

        return matchesFilter && matchesSearch;
    });
}

/* 12. RENDER WORKERS */

function renderWorkers() {
    const filteredWorkers = getFilteredWorkers();
    workersContainer.replaceChildren();

    if (!filteredWorkers.length) {
        if (skillFilter.value && workerSearch.value.trim()) {
            showEmpty("No workers found matching your name search and selected skill.");
        } else if (skillFilter.value) {
            showEmpty("No workers found for this skill.");
        } else if (workerSearch.value.trim()) {
            showEmpty("No workers found matching that name.");
        } else {
            showEmpty("No workers found within your location.");
        }
        return;
    }

    showWorkers();

    filteredWorkers.forEach(worker => {
        workersContainer.appendChild(createWorkerCard(worker));
    });
}

/* 13. WORKER CARD */

function createWorkerCard(worker) {
    const card = document.createElement("div");
    card.className = "worker-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `View ${worker.fullName || "worker"}'s service`);

    const info = document.createElement("div");
    info.className = "worker-info";

    const name = document.createElement("h3");
    name.className = "worker-name";
    name.textContent = worker.fullName || "Worker";

    const details = document.createElement("div");
    details.className = "worker-details";

    const skill = document.createElement("span");
    skill.className = "worker-skill";
    skill.textContent = worker.skill || "Skill not specified";

    const divider = document.createElement("span");
    divider.className = "worker-divider";
    divider.textContent = "|";

    const verification = document.createElement("span");

    const expiryTime = worker.profileVerificationExpires
        ? new Date(worker.profileVerificationExpires).getTime()
        : NaN;

    const isVerified =
        Number.isFinite(expiryTime) &&
        expiryTime > Date.now();

    verification.className = isVerified
        ? "worker-verification verified"
        : "worker-verification unverified";

    verification.textContent = isVerified
        ? "Verified"
        : "Unverified";

    details.append(skill, divider, verification);
    info.append(name, details);

    let photo;

    if (worker.profilePhoto) {
        photo = document.createElement("img");
        photo.className = "worker-photo";
        photo.src = worker.profilePhoto;
        photo.alt = `${worker.fullName || "Worker"}'s profile photo`;
        photo.loading = "lazy";

        photo.onerror = () => {
            photo.replaceWith(createPhotoPlaceholder());
        };
    } else {
        photo = createPhotoPlaceholder();
    }

    card.append(info, photo);

    /* VIEW SERVICE */

    const openService = () => {
        if (!worker.workerId) {
            showNotification("This worker's ID is unavailable.");
            return;
        }

        if (worker.serviceId === undefined || worker.serviceId === null) {
            showNotification("This worker's service ID is unavailable.");
            return;
        }

        sessionStorage.setItem("workerId", String(worker.workerId));
        sessionStorage.setItem("serviceId", String(worker.serviceId));

        window.location.href = "../worker-details/index.html";
    };

    card.addEventListener("click", openService);

    card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openService();
        }
    });

    return card;
}

/* 14. PHOTO PLACEHOLDER */

function createPhotoPlaceholder() {
    const placeholder = document.createElement("div");
    placeholder.className = "worker-photo-placeholder";
    placeholder.textContent = "👤";
    placeholder.setAttribute("aria-label", "Worker photo unavailable");
    return placeholder;
}

/* 15. FILTER EVENTS */

skillFilter.addEventListener("change", renderWorkers);
workerSearch.addEventListener("input", renderWorkers);

/* 16. LOGOUT */

const logoutBtn = $("logoutBtn");

if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
        logoutBtn.disabled = true;

        try {
            await apiRequest(LOGOUT_ENDPOINT, { method: "POST" });
            sessionStorage.clear();
            window.location.href = "../index.html";

        } catch (error) {
            showNotification(error.message || "Unable to logout. Please try again.");

        } finally {
            logoutBtn.disabled = false;
        }
    });
}

/* 17. ESCAPE KEY */

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        if (sidebar.classList.contains("open")) {
            closeSidebar();
        }

        if (!notificationOverlay.hidden) {
            closeNotification(false);
        }
    }
});

/* 18. INITIALIZE */

document.addEventListener("DOMContentLoaded", loadWorkers);