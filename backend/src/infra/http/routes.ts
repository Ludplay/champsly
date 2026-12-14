const express = require('express');
const router = express.Router();
const cors = require('cors');

const v1Router = require('./routes/v1');
const v2Router = require('./routes/v2');

// The SPA calls the API from another origin with credentials (refresh cookie); browsers drop the response without Allow-Credentials.
const corsOptions = {
    origin: process.env.CORS_ORIGIN,
    credentials: true
};

router.use(cors(corsOptions));

router.use('/api/v1', v1Router);
router.use('/api/v2', v2Router);

export = router;
