"use strict";

const Worker = require("../models/worker");
const Client = require("../models/client");

const getHomepageStatistics = async (req, res) => {
    try {
        const [workers, clients] = await Promise.all([
            Worker.countDocuments(),
            Client.countDocuments()
        ]);

        return res.status(200).json({
            success: true,
            statistics: { workers, clients }
        });
    } catch (error) {
        console.error("Homepage statistics error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load homepage statistics."
        });
    }
};

// Calculate distance between two geographic coordinates.
const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const toRadians = degrees => degrees * Math.PI / 180;
    const earthRadiusKm = 6371;
    const latitudeDifference = toRadians(lat2 - lat1);
    const longitudeDifference = toRadians(lon2 - lon1);

    const a =
        Math.sin(latitudeDifference / 2) ** 2 +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
        Math.sin(longitudeDifference / 2) ** 2;

    return 2 * earthRadiusKm *
        Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Convert a stored profile photo value into a usable URL.
const getProfilePhotoUrl = (profilePhoto) => {
    if (
        typeof profilePhoto !== "string" ||
        !profilePhoto.trim()
    ) {
        return null;
    }

    const photo = profilePhoto.trim();

    // Already a complete URL.
    if (/^https?:\/\//i.test(photo)) {
        return photo;
    }

    // Cloudinary public IDs can be converted into delivery URLs.
    if (process.env.CLOUDINARY_CLOUD_NAME) {
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

        const publicId = photo
            .replace(/^\/+/, "")
            .replace(/^image\/upload\//, "")
            .replace(/^v\d+\//, "");

        return `https://res.cloudinary.com/${cloudName}/image/upload/${publicId}`;
    }

    // No reliable URL can be constructed for a relative path
    // without knowing the server's public base URL.
    return null;
};

// Retrieve highly rated workers near the client.
const getFeaturedWorkers = async (req, res) => {
    try {
        const latitude = Number(req.query.latitude);
        const longitude = Number(req.query.longitude);

        if (
            req.query.latitude === undefined ||
            req.query.longitude === undefined ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 || latitude > 90 ||
            longitude < -180 || longitude > 180
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid client latitude and longitude are required."
            });
        }

        const workers = await Worker.find({
            latitude: { $ne: null, $exists: true },
            longitude: { $ne: null, $exists: true },
            profileCompleted: true
        })
            .select("fullName profilePhoto latitude longitude skills services")
            .lean();

        const rankedWorkers = workers.map(worker => {
            const reviews = (worker.services || [])
                .flatMap(service => service.ratingAndReview || []);

            const ratings = reviews
                .map(review => Number(review.rating))
                .filter(rating =>
                    Number.isFinite(rating) && rating >= 1 && rating <= 5
                );

            const averageRating = ratings.length
                ? ratings.reduce((total, rating) => total + rating, 0) /
                  ratings.length
                : 0;

            const distance = calculateDistance(
                latitude, longitude,
                worker.latitude, worker.longitude
            );

            return {
                id: worker._id,
                fullName: worker.fullName,
                profilePhoto: getProfilePhotoUrl(worker.profilePhoto),
                skill: worker.skills?.[0] ||
                    worker.services?.[0]?.skill || "Skilled Worker",
                rating: Number(averageRating.toFixed(1)),
                reviewCount: ratings.length,
                distance: Number(distance.toFixed(2)),
                isNearby: distance <= 10
            };
        });

        const nearbyWorkers = rankedWorkers
            .filter(worker => worker.isNearby)
            .sort((a, b) =>
                b.rating - a.rating ||
                b.reviewCount - a.reviewCount ||
                a.distance - b.distance
            );

        const otherWorkers = rankedWorkers
            .filter(worker => !worker.isNearby)
            .sort((a, b) =>
                a.distance - b.distance ||
                b.rating - a.rating ||
                b.reviewCount - a.reviewCount
            );

        const featuredWorkers = [
            ...nearbyWorkers,
            ...otherWorkers
        ].slice(0, 4);

        return res.status(200).json({
            success: true,
            count: featuredWorkers.length,
            workers: featuredWorkers
        });
    } catch (error) {
        console.error("Featured workers error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load featured workers."
        });
    }
};

module.exports = {
    getHomepageStatistics,
    getFeaturedWorkers
};