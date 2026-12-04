import { escapeHtml as esc } from './domain.js';
import { icon } from './icons.js';

export function mediaStatusMarkup(file) {
  if (file.pending) {
    return `<span class="media-pending">${file.type === 'video' ? `${icon('play')}<span>点击播放视频</span>` : `${icon('photo')}<span>正在加载附件…</span>`}</span>`;
  }
  return `<span class="media-unavailable">${icon(file.type === 'video' ? 'video' : 'photo')}<span>附件暂时无法加载</span><small>${esc(file.error || '检查网络后重试')}</small><span>重新加载</span></span>`;
}

export function entryMediaItemMarkup(entry, index, safeUrl) {
  const file = entry.media[index];
  if (!file) return '';
  const video = file.type === 'video';
  const kind = video ? '视频' : '照片';
  const title = entry.title?.trim();
  const name = `${title ? `《${title}》的` : '回忆'}${kind}${entry.media.length > 1 ? `，第 ${index + 1} 个附件` : ''}`;
  const url = file.pending || file.unavailable || !file.url ? '' : safeUrl(file.url);
  const failed = !url && !file.pending;
  const label = failed ? `重新加载附件：${name}` : `打开${name}`;
  const content = !url ? mediaStatusMarkup(file)
    : video ? `<video src="${url}" preload="metadata" playsinline></video><span class="video-label">${icon('video')} 视频</span>`
    : `<img src="${url}" alt="${esc(name)}" loading="lazy" />`;
  return `<button type="button" class="media-thumb" data-action="${failed ? 'retry-media' : 'media'}" data-id="${esc(entry.id)}" data-index="${index}" data-media-id="${esc(file.id)}"${file.pending ? ' data-media-pending' : ''} aria-label="${esc(label)}">${content}</button>`;
}

/** Render every saved attachment; upload validation owns the nine-image limit. */
export function renderEntryMedia(entry, safeUrl) {
  const media = Array.isArray(entry.media) ? entry.media : [];
  if (!media.length) return '';
  return `<div class="memory-media count-${Math.min(media.length, 3)}">${media.map((file, index) =>
    `<div class="memory-media-slot" data-entry-media-slot data-entry-id="${esc(entry.id)}" data-media-index="${index}" data-media-id="${esc(file.id)}">${entryMediaItemMarkup(entry, index, safeUrl)}</div>`).join('')}</div>`;
}
