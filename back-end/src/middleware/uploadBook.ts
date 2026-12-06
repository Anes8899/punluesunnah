import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import multer from "multer";

export const uploadsDir = path.resolve(process.env.UPLOADS_DIR ?? "uploads");
mkdirSync(uploadsDir, { recursive: true });

const allowedTypes: Record<string, string[]> = {
  cover: ["image/jpeg", "image/png", "image/webp"],
  file: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
};

// Accepts an optional `cover` image and an optional `file` (.docx only, PDFs are refused) alongside the text fields.
export const uploadBook = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    // Without Word installed, browsers may send a .docx as "" or application/octet-stream, so trust the extension too.
    const isDocx = file.fieldname === "file" && path.extname(file.originalname).toLowerCase() === ".docx";
    if (allowedTypes[file.fieldname]?.includes(file.mimetype) || isDocx) cb(null, true);
    else cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
  },
}).fields([
  { name: "cover", maxCount: 1 },
  { name: "file", maxCount: 1 },
]);
