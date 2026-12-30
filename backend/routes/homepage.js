"use strict";

const express = require("express");
const router = express.Router();

const {
getHomepageStatistics,
getFeaturedWorkers
} = require("../controllers/homepage");

router.get("/statistics", getHomepageStatistics);
router.get("/featured-workers", getFeaturedWorkers);

module.exports = router;