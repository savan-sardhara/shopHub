const { Router } = require('express');
const adminRoutes = require('../modules/admin/routes');
const authRoutes = require('../modules/auth/routes');
const cartRoutes = require('../modules/cart/routes');
const catalogRoutes = require('../modules/catalog/routes');
const exampleRoutes = require('../modules/example/routes');
const ordersRoutes = require('../modules/orders/routes');
const paymentsRoutes = require('../modules/payments/routes');
const sellersRoutes = require('../modules/sellers/routes');
const usersRoutes = require('../modules/users/routes');

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/sellers', sellersRoutes);
router.use('/admin', adminRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', ordersRoutes);
router.use('/payments', paymentsRoutes);
router.use('/', catalogRoutes);
router.use('/examples', exampleRoutes);

module.exports = router;
