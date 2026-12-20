'use client';
// Draws a story as a 1080×1350 image card (Instagram/WhatsApp friendly) and shares it.

const W = 1080, H = 1350, PAD = 84;
const YELLOW = '#FFCA05', INK = '#141614';

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Breaks text into lines that fit `width`, at most `maxLines` (adds … if cut)
function wrap(ctx, text, width, maxLines) {
  const words = (text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > width && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = test;
  }
  if (lines.length < maxLines && line) lines.push(line);
  const used = lines.join(' ').split(/\s+/).length;
  if (used < words.length && lines.length) {
    let last = lines[lines.length - 1];
    while (ctx.measureText(last + '…').width > width && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
    lines[lines.length - 1] = last + '…';
  }
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export async function makeShareCard(story, { themeColor = '#FFD666', genre } = {}) {
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);

  // Picture (or the theme colour) in a rounded frame
  const imgH = 560;
  ctx.save();
  roundRect(ctx, PAD / 2, PAD / 2, W - PAD, imgH, 48); ctx.clip();
  ctx.fillStyle = themeColor; ctx.fillRect(PAD / 2, PAD / 2, W - PAD, imgH);
  const pic = await loadImage(story.image_url);
  if (pic) {
    const scale = Math.max((W - PAD) / pic.width, imgH / pic.height);
    const dw = pic.width * scale, dh = pic.height * scale;
    ctx.drawImage(pic, PAD / 2 + (W - PAD - dw) / 2, PAD / 2 + (imgH - dh) / 2, dw, dh);
  } else {
    const mark = await loadImage('/brand/mark-black.svg');
    if (mark) { const mh = 240, mw = mh * (744.25 / 894.38); ctx.globalAlpha = 0.9; ctx.drawImage(mark, (W - mw) / 2, PAD / 2 + (imgH - mh) / 2, mw, mh); ctx.globalAlpha = 1; }
  }
  ctx.restore();

  // Genre pill
  let y = PAD / 2 + imgH + 70;
  if (genre) {
    ctx.font = '700 30px Inter, sans-serif';
    const tw = ctx.measureText(genre.name).width + 48;
    roundRect(ctx, PAD, y - 44, tw, 60, 30); ctx.fillStyle = genre.color || YELLOW; ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(genre.name, PAD + 24, y - 4);
    y += 56;
  }

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 60px "Space Grotesk", Inter, sans-serif';
  for (const l of wrap(ctx, story.title, W - PAD * 2, 3)) { ctx.fillText(l, PAD, y + 50); y += 72; }

  // Summary
  y += 18;
  ctx.fillStyle = '#C9CCD6';
  ctx.font = '400 34px Inter, sans-serif';
  const lines = story.verse_text ? 3 : 5;
  for (const l of wrap(ctx, story.summary, W - PAD * 2, lines)) { ctx.fillText(l, PAD, y + 34); y += 50; }

  // Verse reference
  if (story.verse_ref) {
    y += 20;
    ctx.fillStyle = YELLOW;
    ctx.font = '700 34px Inter, sans-serif';
    ctx.fillText(story.verse_ref, PAD, y + 34);
  }

  // Footer: logo + call to action
  const logo = await loadImage('/brand/wordmark-yellow.svg');
  const footY = H - PAD - 10;
  if (logo) {
    const lh = 54, lw = lh * (940.23 / 192.88);
    ctx.drawImage(logo, PAD, footY - lh + 8, lw, lh);
  } else {
    ctx.fillStyle = YELLOW; ctx.font = '700 48px "Space Grotesk", sans-serif'; ctx.fillText('Scrooolls', PAD, footY);
  }
  ctx.fillStyle = '#9A9DA6';
  ctx.font = '500 28px Inter, sans-serif';
  const cta = 'Read more on Scrooolls';
  ctx.fillText(cta, W - PAD - ctx.measureText(cta).width, footY);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

// Shares the card with the phone's share sheet; falls back to downloading it and copying the link.
export async function shareStory(story, opts) {
  const url = window.location.origin + '/?story=' + story.id;
  const text = `${story.title}\n\nRead on Scrooolls: ${url}`;
  const blob = await makeShareCard(story, opts);
  const file = blob ? new File([blob], 'scrooolls-story.png', { type: 'image/png' }) : null;
  try {
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text, title: story.title });
      return 'shared';
    }
    if (navigator.share) { await navigator.share({ title: story.title, text, url }); return 'shared'; }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  if (blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'scrooolls-story.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  try { await navigator.clipboard.writeText(url); } catch {}
  return 'downloaded';
}
