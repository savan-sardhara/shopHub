const { Router } = require('express');
const catalogRoutes = require('../modules/catalog/routes');
const exampleRoutes = require('../modules/example/routes');

const router = Router();

router.use('/', catalogRoutes);
router.use('/examples', exampleRoutes);

module.exports = router;
