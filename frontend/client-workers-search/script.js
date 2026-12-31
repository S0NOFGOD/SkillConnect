"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const $ = id => document.getElementById(id);
    const menuBtn = $("menuBtn"), closeMenuBtn = $("closeMenuBtn");
    const sidebar = $("sidebar"), overlay = $("overlay");
    const dashboardBtn = $("dashboardBtn"), findWorkersBtn = $("findWorkersBtn");
    const editProfileBtn = $("editProfileBtn"), logoutBtn = $("logoutBtn");
    const profilePhoto = $("profilePhoto"), profilePhotoPlaceholder = $("profilePhotoPlaceholder");
    const skillFilter = $("skillFilter"), skillSearch = $("skillSearch");
    const workersContainer = $("workersContainer"), workersLoading = $("workersLoading");
    const workersEmpty = $("workersEmpty"), workersEmptyText = $("workersEmptyText");
    const notificationOverlay = $("notificationOverlay"), notificationCard = $("notificationCard");
    const notificationIcon = $("notificationIcon"), notificationTitle = $("notificationTitle");
    const notificationText = $("notificationText"), notificationButton = $("notificationButton");
    const notificationCancelButtonMobile = $("notificationCancelButtonMobile");

    let workers = [], notificationAction = null, sessionExpired = false;
    let isLoggingOut = false, isLoadingWorkers = false, workerRequestVersion = 0;

    function closeSidebar() {
        sidebar.classList.remove("active");
        overlay.classList.remove("active");
        menuBtn.setAttribute("aria-expanded", "false");
        overlay.setAttribute("aria-hidden", "true");
    }

    function openSidebar() {
        sidebar.classList.add("active");
        overlay.classList.add("active");
        menuBtn.setAttribute("aria-expanded", "true");
        overlay.setAttribute("aria-hidden", "false");
    }

    menuBtn.addEventListener("click", () =>
        sidebar.classList.contains("active") ? closeSidebar() : openSidebar()
    );
    closeMenuBtn.addEventListener("click", closeSidebar);
    overlay.addEventListener("click", closeSidebar);

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeSidebar();
            if (!notificationOverlay.hidden) closeNotification();
        }
    });

    dashboardBtn.addEventListener("click", () =>
        window.location.href = "../client-dashboard/index.html"
    );
    findWorkersBtn.addEventListener("click", () => {
        closeSidebar();
        renderWorkers();
    });
    editProfileBtn.addEventListener("click", () =>
        window.location.href = "../client-edit-profile/index.html"
    );

    function displayProfilePhoto(url) {
        profilePhoto.hidden = true;
        profilePhotoPlaceholder.hidden = false;
        profilePhoto.onload = profilePhoto.onerror = null;

        if (typeof url !== "string" || !url.trim()) {
            profilePhoto.removeAttribute("src");
            return;
        }

        profilePhoto.onload = () => {
            profilePhoto.hidden = false;
            profilePhotoPlaceholder.hidden = true;
        };
        profilePhoto.onerror = () => {
            profilePhoto.hidden = true;
            profilePhoto.removeAttribute("src");
            profilePhotoPlaceholder.hidden = false;
        };
        profilePhoto.src = url.trim();
    }

    async function loadClientProfilePhoto() {
        try {
            const response = await API_REQUEST("/api/client-dashboard");
            if (response.ok) {
                const data = await response.json();
                displayProfilePhoto((data.client || data).profilePhoto);
            }
        } catch (error) {
            console.error("Client profile photo error:", error);
        }
    }

    function resetNotificationButtons() {
        notificationButton.disabled = notificationCancelButtonMobile.disabled = false;
        notificationButton.textContent = "Continue";
        notificationCancelButtonMobile.textContent = "No";
        notificationButton.onclick = notificationCancelButtonMobile.onclick = null;
    }

    function showNotification(title, message, type = "info", action = null) {
        notificationCard.className = `notification-card ${type}`;
        notificationTitle.textContent = title;
        notificationText.textContent = message;
        notificationIcon.textContent =
            type === "error" ? "!" : type === "success" ? "✓" : type === "confirm" ? "?" : "i";
        notificationAction = action;
        resetNotificationButtons();
        notificationOverlay.hidden = false;
        notificationButton.focus();
    }

    function closeNotification() {
        notificationOverlay.hidden = true;
        const action = notificationAction;
        notificationAction = null;
        resetNotificationButtons();
        if (typeof action === "function") action();
    }

    notificationButton.addEventListener("click", () =>
        typeof notificationButton.onclick === "function"
            ? notificationButton.onclick()
            : closeNotification()
    );

    notificationCancelButtonMobile.addEventListener("click", () => {
        notificationOverlay.hidden = true;
        notificationAction = null;
        resetNotificationButtons();
    });

    notificationOverlay.addEventListener("click", event => {
        if (event.target === notificationOverlay) {
            notificationOverlay.hidden = true;
            notificationAction = null;
            resetNotificationButtons();
        }
    });

    window.addEventListener("authSessionExpired", () => {
        sessionExpired = true;
        workerRequestVersion++;
        isLoadingWorkers = false;
        workersLoading.hidden = true;
        workersContainer.hidden = true;
        workersEmpty.hidden = false;
        workersEmptyText.textContent = "Your session has expired. Please log in again.";

        showNotification(
            "Session Expired",
            "Your session has expired. Please log in again.",
            "error",
            () => window.location.href = "../client-authentication/index.html"
        );
    });

    const getWorkerInitials = name => String(name || "Worker").trim()
        .split(/\s+/).filter(Boolean).map(part => part[0]).join("").slice(0, 2).toUpperCase();

    function loadSkills() {
        const selected = skillFilter.value;
        const skills = [...new Set(workers.map(w => String(w.skill || "").trim()).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b));

        skillFilter.replaceChildren();
        const all = document.createElement("option");
        all.value = "";
        all.textContent = "All Skills";
        skillFilter.appendChild(all);

        skills.forEach(skill => {
            const option = document.createElement("option");
            option.value = option.textContent = skill;
            skillFilter.appendChild(option);
        });

        skillFilter.value = skills.includes(selected) ? selected : "";
    }

    function createWorkerCard(worker) {
        const name = worker.fullName || "Worker";
        const skill = String(worker.skill || "Unknown Skill");
        const distance = Number(worker.distanceKm);
        const card = document.createElement("div");

        card.className = "worker-card";
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", `View ${name}, ${skill}`);

        const info = document.createElement("div");
        info.className = "worker-info";

        const workerName = document.createElement("div");
        workerName.className = "worker-name";
        workerName.textContent = name;

        const details = document.createElement("div");
        details.className = "worker-details";

        const skillElement = document.createElement("span");
        skillElement.className = "worker-skill";
        skillElement.textContent = skill;

        const divider = document.createElement("span");
        divider.className = "worker-divider";
        divider.textContent = "|";
        divider.setAttribute("aria-hidden", "true");

        const distanceElement = document.createElement("span");
        distanceElement.className = "worker-location";
        distanceElement.textContent = Number.isFinite(distance)
            ? `${distance.toFixed(1)} km away`
            : "Distance unavailable";

        details.append(skillElement, divider, distanceElement);
        info.append(workerName, details);

        const placeholder = document.createElement("div");
        placeholder.className = "worker-photo-placeholder";
        placeholder.textContent = getWorkerInitials(name);
        placeholder.setAttribute("aria-hidden", "true");

        if (typeof worker.profilePhoto === "string" && worker.profilePhoto.trim()) {
            const photo = document.createElement("img");
            photo.className = "worker-photo";
            photo.src = worker.profilePhoto;
            photo.alt = `${name}'s profile photo`;
            photo.loading = "lazy";
            photo.onerror = () => photo.replaceWith(placeholder);
            card.append(info, photo);
        } else {
            card.append(info, placeholder);
        }

        function openWorkerDetails() {
            if (!worker.workerId || worker.serviceId == null) {
                showNotification(
                    "Worker Details Unavailable",
                    "The worker or service identifier is missing.",
                    "error"
                );
                return;
            }

            sessionStorage.setItem("workerId", String(worker.workerId));
            sessionStorage.setItem("serviceId", String(worker.serviceId));
            window.location.href = "../client-worker-details/index.html";
        }

        card.addEventListener("click", openWorkerDetails);
        card.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openWorkerDetails();
            }
        });

        return card;
    }

    function renderWorkers() {
        workersContainer.replaceChildren();

        const selected = skillFilter.value.trim().toLowerCase();
        const search = skillSearch.value.trim().toLowerCase();

        const filtered = workers.filter(worker => {
            const skill = String(worker.skill || "").toLowerCase();
            return (!selected || skill === selected) && (!search || skill.includes(search));
        }).sort((a, b) =>
            Number(a.distanceKm ?? Infinity) - Number(b.distanceKm ?? Infinity)
        );

        if (!filtered.length) {
            workersContainer.hidden = true;
            workersEmpty.hidden = false;
            workersEmptyText.textContent = selected || search
                ? "No workers found for this skill."
                : "No approved workers found within 20 km.";
            return;
        }

        workersContainer.append(...filtered.map(createWorkerCard));
        workersContainer.hidden = false;
        workersEmpty.hidden = true;
    }

    skillFilter.addEventListener("change", renderWorkers);
    skillSearch.addEventListener("input", renderWorkers);

    function getUserLocation() {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error("Geolocation is not supported by this browser."));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                position => resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                }),
                error => reject(new Error(
                    error.code === 1
                        ? "Location permission was denied. Allow location access and try again."
                        : error.code === 3
                            ? "Getting your location timed out. Please try again."
                            : "Unable to get your location. Check your device location settings."
                )),
                { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
            );
        });
    }

    async function loadWorkers() {
        if (isLoadingWorkers) return;

        isLoadingWorkers = true;
        sessionExpired = false;
        const version = ++workerRequestVersion;

        workersLoading.hidden = false;
        workersContainer.hidden = true;
        workersEmpty.hidden = true;

        try {
            const { latitude, longitude } = await getUserLocation();
            if (version !== workerRequestVersion || sessionExpired) return;

            const query = new URLSearchParams({
                latitude: String(latitude),
                longitude: String(longitude)
            });

            // API_REQUEST must preserve the authenticated user's session/cookies.
            const response = await API_REQUEST(
                `/api/client/worker-search?${query.toString()}`,
                { method: "GET", cache: "no-store" }
            );

            if (version !== workerRequestVersion || sessionExpired) return;

            if (!response.ok) {
                let message = "Unable to find workers. Please try again.";
                try {
                    const data = await response.json();
                    if (data.message) message = data.message;
                } catch {}

                workers = [];
                renderWorkers();
                showNotification("Search Error", message, "error");
                return;
            }

            const data = await response.json();
            if (version !== workerRequestVersion || sessionExpired) return;

            if (!Array.isArray(data.workers)) {
                throw new Error(data.message || "The server returned an invalid worker list.");
            }

            workers = data.workers;
            loadSkills();
            renderWorkers();
        } catch (error) {
            console.error("Worker search error:", error);

            if (!sessionExpired && version === workerRequestVersion) {
                workers = [];
                renderWorkers();
                workersEmptyText.textContent = error.message ||
                    "Unable to connect to the server. Please try again.";

                showNotification(
                    "Location or Connection Error",
                    workersEmptyText.textContent,
                    "error"
                );
            }
        } finally {
            if (version === workerRequestVersion) {
                workersLoading.hidden = true;
                isLoadingWorkers = false;
            }
        }
    }

    logoutBtn.addEventListener("click", () => {
        closeSidebar();
        if (isLoggingOut) return;

        showNotification("Logout", "Are you sure you want to log out?", "confirm");
        notificationButton.textContent = "Yes";

        notificationButton.onclick = async () => {
            if (isLoggingOut) return;

            isLoggingOut = true;
            notificationButton.disabled = notificationCancelButtonMobile.disabled = true;
            notificationButton.textContent = "Connecting…";

            try {
                const response = await API_REQUEST("/api/auth/logout", { method: "POST" });

                if (!response.ok) {
                    let message = "Logout failed. Please try again.";
                    try {
                        const data = await response.json();
                        if (data.message) message = data.message;
                    } catch {}

                    isLoggingOut = false;
                    showNotification("Logout Error", message, "error");
                    return;
                }

                window.location.href = "../client-authentication/index.html";
            } catch (error) {
                console.error("Logout error:", error);
                isLoggingOut = false;
                showNotification(
                    "Connection Error",
                    "Unable to connect to the server. Please try again.",
                    "error"
                );
            }
        };

        notificationCancelButtonMobile.onclick = () => {
            notificationOverlay.hidden = true;
            notificationAction = null;
            isLoggingOut = false;
            resetNotificationButtons();
        };
    });

    loadClientProfilePhoto();
    loadWorkers();
});