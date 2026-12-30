"use strict";

const Client = require("../models/client");
const Worker = require("../models/worker");
const { authenticateClient } = require("./client-authentication");
const { v2: cloudinary } = require("cloudinary");

cloudinary.config({
cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
api_key: process.env.CLOUDINARY_API_KEY,
api_secret: process.env.CLOUDINARY_API_SECRET
});

function calculateDistance(lat1, lon1, lat2, lon2) {
const R = 6371, rad = d => d * Math.PI / 180;
const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
const a = Math.sin(dLat / 2) ** 2 +
Math.cos(rad(lat1)) * Math.cos(rad(lat2)) *
Math.sin(dLon / 2) ** 2;
return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getProfilePhoto(photo) {
if (typeof photo !== "string" || !photo.trim()) {
return null;
}

const value = photo.trim();

// Keep complete external image URLs unchanged.
if (/^https?:\/\//i.test(value)) {
    return value;
}

// Convert a Cloudinary public ID into a complete image URL.
return cloudinary.url(value, {
    secure: true,
    resource_type: "image"
});

}

const searchWorkers = async (req, res) => {
try {
const auth = await authenticateClient(req);

    if (!auth.valid || !auth.userId)
        return res.status(auth.status || 401).json({
            success: false,
            message: auth.message || "Unauthorized."
        });

    const client = await Client.findById(auth.userId)
        .select("profileCompleted");

    if (!client)
        return res.status(401).json({
            success: false,
            message: "Client account not found."
        });

    if (!client.profileCompleted)
        return res.status(400).json({
            success: false,
            message: "Please complete your client profile before searching for workers."
        });

    const latitude = Number(req.query.latitude ?? req.body?.latitude);
    const longitude = Number(req.query.longitude ?? req.body?.longitude);

    if (
        !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    )
        return res.status(400).json({
            success: false,
            message: "Valid latitude and longitude are required."
        });

    const eligibleWorkers = await Worker.find({
        profileCompleted: true,
        latitude: { $ne: null, $exists: true },
        longitude: { $ne: null, $exists: true },
        "services.adminApproval": "approved"
    }).select("fullName profilePhoto latitude longitude services").lean();

    const workerData = [];

    for (const worker of eligibleWorkers) {
        if (
            !Number.isFinite(worker.latitude) ||
            worker.latitude < -90 || worker.latitude > 90 ||
            !Number.isFinite(worker.longitude) ||
            worker.longitude < -180 || worker.longitude > 180
        ) continue;

        const distanceKm = calculateDistance(
            latitude, longitude, worker.latitude, worker.longitude
        );

        // Only include workers within 20 km of the user's location.
        if (distanceKm > 20) continue;

        const approvedServices = (worker.services || []).filter(service =>
            service.adminApproval === "approved" &&
            service.skill &&
            service.id !== undefined &&
            service.id !== null
        );

        for (const service of approvedServices) {
            workerData.push({
                workerId: worker._id.toString(),
                fullName: worker.fullName,
                profilePhoto: getProfilePhoto(worker.profilePhoto),
                skill: service.skill,
                latitude: Number(worker.latitude.toFixed(5)),
                serviceId: service.id,
                distanceKm: Number(distanceKm.toFixed(3))
            });
        }
    }

    workerData.sort((a, b) => a.distanceKm - b.distanceKm);

    return res.status(200).json({
        success: true,
        message: workerData.length
            ? "Workers found successfully."
            : "No workers found within 20 km.",
        workers: workerData
    });

} catch (error) {
    console.error("Client worker search error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to find workers. Please try again."
    });
}

};

module.exports = { searchWorkers };