// Lesson video player: chapter buttons and scrub previews, powered by
// Mediabunny's WebCodecs-based canvas extraction. The native <video> element
// stays the source of truth for playback; Mediabunny is only used to read
// frames for the hover thumbnail, and it degrades gracefully when WebCodecs
// is unavailable.
import { Input, ALL_FORMATS, UrlSource, CanvasSink } from 'mediabunny';

const THUMB_WIDTH = 200;

async function createThumbnailReader(url) {
  const input = new Input({ source: new UrlSource(url), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) return null;
  const sink = new CanvasSink(track, { width: THUMB_WIDTH, poolSize: 2 });
  const duration = await input.computeDuration();
  const cache = new Map();

  return {
    duration,
    /** Returns a data URL for the frame nearest `seconds` (1s buckets). */
    async thumbnail(seconds) {
      if (!Number.isFinite(seconds) || !Number.isFinite(duration)) return null;
      const bucket = Math.max(0, Math.min(duration - 0.05, Math.floor(seconds)));
      if (cache.has(bucket)) return cache.get(bucket);
      let wrapped;
      try {
        wrapped = await sink.getCanvas(bucket);
      } catch {
        return null;
      }
      if (!wrapped) return null;
      const canvas = document.createElement('canvas');
      canvas.width = wrapped.canvas.width;
      canvas.height = wrapped.canvas.height;
      canvas.getContext('2d').drawImage(wrapped.canvas, 0, 0);
      const url = canvas.toDataURL('image/jpeg', 0.72);
      cache.set(bucket, url);
      // Keep memory bounded: a 60s video never needs more than ~60 thumbnails.
      if (cache.size > 90) cache.delete(cache.keys().next().value);
      return url;
    },
  };
}

function formatTime(seconds) {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function initVideo(figure) {
  const video = figure.querySelector('video');
  if (!video) return;
  const source = video.querySelector('source')?.src;
  if (!source) return;

  let chapters = [];
  try {
    chapters = JSON.parse(figure.dataset.chapters || '[]');
  } catch {
    chapters = [];
  }

  // --- Chapter buttons ---
  const chapterButtons = [];
  let chaptersBar = null;
  let activeChapterButton = null;
  if (chapters.length) {
    const bar = document.createElement('div');
    bar.className = 'video-chapters';
    chaptersBar = bar;
    for (const chapter of chapters) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'video-chapter';
      button.textContent = `${formatTime(chapter.time)} · ${chapter.label}`;
      button.addEventListener('click', () => {
        if (video.readyState >= 1) {
          video.currentTime = chapter.time;
          updateActiveChapter(chapter.time);
          video.play().catch(() => {});
        } else {
          updateActiveChapter(chapter.time);
          video.addEventListener('loadedmetadata', () => {
            video.currentTime = chapter.time;
            updateActiveChapter(chapter.time);
            video.play().catch(() => {});
          }, { once: true });
          if (video.readyState < 1) video.load();
        }
      });
      chapterButtons.push({ time: chapter.time, button });
      bar.append(button);
    }
    figure.insertBefore(bar, figure.querySelector('figcaption'));
  }

  function updateActiveChapter(overrideTime = video.currentTime) {
    let active = null;
    for (const chapter of chapterButtons) {
      if (chapter.time <= overrideTime + 0.15) active = chapter;
    }
    for (const { button } of chapterButtons) {
      const isActive = active !== null && button === active.button;
      button.classList.toggle('is-active', isActive);
      if (isActive) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    // The chapter strip is one scrollable row; keep the newly active
    // chapter visible (only on change, only if it is out of view, so
    // manual horizontal scrolling is never fought on every timeupdate).
    const activeButton = active ? active.button : null;
    if (activeButton && activeButton !== activeChapterButton && chaptersBar) {
      const barRect = chaptersBar.getBoundingClientRect();
      const buttonRect = activeButton.getBoundingClientRect();
      if (buttonRect.left < barRect.left || buttonRect.right > barRect.right) {
        const left =
          chaptersBar.scrollLeft +
          (buttonRect.left - barRect.left) -
          Math.max(0, (chaptersBar.clientWidth - buttonRect.width) / 2);
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        chaptersBar.scrollTo({ left: Math.max(0, left), behavior: reduced ? 'auto' : 'smooth' });
      }
    }
    activeChapterButton = activeButton;
  }

  video.addEventListener('timeupdate', () => updateActiveChapter());
  video.addEventListener('seeked', () => updateActiveChapter());
  updateActiveChapter();

  // --- Scrub bar with hover thumbnails ---
  const scrub = document.createElement('div');
  scrub.className = 'video-scrub';
  scrub.setAttribute('role', 'slider');
  scrub.setAttribute('aria-label', 'Seek video');
  scrub.setAttribute('aria-valuemin', '0');
  scrub.setAttribute('aria-valuemax', '100');
  scrub.setAttribute('aria-valuenow', '0');
  scrub.tabIndex = 0;
  scrub.innerHTML =
    '<div class="video-scrub-track"><div class="video-scrub-fill"></div></div>' +
    '<div class="video-thumb" hidden><img alt="Video frame preview"><span></span></div>';
  figure.insertBefore(scrub, figure.querySelector('figcaption'));

  const fill = scrub.querySelector('.video-scrub-fill');
  const thumb = scrub.querySelector('.video-thumb');
  const thumbImg = thumb.querySelector('img');
  const thumbLabel = thumb.querySelector('span');

  video.addEventListener('timeupdate', () => {
    const pct = video.duration ? (video.currentTime / video.duration) * 100 : 0;
    fill.style.transform = `scaleX(${pct / 100})`;
    scrub.setAttribute('aria-valuenow', String(Math.round(pct)));
  });

  scrub.addEventListener('keydown', (event) => {
    if (!video.duration) return;
    const step = event.shiftKey ? 10 : 5;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      video.currentTime = Math.min(video.duration, video.currentTime + step);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      video.currentTime = Math.max(0, video.currentTime - step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      video.currentTime = 0;
    } else if (event.key === 'End') {
      event.preventDefault();
      video.currentTime = video.duration;
    }
  });

  const seekTo = (event) => {
    const rect = scrub.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    if (video.duration) video.currentTime = ratio * video.duration;
  };
  scrub.addEventListener('click', seekTo);

  // Mediabunny reads frames for the hover thumbnail and the poster. The
  // reader is created lazily; the poster waits for idle time so it never
  // competes with first paint or the lesson text.
  let readerPromise = null;
  let hoverTimer = null;
  const getReader = () => {
    if (!readerPromise) readerPromise = createThumbnailReader(source).catch(() => null);
    return readerPromise;
  };

  const applyPoster = async () => {
    try {
      const reader = await getReader();
      if (!reader || video.poster) return;
      const seconds = Math.min(2, reader.duration * 0.1);
      const url = await reader.thumbnail(seconds);
      if (url) video.poster = url;
    } catch {
      // Poster is a progressive enhancement; the native video still works.
    }
  };
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(() => applyPoster(), { timeout: 2500 });
  } else {
    setTimeout(applyPoster, 600);
  }

  scrub.addEventListener('pointerenter', () => {
    if (window.matchMedia('(hover: none)').matches) return;
    getReader();
  });

  scrub.addEventListener('pointermove', (event) => {
    const rect = scrub.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const duration = video.duration || 0;
    const seconds = ratio * duration;
    if (!rect.width || !Number.isFinite(seconds)) return;
    thumb.hidden = false;
    thumb.style.left = `${ratio * 100}%`;
    thumbLabel.textContent = formatTime(seconds);

    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(async () => {
      try {
        const reader = await getReader();
        if (!reader) return;
        const url = await reader.thumbnail(seconds);
        if (url) thumbImg.src = url;
      } catch {
        // Preview thumbnails are optional; playback never depends on them.
      }
    }, 60);
  });

  scrub.addEventListener('pointerleave', () => {
    thumb.hidden = true;
    clearTimeout(hoverTimer);
  });
}

export function initVideos() {
  document.querySelectorAll('.lesson-video').forEach(initVideo);
}
