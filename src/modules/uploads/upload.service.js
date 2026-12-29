import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cloudinary from '../../config/cloudinary.js';
import { ApiError } from '../../utils/ApiError.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

const ALLOWED_FOLDERS = new Set(['banners', 'products', 'general']);
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB for images
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB for videos
const CLOUDINARY_PREFIX = 'jewellery';

function isCloudinaryEnabled() {
  return Boolean(
    process.env.NODE_ENV !== 'test' &&
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
  );
}

function uploadBufferToCloudinary(buffer, { folder, publicId, resourceType = 'image' }) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        resource_type: resourceType,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result) return reject(error || new Error('Cloudinary upload returned no result.'));
        resolve(result);
      },
    );
    stream.end(buffer);
  });
}

function detectMediaType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mimeType: 'image/jpeg', mediaType: 'image' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { ext: '.png', mimeType: 'image/png', mediaType: 'image' };
  }
  // WebP: RIFF....WEBP
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: '.webp', mimeType: 'image/webp', mediaType: 'image' };
  }
  // WebM / Matroska: 1A 45 DF A3
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { ext: '.webm', mimeType: 'video/webm', mediaType: 'video' };
  }
  // ISO BMFF (AVIF/HEIF images or MP4/MOV videos): ....ftyp<brand>
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return { ext: '.avif', mimeType: 'image/avif', mediaType: 'image' };
    }
    if (brand === 'qt  ') {
      return { ext: '.mov', mimeType: 'video/quicktime', mediaType: 'video' };
    }
    return { ext: '.mp4', mimeType: 'video/mp4', mediaType: 'video' };
  }
  return null;
}

export function sanitizeFolder(folder = 'general') {
  const normalized = String(folder || 'general').trim().toLowerCase();
  if (!ALLOWED_FOLDERS.has(normalized)) {
    throw new ApiError(422, 'Upload folder must be one of: banners, products, or general.');
  }
  return normalized;
}

/**
 * Minimal, dependency-free multipart/form-data parser for single image upload.
 */
export function parseMultipartImage(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
    if (!match) {
      return reject(new ApiError(400, 'Invalid multipart/form-data header: missing boundary.'));
    }
    const boundary = `--${match[1] || match[2]}`;
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_VIDEO_BYTES + 65536) {
        req.destroy();
        reject(new ApiError(413, 'Uploaded file exceeds the 50 MB size limit.'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('error', () => reject(new ApiError(400, 'Failed to read upload stream.')));

    req.on('end', () => {
      try {
        const body = Buffer.concat(chunks);
        const delimiter = Buffer.from(boundary);
        let folder = 'general';
        let fileBuffer = null;
        let originalName = 'image';

        let pos = body.indexOf(delimiter);
        while (pos !== -1) {
          const next = body.indexOf(delimiter, pos + delimiter.length);
          if (next === -1) break;
          let part = body.subarray(pos + delimiter.length, next);
          if (part.subarray(0, 2).toString('ascii') === '\r\n') part = part.subarray(2);
          if (part.subarray(part.length - 2).toString('ascii') === '\r\n') part = part.subarray(0, part.length - 2);

          const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
          if (headerEnd !== -1) {
            const headersText = part.subarray(0, headerEnd).toString('utf8');
            const content = part.subarray(headerEnd + 4);
            const nameMatch = headersText.match(/name="([^"]+)"/i);
            const filenameMatch = headersText.match(/filename="([^"]*)"/i);

            if (nameMatch?.[1] === 'folder') {
              folder = content.toString('utf8').trim() || 'general';
            } else if (filenameMatch && content.length > 0) {
              fileBuffer = content;
              originalName = filenameMatch[1] || 'image';
            }
          }
          pos = next;
        }

        if (!fileBuffer) {
          return reject(new ApiError(400, 'Please attach an image file in the "file" field.'));
        }
        resolve({ buffer: fileBuffer, folder, originalName });
      } catch {
        reject(new ApiError(400, 'Unable to parse uploaded multipart payload.'));
      }
    });
  });
}

export async function saveUploadedImage({ buffer, folder = 'general', originalName = 'upload' }) {
  const safeFolder = sanitizeFolder(folder);
  if (!buffer || buffer.length === 0) throw new ApiError(400, 'Uploaded file is empty.');

  const detected = detectMediaType(buffer);
  if (!detected) {
    throw new ApiError(
      422,
      'Unsupported file format. Upload a JPEG, PNG, WebP, or AVIF image, or an MP4, WebM, or MOV video.',
    );
  }
  const maxAllowed = detected.mediaType === 'video' ? MAX_VIDEO_BYTES : MAX_UPLOAD_BYTES;
  if (buffer.length > maxAllowed) {
    throw new ApiError(
      413,
      detected.mediaType === 'video'
        ? 'Uploaded video exceeds the 50 MB size limit.'
        : 'Uploaded image exceeds the 8 MB size limit.',
    );
  }

  const baseSlug = path
    .basename(originalName, path.extname(originalName))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);

  const uniqueStem = `${baseSlug || (detected.mediaType === 'video' ? 'vid' : 'img')}-${crypto.randomBytes(6).toString('hex')}`;
  const filename = `${uniqueStem}${detected.ext}`;

  if (isCloudinaryEnabled()) {
    try {
      const result = await uploadBufferToCloudinary(buffer, {
        folder: `${CLOUDINARY_PREFIX}/${safeFolder}`,
        publicId: uniqueStem,
        resourceType: detected.mediaType,
      });
      return {
        filename,
        publicId: result.public_id,
        folder: safeFolder,
        mimeType: detected.mimeType,
        mediaType: detected.mediaType,
        size: result.bytes ?? buffer.length,
        width: result.width,
        height: result.height,
        storage: 'cloudinary',
        url: result.secure_url,
      };
    } catch (err) {
      throw new ApiError(502, `Cloudinary upload failed: ${err?.message || 'Unknown error'}`);
    }
  }

  const dir = path.join(UPLOADS_DIR, safeFolder);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), buffer);

  return {
    filename,
    folder: safeFolder,
    mimeType: detected.mimeType,
    mediaType: detected.mediaType,
    size: buffer.length,
    storage: 'local',
    url: `/uploads/${safeFolder}/${filename}`,
  };
}

export async function listUploadedImages(folder) {
  const folders = folder ? [sanitizeFolder(folder)] : [...ALLOWED_FOLDERS];
  const results = [];

  if (isCloudinaryEnabled()) {
    try {
      const prefix = folder ? `${CLOUDINARY_PREFIX}/${folders[0]}/` : `${CLOUDINARY_PREFIX}/`;
      const res = await cloudinary.api.resources({
        type: 'upload',
        resource_type: 'image',
        prefix,
        max_results: 100,
      });
      for (const item of res.resources ?? []) {
        const parts = String(item.public_id ?? '').split('/');
        const dirName = ALLOWED_FOLDERS.has(parts[1]) ? parts[1] : 'general';
        const stem = parts[parts.length - 1] || item.public_id;
        const ext = item.format ? `.${item.format}` : '';
        results.push({
          filename: `${stem}${ext}`,
          publicId: item.public_id,
          folder: dirName,
          size: item.bytes ?? 0,
          updatedAt: item.created_at || new Date().toISOString(),
          storage: 'cloudinary',
          url: item.secure_url,
        });
      }
    } catch (err) {
      throw new ApiError(502, `Failed to list Cloudinary images: ${err?.message || 'Unknown error'}`);
    }
  }

  for (const dirName of folders) {
    const dirPath = path.join(UPLOADS_DIR, dirName);
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !/\.(jpe?g|png|webp|avif|mp4|webm|mov)$/i.test(entry.name)) continue;
        const stat = await fs.stat(path.join(dirPath, entry.name));
        results.push({
          filename: entry.name,
          folder: dirName,
          mediaType: /\.(mp4|webm|mov)$/i.test(entry.name) ? 'video' : 'image',
          size: stat.size,
          updatedAt: stat.mtime.toISOString(),
          storage: 'local',
          url: `/uploads/${dirName}/${entry.name}`,
        });
      }
    } catch {
      // Directory not created yet — skip cleanly
    }
  }

  return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deleteUploadedImage(folder, filename) {
  const safeFolder = sanitizeFolder(folder);
  const safeName = path.basename(String(filename || ''));
  if (!safeName || safeName !== filename || !/^[a-z0-9._-]+$/i.test(safeName)) {
    throw new ApiError(400, 'Invalid upload filename.');
  }

  let deletedRemote = false;
  if (isCloudinaryEnabled()) {
    const stem = safeName.replace(/\.[^.]+$/, '');
    const publicId = `${CLOUDINARY_PREFIX}/${safeFolder}/${stem}`;
    const resourceType = /\.(mp4|webm|mov)$/i.test(safeName) ? 'video' : 'image';
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    if (res?.result === 'ok') deletedRemote = true;
  }

  const target = path.join(UPLOADS_DIR, safeFolder, safeName);
  try {
    await fs.unlink(target);
    return;
  } catch (err) {
    if (err?.code === 'ENOENT' && deletedRemote) return;
    if (err?.code === 'ENOENT') throw new ApiError(404, 'Uploaded file not found.');
    throw err;
  }
}
