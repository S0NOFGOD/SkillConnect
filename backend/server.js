require("dotenv").config();

const mongoose = require("mongoose");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const workerAuthenticationRoutes = require("./routes/worker-authentication");
const workerEmailOTPRoutes = require("./routes/worker-email-otp");
const workerPasswordResetOTPRoutes = require("./routes/worker-password-reset-otp");
const workerCreateProfileRoutes = require("./routes/worker-create-profile");
const workerEditProfileRoutes = require("./routes/worker-edit-profile");
const workerPasswordChangeRoutes = require("./routes/worker-password-change");
const workerDashboardRoutes = require("./routes/worker-dashboard");
const workerServicesRoutes = require("./routes/worker-services");
const workerCreateServiceRoutes = require("./routes/worker-create-service");
const workerViewServiceRoutes = require("./routes/worker-view-service");
const LogoutRoutes = require("./routes/logout");
const workerPhoneOTPRoutes = require("./routes/worker-phone-otp");
const refreshTokenRoutes = require("./routes/refreshToken");

// PAYSTACK PAYMENT ROUTE
const workerPaymentPageRoutes = require("./routes/worker-payment-page");

const clientAuthenticationRoutes = require("./routes/client-authentication");
const clientEmailOTPRoutes = require("./routes/client-email-otp");
const clientPasswordResetOTPRoutes = require("./routes/client-password-reset-otp");
const clientCreateProfileRoutes = require("./routes/client-create-profile");
const clientEditProfileRoutes = require("./routes/client-edit-profile");
const clientPasswordChangeRoutes = require("./routes/client-password-change");
const clientDashboardRoutes = require("./routes/client-dashboard");
const clientWorkerSearchRoutes = require("./routes/client-workers-search");
const clientWorkerDetailsRoutes = require("./routes/client-worker-details");
const clientViewRatingsRoutes = require("./routes/client-view-ratings");

// SERVICES ROUTE
const servicesRoutes = require("./routes/services");
const workerDetailsRoutes = require("./routes/worker-details");

const adminAuthenticationRoutes = require("./routes/admin-authentication");
const adminDashboardRoutes = require("./routes/admin-dashboard");
const adminWorkerServicesRoutes = require("./routes/admin-worker-services");
const adminViewServiceRoutes = require("./routes/admin-view-service");
const adminManagementRoutes = require("./routes/admin-management");
const createAdmin = require("./controllers/create-admin");

// CONTACT ROUTE
const contactRoutes = require("./routes/contact");

// HOMEPAGE STATISTICS ROUTE
const homepageRoutes = require("./routes/homepage");

const app = express();
const PORT = process.env.PORT || 5000;

/* 1. DATABASE CONNECTION */

const connectDB = async () => {
    try {
        const mongoURI = process.env.MONGODB_URI;

        if (!mongoURI) {
            throw new Error(
                "MONGODB_URI is not defined in the .env file."
            );
        }

        const connection = await mongoose.connect(mongoURI);

        console.log(
            `MongoDB connected: ${connection.connection.host}`
        );
    } catch (error) {
        console.error(
            "MongoDB connection failed:",
            error.message
        );

        process.exit(1);
    }
};

/* 2. SERVER CONFIGURATION */

app.set("trust proxy", 1);

const allowedOrigins = [
    process.env.FRONTEND_URL,
    process.env.FRONTEND_PRODUCTION_URL,
    "http://localhost:5500",
    "http://127.0.0.1:5500"
].filter(Boolean);

app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Not allowed by CORS"));
    },
    credentials: true
}));

// PAYSTACK WEBHOOK SUPPORT
app.use(express.json({
    verify(req, res, buffer) {
        const requestPath = req.originalUrl.split("?")[0];

        if (
            requestPath ===
            "/api/worker-payment-page/paystack/webhook"
        ) {
            req.rawBody = Buffer.from(buffer);
        }
    }
}));

app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

/* 3. API STATUS */

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "SkillConnect API is running successfully."
    });
});

/* 4. CONTACT ROUTES */

app.use("/api/contact", contactRoutes);

/* 5. WORKER ROUTES */

app.use(
    "/api/worker-authentication",
    workerAuthenticationRoutes
);

app.use("/api/auth/refresh", refreshTokenRoutes);
app.use("/api/auth/worker", workerEmailOTPRoutes);
app.use("/api/auth/worker", workerPasswordResetOTPRoutes);
app.use("/api/auth/", LogoutRoutes);

app.use("/api/worker", workerPhoneOTPRoutes);
app.use("/api/worker", workerCreateProfileRoutes);
app.use("/api/worker", workerEditProfileRoutes);

app.use(
    "/api/worker-password-change",
    workerPasswordChangeRoutes
);

app.use("/api/worker", workerCreateServiceRoutes);
app.use("/api/worker", workerViewServiceRoutes);

/* 6. CLIENT ROUTES */

app.use(
    "/api/client-authentication",
    clientAuthenticationRoutes
);

app.use("/api/client-email-otp", clientEmailOTPRoutes);

app.use(
    "/api/client-password-reset-otp",
    clientPasswordResetOTPRoutes
);

app.use("/api/client-create-profile", clientCreateProfileRoutes);
app.use("/api/client", clientEditProfileRoutes);

app.use(
    "/api/client-password-change",
    clientPasswordChangeRoutes
);

app.use("/api/client-dashboard", clientDashboardRoutes);
app.use("/api/client/worker-search", clientWorkerSearchRoutes);
app.use("/api/worker-details", workerDetailsRoutes);
app.use("/api/client-view-ratings", clientViewRatingsRoutes);

/* 7. SERVICES ROUTE */

app.use("/api/services", servicesRoutes);
app.use("/api/client-worker-details", clientWorkerDetailsRoutes);

/* 8. ADMIN ROUTES */

app.use("/api/admin/auth", adminAuthenticationRoutes);
app.use("/api/admin-dashboard", adminDashboardRoutes);
app.use("/api/admin-worker-services", adminWorkerServicesRoutes);
app.use("/api/admin-view-service", adminViewServiceRoutes);
app.use("/api/admin-management", adminManagementRoutes);

/* 9. OTHER WORKER ROUTES */

app.use("/api/worker", workerDashboardRoutes);
app.use("/api/worker", workerServicesRoutes);

// PAYSTACK PAYMENT PAGE ROUTES
app.use(
    "/api/worker-payment-page",
    workerPaymentPageRoutes
);

/* 10. HOMEPAGE STATISTICS ROUTES */

app.use("/api/homepage", homepageRoutes);

/* 11. 404 ERROR */

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "The requested API endpoint was not found."
    });
});

/* 12. GLOBAL ERROR HANDLER */

app.use((error, req, res, next) => {
    console.error("Server Error:", error);

    if (error.message === "Not allowed by CORS") {
        return res.status(403).json({
            success: false,
            message:
                "This origin is not allowed to access the SkillConnect API."
        });
    }

    return res.status(error.statusCode || 500).json({
        success: false,
        message:
            process.env.NODE_ENV === "development"
                ? error.message
                : "An internal server error occurred."
    });
});

/* 13. START SERVER */

const startServer = async () => {
    try {
        await connectDB();
        await createAdmin();

        app.listen(PORT, () => {
            console.log(
                `SkillConnect server running on port ${PORT}`
            );
        });
    } catch (error) {
        console.error(
            "Failed to start SkillConnect server:",
            error.message
        );

        process.exit(1);
    }
};

startServer();