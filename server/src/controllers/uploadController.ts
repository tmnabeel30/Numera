import { Response, NextFunction } from 'express';
import { AuthedRequest } from '../middleware/requireOwner';
import { uploadImage } from '../services/storageService';

export async function upload(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }
    const imageUrl = await uploadImage(file.buffer, file.mimetype);
    res.status(201).json({ image_url: imageUrl });
  } catch (err) {
    next(err);
  }
}
