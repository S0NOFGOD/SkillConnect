"use strict";

const cloudinary = require("cloudinary").v2;
const Worker = require("../models/worker");
const Client = require("../models/client");
const { authenticateClient } = require("./client-authentication");

cloudinary.config({
cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
api_key: process.env.CLOUDINARY_API_KEY,
api_secret: process.env.CLOUDINARY_API_SECRET
});

/* GET WORKER DETAILS */
const getWorkerDetails = async (req, res) => {
try {
const authentication = authenticateClient(req);
if (!authentication.valid) {
return res.status(authentication.status).json({
success: false, message: authentication.message
});
}

    const { workerId, serviceId } = req.body;
    if (!workerId || serviceId == null) {
        return res.status(400).json({
            success: false, message: "Worker ID and service ID are required."
        });
    }

    const worker = await Worker.findById(workerId);
    if (!worker) {
        return res.status(404).json({success: false, message: "Worker not found."});
    }

    const service = worker.services.find(item => String(item.id) === String(serviceId));
    if (!service) {
        return res.status(404).json({success: false, message: "Service not found."});
    }

    const reviews = service.ratingAndReview || [];
    const reviewCount = reviews.length;
    const rating = reviewCount
        ? reviews.reduce((sum, item) => sum + Number(item.rating || 0), 0) / reviewCount
        : 0;

    const ratingAndReview = [...reviews]
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
        .map(review => ({
            clientId: review.clientId,
            clientName: review.fullName,
            rating: review.rating,
            review: review.review,
            date: review.date
        }));

    return res.status(200).json({
        success: true,
        worker: {
            workerId: worker._id,
            fullName: worker.fullName,
            phone: worker.phone,
            latitude: worker.latitude,
            longitude: worker.longitude,
            profilePhoto: worker.profilePhoto
                ? cloudinary.url(worker.profilePhoto, {secure: true})
                : null,
            profileVerificationExpires: worker.profileVerificationExpires,
            skill: service.skill,
            experience: service.experience,
            description: service.description,
            portfolioPhotos: (service.portfolios || []).map(
                photo => cloudinary.url(photo, {secure: true})
            ),
            rating: Number(rating.toFixed(1)),
            reviewCount,
            ratingAndReview
        }
    });
} catch (error) {
    console.error("Get worker details error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to load worker details. Please try again."
    });
}

};

/* CONTACT WORKER */
const contactWorker = async (req, res) => {
try {
const authentication = authenticateClient(req);
if (!authentication.valid) {
return res.status(authentication.status).json({
success: false, message: authentication.message
});
}

    const { workerId } = req.body;
    if (!workerId) {
        return res.status(400).json({success: false, message: "Worker ID is required."});
    }

    const client = await Client.findById(authentication.userId);
    if (!client) {
        return res.status(404).json({success: false, message: "Client account not found."});
    }

    const worker = await Worker.findById(workerId);
    if (!worker) {
        return res.status(404).json({success: false, message: "Worker not found."});
    }

    worker.totalContact = Number(worker.totalContact || 0) + 1;
    await worker.save();

    return res.status(200).json({
        success: true,
        message: "Worker contact recorded successfully.",
        phone: worker.phone,
        totalContact: worker.totalContact
    });
} catch (error) {
    console.error("Contact worker error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to contact worker. Please try again."
    });
}

};

/* GET CLIENT RATING */
const getClientRating = async (req, res) => {
try {
const authentication = authenticateClient(req);
if (!authentication.valid) {
return res.status(authentication.status).json({
success: false, message: authentication.message
});
}

    const { workerId, serviceId } = req.body;
    if (!workerId || serviceId == null) {
        return res.status(400).json({
            success: false, message: "Worker ID and service ID are required."
        });
    }

    const worker = await Worker.findById(workerId);
    if (!worker) {
        return res.status(404).json({success: false, message: "Worker not found."});
    }

    const service = worker.services.find(item => String(item.id) === String(serviceId));
    if (!service) {
        return res.status(404).json({success: false, message: "Service not found."});
    }

    const clientRating = (service.ratingAndReview || []).find(
        item => String(item.clientId) === String(authentication.userId)
    );

    return res.status(200).json({
        success: true,
        rating: clientRating ? clientRating.rating : null,
        review: clientRating ? clientRating.review || "" : ""
    });
} catch (error) {
    console.error("Get client rating error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to retrieve your rating. Please try again."
    });
}

};

/* SAVE CLIENT RATING */
const saveClientRating = async (req, res) => {
try {
const authentication = authenticateClient(req);
if (!authentication.valid) {
return res.status(authentication.status).json({
success: false, message: authentication.message
});
}

    const { workerId, serviceId } = req.body;
    const rating = Number(req.body.rating);
    const review = typeof req.body.review === "string"
        ? req.body.review.trim()
        : "";

    if (!workerId || serviceId == null) {
        return res.status(400).json({
            success: false, message: "Worker ID and service ID are required."
        });
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({
            success: false, message: "Please provide a rating between 1 and 5."
        });
    }
    if (review.length < 3 || review.length > 1000) {
        return res.status(400).json({
            success: false, message: "Review must be between 3 and 1000 characters."
        });
    }

    const client = await Client.findById(authentication.userId);
    if (!client) {
        return res.status(404).json({success: false, message: "Client account not found."});
    }

    const worker = await Worker.findById(workerId);
    if (!worker) {
        return res.status(404).json({success: false, message: "Worker not found."});
    }

    const service = worker.services.find(item => String(item.id) === String(serviceId));
    if (!service) {
        return res.status(404).json({success: false, message: "Service not found."});
    }

    if (!Array.isArray(service.ratingAndReview)) service.ratingAndReview = [];

    const existing = service.ratingAndReview.find(
        item => String(item.clientId) === String(client._id)
    );

    if (existing) {
        existing.rating = rating;
        existing.review = review;
        existing.fullName = client.fullName || "Client";
        existing.date = new Date();
    } else {
        service.ratingAndReview.push({
            clientId: client._id,
            fullName: client.fullName || "Client",
            rating,
            review,
            date: new Date()
        });
    }

    await worker.save();

    return res.status(200).json({
        success: true,
        message: "Your rating and review have been submitted successfully."
    });
} catch (error) {
    console.error("Save client rating error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to submit your rating. Please try again."
    });
}

};

module.exports = {getWorkerDetails, contactWorker, getClientRating, saveClientRating};