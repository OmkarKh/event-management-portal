import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

export const uploadLimits = {
  files: 5,
  fileSize: 5 * 1024 * 1024,
  fields: 4,
  fieldSize: 24000,
  parts: 10,
};

export async function preparePhotos(files: Express.Multer.File[]) {
  if (!files?.length)
    throw new BadRequestException('Attach at least one photo.');
  const photos = [];
  // Process sequentially to bound decoded image memory per request.
  for (const file of files) {
    try {
      const image = sharp(file.buffer, {
        limitInputPixels: 20000000,
        failOn: 'warning',
      });
      const { format, pages } = await image.metadata();
      if (
        !['jpeg', 'png', 'webp'].includes(format) ||
        (pages ?? 1) > 1 ||
        file.mimetype !== `image/${format}`
      ) {
        throw new Error('Unsupported image format');
      }
      const data = await image
        .rotate()
        .resize({
          width: 1920,
          height: 1920,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 85 })
        .toBuffer();
      photos.push({
        filename: file.originalname.slice(0, 255),
        bytes: data.length,
        data,
      });
    } catch {
      throw new BadRequestException(
        'Use valid, still JPEG, PNG or WebP photos up to 20 megapixels.',
      );
    }
  }
  return photos;
}
