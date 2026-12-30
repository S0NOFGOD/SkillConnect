"use strict";

const express = require("express");
const router = express.Router();
const { getHomepageStatistics } = require("../controllers/homepage");

router.get("/statistics", getHomepageStatistics);

module.exports = router;