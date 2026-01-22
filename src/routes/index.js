import { Router } from "express";
import analyze from "./analyze.js";
import scan from "./scan.js";

const router = Router();

router.use(scan);
router.use(analyze);

export default router;
