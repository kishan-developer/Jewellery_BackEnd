import { ApiError } from '../../utils/ApiError.js';
import { sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import { recordAudit } from '../audit/audit.service.js';
import * as service from './upload.service.js';

export async function list(req, res) {
  const folder = typeof req.query.folder === 'string' && req.query.folder.trim() ? req.query.folder.trim() : undefined;
  const files = await service.listUploadedImages(folder);
  sendSuccess(res, {
    message: `Fetched ${files.length} uploaded image(s).`,
    data: { items: files, total: files.length },
  });
}

export async function upload(req, res) {
  const contentType = req.headers['content-type'] || '';
  let payload;

  if (contentType.includes('multipart/form-data')) {
    payload = await service.parseMultipartImage(req);
  } else if (req.body && typeof req.body.dataUrl === 'string') {
    const match = req.body.dataUrl.match(/^data:(?:image|video)\/[a-z0-9.+-]+;base64,(.+)$/i);
    if (!match) {
      throw new ApiError(422, 'Invalid base64 media dataUrl.');
    }
    payload = {
      buffer: Buffer.from(match[1], 'base64'),
      folder: req.body.folder || 'general',
      originalName: req.body.filename || 'upload',
    };
  } else {
    throw new ApiError(400, 'Send a media file via multipart/form-data ("file") or JSON { dataUrl, folder }.');
  }

  const saved = await service.saveUploadedImage(payload);
  await recordAudit({
    actor: req.user,
    action: 'upload.create',
    entity: 'upload',
    after: { url: saved.url, size: saved.size, folder: saved.folder, mediaType: saved.mediaType },
  });

  sendCreated(res, saved.mediaType === 'video' ? 'Video uploaded successfully.' : 'Image uploaded successfully.', saved);
}

export async function remove(req, res) {
  await service.deleteUploadedImage(req.params.folder, req.params.filename);
  await recordAudit({
    actor: req.user,
    action: 'upload.delete',
    entity: 'upload',
    after: { folder: req.params.folder, filename: req.params.filename },
  });
  sendNoContent(res, 'Uploaded image deleted successfully.');
}
