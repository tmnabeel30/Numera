import { Router } from 'express';
import multer from 'multer';
import { requireOwner } from '../middleware/requireOwner';
import { upload as uploadController } from '../controllers/uploadController';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 }, // 6 MB — photos are compressed client-side first
});

export const uploadRoutes = Router();

uploadRoutes.post('/', requireOwner, upload.single('file'), uploadController);
