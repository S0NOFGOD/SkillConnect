"use strict";

document.addEventListener("DOMContentLoaded", () => {
const menuToggle = document.getElementById("menuToggle");
const sidebar = document.getElementById("mobileSidebar");
const overlay = document.getElementById("sidebarOverlay");
const closeButton = document.getElementById("sidebarClose");
const sidebarLinks = document.querySelectorAll(".sidebar-links a");

// MOBILE SIDEBAR
function openSidebar() {
    sidebar.classList.add("open");
    overlay.classList.add("show");
    menuToggle.setAttribute("aria-expanded", "true");
    menuToggle.setAttribute("aria-label", "Close navigation menu");
    sidebar.setAttribute("aria-hidden", "false");
    sidebar.removeAttribute("inert");
    document.body.style.overflow = "hidden";
    closeButton.focus();
}

function closeSidebar() {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");
    sidebar.setAttribute("aria-hidden", "true");
    sidebar.setAttribute("inert", "");
    document.body.style.overflow = "";
}

menuToggle.addEventListener("click", () =>
    sidebar.classList.contains("open") ? closeSidebar() : openSidebar()
);

closeButton.addEventListener("click", closeSidebar);
overlay.addEventListener("click", closeSidebar);
sidebarLinks.forEach(link =>
    link.addEventListener("click", closeSidebar)
);

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && sidebar.classList.contains("open")) {
        closeSidebar();
        menuToggle.focus();
    }
});

// HOMEPAGE STATISTICS
const counters = document.querySelectorAll(".counter");

async function loadStatistics() {
    try {
        const response = await fetch(`${API_URL}/api/homepage/statistics`);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();

        if (!result.success) {
            throw new Error("Statistics request failed.");
        }

        counters.forEach(counter => {
            const value = result.statistics[counter.dataset.stat];

            if (Number.isFinite(value)) {
                counter.dataset.target = value;
                counter.textContent = "0";
            }
        });

        counters.forEach(counter => {
            const target = Number(counter.dataset.target);
            if (!Number.isFinite(target)) return;

            let animated = false;

            const observer = new IntersectionObserver(
                (entries, currentObserver) => {
                    if (!entries[0].isIntersecting || animated) return;

                    animated = true;
                    currentObserver.unobserve(counter);

                    const start = performance.now();
                    const duration = 1200;

                    function update(now) {
                        const progress = Math.min(
                            (now - start) / duration,
                            1
                        );

                        counter.textContent = Math.floor(
                            target * progress
                        ).toLocaleString();

                        if (progress < 1) {
                            requestAnimationFrame(update);
                        }
                    }

                    requestAnimationFrame(update);
                },
                { threshold: 0.3 }
            );

            observer.observe(counter);
        });
    } catch (error) {
        console.error("Unable to load homepage statistics:", error);
        counters.forEach(counter => {
            counter.textContent = "—";
        });
    }
}

loadStatistics();

// FEATURED WORKERS
const workersContainer = document.getElementById("featuredWorkers");
const workersMessage = document.getElementById("featuredWorkersMessage");
const workersFooter = document.getElementById("featuredWorkersFooter");

function showWorkersMessage(message) {
    if (workersMessage) {
        workersMessage.textContent = message;
        workersMessage.hidden = !message;
    }
}

function showWorkersSpinner() {
    workersContainer.replaceChildren();
    workersFooter.hidden = true;

    const spinner = document.createElement("div");
    spinner.className = "workers-loading-spinner";
    spinner.setAttribute("role", "status");
    spinner.setAttribute("aria-label", "Loading nearby workers");

    workersContainer.appendChild(spinner);
    showWorkersMessage("");
}

function createWorkerCard(worker) {
    const card = document.createElement("article");
    card.className = "worker-card";

    const name = document.createElement("h3");
    name.className = "worker-name";
    name.textContent = worker.fullName || "Skilled Worker";

    const skill = document.createElement("p");
    skill.className = "worker-skill";
    skill.textContent = worker.skill || "Skilled Worker";

    const rating = document.createElement("p");
    rating.className = "worker-rating";
    rating.textContent =
        `★ ${Number(worker.rating || 0).toFixed(1)} (${Number(worker.reviewCount || 0)} reviews)`;

    card.append(name, skill, rating);

    return card;
}

async function loadFeaturedWorkers(latitude, longitude) {
    showWorkersSpinner();

    try {
        const params = new URLSearchParams({
            latitude: String(latitude),
            longitude: String(longitude)
        });

        const response = await fetch(
            `${API_URL}/api/homepage/featured-workers?${params}`
        );

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();

        if (!result.success) {
            throw new Error("Featured workers request failed.");
        }

        workersContainer.replaceChildren();

        if (!Array.isArray(result.workers) || !result.workers.length) {
            workersFooter.hidden = true;
            showWorkersMessage("No workers available yet.");
            return;
        }

        result.workers.slice(0, 4).forEach(worker =>
            workersContainer.appendChild(createWorkerCard(worker))
        );

        workersFooter.hidden = false;
        showWorkersMessage("");
    } catch (error) {
        console.error("Unable to load featured workers:", error);
        workersContainer.replaceChildren();
        workersFooter.hidden = true;
        showWorkersMessage("Unable to load workers. Please try again later.");
    }
}

function findNearbyWorkers() {
    if (!workersContainer || !workersMessage) return;

    if (!("geolocation" in navigator)) {
        workersFooter.hidden = true;
        showWorkersMessage(
            "Your browser does not support location access."
        );
        return;
    }

    showWorkersSpinner();

    navigator.geolocation.getCurrentPosition(
        position => loadFeaturedWorkers(
            position.coords.latitude,
            position.coords.longitude
        ),
        error => {
            console.warn("Client location unavailable:", error.code);
            workersFooter.hidden = true;

            showWorkersMessage(
                error.code === error.PERMISSION_DENIED
                    ? "Allow location access to find nearby workers."
                    : "Unable to determine your location. Please try again."
            );
        },
        {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 300000
        }
    );
}

findNearbyWorkers();

// REVEAL SECTIONS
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
        { threshold: 0.15 }
    );

    revealElements.forEach(element =>
        revealObserver.observe(element)
    );
} else {
    revealElements.forEach(element =>
        element.classList.add("show")
    );
}

// FOOTER YEAR
document.getElementById("currentYear").textContent =
    new Date().getFullYear();

console.log("SkillConnect homepage JavaScript loaded successfully.");

});