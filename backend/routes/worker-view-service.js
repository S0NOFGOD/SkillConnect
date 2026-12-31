"use strict";

const express = require("express");

const {
    getWorkerService,
    updateWorkerService,
    deleteWorkerService
} = require("../controllers/worker-view-service");

const router = express.Router();

/* GET SERVICE */

router.get(
    "/view-service/:serviceId",
    getWorkerService
);

/* UPDATE SERVICE */

router.put(
    "/view-service/:serviceId",
    updateWorkerService
);

router.delete("/view-service/:serviceId", deleteWorkerService);

module.exports = router;