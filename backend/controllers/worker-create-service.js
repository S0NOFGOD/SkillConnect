"use strict";

const { Readable } = require("stream");
const sharp = require("sharp");
const Worker = require("../models/worker");
const { v2: cloudinary } = require("cloudinary");
const multer = require("multer");
const { authenticateWorker } = require("./worker-authentication");

/* 1. CLOUDINARY */
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

/* 2. LIMITS */
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_COMPRESSED_SIZE = 5 * 1024 * 1024;
const MAX_IMAGES = 3;
const MAX_WORDS = 150;
const MAX_DIMENSION = 1600;
const MAX_COMPRESSION_ATTEMPTS = 20;
const MAX_SKILLS = 5;

const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg", "image/png", "image/webp"
]);

const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

const LOCAL_SKILLS = [
    "Swimming Instructor", "Barber", "Hairdresser",
    "Makeup Artist", "Tailor", "Bricklayer", "Plumber",
    "Electrician", "Painter", "Welder", "Carpenter",
    "Cleaner", "Laundry Service", "Mechanic",
    "Auto Electrician", "Phone Repair", "Computer Repair",
    "Graphic Designer", "Web Developer", "Photographer",
    "Videographer", "Caterer", "Baker", "Cook",
    "Event Planner", "Interior Decorator", "AC Technician",
    "Generator Repair", "POP Installer", "Tiler",
    "Furniture Maker", "Driver", "Tutor",
    "Fitness Trainer", "Other"
];

const EXPERIENCE_OPTIONS = [
    "Less than 1 year", "1 year", "2 years",
    "3 years", "4 years", "5 years+"
];

/* 3. HELPERS */
function sendError(res, status, message) {
    return res.status(status).json({ success: false, message });
}

function countWords(value) {
    return value.trim() ? value.trim().split(/\s+/).length : 0;
}

function portfolioProcessingMessage(numbers) {
    const unique = [...new Set(numbers)].sort((a, b) => a - b);
    const names = unique.map(n => `portfolio ${n}`);

    const joined = names.length === 1
        ? names[0]
        : names.length === 2
            ? names.join(" and ")
            : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

    return `Failed to process ${joined}. Please change ${
        unique.length === 1 ? "the image" : "the images"
    } and try again.`;
}

/* 4. IMAGE VALIDATION */
function validatePortfolioFiles(files) {
    if (!Array.isArray(files) || files.length !== MAX_IMAGES) {
        return {
            valid: false,
            message: "Please upload exactly 3 portfolio images."
        };
    }

    const invalid = [];

    files.forEach((file, index) => {
        if (
            !file ||
            !Buffer.isBuffer(file.buffer) ||
            !ALLOWED_MIME_TYPES.has(file.mimetype) ||
            file.size > MAX_IMAGE_SIZE
        ) {
            invalid.push(index + 1);
        }
    });

    return invalid.length
        ? { valid: false, message: portfolioProcessingMessage(invalid) }
        : { valid: true };
}

async function validateImageContent(files) {
    const invalid = [];

    for (let i = 0; i < files.length; i++) {
        try {
            const metadata = await sharp(files[i].buffer, {
                limitInputPixels: 40000000
            }).metadata();

            if (
                !metadata.width ||
                !metadata.height ||
                !ALLOWED_FORMATS.has(metadata.format)
            ) {
                invalid.push(i + 1);
                continue;
            }

            // Confirm the image can actually be decoded.
            await sharp(files[i].buffer, {
                limitInputPixels: 40000000,
                sequentialRead: true
            }).rotate().jpeg({ quality: 80 }).toBuffer();

        } catch {
            invalid.push(i + 1);
        }
    }

    return invalid.length
        ? { valid: false, message: portfolioProcessingMessage(invalid) }
        : { valid: true };
}

/* 5. COMPRESS IMAGES */
async function compressImage(buffer) {
    const metadata = await sharp(buffer, {
        limitInputPixels: 40000000
    }).metadata();

    if (
        !metadata.width ||
        !metadata.height ||
        !ALLOWED_FORMATS.has(metadata.format)
    ) {
        throw new Error("Invalid portfolio image.");
    }

    const scale = Math.min(
        MAX_DIMENSION / metadata.width,
        MAX_DIMENSION / metadata.height,
        1
    );

    let width = Math.max(1, Math.floor(metadata.width * scale));
    let height = Math.max(1, Math.floor(metadata.height * scale));
    let quality = 80;

    for (let i = 0; i < MAX_COMPRESSION_ATTEMPTS; i++) {
        const output = await sharp(buffer, {
            limitInputPixels: 40000000,
            sequentialRead: true
        })
            .rotate()
            .resize({
                width,
                height,
                fit: "inside",
                withoutEnlargement: true
            })
            .jpeg({ quality, mozjpeg: true })
            .toBuffer();

        if (output.length <= MAX_COMPRESSED_SIZE) return output;

        if (quality > 30) {
            quality -= 10;
        } else {
            width = Math.floor(width * 0.75);
            height = Math.floor(height * 0.75);
            quality = 80;
        }

        if (width < 1 || height < 1) break;
    }

    throw new Error("Portfolio compression failed.");
}

/* 6. CLOUDINARY */
function uploadImageToCloudinary(buffer, workerId) {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream({
            folder: `skillconnect/workers/${workerId}/services`,
            resource_type: "image",
            format: "jpg"
        }, (error, result) => {
            if (error) return reject(error);

            if (!result?.public_id) {
                return reject(
                    new Error("Cloudinary returned no public image ID.")
                );
            }

            resolve({ public_id: result.public_id });
        });

        const stream = Readable.from([buffer]);
        stream.on("error", reject);
        uploadStream.on("error", reject);
        stream.pipe(uploadStream);
    });
}

async function deleteCloudinaryImages(publicIds) {
    for (const publicId of publicIds) {
        try {
            await cloudinary.uploader.destroy(publicId, {
                resource_type: "image"
            });
        } catch (error) {
            console.error("Cloudinary cleanup failed:", {
                publicId,
                message: error.message
            });
        }
    }
}

/* 7. CREATE WORKER SERVICE */
async function createWorkerService(req, res) {
    const uploadedPublicIds = [];

    try {
        /* A. AUTHENTICATE */
        const authentication = authenticateWorker(req);

        if (!authentication.valid || !authentication.userId) {
            return sendError(
                res,
                401,
                authentication.message ||
                    "Authentication required. Please log in again."
            );
        }

        /* B. FIND WORKER */
        const worker = await Worker.findById(authentication.userId);

        if (!worker) {
            return sendError(res, 404, "Worker account could not be found.");
        }

        /* C. COUNT EXISTING SKILLS */
        const services = Array.isArray(worker.services)
            ? worker.services
            : [];

        const existingSkills = new Set([
            ...(Array.isArray(worker.skills) ? worker.skills : []),
            ...services.map(service => service?.skill)
        ]
            .filter(skill => typeof skill === "string" && skill.trim())
            .map(skill => skill.trim().toLowerCase()));

        if (existingSkills.size >= MAX_SKILLS) {
            return sendError(
                res,
                400,
                "You already have 5 skills. You cannot add another service."
            );
        }

        /* D. PARSE MULTIPART FORM */
        const upload = multer({
            storage: multer.memoryStorage(),
            limits: {
                fileSize: MAX_IMAGE_SIZE,
                files: MAX_IMAGES
            }
        }).array("portfolioPhotos", MAX_IMAGES);

        await new Promise((resolve, reject) => {
            upload(req, res, error => error ? reject(error) : resolve());
        });

        /* E. VALIDATE REQUIRED FIELDS */
        const skill = typeof req.body.skill === "string"
            ? req.body.skill.trim()
            : "";

        const experience = typeof req.body.experience === "string"
            ? req.body.experience.trim()
            : "";

        const description = typeof req.body.description === "string"
            ? req.body.description.trim()
            : "";

        const files = Array.isArray(req.files) ? req.files : [];

        if (!skill) {
            return sendError(res, 400, "Please select your skill.");
        }

        if (!experience) {
            return sendError(res, 400, "Please select your experience.");
        }

        if (!description) {
            return sendError(
                res, 400, "Please enter a description for the service."
            );
        }

        if (countWords(description) > MAX_WORDS) {
            return sendError(
                res, 400,
                "The service description cannot exceed 150 words."
            );
        }

        if (!LOCAL_SKILLS.includes(skill)) {
            return sendError(res, 400, "The selected skill is not valid.");
        }

        if (!EXPERIENCE_OPTIONS.includes(experience)) {
            return sendError(
                res, 400, "The selected experience is not valid."
            );
        }

        const portfolioResult = validatePortfolioFiles(files);

        if (!portfolioResult.valid) {
            return sendError(res, 400, portfolioResult.message);
        }

        const imageResult = await validateImageContent(files);

        if (!imageResult.valid) {
            return sendError(res, 400, imageResult.message);
        }

        /* F. CHECK DUPLICATE SKILL */
        if (existingSkills.has(skill.toLowerCase())) {
            return sendError(
                res,
                400,
                `You already have a service for ${skill}.`
            );
        }

        /* G. COMPRESS ALL IMAGES BEFORE UPLOADING */
        const compressedImages = [];

        for (let i = 0; i < files.length; i++) {
            try {
                compressedImages.push(await compressImage(files[i].buffer));
            } catch (error) {
                console.error(`Portfolio ${i + 1} compression failed:`, error);

                return sendError(
                    res,
                    400,
                    portfolioProcessingMessage([i + 1])
                );
            }
        }

        /* H. UPLOAD PORTFOLIOS TO CLOUDINARY */
        const portfolioPublicIds = [];

        for (let i = 0; i < compressedImages.length; i++) {
            try {
                const image = await uploadImageToCloudinary(
                    compressedImages[i],
                    worker._id.toString()
                );

                portfolioPublicIds.push(image.public_id);
                uploadedPublicIds.push(image.public_id);

            } catch (error) {
                error.portfolioUploadNumber = i + 1;
                throw error;
            }
        }

        /* I. PREPARE AND SAVE SERVICE */
        const highestId = services.reduce((highest, service) => {
            const id = Number(service?.id);
            return Number.isFinite(id) && id > highest ? id : highest;
        }, 0);

        const newService = {
            id: highestId + 1,
            skill,
            experience,
            description,
            portfolios: portfolioPublicIds,
            date: new Date(),
            adminApproval: "Under Review",
            adminResponse:
                "Your service is currently under review. It may take up to 24 hours for an admin update."
        };

        worker.services = services;
        worker.services.push(newService);

        if (!Array.isArray(worker.skills)) worker.skills = [];

        if (!worker.skills.some(existing =>
            typeof existing === "string" &&
            existing.trim().toLowerCase() === skill.toLowerCase()
        )) {
            worker.skills.push(skill);
        }

        await worker.save();

        /* J. SUCCESS */
        return res.status(201).json({
            success: true,
            message: "Your service has been added successfully."
        });

    } catch (error) {
        await deleteCloudinaryImages(uploadedPublicIds);

        if (error.portfolioUploadNumber) {
            console.error("Cloudinary portfolio upload failed:", {
                portfolio: error.portfolioUploadNumber,
                message: error.message,
                http_code: error.http_code
            });

            return sendError(
                res,
                503,
                `Unable to upload portfolio ${error.portfolioUploadNumber}. Please check your connection and try again.`
            );
        }

        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") {
                return sendError(
                    res,
                    400,
                    "A portfolio image exceeds the 10 MB limit."
                );
            }

            if (
                error.code === "LIMIT_FILE_COUNT" ||
                error.code === "LIMIT_UNEXPECTED_FILE"
            ) {
                return sendError(
                    res, 400, "Please upload exactly 3 portfolio images."
                );
            }

            return sendError(
                res, 400, "There was a problem processing your portfolio images."
            );
        }

        console.error("Create worker service error:", {
            message: error.message,
            name: error.name,
            stack: error.stack,
            code: error.code,
            http_code: error.http_code
        });

        return sendError(
            res, 500,
            "An error occurred while creating your service. Please try again."
        );
    }
}

module.exports = { createWorkerService };