const { Router } = require("express");
const asyncHandler = require("../../utils/asyncHandler");
const controller = require("./controller");

const router = Router();

router.get("/homepage", asyncHandler(controller.getHomepage));

module.exports = router;
