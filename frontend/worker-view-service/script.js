"use strict";

const $ = id => document.getElementById(id);
const VIEW_ENDPOINT = "/api/worker/view-service";

const SKILLS = [
    "Swimming Instructor","Barber","Hairdresser","Makeup Artist","Tailor",
    "Fashion Designer","Plumber","Electrician","Painter","Welder","Carpenter",
    "Bricklayer","Cleaner","Laundry Service","Mechanic","Auto Electrician",
    "Phone Repair","Computer Repair","Graphic Designer","Web Developer",
    "Photographer","Videographer","Caterer","Baker","Cook","Event Planner",
    "Interior Decorator","AC Technician","Generator Repair","POP Installer",
    "Tiler","Furniture Maker","Driver","Tutor","Fitness Trainer","Other"
];
const EXPERIENCES = ["Less than 1 year","1 year","2 years","3 years","4 years","5 years+"];
const MAX_IMAGES = 3, MAX_UPLOAD_SIZE = 10 * 1024 * 1024, MAX_WORDS = 150;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg","image/png","image/webp"]);

let modalCallback = null;
let modalMode = "normal";
let activeRequest = false;

document.addEventListener("DOMContentLoaded", () => {
    populateSkills();
    initializeModal();
    initializePortfolioInputs();
    $("description").addEventListener("input", updateWordCount);
    $("serviceForm").addEventListener("submit", e => {
        e.preventDefault();
        updateService();
    });
    $("deleteServiceBtn").addEventListener("click", confirmDeleteService);
    $("serviceSeeMoreReviews").addEventListener("click", () => {
        location.href = "../client-view-ratings/index.html";
    });
    $("backNavigation").addEventListener("click", goToServices);
    updateWordCount();
    initializePage();
});

function populateSkills() {
    const select = $("skill");
    SKILLS.forEach(skill => {
        if (![...select.options].some(o => o.value === skill))
            select.add(new Option(skill, skill));
    });
}

function goToServices() {
    sessionStorage.removeItem("serviceId");
    window.location.assign("../worker-services/index.html");
}

function goToDashboard() {
    location.href = "../worker-dashboard/index.html";
}

async function initializePage() {
    const id = sessionStorage.getItem("serviceId");
    if (!id) {
        showNotification("error","Service Not Found","The service ID could not be found. Please return to your services.","Continue",goToServices);
        return;
    }

    showLoadingModal("Connecting...","Please wait while we load your service.");
    try {
        const response = await API_REQUEST(`${VIEW_ENDPOINT}/${encodeURIComponent(id)}`,{method:"GET"});
        const data = await readResponse(response);
        if (response.status === 401) return showAuthenticationError();
        if (!response.ok) throw new Error(data.message || "Unable to load this service.");
        if (!data.service) throw new Error("The server did not return service details.");
        displayService(data.service);
        $("viewServicePage").hidden = false;
        closeNotification();
    } catch (error) {
        closeNotification();
        showNotification("error","Unable to Load Service",error.message || "Something went wrong. Please try again.");
    }
}

function displayService(service) {
    const skill = $("skill");
    skill.value = service.skill || "";
    if (service.skill && skill.value !== service.skill) {
        skill.add(new Option(service.skill,service.skill));
        skill.value = service.skill;
    }

    $("experience").value = service.experience || "";
    $("description").value = service.description || "";

    const status = String(service.adminApproval || "in review").trim().toLowerCase();
    const classes = {"in review":"status-in-review","under review":"status-in-review",rejected:"status-rejected",approved:"status-approved"};
    $("adminApproval").textContent = service.adminApproval || "In Review";
    $("adminResponse").textContent = service.adminResponse || "Your service is awaiting admin review.";
    $("adminStatusContainer").classList.remove("status-in-review","status-rejected","status-approved");
    $("adminStatusContainer").classList.add(classes[status] || "status-in-review");

    displayPortfolios(service.portfolios || []);
    displayReviews(service.ratingAndReview || []);
    updateWordCount();
}

function displayReviews(reviews) {
    const list = $("serviceReviewList");
    list.replaceChildren();

    const total = reviews.length;
    const average = total ? reviews.reduce((sum,r) => sum + Number(r.rating || 0),0) / total : 0;
    $("serviceAverageRating").textContent = total ? average.toFixed(1) : "—";
    $("serviceAverageStars").textContent = "★".repeat(Math.round(average)) + "☆".repeat(5 - Math.round(average));
    $("serviceAverageStars").setAttribute("aria-label",`Average rating: ${average.toFixed(1)} out of 5`);
    $("serviceReviewCount").textContent = total ? `${total} ${total === 1 ? "review" : "reviews"}` : "No reviews yet";

    if (!total) {
        const empty = document.createElement("p");
        empty.className = "empty-service-reviews";
        empty.textContent = "Your customer reviews will appear here.";
        list.appendChild(empty);
    } else {
        reviews.forEach(review => {
            const item = document.createElement("article");
            item.className = "service-review-item";
            const top = document.createElement("div");
            top.className = "service-review-top";
            const name = document.createElement("div");
            name.className = "service-review-name";
            name.textContent = review.fullName || "Client";
            const rating = Math.max(0,Math.min(5,Number(review.rating) || 0));
            const stars = document.createElement("div");
            stars.className = "service-review-rating";
            stars.textContent = `${"★".repeat(rating)}${"☆".repeat(5-rating)} (${rating}/5)`;
            top.append(name,stars);
            const text = document.createElement("p");
            text.className = "service-review-text";
            text.textContent = review.review || "No written review.";
            item.append(top,text);

            if (review.date) {
                const date = new Date(review.date);
                if (Number.isFinite(date.getTime())) {
                    const dateElement = document.createElement("p");
                    dateElement.className = "service-review-date";
                    dateElement.textContent = date.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
                    item.append(dateElement);
                }
            }
            list.appendChild(item);
        });
    }
    $("serviceSeeMoreReviews").hidden = total < 3;
}

function displayPortfolios(portfolios = []) {
    for (let i = 1; i <= MAX_IMAGES; i++) {
        const preview = $(`portfolioPreview${i}`);
        const url = portfolios[i-1];
        if (!url) {
            const plus = document.createElement("span");
            plus.className = "portfolio-placeholder";
            plus.textContent = "+";
            const label = document.createElement("span");
            label.className = "portfolio-add-text";
            label.textContent = "Add Image";
            preview.replaceChildren(plus,label);
            continue;
        }
        const image = document.createElement("img");
        image.src = typeof url === "string" ? url : url.url || url.secure_url || "";
        image.alt = `Portfolio ${i}`;
        if (image.src) preview.replaceChildren(image);
    }
}

function initializePortfolioInputs() {
    for (let i = 1; i <= MAX_IMAGES; i++) {
        const input = $(`portfolioPhoto${i}`);
        const preview = $(`portfolioPreview${i}`);
        input.addEventListener("change",async () => {
            const file = input.files?.[0];
            if (!file) return;
            const error = validateImage(file,i) || await validateImageIntegrity(file,i);
            if (input.files?.[0] !== file) return;
            if (error) {
                input.value = "";
                showNotification("error","Invalid Image",error);
                return;
            }
            const reader = new FileReader();
            reader.onload = e => {
                if (input.files?.[0] !== file) return;
                const image = document.createElement("img");
                image.src = e.target.result;
                image.alt = `Portfolio ${i}`;
                preview.replaceChildren(image);
            };
            reader.readAsDataURL(file);
        });
    }
}

function validateImage(file,i) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return `Portfolio ${i} must be a JPG, PNG, or WebP image.`;
    if (file.size > MAX_UPLOAD_SIZE) return `Portfolio ${i} exceeds 10 MB. Choose an image that is 10 MB or smaller.`;
    return "";
}

function validateImageIntegrity(file,i) {
    return new Promise(resolve => {
        const url = URL.createObjectURL(file), image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve(image.naturalWidth > 0 && image.naturalHeight > 0 ? "" : `Portfolio ${i} is corrupted or cannot be read.`);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(`Portfolio ${i} is corrupted or cannot be read.`);
        };
        image.src = url;
    });
}

async function validatePortfolioImages() {
    for (let i = 1; i <= MAX_IMAGES; i++) {
        const file = $(`portfolioPhoto${i}`).files?.[0];
        if (!file) continue;
        const error = validateImage(file,i) || await validateImageIntegrity(file,i);
        if (error) return validationError("Invalid Portfolio Image",error);
    }
    return true;
}

function updateWordCount() {
    const value = $("description").value.trim();
    $("descriptionWordCount").textContent = `${value ? value.split(/\s+/).length : 0} / ${MAX_WORDS} words`;
}

function validateService() {
    const skill = $("skill").value.trim();
    const experience = $("experience").value.trim();
    const description = $("description").value.trim();

    if (!SKILLS.includes(skill)) return validationError("Skill Required","Please select a valid skill.");
    if (!EXPERIENCES.includes(experience)) return validationError("Experience Required","Please select a valid experience level.");
    if (!description) return validationError("Description Required","Please describe the service you provide.");
    if (description.split(/\s+/).length > MAX_WORDS) return validationError("Description Too Long","Your description must not exceed 150 words.");

    for (let i = 1; i <= MAX_IMAGES; i++) {
        const file = $(`portfolioPhoto${i}`).files?.[0];
        if (file) {
            const error = validateImage(file,i);
            if (error) return validationError("Invalid Portfolio Image",error);
        }
    }
    return true;
}

function validationError(title,message) {
    showNotification("error",title,message);
    return false;
}

async function updateService() {
    if (activeRequest || !validateService()) return;

    const button = $("updateServiceBtn");
    const buttonText = button.querySelector(".update-button-text");
    const loader = button.querySelector(".update-button-loader");
    const id = sessionStorage.getItem("serviceId");

    if (!id) {
        showNotification("error","Service Not Found","The service ID could not be found.","Continue",goToServices);
        return;
    }

    activeRequest = true;
    button.disabled = true;
    $("deleteServiceBtn").disabled = true;
    buttonText.textContent = "Updating...";
    loader.hidden = false;

    try {
        if (!await validatePortfolioImages()) return;

        const body = new FormData();
        body.append("serviceId",id);
        body.append("skill",$("skill").value.trim());
        body.append("experience",$("experience").value.trim());
        body.append("description",$("description").value.trim());

        for (let i = 1; i <= MAX_IMAGES; i++) {
            const file = $(`portfolioPhoto${i}`).files?.[0];
            if (file) {
                body.append("portfolioPhotos",file);
                body.append("portfolioIndexes",String(i-1));
            }
        }

        const response = await API_REQUEST(`${VIEW_ENDPOINT}/${encodeURIComponent(id)}`,{method:"PUT",body});
        const data = await readResponse(response);

        if (response.status === 401) return showAuthenticationError();
        if (response.status === 403) {
            showNotification("error","Profile Verification Required",data.message || "Please verify your profile before updating your service.","Continue",goToDashboard);
            return;
        }
        if (!response.ok) throw new Error(data.message || "Unable to update this service.");

        showNotification("success","Service Updated",data.message || "Your service has been updated successfully.","Continue",() => location.reload());
    } catch (error) {
        showNotification("error","Update Failed",error.message || "Unable to update this service.");
    } finally {
        activeRequest = false;
        button.disabled = false;
        $("deleteServiceBtn").disabled = false;
        buttonText.textContent = "Update Service";
        loader.hidden = true;
    }
}

/* DELETE SERVICE */

function confirmDeleteService() {
    if (activeRequest) return;
    const id = sessionStorage.getItem("serviceId");
    if (!id) {
        showNotification("error","Service Not Found","The service ID could not be found.","Continue",goToServices);
        return;
    }

    showConfirmation(
        "Delete Service?",
        "Are you sure you want to delete this service? Its ratings and reviews will also be permanently deleted. This action cannot be undone.",
        "No",
        "Yes",
        deleteService
    );
}

async function deleteService() {
    if (activeRequest) return;
    const id = sessionStorage.getItem("serviceId");
    if (!id) {
        showNotification("error","Service Not Found","The service ID could not be found.","Continue",goToServices);
        return;
    }

    activeRequest = true;
    $("updateServiceBtn").disabled = true;
    $("deleteServiceBtn").disabled = true;

    try {
        showLoadingModal("Deleting Service...","Please wait while we delete your service and its reviews.");
        const response = await API_REQUEST(`${VIEW_ENDPOINT}/${encodeURIComponent(id)}`,{method:"DELETE"});
        const data = await readResponse(response);

        if (response.status === 401) return showAuthenticationError();
        if (!response.ok) throw new Error(data.message || "Unable to delete this service.");

        closeNotification();
        sessionStorage.removeItem("serviceId");
        goToServices();
    } catch (error) {
        closeNotification();
        showNotification("error","Delete Failed",error.message || "Unable to delete this service.");
    } finally {
        activeRequest = false;
        $("updateServiceBtn").disabled = false;
        $("deleteServiceBtn").disabled = false;
    }
}

/* NOTIFICATIONS */

function initializeModal() {
    $("notificationActions").addEventListener("click",e => {
        const button = e.target.closest("button");
        if (!button) return;

        if (button.dataset.action === "cancel") {
            closeNotification();
            return;
        }
        if (button.id !== "notificationButton" || button.disabled) return;

        if (modalMode === "confirm") {
            const callback = modalCallback;
            modalCallback = null;
            closeNotification();
            if (typeof callback === "function") callback();
            return;
        }

        const callback = modalCallback;
        modalCallback = null;
        closeNotification();
        if (typeof callback === "function") callback();
    });

    $("notificationCancelButton").addEventListener("click",() => {
        if (modalMode !== "loading") closeNotification();
    });
    $("notificationOverlay").addEventListener("click",e => {
        if (e.target === $("notificationOverlay") && modalMode !== "loading") closeNotification();
    });
}

function showConfirmation(title,message,noText,yesText,callback) {
    modalCallback = callback;
    modalMode = "confirm";
    setModal("warning",title,message);
    const actions = $("notificationActions");
    actions.replaceChildren();

    const no = document.createElement("button");
    no.type = "button";
    no.textContent = noText;
    no.className = "cancel-button";
    no.dataset.action = "cancel";

    const yes = document.createElement("button");
    yes.type = "button";
    yes.id = "notificationButton";
    yes.className = "delete-confirm-button";
    yes.textContent = yesText;

    actions.append(no,yes);
    $("notificationCancelButton").style.display = "none";
    openNotification();
}

function setModal(type,title,message) {
    $("notificationCard").className = `notification-card ${type}`;
    $("notificationTitle").textContent = title;
    $("notificationText").textContent = message;
    const icon = $("notificationIcon");
    icon.textContent = type === "success" ? "✓" : "!";
    icon.style.color = type === "success" ? "#22c55e" : type === "warning" ? "#f59e0b" : "#ef4444";
    icon.style.background = type === "success" ? "rgba(34,197,94,.1)" : type === "warning" ? "rgba(245,158,11,.1)" : "rgba(239,68,68,.1)";
}

function showNotification(type,title,message,buttonText = "Continue",callback = null) {
    modalMode = "normal";
    modalCallback = callback;
    setModal(type,title,message);
    const actions = $("notificationActions");
    actions.replaceChildren();

    const button = document.createElement("button");
    button.type = "button";
    button.id = "notificationButton";
    button.textContent = buttonText;
    actions.appendChild(button);
    $("notificationCancelButton").style.display = callback ? "none" : "flex";
    openNotification();
}

function showLoadingModal(title,message) {
    modalMode = "loading";
    modalCallback = null;
    setModal("normal",title,message);
    $("notificationIcon").textContent = "…";
    $("notificationActions").replaceChildren();
    $("notificationCancelButton").style.display = "none";
    openNotification();
}

function openNotification() {
    $("notificationOverlay").hidden = false;
    $("notificationOverlay").classList.add("active");
}

function closeNotification() {
    $("notificationOverlay").classList.remove("active");
    $("notificationOverlay").hidden = true;
    $("notificationCancelButton").style.display = "flex";
    modalCallback = null;
    modalMode = "normal";
}

function showAuthenticationError() {
    closeNotification();
    showNotification("error","Authentication Required","Your session has expired. Please log in again.","Continue",() => {
        location.href = "../worker-authentication/index.html";
    });
}

async function readResponse(response) {
    const text = await response.text();
    if (!text) return {};
    try {
        return JSON.parse(text);
    } catch {
        throw new Error("The server returned an invalid response. Please try again.");
    }
}