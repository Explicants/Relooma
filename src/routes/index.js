const express = require('express');
const publicRoutes = require('./public');
const adminRoutes = require('./admin');

const router = express.Router({ mergeParams: true });

router.use('/admin', adminRoutes);
router.use('/', publicRoutes);

module.exports = router;
