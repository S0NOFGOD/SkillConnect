"use strict";

/* 1. DOM ELEMENTS */
const $ = id => document.getElementById(id);

const serviceForm = $("serviceForm");
const skillInput = $("skill");
const experienceInput = $("experience");
const descriptionInput = $("description");
const descriptionWordCount = $("descriptionWordCount");

const portfolioInputs = [
    $("portfolioPhoto1"),
    $("portfolioPhoto2"),
    $("portfolioPhoto3")
];

const portfolioPreviews = [
    $("portfolioPreview1"),
    $("portfolioPreview2"),
    $("portfolioPreview3")
];

const addServiceBtn = $("addServiceBtn");
const notificationOverlay = $("notificationOverlay");
const notificationCard = $("notificationCard");
const notificationCancelButton = $("notificationCancelButton");
const notificationIcon = $("notificationIcon");
const notificationTitle = $("notificationTitle");
const notificationText = $("notificationText");
const notificationButton = $("notificationButton");

/* 2. CONFIGURATION */
const MAX_DESCRIPTION_WORDS = 150;
const MAX_PORTFOLIO_IMAGE_SIZE = 10 * 1024 * 1024;
const CREATE_SERVICE_ENDPOINT = "/api/worker/create-service";
const AUTHENTICATION_REDIRECT = "../worker-authentication/index.html";
const SERVICES_REDIRECT = "../worker-services/index.html";

const ALLOWED_IMAGE_TYPES = new Set([
    "image/jpeg", "image/png", "image/webp"
]);

const DEFAULT_LOCAL_SKILLS = [
    "Swimming Instructor", "Barber", "Hairdresser", "Makeup Artist",
    "Tailor", "Bricklayer", "Plumber", "Electrician", "Painter",
    "Welder", "Carpenter", "Cleaner", "Laundry Service", "Mechanic",
    "Auto Electrician", "Phone Repair", "Computer Repair",
    "Graphic Designer", "Web Developer", "Photographer",
    "Videographer", "Caterer", "Baker", "Cook", "Event Planner",
    "Interior Decorator", "AC Technician", "Generator Repair",
    "POP Installer", "Tiler", "Furniture Maker", "Driver", "Tutor",
    "Fitness Trainer", "Other"
];

let isAddingService = false;
let modalCloseCallback = null;

/* 3. SKILL DROPDOWN */
function populateSkillDropdown() {
    if (!skillInput) return;

    skillInput.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select your skill";
    placeholder.disabled = true;
    placeholder.selected = true;
    skillInput.appendChild(placeholder);

    const skills = Array.isArray(window.LOCAL_SKILLS) &&
        window.LOCAL_SKILLS.length
        ? window.LOCAL_SKILLS
        : DEFAULT_LOCAL_SKILLS;

    skills.forEach(skill => {
        const option = document.createElement("option");
        option.value = skill;
        option.textContent = skill;
        skillInput.appendChild(option);
    });
}

/* 4. BUTTON STATE */
function setButtonLoading(isLoading) {
    if (!addServiceBtn) return;

    isAddingService = isLoading;
    addServiceBtn.disabled = isLoading;
    addServiceBtn.classList.toggle("is-loading", isLoading);

    const text = addServiceBtn.querySelector(".button-text");
    if (text) text.textContent = isLoading ? "Creating..." : "Add A Service";
}

function resetCreateServiceState() {
    setButtonLoading(false);
}

/* 5. NOTIFICATIONS */
const MODAL_ICONS = {
    success: "✓", error: "!", info: "i", confirm: "?"
};

function showNotification(type, title, message, onClose = null) {
    if (!notificationOverlay || !notificationCard) return;

    modalCloseCallback = onClose;
    notificationCard.classList.remove("success", "error", "info", "confirm");
    notificationCard.classList.add(type);

    if (notificationIcon) {
        notificationIcon.textContent = MODAL_ICONS[type] || "!";
    }

    if (notificationTitle) notificationTitle.textContent = title;
    if (notificationText) notificationText.textContent = message;

    if (notificationButton) {
        notificationButton.disabled = false;
        notificationButton.textContent = "Continue";
    }

    notificationOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(() => notificationButton?.focus(), 0);
}

function closeNotification() {
    if (!notificationOverlay) return;

    notificationOverlay.hidden = true;
    document.body.style.overflow = "";

    const callback = modalCloseCallback;
    modalCloseCallback = null;

    if (typeof callback === "function") callback();
}

notificationCancelButton?.addEventListener("click", closeNotification);
notificationButton?.addEventListener("click", closeNotification);

document.addEventListener("keydown", event => {
    if (
        event.key === "Escape" &&
        notificationOverlay &&
        !notificationOverlay.hidden
    ) closeNotification();
});

/* 6. AUTHENTICATION EXPIRY */
window.addEventListener("authSessionExpired", () => {
    resetCreateServiceState();

    if (notificationOverlay && !notificationOverlay.hidden) return;

    showNotification(
        "error",
        "Authentication Required",
        "Your session has expired. Please log in again.",
        () => {
            window.location.href = AUTHENTICATION_REDIRECT;
        }
    );
});

/* 7. DESCRIPTION WORD COUNT */
function getWordCount(value) {
    const trimmed = value.trim();
    return trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
}

function updateDescriptionWordCount() {
    if (!descriptionInput || !descriptionWordCount) return;

    const count = getWordCount(descriptionInput.value);
    descriptionWordCount.textContent =
        `${count} / ${MAX_DESCRIPTION_WORDS} words`;

    descriptionWordCount.classList.toggle(
        "limit-reached",
        count >= MAX_DESCRIPTION_WORDS
    );
}

descriptionInput?.addEventListener("input", updateDescriptionWordCount);

/* 8. PORTFOLIO IMAGE PREVIEWS AND VALIDATION */
function restorePortfolioPreview(preview) {
    if (!preview) return;

    preview.innerHTML = `
        <span class="portfolio-placeholder" aria-hidden="true">+</span>
        <span>Add Image</span>
    `;
}

function validatePortfolioImage(file, number) {
    if (!file) {
        return {
            valid: false,
            message: `Please select portfolio photo ${number}.`
        };
    }

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        return {
            valid: false,
            message: `Portfolio ${number} must be a JPG, PNG, or WebP image.`
        };
    }

    if (file.size > MAX_PORTFOLIO_IMAGE_SIZE) {
        return {
            valid: false,
            message: `Portfolio ${number} exceeds the 10 MB image limit.`
        };
    }

    return { valid: true };
}

function validateImageIntegrity(file, number) {
    return new Promise(resolve => {
        const image = new Image();
        const url = URL.createObjectURL(file);
        let completed = false;

        function finish(result) {
            if (completed) return;
            completed = true;
            URL.revokeObjectURL(url);
            resolve(result);
        }

        image.onload = () => finish(
            image.naturalWidth && image.naturalHeight
                ? { valid: true }
                : {
                    valid: false,
                    message: `Portfolio ${number} is unreadable. Please select another image.`
                }
        );

        image.onerror = () => finish({
            valid: false,
            message: `Portfolio ${number} is corrupted or unreadable. Please select another image.`
        });

        image.src = url;
    });
}

function showImagePreview(input, preview) {
    if (!input || !preview) return;

    const file = input.files?.[0];
    if (!file) return restorePortfolioPreview(preview);

    const url = URL.createObjectURL(file);
    preview.innerHTML = "";

    const image = document.createElement("img");
    image.src = url;
    image.alt = "Selected portfolio image";

    image.addEventListener("load", () => URL.revokeObjectURL(url), {
        once: true
    });

    image.addEventListener("error", () => URL.revokeObjectURL(url), {
        once: true
    });

    preview.appendChild(image);
}

async function validateSelectedPortfolioImage(input, preview, number) {
    const file = input?.files?.[0];

    if (!file) {
        restorePortfolioPreview(preview);
        return true;
    }

    const formatResult = validatePortfolioImage(file, number);

    if (!formatResult.valid) {
        input.value = "";
        restorePortfolioPreview(preview);
        showNotification("error", "Invalid Portfolio Image", formatResult.message);
        return false;
    }

    const integrityResult = await validateImageIntegrity(file, number);

    if (!integrityResult.valid) {
        input.value = "";
        restorePortfolioPreview(preview);
        showNotification("error", "Invalid Portfolio Image", integrityResult.message);
        return false;
    }

    showImagePreview(input, preview);
    return true;
}

portfolioInputs.forEach((input, index) => {
    input?.addEventListener("change", () => {
        validateSelectedPortfolioImage(
            input, portfolioPreviews[index], index + 1
        );
    });
});

/* 9. FORM VALIDATION */
async function validateServiceForm() {
    if (!skillInput?.value.trim()) {
        return { valid: false, message: "Please select your skill." };
    }

    if (!experienceInput?.value.trim()) {
        return { valid: false, message: "Please select your experience." };
    }

    const description = descriptionInput?.value.trim() || "";

    if (!description) {
        return {
            valid: false,
            message: "Please enter a description for the service."
        };
    }

    if (getWordCount(description) > MAX_DESCRIPTION_WORDS) {
        return {
            valid: false,
            message: "Your service description cannot contain more than 150 words."
        };
    }

    for (let index = 0; index < portfolioInputs.length; index++) {
        const input = portfolioInputs[index];
        const file = input?.files?.[0];
        const number = index + 1;

        const formatResult = validatePortfolioImage(file, number);
        if (!formatResult.valid) return formatResult;

        const integrityResult = await validateImageIntegrity(file, number);
        if (!integrityResult.valid) return integrityResult;
    }

    return { valid: true };
}

/* 10. RESPONSE MESSAGE */
async function extractResponseMessage(response) {
    try {
        const data = await response.json();
        return data.message || data.error || data.errorMessage ||
            data.msg || "Something went wrong. Please try again.";
    } catch {
        return "The server returned an unexpected response. Please try again.";
    }
}

/* 11. BUILD FORM DATA */
function buildServiceFormData() {
    const formData = new FormData();

    formData.append("skill", skillInput.value.trim());
    formData.append("experience", experienceInput.value.trim());
    formData.append("description", descriptionInput.value.trim());

    portfolioInputs.forEach(input => {
        formData.append("portfolioPhotos", input.files[0]);
    });

    return formData;
}

/* 12. CREATE SERVICE */
async function createService() {
    if (isAddingService) return;

    setButtonLoading(true);

    try {
        const validation = await validateServiceForm();

        if (!validation.valid) {
            showNotification("error", "Invalid Service", validation.message);
            return;
        }

        const response = await API_REQUEST(CREATE_SERVICE_ENDPOINT, {
            method: "POST",
            body: buildServiceFormData()
        });

        if (response.status === 401) {
            showNotification(
                "error",
                "Authentication Required",
                "Your session has expired or is invalid. Please log in again.",
                () => {
                    window.location.href = AUTHENTICATION_REDIRECT;
                }
            );
            return;
        }

        if (!response.ok) {
            const message = await extractResponseMessage(response);

            // All service errors use the ordinary error notification.
            showNotification("error", "Unable To Create Service", message);
            return;
        }

        let successMessage = "Your service has been added successfully.";

        try {
            const data = await response.json();
            if (data.message) successMessage = data.message;
        } catch {
            // The server may return an empty success response.
        }

        showNotification(
            "success",
            "Service Added",
            successMessage,
            () => {
                window.location.href = SERVICES_REDIRECT;
            }
        );

    } catch (error) {
        console.error("Create service request failed:", error);

        showNotification(
            "error",
            "Request Failed",
            error?.name === "AbortError"
                ? "The request took too long. Please try again."
                : "Unable to connect to the server. Please check your internet connection and try again."
        );

    } finally {
        resetCreateServiceState();
    }
}

/* 13. FORM SUBMISSION */
serviceForm?.addEventListener("submit", event => {
    event.preventDefault();
    createService();
});

/* 14. INITIALIZATION */
populateSkillDropdown();
updateDescriptionWordCount();