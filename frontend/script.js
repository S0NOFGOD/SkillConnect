"use strict";

document.addEventListener("DOMContentLoaded", () => {
    // =========================================
    // ELEMENTS
    // =========================================

    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.getElementById("mobileSidebar");
    const overlay = document.getElementById("sidebarOverlay");
    const closeButton = document.getElementById("sidebarClose");

    const sidebarLinks = document.querySelectorAll(".sidebar-links a");

    const workersContainer = document.getElementById("featuredWorkers");
    const workersMessage = document.getElementById(
        "featuredWorkersMessage"
    );
    const workersLoading = document.getElementById(
        "featuredWorkersLoading"
    );
    const workersFooter = document.getElementById(
        "featuredWorkersFooter"
    );

    // =========================================
    // MOBILE SIDEBAR
    // =========================================

    function openSidebar() {
        sidebar.classList.add("open");
        overlay.classList.add("show");

        menuToggle.setAttribute("aria-expanded", "true");
        menuToggle.setAttribute(
            "aria-label",
            "Close navigation menu"
        );

        sidebar.setAttribute("aria-hidden", "false");
        sidebar.removeAttribute("inert");

        overlay.setAttribute("aria-hidden", "false");

        document.body.style.overflow = "hidden";

        closeButton.focus();
    }

    function closeSidebar() {
        sidebar.classList.remove("open");
        overlay.classList.remove("show");

        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute(
            "aria-label",
            "Open navigation menu"
        );

        sidebar.setAttribute("aria-hidden", "true");
        sidebar.setAttribute("inert", "");

        overlay.setAttribute("aria-hidden", "true");

        document.body.style.overflow = "";
    }

    menuToggle.addEventListener("click", () => {
        if (sidebar.classList.contains("open")) {
            closeSidebar();
        } else {
            openSidebar();
        }
    });

    closeButton.addEventListener("click", closeSidebar);
    overlay.addEventListener("click", closeSidebar);

    sidebarLinks.forEach(link => {
        link.addEventListener("click", closeSidebar);
    });

    document.addEventListener("keydown", event => {
        if (
            event.key === "Escape" &&
            sidebar.classList.contains("open")
        ) {
            closeSidebar();
            menuToggle.focus();
        }
    });

    // =========================================
    // WORKER DISPLAY HELPERS
    // =========================================

    function showWorkersMessage(message = "") {
        workersMessage.textContent = message;
        workersMessage.hidden = !message;
    }

    function showWorkersLoading() {
        workersContainer.replaceChildren();
        workersLoading.hidden = false;
        workersFooter.hidden = true;

        showWorkersMessage("");
    }

    function hideWorkersLoading() {
        workersLoading.hidden = true;
    }

    function getWorkerName(worker) {
        return (
            worker.fullName ||
            worker.name ||
            worker.firstName ||
            "Skilled Worker"
        );
    }

    function getWorkerSkill(worker) {
        const skill = worker.skill;

        if (typeof skill === "string" && skill.trim()) {
            return skill.trim();
        }

        if (
            Array.isArray(skill) &&
            skill.length > 0
        ) {
            return skill
                .map(item => {
                    if (typeof item === "string") {
                        return item;
                    }

                    return item?.name || item?.skillName || "";
                })
                .filter(Boolean)
                .join(", ");
        }

        return (
            worker.primarySkill ||
            worker.profession ||
            worker.service ||
            "Skilled Worker"
        );
    }

    function getWorkerLocation(worker) {
        const location =
            worker.location ||
            worker.address ||
            worker.city ||
            worker.town ||
            worker.state ||
            "";

        if (typeof location === "string") {
            return location.trim();
        }

        if (location && typeof location === "object") {
            return [
                location.city,
                location.town,
                location.state
            ]
                .filter(Boolean)
                .join(", ");
        }

        return "";
    }

    function getWorkerRating(worker) {
        const rating = Number(worker.rating);

        return Number.isFinite(rating)
            ? Math.max(0, Math.min(5, rating)).toFixed(1)
            : "0.0";
    }

    // Supports common profile-image field names.
    // The exact field returned by your backend should be
    // confirmed if none of these contains the photo URL.

    function getWorkerImage(worker) {
        const candidates = [
            worker.profilePhoto,
            worker.profilePhotoUrl,
            worker.profileImage,
            worker.profileImageUrl,
            worker.profilePicture,
            worker.profilePictureUrl,
            worker.photoURL,
            worker.photoUrl,
            worker.avatar,
            worker.image,
            worker.photo,
            worker.profile?.photo,
            worker.profile?.profilePhoto,
            worker.profile?.profileImage,
            worker.profile?.profilePicture
        ];

        for (const candidate of candidates) {
            if (
                typeof candidate === "string" &&
                candidate.trim()
            ) {
                const value = candidate.trim();

                if (
                    value.startsWith("https://") ||
                    value.startsWith("http://") ||
                    value.startsWith("/") ||
                    value.startsWith("./")
                ) {
                    return value;
                }
            }
        }

        return "";
    }

    // =========================================
    // WORKER IMAGE AND PLACEHOLDER
    // =========================================

    function createWorkerImage(worker) {
        const imageUrl = getWorkerImage(worker);

        if (!imageUrl) {
            return createWorkerPlaceholder(worker);
        }

        const image = document.createElement("img");

        image.className = "worker-photo";
        image.alt = `${getWorkerName(worker)} profile photo`;
        image.loading = "lazy";
        image.decoding = "async";

        image.addEventListener(
            "error",
            () => {
                const placeholder = createWorkerPlaceholder(worker);

                image.replaceWith(placeholder);
            },
            { once: true }
        );

        image.src = imageUrl;

        return image;
    }

    function createWorkerPlaceholder(worker) {
        const placeholder = document.createElement("div");

        placeholder.className = "worker-photo-placeholder";
        placeholder.setAttribute("aria-hidden", "true");

        const name = getWorkerName(worker).trim();

        const initials = name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(part => part.charAt(0))
            .join("")
            .toUpperCase();

        placeholder.textContent = initials || "W";

        return placeholder;
    }

    // =========================================
    // CREATE WORKER CARD
    // =========================================

    function createWorkerCard(worker) {
        const card = document.createElement("article");

        card.className = "worker-card";

        const info = document.createElement("div");

        info.className = "worker-info";

        // Worker name
        const name = document.createElement("h3");

        name.className = "worker-name";
        name.textContent = getWorkerName(worker);

        // Worker skill
        const skill = document.createElement("p");

        skill.className = "worker-skill";
        skill.textContent = getWorkerSkill(worker);

        // Worker location, when available
        const locationText = getWorkerLocation(worker);

        // Rating: number only, with no review count.
        const rating = document.createElement("p");

        rating.className = "worker-rating";
        rating.setAttribute(
            "aria-label",
            `Worker rating: ${getWorkerRating(worker)} out of 5`
        );

        const star = document.createElement("span");

        star.setAttribute("aria-hidden", "true");
        star.textContent = "★";

        const ratingValue = document.createElement("span");

        ratingValue.textContent = getWorkerRating(worker);

        rating.append(star, ratingValue);

        // Assemble worker information
        info.append(name, skill);

        if (locationText) {
            const details = document.createElement("div");

            details.className = "worker-details";

            const location = document.createElement("span");

            location.className = "worker-location";
            location.textContent = locationText;

            details.appendChild(location);
            info.appendChild(details);
        }

        info.appendChild(rating);

        // Worker profile image
        const photo = createWorkerImage(worker);

        // Same horizontal card structure as worker search
        card.append(info, photo);

        return card;
    }

    // =========================================
    // LOAD FEATURED WORKERS FROM BACKEND
    // =========================================

    async function loadFeaturedWorkers(latitude, longitude) {
        showWorkersLoading();

        try {
            const params = new URLSearchParams({
                latitude: String(latitude),
                longitude: String(longitude)
            });

            const response = await fetch(
                `${API_URL}/api/homepage/featured-workers?${params}`
            );

            if (!response.ok) {
                throw new Error(
                    `Featured workers request failed: HTTP ${response.status}`
                );
            }

            const result = await response.json();

            if (!result.success) {
                throw new Error(
                    "The backend reported that loading workers failed."
                );
            }

            if (!Array.isArray(result.workers)) {
                throw new Error(
                    "The backend response does not contain a workers array."
                );
            }

            workersContainer.replaceChildren();

            if (result.workers.length === 0) {
                workersFooter.hidden = true;

                showWorkersMessage(
                    "No workers are available near your location yet."
                );

                return;
            }

            // Show up to four featured workers.
            result.workers
                .slice(0, 4)
                .forEach(worker => {
                    workersContainer.appendChild(
                        createWorkerCard(worker)
                    );
                });

            workersFooter.hidden = false;

            showWorkersMessage("");

        } catch (error) {
            console.error(
                "Unable to load homepage workers:",
                error
            );

            workersContainer.replaceChildren();

            workersFooter.hidden = true;

            showWorkersMessage(
                "Unable to load workers. Please try again later."
            );

        } finally {
            hideWorkersLoading();
        }
    }

    // =========================================
    // FIND NEARBY WORKERS
    // =========================================

    function findNearbyWorkers() {
        if (!("geolocation" in navigator)) {
            workersFooter.hidden = true;

            showWorkersMessage(
                "Your browser does not support location access."
            );

            return;
        }

        showWorkersLoading();

        navigator.geolocation.getCurrentPosition(
            position => {
                loadFeaturedWorkers(
                    position.coords.latitude,
                    position.coords.longitude
                );
            },

            error => {
                console.warn(
                    "Unable to determine client location:",
                    error.code
                );

                hideWorkersLoading();

                workersFooter.hidden = true;

                if (error.code === error.PERMISSION_DENIED) {
                    showWorkersMessage(
                        "Allow location access to find nearby workers."
                    );
                } else {
                    showWorkersMessage(
                        "Unable to determine your location. Please try again."
                    );
                }
            },

            {
                enableHighAccuracy: false,
                timeout: 10000,
                maximumAge: 300000
            }
        );
    }

    findNearbyWorkers();

    // =========================================
    // REVEAL SECTIONS
    // =========================================

    const revealElements = document.querySelectorAll(".reveal");

    if ("IntersectionObserver" in window) {
        const revealObserver = new IntersectionObserver(
            (entries, observer) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("show");

                        observer.unobserve(entry.target);
                    }
                });
            },

            { threshold: 0.1 }
        );

        revealElements.forEach(element => {
            revealObserver.observe(element);
        });

    } else {
        revealElements.forEach(element => {
            element.classList.add("show");
        });
    }

    // =========================================
    // FOOTER YEAR
    // =========================================

    document.getElementById("currentYear").textContent =
        new Date().getFullYear();

    console.log(
        "SkillConnect homepage loaded successfully."
    );
});