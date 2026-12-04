import { escapeHtml } from './domain.js';

const reportTitle = /^每日热点速览｜\d{4}-\d{2}-\d{2}$/;
const itemHeading = /^[ \t]*[1-9]\d*、[ \t]*\S/;
const externalUrl = /https?:\/\/[^\s<>"'`\\\u0000-\u001f\u007f，。！？、；：“”‘’（）【】《》〈〉「」『』]+/gi;
const closingBrackets = { ')': '(', ']': '[', '}': '{' };

function trimLinkPunctuation(candidate) {
  let end = candidate.length;
  const remaining = {};
  for (const char of candidate) {
    if (/[()[\]{}]/.test(char)) remaining[char] = (remaining[char] || 0) + 1;
  }
  while (end > 0) {
    const last = candidate[end - 1];
    if (/[.,;:!?]/.test(last)) end--;
    else if (closingBrackets[last] && remaining[last] > (remaining[closingBrackets[last]] || 0)) {
      remaining[last]--;
      end--;
    } else break;
  }
  return candidate.slice(0, end);
}

function renderText(value, inertLinks) {
  if (typeof value !== 'string') return escapeHtml(value);
  let html = '', offset = 0;
  for (const match of value.matchAll(externalUrl)) {
    if (/[A-Za-z0-9_+.-]/.test(value[match.index - 1] || '')) continue;
    const label = trimLinkPunctuation(match[0]);
    let url;
    try { url = new URL(label); } catch { continue; }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
    html += escapeHtml(value.slice(offset, match.index));
    html += `<a class="entry-link" href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer" title="在新标签页打开外部链接"${inertLinks ? ' inert' : ''}>${escapeHtml(label)}</a>`;
    offset = match.index + label.length;
  }
  return html + escapeHtml(value.slice(offset));
}

export function formatDailyReportBody(body) {
  let afterHeading = false;
  return body.split(/\r?\n/).filter(line => {
    if (afterHeading && !line.trim()) return false;
    afterHeading = itemHeading.test(line);
    return true;
  }).join('\n');
}

export function renderEntryText(title, body, { inertLinks = false } = {}) {
  if (!reportTitle.test(title) || typeof body !== 'string') return renderText(body, inertLinks);
  return formatDailyReportBody(body).split('\n').map(line => {
    const text = renderText(line, inertLinks);
    return itemHeading.test(line) ? `<strong class="daily-report-heading">${text}</strong>` : text;
  }).join('\n');
}
