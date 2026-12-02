/**
 * OPENBENCH — Main Application Orchestrator
 * Connects Living Tension Grid, 4 Client-Side Micro-Tools,
 * Mechanical Paywall Clasp, Drop-Anywhere Router, Receipt Tally, and GSAP Motion.
 */

import { initTensionGrid } from './canvas.js';
import { initPdfTool, initKbTool, initExifTool, initSignTool } from './tools.js';

const STORAGE_KEY = 'openbench_receipt_v1';
const TOOL_ORDER = ['pdf', 'kb', 'exif', 'sign'];
const TOOL_CODES = { pdf: 'A', kb: 'B', exif: 'C', sign: 'D' };

function formatBytesSummary(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

document.addEventListener('DOMContentLoaded', () => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const grid = initTensionGrid();

  /* ------------------------------------------------------------------------
     1. Zero-Paywall Receipt Tracker (Device-Only Storage)
     ------------------------------------------------------------------------ */
  const topbarCount = document.getElementById('topbar-saved-count');
  const receiptToggle = document.getElementById('receipt-toggle');
  const receiptDrawer = document.getElementById('receipt-drawer');
  const receiptClose = document.getElementById('receipt-close');
  const receiptReset = document.getElementById('receipt-reset');
  const receiptTasks = document.getElementById('receipt-tasks');
  const receiptBytes = document.getElementById('receipt-bytes');
  const receiptMoney = document.getElementById('receipt-money');

  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { tasks: 0, bytes: 0, moneyInr: 0 };
      const parsed = JSON.parse(raw);
      return {
        tasks: Number(parsed.tasks) || 0,
        bytes: Number(parsed.bytes) || 0,
        moneyInr: Number(parsed.moneyInr) || 0
      };
    } catch {
      return { tasks: 0, bytes: 0, moneyInr: 0 };
    }
  }

  let stats = loadStats();

  function renderStats() {
    topbarCount.textContent = String(stats.tasks);
    receiptTasks.textContent = String(stats.tasks);
    receiptBytes.textContent = formatBytesSummary(stats.bytes);
    receiptMoney.textContent = `₹${stats.moneyInr.toLocaleString('en-IN')}`;
  }

  function saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // Ignore storage errors in strict private browsing
    }
  }

  function setReceiptOpen(open) {
    receiptDrawer.hidden = !open;
    receiptToggle.setAttribute('aria-expanded', String(open));
  }

  receiptToggle.addEventListener('click', () => {
    setReceiptOpen(receiptDrawer.hidden);
  });

  receiptClose.addEventListener('click', () => setReceiptOpen(false));

  receiptReset.addEventListener('click', () => {
    stats = { tasks: 0, bytes: 0, moneyInr: 0 };
    saveStats();
    renderStats();
  });

  function recordCompletion({ bytesProcessed = 0, estimatedSavingsInr = 100, anchorEl = null }) {
    stats.tasks += 1;
    stats.bytes += bytesProcessed;
    stats.moneyInr += estimatedSavingsInr;
    saveStats();
    renderStats();

    if (anchorEl) {
      const rect = anchorEl.getBoundingClientRect();
      grid.triggerPulse(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
    } else {
      grid.triggerPulse();
    }

    if (window.gsap && !reducedMotion) {
      window.gsap.fromTo(
        topbarCount,
        { scale: 1.45, color: '#E84A27' },
        { scale: 1, color: '#1B1B19', duration: 0.45, ease: 'back.out(2)' }
      );
    }
  }

  renderStats();

  /* ------------------------------------------------------------------------
     2. Initialize All 4 Browser Micro-Tools
     ------------------------------------------------------------------------ */
  const pdfApi = initPdfTool(recordCompletion);
  const kbApi = initKbTool(recordCompletion);
  const exifApi = initExifTool(recordCompletion);
  initSignTool(recordCompletion);

  /* ------------------------------------------------------------------------
     3. Horizontal Sliding Workbench & Mechanical Paywall Clasp
     ------------------------------------------------------------------------ */
  const workbenchSection = document.getElementById('workbench');
  const workbenchTrack = document.getElementById('workbench-track');
  const drawerTabs = Array.from(document.querySelectorAll('.drawer-tab'));
  const drawerPanels = Array.from(document.querySelectorAll('.tool-drawer'));
  const claspBox = document.getElementById('paywall-clasp');
  const claspStatus = document.getElementById('clasp-status');
  const frustrationChips = Array.from(document.querySelectorAll('.frustration-chip'));

  function selectTool(toolKey, { scroll = false, unlockClasp = false } = {}) {
    const idx = TOOL_ORDER.indexOf(toolKey);
    if (idx === -1) return;

    workbenchTrack.style.transform = `translateX(-${idx * 25}%)`;

    drawerTabs.forEach((tab) => {
      const active = tab.dataset.tool === toolKey;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    drawerPanels.forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.tool === toolKey);
    });

    if (unlockClasp) {
      claspBox.classList.add('is-unlocked');
      claspStatus.textContent = `DRAWER ${TOOL_CODES[toolKey]} UNLOCKED`;
      const rect = claspBox.getBoundingClientRect();
      grid.triggerPulse(rect.left + rect.width * 0.5, rect.top + rect.height * 0.3);
    }

    if (scroll) {
      workbenchSection.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }

  drawerTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      selectTool(tab.dataset.tool);
    });

    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (index + dir + drawerTabs.length) % drawerTabs.length;
        const nextTab = drawerTabs[nextIdx];
        nextTab.focus();
        selectTool(nextTab.dataset.tool);
      }
    });
  });

  frustrationChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      selectTool(chip.dataset.targetTool, { scroll: true, unlockClasp: true });
    });
  });

  /* ------------------------------------------------------------------------
     4. Drop-Anywhere Smart File Router
     ------------------------------------------------------------------------ */
  const smartDropzone = document.getElementById('smart-dropzone');
  const smartInput = document.getElementById('smart-router-input');
  const dropCurtain = document.getElementById('global-drop-curtain');

  function routeDroppedFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const pdfs = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    const images = files.filter((f) => f.type.startsWith('image/'));

    if (pdfs.length) {
      pdfApi.receiveFiles(pdfs);
      selectTool('pdf', { scroll: true, unlockClasp: true });
    } else if (images.length) {
      kbApi.receiveFiles(images);
      exifApi.receiveFiles(images);
      selectTool('kb', { scroll: true, unlockClasp: true });
    }
  }

  smartInput.addEventListener('change', () => {
    routeDroppedFiles(smartInput.files);
    smartInput.value = '';
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    smartDropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      smartDropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    smartDropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      smartDropzone.classList.remove('is-dragover');
    });
  });

  smartDropzone.addEventListener('drop', (e) => {
    e.stopPropagation();
    routeDroppedFiles(e.dataTransfer?.files);
  });

  // Global window drop curtain (active anywhere outside individual tool wells)
  let dragDepth = 0;

  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    dragDepth += 1;
    if (!e.target.closest('.file-well')) {
      dropCurtain.classList.add('is-visible');
    }
  });

  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
    }
  });

  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dropCurtain.classList.remove('is-visible');
    }
  });

  window.addEventListener('drop', (e) => {
    dragDepth = 0;
    dropCurtain.classList.remove('is-visible');
    if (e.target.closest('.file-well') || e.target.closest('#smart-dropzone')) {
      return;
    }
    e.preventDefault();
    routeDroppedFiles(e.dataTransfer?.files);
  });

  /* ------------------------------------------------------------------------
     5. GSAP Kinetic Choreography (Respects Reduced Motion)
     ------------------------------------------------------------------------ */
  if (window.gsap && !reducedMotion) {
    const gsap = window.gsap;
    if (window.ScrollTrigger) {
      gsap.registerPlugin(window.ScrollTrigger);
    }

    gsap.from('.hero-title .line-inner', {
      yPercent: 110,
      duration: 0.85,
      stagger: 0.09,
      ease: 'power4.out',
      clearProps: 'transform'
    });

    gsap.from('#paywall-clasp', {
      y: 26,
      duration: 0.85,
      delay: 0.15,
      ease: 'power3.out',
      clearProps: 'transform'
    });

    if (window.ScrollTrigger) {
      gsap.from('.closing-inner', {
        y: 24,
        duration: 0.75,
        ease: 'power3.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.closing-band',
          start: 'top 84%',
          once: true
        }
      });
    }
  }
});
