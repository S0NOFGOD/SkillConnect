"use strict";

const Worker = require("../models/worker");
const { authenticateWorker } = require("./worker-authentication");

/* AUTHENTICATION */
const authenticateRequest = (req, res) => {
    const auth = authenticateWorker(req);

    if (!auth.valid) {
        res.status(auth.status || 401).json({
            success: false,
            message: auth.message || "Authentication required."
        });
        return null;
    }

    return auth.userId;
};

/* UPDATE WORKER LOCATION */
async function updateWorkerLocation(workerId, req) {
    const latitude = Number(req.get("X-User-Latitude"));
    const longitude = Number(req.get("X-User-Longitude"));

    if (
        req.get("X-User-Latitude") == null ||
        req.get("X-User-Longitude") == null ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 ||
        longitude < -180 || longitude > 180
    ) {
        return;
    }

    await Worker.updateOne(
        { _id: workerId },
        { $set: { latitude, longitude } }
    );
}

/* GET WORKER SERVICES */
const getWorkerServices = async (req, res) => {
    try {
        const workerId = authenticateRequest(req, res);
        if (!workerId) return;

        const worker = await Worker.findById(workerId).select("services");

        if (!worker) {
            return res.status(404).json({
                success: false,
                message: "Worker account was not found."
            });
        }

        // Update location only when valid coordinates were provided.
        await updateWorkerLocation(workerId, req);

        const services = (worker.services || []).map(service => ({
            id: service.id,
            skill: service.skill,
            date: service.date,
            adminApproval: service.adminApproval
        }));

        services.sort((a, b) => {
            const aTime = new Date(a.date).getTime();
            const bTime = new Date(b.date).getTime();
            return (Number.isFinite(bTime) ? bTime : 0) -
                (Number.isFinite(aTime) ? aTime : 0);
        });

        return res.status(200).json({
            success: true,
            services: services.length ? services : null
        });
    } catch (error) {
        console.error("Get worker services error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load your services."
        });
    }
};

module.exports = { getWorkerServices };