/**
 * OPENBENCH — Client-Side Micro-Tools Engine
 * 1. PDF Merge & Page Extractor (powered by pdf-lib in browser memory)
 * 2. Exact-KB Photo Compressor (binary-search quality + scaling fit)
 * 3. EXIF & GPS Metadata Scrubber (clean pixel re-encode)
 * 4. Transparent Ink Signature & Stamp Pad (auto-trimmed PNG export)
 */

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function showResult(container, { title, meta, downloads }) {
  container.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'result-head';

  const heading = document.createElement('strong');
  heading.textContent = title;

  const stamp = document.createElement('span');
  stamp.className = 'verified-stamp';
  stamp.textContent = 'PROCESSED LOCALLY';

  head.append(heading, stamp);

  const info = document.createElement('div');
  info.className = 'mono-label';
  info.textContent = meta;

  const dlWrap = document.createElement('div');
  dlWrap.className = 'result-downloads';

  downloads.forEach(({ url, filename, label }) => {
    const a = document.createElement('a');
    a.className = 'download-btn';
    a.href = url;
    a.download = filename;
    a.textContent = label || `Download ${filename}`;
    dlWrap.appendChild(a);
  });

  container.append(head, info, dlWrap);
  container.hidden = false;
}

function showError(container, message) {
  container.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'result-head';
  const strong = document.createElement('strong');
  strong.textContent = message;
  head.appendChild(strong);
  container.appendChild(head);
  container.hidden = false;
}

function bindDropZone(el, onFiles) {
  ['dragenter', 'dragover'].forEach((evt) => {
    el.addEventListener(evt, (e) => {
      e.preventDefault();
      el.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    el.addEventListener(evt, (e) => {
      e.preventDefault();
      el.classList.remove('is-dragover');
    });
  });
  el.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) {
      onFiles(Array.from(e.dataTransfer.files));
    }
  });
}

/* ==========================================================================
   TOOL A: PDF Merge & Page Extractor
   ========================================================================== */
export function initPdfTool(onComplete) {
  const input = document.getElementById('pdf-file-input');
  const dropWell = input.closest('.file-well');
  const listEl = document.getElementById('pdf-file-list');
  const modeSelect = document.getElementById('pdf-mode');
  const rangeWrap = document.getElementById('pdf-range-wrap');
  const pagesInput = document.getElementById('pdf-pages');
  const runBtn = document.getElementById('pdf-run-btn');
  const clearBtn = document.getElementById('pdf-clear-btn');
  const resultEl = document.getElementById('pdf-result');

  let queuedFiles = [];

  function renderQueue() {
    listEl.innerHTML = '';
    queuedFiles.forEach((file, index) => {
      const li = document.createElement('li');
      const nameSpan = document.createElement('span');
      nameSpan.innerHTML = `${index + 1}. <strong>${escapeHtml(file.name)}</strong>`;

      const rightWrap = document.createElement('span');
      rightWrap.style.display = 'inline-flex';
      rightWrap.style.alignItems = 'center';
      rightWrap.style.gap = '0.75rem';

      const sizeSpan = document.createElement('span');
      sizeSpan.className = 'tabular';
      sizeSpan.textContent = formatBytes(file.size);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'text-link';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => {
        queuedFiles.splice(index, 1);
        renderQueue();
      });

      rightWrap.append(sizeSpan, removeBtn);
      li.append(nameSpan, rightWrap);
      listEl.appendChild(li);
    });

    runBtn.disabled = queuedFiles.length === 0;
    clearBtn.hidden = queuedFiles.length === 0;
  }

  function addFiles(files) {
    const pdfs = files.filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    if (!pdfs.length) return;
    queuedFiles.push(...pdfs);

    if (queuedFiles.length === 1) {
      modeSelect.value = 'extract';
    } else if (queuedFiles.length > 1) {
      modeSelect.value = 'merge';
    }
    rangeWrap.hidden = modeSelect.value !== 'extract';
    resultEl.hidden = true;
    renderQueue();
  }

  modeSelect.addEventListener('change', () => {
    rangeWrap.hidden = modeSelect.value !== 'extract';
  });

  input.addEventListener('change', () => {
    addFiles(Array.from(input.files || []));
    input.value = '';
  });

  bindDropZone(dropWell, addFiles);

  clearBtn.addEventListener('click', () => {
    queuedFiles = [];
    resultEl.hidden = true;
    renderQueue();
  });

  function parsePageSpec(spec, maxPages) {
    const clean = (spec || '').trim();
    if (!clean) {
      // Default to all pages if user leaves input blank
      return Array.from({ length: maxPages }, (_, i) => i);
    }

    const indices = [];
    const parts = clean.split(',');
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed.includes('-')) {
        const [aStr, bStr] = trimmed.split('-');
        const start = parseInt(aStr, 10);
        const end = parseInt(bStr, 10);
        if (Number.isNaN(start) || Number.isNaN(end)) {
          throw new Error(`Invalid range "${trimmed}". Use numbers like 1-3, 5.`);
        }
        const lo = Math.max(1, Math.min(start, end));
        const hi = Math.min(maxPages, Math.max(start, end));
        for (let p = lo; p <= hi; p++) indices.push(p - 1);
      } else {
        const page = parseInt(trimmed, 10);
        if (Number.isNaN(page) || page < 1 || page > maxPages) {
          throw new Error(`Page "${trimmed}" is outside 1–${maxPages}.`);
        }
        indices.push(page - 1);
      }
    }

    if (!indices.length) throw new Error('Enter at least one valid page number.');
    return indices;
  }

  runBtn.addEventListener('click', async () => {
    if (!window.PDFLib) {
      showError(resultEl, 'PDF engine is still loading—wait 2 seconds and try again.');
      return;
    }

    runBtn.disabled = true;
    runBtn.textContent = 'Building PDF...';

    try {
      const { PDFDocument } = window.PDFLib;
      const outDoc = await PDFDocument.create();
      let totalSourceBytes = 0;

      if (modeSelect.value === 'merge') {
        for (const file of queuedFiles) {
          totalSourceBytes += file.size;
          const bytes = await file.arrayBuffer();
          const srcDoc = await PDFDocument.load(bytes);
          const copied = await outDoc.copyPages(srcDoc, srcDoc.getPageIndices());
          copied.forEach((p) => outDoc.addPage(p));
        }
      } else {
        const first = queuedFiles[0];
        totalSourceBytes = first.size;
        const bytes = await first.arrayBuffer();
        const srcDoc = await PDFDocument.load(bytes);
        const targetIndices = parsePageSpec(pagesInput.value, srcDoc.getPageCount());
        const copied = await outDoc.copyPages(srcDoc, targetIndices);
        copied.forEach((p) => outDoc.addPage(p));
      }

      const pdfBytes = await outDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const pageCount = outDoc.getPageCount();
      const filename = modeSelect.value === 'merge' ? 'openbench-merged.pdf' : 'openbench-extracted.pdf';

      showResult(resultEl, {
        title: `${pageCount} ${pageCount === 1 ? 'page' : 'pages'} ready`,
        meta: `Output size: ${formatBytes(blob.size)} · Zero watermarks`,
        downloads: [{ url, filename, label: `Download PDF (${formatBytes(blob.size)})` }]
      });

      onComplete({
        bytesProcessed: totalSourceBytes,
        estimatedSavingsInr: 150,
        anchorEl: runBtn
      });
    } catch (err) {
      showError(resultEl, err.message || 'Could not process this PDF (it may be password-locked).');
    } finally {
      runBtn.disabled = queuedFiles.length === 0;
      runBtn.textContent = 'Build Clean PDF';
    }
  });

  return { receiveFiles: addFiles };
}

/* ==========================================================================
   TOOL B: Exact-KB Photo Compressor
   ========================================================================== */
export function initKbTool(onComplete) {
  const input = document.getElementById('kb-file-input');
  const dropWell = input.closest('.file-well');
  const metaEl = document.getElementById('kb-file-meta');
  const targetInput = document.getElementById('kb-target-input');
  const presetBtns = document.querySelectorAll('.preset-btn');
  const runBtn = document.getElementById('kb-run-btn');
  const resultEl = document.getElementById('kb-result');

  let activeFile = null;

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      presetBtns.forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      targetInput.value = btn.dataset.kb;
    });
  });

  targetInput.addEventListener('input', () => {
    presetBtns.forEach((b) => {
      b.classList.toggle('is-selected', b.dataset.kb === targetInput.value);
    });
  });

  function setFile(files) {
    const img = files.find((f) => f.type.startsWith('image/'));
    if (!img) return;
    activeFile = img;
    metaEl.textContent = `${img.name} (${formatBytes(img.size)})`;
    runBtn.disabled = false;
    resultEl.hidden = true;
  }

  input.addEventListener('change', () => {
    setFile(Array.from(input.files || []));
    input.value = '';
  });

  bindDropZone(dropWell, setFile);

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not decode image file.'));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  }

  runBtn.addEventListener('click', async () => {
    if (!activeFile) return;

    const targetKb = Math.max(5, Math.min(5000, Number(targetInput.value) || 50));
    const maxBytes = targetKb * 1024 * 0.98; // Keep slightly under ceiling for strict portals

    runBtn.disabled = true;
    runBtn.textContent = 'Fitting exact KB...';

    try {
      const img = await loadImageFromFile(activeFile);
      let w = img.naturalWidth;
      let h = img.naturalHeight;

      // Cap huge multi-megapixel images down gently before searching
      if (w > 2200 || h > 2200) {
        const ratio = Math.min(2200 / w, 2200 / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }

      const workCanvas = document.createElement('canvas');
      const ctx = workCanvas.getContext('2d');
      let bestBlob = null;
      let finalW = w;
      let finalH = h;

      for (let scaleStep = 0; scaleStep < 7; scaleStep++) {
        workCanvas.width = Math.max(32, Math.round(w));
        workCanvas.height = Math.max(32, Math.round(h));
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, workCanvas.width, workCanvas.height);
        ctx.drawImage(img, 0, 0, workCanvas.width, workCanvas.height);

        let low = 0.12;
        let high = 0.95;
        let passBest = null;

        for (let iter = 0; iter < 7; iter++) {
          const mid = (low + high) / 2;
          const candidate = await canvasToBlob(workCanvas, 'image/jpeg', mid);
          if (candidate.size <= maxBytes) {
            passBest = candidate;
            low = mid;
          } else {
            high = mid;
          }
        }

        if (passBest) {
          bestBlob = passBest;
          finalW = workCanvas.width;
          finalH = workCanvas.height;
          break;
        }

        // Still too large even at low quality: reduce dimensions and retry
        bestBlob = await canvasToBlob(workCanvas, 'image/jpeg', 0.15);
        finalW = workCanvas.width;
        finalH = workCanvas.height;
        w *= 0.76;
        h *= 0.76;
      }

      const url = URL.createObjectURL(bestBlob);
      const baseName = activeFile.name.replace(/\.[^.]+$/, '');
      const filename = `${baseName}-${targetKb}kb.jpg`;
      const savedPct = Math.max(0, Math.round((1 - bestBlob.size / activeFile.size) * 100));

      showResult(resultEl, {
        title: `Compressed to ${formatBytes(bestBlob.size)}`,
        meta: `Was ${formatBytes(activeFile.size)} (${savedPct}% smaller) · ${finalW} × ${finalH}px`,
        downloads: [{ url, filename, label: `Download JPG (${formatBytes(bestBlob.size)})` }]
      });

      onComplete({
        bytesProcessed: activeFile.size,
        estimatedSavingsInr: 100,
        anchorEl: runBtn
      });
    } catch (err) {
      showError(resultEl, err.message || 'Image compression failed.');
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = 'Compress to Target KB';
    }
  });

  return { receiveFiles: setFile };
}

/* ==========================================================================
   TOOL C: EXIF & GPS Metadata Scrubber
   ========================================================================== */
export function initExifTool(onComplete) {
  const input = document.getElementById('exif-file-input');
  const dropWell = input.closest('.file-well');
  const metaEl = document.getElementById('exif-file-meta');
  const formatSelect = document.getElementById('exif-format');
  const runBtn = document.getElementById('exif-run-btn');
  const resultEl = document.getElementById('exif-result');

  let queuedImages = [];

  function setFiles(files) {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return;
    queuedImages = imgs;
    metaEl.textContent = `${imgs.length} ${imgs.length === 1 ? 'photo' : 'photos'} queued for scrubbing`;
    runBtn.disabled = false;
    resultEl.hidden = true;
  }

  input.addEventListener('change', () => {
    setFiles(Array.from(input.files || []));
    input.value = '';
  });

  bindDropZone(dropWell, setFiles);

  runBtn.addEventListener('click', async () => {
    if (!queuedImages.length) return;

    runBtn.disabled = true;
    runBtn.textContent = 'Scrubbing pixels...';

    try {
      const mime = formatSelect.value;
      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const downloads = [];
      let totalBytes = 0;

      for (const file of queuedImages) {
        totalBytes += file.size;
        const url = URL.createObjectURL(file);
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => {
            URL.revokeObjectURL(url);
            resolve(el);
          };
          el.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error(`Could not read ${file.name}`));
          };
          el.src = url;
        });

        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);

        const cleanBlob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.92));
        const outUrl = URL.createObjectURL(cleanBlob);
        const baseName = file.name.replace(/\.[^.]+$/, '');
        downloads.push({
          url: outUrl,
          filename: `${baseName}-clean.${ext}`,
          label: `Download ${baseName}-clean.${ext}`
        });
      }

      showResult(resultEl, {
        title: `${downloads.length} ${downloads.length === 1 ? 'photo' : 'photos'} scrubbed clean`,
        meta: 'GPS location, camera serial & timestamps stripped completely',
        downloads
      });

      onComplete({
        bytesProcessed: totalBytes,
        estimatedSavingsInr: 80,
        anchorEl: runBtn
      });
    } catch (err) {
      showError(resultEl, err.message || 'Metadata scrubbing failed.');
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = 'Scrub All Metadata';
    }
  });

  return { receiveFiles: setFiles };
}

/* ==========================================================================
   TOOL D: Transparent Ink Signature & Stamp Pad
   ========================================================================== */
export function initSignTool(onComplete) {
  const canvas = document.getElementById('sign-canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const swatches = document.querySelectorAll('.ink-swatch');
  const weightSlider = document.getElementById('sign-weight');
  const exportBtn = document.getElementById('sign-export-btn');
  const clearBtn = document.getElementById('sign-clear-btn');
  const resultEl = document.getElementById('sign-result');

  let inkColor = '#1B1B19';
  let baseWeight = Number(weightSlider.value) || 3;
  let isDrawing = false;
  let hasInk = false;
  let lastPt = null;

  // Initialize crisp internal backing buffer
  function setupCanvasResolution() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || 680));
    const h = Math.max(180, Math.round(rect.height || 210));
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  setupCanvasResolution();

  swatches.forEach((btn) => {
    btn.addEventListener('click', () => {
      swatches.forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      inkColor = btn.dataset.color;
    });
  });

  weightSlider.addEventListener('input', () => {
    baseWeight = Number(weightSlider.value) || 3;
  });

  function getCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      t: performance.now()
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    isDrawing = true;
    hasInk = true;
    resultEl.hidden = true;
    lastPt = getCoords(e);

    ctx.fillStyle = inkColor;
    ctx.beginPath();
    ctx.arc(lastPt.x, lastPt.y, baseWeight * 0.5, 0, Math.PI * 2);
    ctx.fill();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isDrawing || !lastPt) return;
    const pt = getCoords(e);
    const dist = Math.hypot(pt.x - lastPt.x, pt.y - lastPt.y);
    const dt = Math.max(1, pt.t - lastPt.t);
    const velocity = dist / dt;
    const dynamicWidth = Math.max(baseWeight * 0.55, Math.min(baseWeight * 1.35, baseWeight * (1.2 - velocity * 0.25)));

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = dynamicWidth;
    ctx.beginPath();
    ctx.moveTo(lastPt.x, lastPt.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPt = pt;
  });

  function stopDrawing() {
    isDrawing = false;
    lastPt = null;
  }

  canvas.addEventListener('pointerup', stopDrawing);
  canvas.addEventListener('pointercancel', stopDrawing);

  clearBtn.addEventListener('click', () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    hasInk = false;
    resultEl.hidden = true;
  });

  exportBtn.addEventListener('click', () => {
    if (!hasInk) {
      showError(resultEl, 'Draw your signature on the pad first.');
      return;
    }

    // Auto-trim empty transparent borders around drawn signature
    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h).data;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const alpha = imgData[(y * w + x) * 4 + 3];
        if (alpha > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      showError(resultEl, 'Draw your signature on the pad first.');
      return;
    }

    const pad = 20;
    const cropW = maxX - minX + 1 + pad * 2;
    const cropH = maxY - minY + 1 + pad * 2;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cropW;
    outCanvas.height = cropH;
    const outCtx = outCanvas.getContext('2d');
    outCtx.drawImage(canvas, minX, minY, maxX - minX + 1, maxY - minY + 1, pad, pad, maxX - minX + 1, maxY - minY + 1);

    outCanvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      showResult(resultEl, {
        title: 'Transparent signature ready',
        meta: `Auto-trimmed ${cropW} × ${cropH}px PNG · Zero background`,
        downloads: [{ url, filename: 'openbench-signature.png', label: `Download PNG (${formatBytes(blob.size)})` }]
      });

      onComplete({
        bytesProcessed: blob.size,
        estimatedSavingsInr: 250,
        anchorEl: exportBtn
      });
    }, 'image/png');
  });

  // Re-measure safely only when pad is empty so drawings aren't lost on mobile keyboard resize
  window.addEventListener('resize', () => {
    if (!hasInk) setupCanvasResolution();
  });
}
