"use strict";

const express = require("express");
const router = express.Router();

const {
    getWorkerDetails
} = require("../controllers/worker-details");

router.post("/", getWorkerDetails);

module.exports = router;