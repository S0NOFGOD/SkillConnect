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
    const R = 6371;
    const rad = degrees => degrees * Math.PI / 180;
    const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(lat1)) * Math.cos(rad(lat2)) *
        Math.sin(dLon / 2) ** 2;

    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getProfilePhoto(photo) {
    if (typeof photo !== "string" || !photo.trim()) return null;

    const value = photo.trim();
    if (/^https?:\/\//i.test(value)) return value;

    return cloudinary.url(value, {
        secure: true,
        resource_type: "image"
    });
}

const searchWorkers = async (req, res) => {
    try {
        const auth = await authenticateClient(req);

        if (!auth.valid || !auth.userId) {
            return res.status(auth.status || 401).json({
                success: false,
                message: auth.message || "Unauthorized."
            });
        }

        const client = await Client.findById(auth.userId)
            .select("profileCompleted");

        if (!client) {
            return res.status(401).json({
                success: false,
                message: "Client account not found."
            });
        }

        if (!client.profileCompleted) {
            return res.status(400).json({
                success: false,
                message: "Please complete your client profile before searching for workers."
            });
        }

        const rawLatitude = req.query.latitude ?? req.body?.latitude;
        const rawLongitude = req.query.longitude ?? req.body?.longitude;
        const latitude = rawLatitude === undefined || rawLatitude === ""
            ? NaN : Number(rawLatitude);
        const longitude = rawLongitude === undefined || rawLongitude === ""
            ? NaN : Number(rawLongitude);

        if (
            !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
            !Number.isFinite(longitude) || longitude < -180 || longitude > 180
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid latitude and longitude are required."
            });
        }

        const eligibleWorkers = await Worker.find({
            profileCompleted: true,
            latitude: { $ne: null, $exists: true },
            longitude: { $ne: null, $exists: true },
            services: {
                $elemMatch: { adminApproval: "approved" }
            }
        }).select("fullName profilePhoto latitude longitude services").lean();

        const workerData = [];

        for (const worker of eligibleWorkers) {
            const workerLatitude = worker.latitude;
            const workerLongitude = worker.longitude;

            if (
                !Number.isFinite(workerLatitude) ||
                workerLatitude < -90 || workerLatitude > 90 ||
                !Number.isFinite(workerLongitude) ||
                workerLongitude < -180 || workerLongitude > 180
            ) continue;

            const distanceKm = calculateDistance(
                latitude, longitude, workerLatitude, workerLongitude
            );

            if (distanceKm > 20) continue;

            const approvedServices = (worker.services || []).filter(service =>
                service.adminApproval === "approved" &&
                typeof service.skill === "string" &&
                service.skill.trim() &&
                service.id !== undefined &&
                service.id !== null
            );

            for (const service of approvedServices) {
                workerData.push({
                    workerId: worker._id.toString(),
                    fullName: worker.fullName,
                    profilePhoto: getProfilePhoto(worker.profilePhoto),
                    skill: service.skill.trim(),
                    latitude: Number(workerLatitude.toFixed(5)),
                    longitude: Number(workerLongitude.toFixed(5)),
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
                : "No approved workers found within 20 km.",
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