import { Router } from "express";
import {
  register,
  login,
  getMe,
  adminCheck,
} from "../controllers/auth.controller";
import {
  authenticate,
  authorize,
} from "../middleware/auth.middleware";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticate, getMe);

router.get(
  "/admin",
  authenticate,
  authorize("ADMIN"),
  adminCheck
);

export default router;