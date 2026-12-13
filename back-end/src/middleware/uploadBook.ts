import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import multer from "multer";

export const uploadsDir = path.resolve(process.env.UPLOADS_DIR ?? "uploads");
mkdirSync(uploadsDir, { recursive: true });

const allowedTypes: Record<string, string[]> = {
  cover: ["image/jpeg", "image/png", "image/webp"],
  file: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/pdf"],
};

const bookExtensions = [".docx", ".pdf"];

// True for a .docx; any other accepted book file is a PDF.
export const isDocx = (file: Express.Multer.File): boolean =>
  path.extname(file.originalname).toLowerCase() === ".docx" || file.mimetype === allowedTypes.file[0];

// Accepts an optional `cover` image and an optional `file` (.docx or .pdf) alongside the text fields.
export const uploadBook = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    // Without Word installed, browsers may send a .docx as "" or application/octet-stream, so trust the extension too.
    const isBookFile =
      file.fieldname === "file" && bookExtensions.includes(path.extname(file.originalname).toLowerCase());
    if (allowedTypes[file.fieldname]?.includes(file.mimetype) || isBookFile) cb(null, true);
    else cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
  },
}).fields([
  { name: "cover", maxCount: 1 },
  { name: "file", maxCount: 1 },
]);
