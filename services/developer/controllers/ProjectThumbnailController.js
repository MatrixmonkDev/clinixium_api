import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, '../../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer storage for thumbnails
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename: thumbnail-timestamp + original extension
    const uniqueSuffix = 'thumbnail-' + Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  }
});

// File filter - only allow images
const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPG, PNG, and WebP images are allowed for thumbnails.'), false);
  }
};

// Configure multer for thumbnails
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024, // 2MB limit for thumbnails
  }
});

class ProjectThumbnailController {
  static upload = upload.single('thumbnail');

  static async handleUpload(req, res, next) {
    upload.single('thumbnail')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
              success: false,
              message: 'Thumbnail size exceeds 2MB limit',
            });
          }
          return res.status(400).json({
            success: false,
            message: err.message,
          });
        }
        return res.status(400).json({
          success: false,
          message: err.message,
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No thumbnail file uploaded',
        });
      }

      next();
    });
  }

  static async uploadThumbnail(req, res, next) {
    try {
      const fullUrl = `${process.env.BASE_URL}/uploads/${req.file.filename}`;

      res.status(201).json({
        success: true,
        message: 'Thumbnail uploaded successfully',
        data: {
          url: fullUrl,
          filename: req.file.filename,
          original_name: req.file.originalname,
          size: req.file.size,
          mime_type: req.file.mimetype,
        },
      });
    } catch (error) {
      // Delete uploaded file if operation fails
      if (req.file && req.file.path) {
        fs.unlinkSync(req.file.path);
      }
      next(error);
    }
  }
}

export default ProjectThumbnailController;
