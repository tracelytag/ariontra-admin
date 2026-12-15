import { Router, type IRouter } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { requireAuth } from '../lib/session.js';
import crypto from "crypto";

const router: IRouter = Router();

// Ensure uploads folder exists in artifacts/api-server/uploads (or /tmp on Vercel)
const uploadDir = process.env.VERCEL
  ? "/tmp"
  : path.resolve(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + crypto.randomBytes(6).toString("hex");
    // Security fix H2: the extension comes from the allowed list below, never from the sent name as-is.
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, "file-" + uniqueSuffix + ext);
  },
});

// Security fix H2: only pictures and PDFs (product logo, caution logo, label PDF). Before, any file was accepted
// (e.g. an .html page with a script, served from the panel's own web address).
const ALLOWED_UPLOADS: Record<string, string[]> = {
  ".png": ["image/png"], ".jpg": ["image/jpeg"], ".jpeg": ["image/jpeg"], ".webp": ["image/webp"],
  ".gif": ["image/gif"], ".pdf": ["application/pdf"],
};

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_UPLOADS[ext]?.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only PNG, JPG, WEBP, GIF or PDF files can be uploaded"));
  },
});

/** Checks the first bytes so a renamed file (e.g. a web page called logo.png) is refused. */
function looksRight(file: string, ext: string): boolean {
  const b = Buffer.alloc(12);
  const fd = fs.openSync(file, "r");
  try { fs.readSync(fd, b, 0, 12, 0); } finally { fs.closeSync(fd); }
  const hex = b.toString("hex");
  if (ext === ".png") return hex.startsWith("89504e470d0a1a0a");
  if (ext === ".jpg" || ext === ".jpeg") return hex.startsWith("ffd8ff");
  if (ext === ".gif") return b.toString("ascii", 0, 4) === "GIF8";
  if (ext === ".webp") return b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
  if (ext === ".pdf") return b.toString("ascii", 0, 5) === "%PDF-";
  return false;
}

router.post("/upload", requireAuth, (req, res, next) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Upload failed" });
      return;
    }
    next();
  });
}, (req, res): void => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }
  if (!looksRight(req.file.path, path.extname(req.file.filename))) {
    fs.unlink(req.file.path, () => {});
    res.status(400).json({ error: "This file does not look like a real PNG, JPG, WEBP, GIF or PDF" });
    return;
  }

  // Return the path served by express.static
  const fileUrl = `/api/uploads/${req.file.filename}`;
  res.json({ url: fileUrl });
});

export default router;
