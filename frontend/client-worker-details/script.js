"use strict";

document.addEventListener("DOMContentLoaded", () => {
const $ = id => document.getElementById(id);
const loadingState = $("loadingState"), workerContent = $("workerContent");
const errorState = $("errorState"), errorMessage = $("errorMessage");
const retryBtn = $("retryBtn"), backBtn = $("backBtn");
const seeMoreBtn = $("seeMoreBtn"), contactWorkerBtn = $("contactWorkerBtn");
const rateWorkerBtn = $("rateWorkerBtn"), workerPhoto = $("workerPhoto");
const workerName = $("workerName"), workerSkill = $("workerSkill");
const workerVerification = $("workerVerification");
const workerDescription = $("workerDescription");
const infoSkill = $("infoSkill"), infoExperience = $("infoExperience");
const infoLocation = $("infoLocation"), infoRating = $("infoRating");
const portfolioGrid = $("portfolioGrid"), reviewList = $("reviewList");
const notificationOverlay = $("notificationOverlay");
const notificationTitle = $("notificationTitle");
const notificationMessage = $("notificationMessage");
const notificationButton = $("notificationButton");
const ratingOverlay = $("ratingOverlay"), ratingInput = $("ratingInput");
const reviewInput = $("reviewInput"), ratingCancelButton = $("ratingCancelButton");
const ratingSubmitButton = $("ratingSubmitButton");
const workerId = sessionStorage.getItem("workerId");
const serviceId = sessionStorage.getItem("serviceId");

let authenticationExpired = false;

function showError(message) {
    loadingState.hidden = true;
    workerContent.hidden = true;
    errorState.hidden = false;
    errorMessage.textContent = message;
}

function showNotification(title, message) {
    notificationTitle.textContent = title;
    notificationMessage.textContent = message;
    notificationOverlay.hidden = false;
}

function closeNotification() {
    notificationOverlay.hidden = true;
    if (authenticationExpired) {
        authenticationExpired = false;
        window.location.href = "../client-authentication/index.html";
    }
}

notificationButton.addEventListener("click", closeNotification);
notificationOverlay.addEventListener("click", e => {
    if (e.target === notificationOverlay) closeNotification();
});

window.addEventListener("authSessionExpired", () => {
    authenticationExpired = true;
    showNotification("Authentication Required", "Your session has expired. Please log in again.");
});

const openRatingModal = () => ratingOverlay.hidden = false;
const closeRatingModal = () => ratingOverlay.hidden = true;

ratingCancelButton.addEventListener("click", closeRatingModal);
ratingOverlay.addEventListener("click", e => {
    if (e.target === ratingOverlay) closeRatingModal();
});

async function loadWorkerDetails() {
    loadingState.hidden = false;
    workerContent.hidden = true;
    errorState.hidden = true;

    if (!workerId || !serviceId) {
        showError("Worker information could not be found.");
        return;
    }

    try {
        const response = await API_REQUEST("/api/client-worker-details", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({workerId, serviceId})
        });

        if (response.status === 401) return;
        const data = await response.json();

        if (!response.ok) {
            showError(data.message || "Unable to load worker details.");
            return;
        }

        displayWorker(data.worker || data);
    } catch (error) {
        console.error("Worker details request failed:", error);
        showError("Unable to connect to the server. Please try again.");
    }
}

function displayWorker(data) {
    workerPhoto.src = data.profilePhoto || "";
    workerPhoto.alt = `${data.fullName || "Worker"} profile photo`;
    workerName.textContent = data.fullName || "-";
    workerSkill.textContent = data.skill || "-";

    const expiryTime = data.profileVerificationExpires
        ? new Date(data.profileVerificationExpires).getTime()
        : NaN;
    const isVerified = Number.isFinite(expiryTime) && expiryTime > Date.now();

    workerVerification.className = isVerified
        ? "worker-verification verified"
        : "worker-verification unverified";
    workerVerification.textContent = isVerified ? "Verified" : "Unverified";

    const latitude = data.latitude != null && data.latitude !== ""
        ? String(data.latitude)
        : "Unavailable";
    infoLocation.textContent = latitude;

    workerDescription.textContent = data.description || "-";
    infoSkill.textContent = data.skill || "-";
    infoExperience.textContent = data.experience || "-";

    const rating = Number(data.rating) || 0;
    const reviewCount = Number(data.reviewCount) ||
        (Array.isArray(data.ratingAndReview) ? data.ratingAndReview.length : 0);
    infoRating.textContent = `⭐ ${rating.toFixed(1)} (${reviewCount} Reviews)`;

    const phoneElement = $("infoPhone");
    if (phoneElement) phoneElement.textContent = data.phone || "Unavailable";
    contactWorkerBtn.dataset.phone = data.phone || "";

    displayPortfolio(data.portfolioPhotos || []);
    displayReviews(data.ratingAndReview || []);

    loadingState.hidden = true;
    workerContent.hidden = false;
}

function displayPortfolio(photos) {
    portfolioGrid.innerHTML = "";
    if (!photos.length) {
        portfolioGrid.innerHTML = '<p class="empty-reviews">No portfolio photos available.</p>';
        return;
    }

    photos.forEach(photo => {
        const image = document.createElement("img");
        image.src = photo;
        image.alt = "Worker portfolio";
        image.loading = "lazy";
        portfolioGrid.appendChild(image);
    });
}

function displayReviews(reviews) {
    reviewList.innerHTML = "";
    if (!reviews.length) {
        reviewList.innerHTML = '<p class="empty-reviews">No ratings or reviews yet.</p>';
        return;
    }

    reviews.forEach(review => {
        const item = document.createElement("div");
        item.className = "review-item";
        const top = document.createElement("div");
        top.className = "review-top";
        const name = document.createElement("span");
        name.className = "review-name";
        name.textContent = review.clientName || "Client";
        const rating = document.createElement("span");
        rating.className = "review-rating";
        rating.textContent = `⭐ ${review.rating}/5`;
        top.append(name, rating);

        const text = document.createElement("p");
        text.className = "review-text";
        text.textContent = review.review || "";
        const date = document.createElement("p");
        date.className = "review-date";
        date.textContent = formatDate(review.date);
        item.append(top, text, date);
        reviewList.appendChild(item);
    });
}

function formatDate(date) {
    if (!date) return "-";
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return "-";
    return parsed.toLocaleDateString("en-NG", {
        day: "numeric", month: "short", year: "numeric"
    });
}

backBtn.addEventListener("click", () => {
    window.location.href = "../client-workers-search/index.html";
});

seeMoreBtn.addEventListener("click", () => {
    window.location.href = "../client-view-ratings/index.html";
});

contactWorkerBtn.addEventListener("click", async () => {
    if (!workerId) return;
    contactWorkerBtn.disabled = true;
    contactWorkerBtn.textContent = "Connecting...";

    try {
        const response = await API_REQUEST("/api/client-worker-details/contact", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({workerId})
        });

        if (response.status === 401) return;
        const data = await response.json();

        if (!response.ok) {
            showNotification("Unable to Contact Worker", data.message || "Unable to contact this worker.");
            return;
        }

        const phone = data.phone || contactWorkerBtn.dataset.phone;
        if (!phone) {
            showNotification("Phone Number Unavailable", "This worker's phone number is not available.");
            return;
        }
        window.location.href = `tel:${phone}`;
    } catch (error) {
        console.error("Contact worker request failed:", error);
        showNotification("Connection Error", "Unable to contact this worker. Please try again.");
    } finally {
        contactWorkerBtn.disabled = false;
        contactWorkerBtn.textContent = "Contact Worker";
    }
});

rateWorkerBtn.addEventListener("click", async () => {
    if (!workerId || !serviceId) return;
    rateWorkerBtn.disabled = true;
    rateWorkerBtn.textContent = "Connecting...";

    try {
        const response = await API_REQUEST("/api/client-worker-details/rating", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({workerId, serviceId})
        });

        if (response.status === 401) return;
        const data = await response.json();

        if (!response.ok) {
            showNotification("Unable to Load Rating", data.message || "Unable to retrieve your rating.");
            return;
        }

        ratingInput.value = data.rating ? String(data.rating) : "";
        reviewInput.value = data.review || "";
        openRatingModal();
    } catch (error) {
        console.error("Rating retrieval failed:", error);
        showNotification("Connection Error", "Unable to retrieve your rating. Please try again.");
    } finally {
        rateWorkerBtn.disabled = false;
        rateWorkerBtn.textContent = "Rate Worker";
    }
});

ratingSubmitButton.addEventListener("click", async () => {
    const rating = ratingInput.value.trim();
    const review = reviewInput.value.trim();

    if (!rating) {
        showNotification("Rating Required", "Please select a rating.");
        return;
    }
    if (review.length < 3 || review.length > 1000) {
        showNotification("Review Invalid", "Your review must be between 3 and 1000 characters.");
        return;
    }
    if (!workerId || !serviceId) {
        showNotification("Worker Information Missing", "Worker information could not be found.");
        return;
    }

    ratingSubmitButton.disabled = true;
    ratingCancelButton.disabled = true;
    ratingSubmitButton.textContent = "Connecting...";

    try {
        const response = await API_REQUEST("/api/client-worker-details/rating", {
            method: "PUT",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({workerId, serviceId, rating: Number(rating), review})
        });

        if (response.status === 401) return;
        const data = await response.json();

        if (!response.ok) {
            showNotification("Rating Failed", data.message || "Unable to submit your rating.");
            return;
        }

        closeRatingModal();
        showNotification("Rating Submitted", data.message || "Your rating and review have been submitted successfully.");
        await loadWorkerDetails();
    } catch (error) {
        console.error("Rating submission failed:", error);
        showNotification("Connection Error", "Unable to submit your rating. Please try again.");
    } finally {
        ratingSubmitButton.disabled = false;
        ratingCancelButton.disabled = false;
        ratingSubmitButton.textContent = "Rate Worker";
    }
});

retryBtn.addEventListener("click", loadWorkerDetails);
loadWorkerDetails();

});