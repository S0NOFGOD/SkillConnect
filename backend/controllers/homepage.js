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
            statistics: {
                workers,
                clients
            }
        });
    } catch (error) {
        console.error("Homepage statistics error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load homepage statistics."
        });
    }
};

module.exports = { getHomepageStatistics };