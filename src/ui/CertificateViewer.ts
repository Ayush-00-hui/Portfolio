import { CREDENTIALS, type Credential } from '../data/credentials';

/**
 * Lazy-loaded Click-to-Load Certificate Exhibition Viewer.
 * Never fetched or instantiated during initial page load — dynamically imported only
 * when the visitor clicks an enabled `View Certificate` trigger.
 *
 * Security & Privacy note:
 * - Only approved, public-safe display copies placed under `public/certificates/` should be linked.
 * - Features: Fit-to-Window, Fit-Width, Actual Size (1:1), Zoom (+/-), Drag-to-Pan,
 *   Pinch-to-Zoom, Double-Click zoom, Prev/Next archive navigation (01 / 06),
 *   fullscreen toggle (when supported), Open Display Copy link, AbortController fetch
 *   cancellation, focus trapping, focus restoration, Escape/keyboard shortcuts, and
 *   exact scroll-position restoration.
 */
export class CertificateViewer {
  private backdrop: HTMLDivElement | null = null;
  private dialog: HTMLDivElement | null = null;
  private stageEl: HTMLDivElement | null = null;
  private titleEl: HTMLElement | null = null;
  private orgEl: HTMLElement | null = null;
  private zoomLabelEl: HTMLElement | null = null;
  private posIndicatorEl: HTMLElement | null = null;
  private pageIndicatorEl: HTMLElement | null = null;
  private pageControlsEl: HTMLElement | null = null;
  private fullscreenBtn: HTMLButtonElement | null = null;
  private openOriginalLink: HTMLAnchorElement | null = null;
  private closeBtn: HTMLButtonElement | null = null;

  private abortController: AbortController | null = null;
  private activeObjectUrl: string | null = null;
  private closeTimer: number | null = null;
  private activeAssetType: 'pdf' | 'image' = 'image';
  private currentIndex = 0;
  private zoom = 1;
  private naturalWidth = 0;
  private naturalHeight = 0;
  private pdfPage = 1;
  private previousFocus: HTMLElement | null = null;
  private savedScrollY = 0;
  private isOpen = false;

  // Drag-to-pan & pinch-to-zoom state
  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private panScrollLeft = 0;
  private panScrollTop = 0;
  private readonly activeTouches = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1;

  public async open(credential: Credential, triggerEl?: HTMLElement | null): Promise<void> {
    if (!credential.assetUrl) return;

    const idx = CREDENTIALS.findIndex((c) => c.id === credential.id);
    this.currentIndex = idx >= 0 ? idx : 0;

    if (!this.isOpen) {
      this.previousFocus = triggerEl ?? (document.activeElement as HTMLElement | null);
      this.lockScroll();
    }
    this.ensureDom();

    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }

    await this.loadCredentialAtCurrentIndex(credential);
  }

  private async loadCredentialAtCurrentIndex(explicitCred?: Credential): Promise<void> {
    const credential = explicitCred ?? CREDENTIALS[this.currentIndex];
    if (!credential?.assetUrl) return;

    this.zoom = 1;
    this.naturalWidth = 0;
    this.naturalHeight = 0;
    this.pdfPage = 1;
    this.activeAssetType =
      credential.assetType ??
      (credential.assetUrl.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image');

    if (this.titleEl) this.titleEl.textContent = credential.title;
    if (this.orgEl) {
      const parts = [credential.organization];
      if (credential.achievement) parts.push(credential.achievement);
      if (credential.trainingPeriod) parts.push(credential.trainingPeriod);
      if (credential.issuedAt) {
        parts.push(
          credential.dateLabel ? `${credential.dateLabel}: ${credential.issuedAt}` : credential.issuedAt
        );
      }
      if (credential.expiresAt) parts.push(`Valid until: ${credential.expiresAt}`);
      if (credential.redactedNotice) parts.push(credential.redactedNotice);
      this.orgEl.textContent = parts.join(' · ');
    }
    if (this.openOriginalLink) {
      this.openOriginalLink.href = credential.assetUrl;
    }
    if (this.pageControlsEl) {
      this.pageControlsEl.hidden = this.activeAssetType !== 'pdf';
    }
    this.updatePositionUI();
    this.updateZoomUI();
    this.updatePageUI();

    if (this.backdrop) {
      this.backdrop.hidden = false;
      requestAnimationFrame(() => {
        this.backdrop?.classList.add('is-open');
      });
    }
    if (!this.isOpen) {
      this.isOpen = true;
      this.closeBtn?.focus({ preventScroll: true });
    }

    await this.loadAsset(credential.assetUrl, this.activeAssetType);
  }

  private stepCredential(delta: number): void {
    if (CREDENTIALS.length <= 1) return;
    this.currentIndex = (this.currentIndex + delta + CREDENTIALS.length) % CREDENTIALS.length;
    void this.loadCredentialAtCurrentIndex();
  }

  private async loadAsset(assetUrl: string, assetType: 'pdf' | 'image'): Promise<void> {
    if (!this.stageEl) return;

    this.abortController?.abort();
    const ctrl = new AbortController();
    this.abortController = ctrl;

    this.revokeObjectUrl();
    this.stageEl.innerHTML = `
      <div class="cert-loading" role="status" aria-live="polite">
        <span class="cert-spinner" aria-hidden="true"></span>
        <span>Loading certificate document…</span>
      </div>
    `;

    try {
      const response = await fetch(assetUrl, { signal: ctrl.signal });
      if (!response.ok) {
        throw new Error(`Document request returned HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      const blob = await response.blob();
      if (ctrl.signal.aborted) return;

      if (blob.size === 0) {
        throw new Error('Certificate file is empty.');
      }
      if (contentType.includes('text/html') && assetType === 'pdf') {
        throw new Error('Certificate file not found at target path.');
      }

      const objectUrl = URL.createObjectURL(blob);
      this.activeObjectUrl = objectUrl;

      if (assetType === 'pdf') {
        this.renderPdf(objectUrl);
      } else {
        await this.renderImage(objectUrl, ctrl.signal);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError' || ctrl.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Unable to load certificate document.';
      if (this.stageEl) {
        this.stageEl.innerHTML = `
          <div class="cert-error" role="alert">
            <strong>Certificate could not be loaded</strong>
            <p>${escapeHtml(msg)}</p>
            <a href="${escapeHtml(assetUrl)}" target="_blank" rel="noopener noreferrer" class="btn-outline">Open Display Copy Path ↗</a>
          </div>
        `;
      }
    }
  }

  private renderImage(objectUrl: string, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.className = 'cert-image-doc';
      img.alt = this.titleEl?.textContent || 'Certificate document';
      img.draggable = false;

      img.onload = () => {
        if (signal.aborted || !this.stageEl) {
          resolve();
          return;
        }
        this.naturalWidth = img.naturalWidth || 1000;
        this.naturalHeight = img.naturalHeight || 720;

        const wrap = document.createElement('div');
        wrap.className = 'cert-canvas-pan';
        wrap.appendChild(img);
        this.stageEl.innerHTML = '';
        this.stageEl.appendChild(wrap);
        this.stageEl.scrollLeft = 0;
        this.stageEl.scrollTop = 0;
        this.applyZoomTransform();
        requestAnimationFrame(() => img.classList.add('is-loaded'));
        resolve();
      };

      img.onerror = () => {
        reject(new Error('Invalid or unsupported image certificate file.'));
      };
      img.src = objectUrl;
    });
  }

  private renderPdf(objectUrl: string): void {
    if (!this.stageEl) return;
    const zoomPct = Math.round(this.zoom * 100);
    const frame = document.createElement('iframe');
    frame.className = 'cert-pdf-frame';
    frame.title = this.titleEl?.textContent || 'PDF Certificate Viewer';
    frame.src = `${objectUrl}#page=${this.pdfPage}&zoom=${zoomPct}`;

    this.stageEl.innerHTML = '';
    this.stageEl.appendChild(frame);
    requestAnimationFrame(() => frame.classList.add('is-loaded'));
  }

  private adjustZoom(delta: number): void {
    this.setZoom(this.zoom + delta);
  }

  private setZoom(nextZoom: number): void {
    this.zoom = Math.min(3.0, Math.max(0.55, Number(nextZoom.toFixed(2))));
    this.applyZoomTransform();
    this.updateZoomUI();
    if (this.activeAssetType === 'pdf' && this.activeObjectUrl) {
      this.renderPdf(this.activeObjectUrl);
    }
  }

  private resetZoom(): void {
    this.setZoom(1);
    if (this.stageEl) {
      this.stageEl.scrollLeft = 0;
      this.stageEl.scrollTop = 0;
    }
  }

  private fitWidthZoom(): void {
    if (!this.stageEl || this.naturalWidth <= 0) {
      this.setZoom(1.4);
      return;
    }
    const baseFit = this.computeBaseFitScale();
    const targetScale = (this.stageEl.clientWidth - 36) / this.naturalWidth;
    const nextZoom = targetScale / Math.max(0.1, baseFit);
    this.setZoom(Math.max(1.0, nextZoom));
  }

  private actualSizeZoom(): void {
    if (!this.stageEl || this.naturalWidth <= 0) {
      this.setZoom(1.75);
      return;
    }
    const baseFit = this.computeBaseFitScale();
    this.setZoom(1 / Math.max(0.1, baseFit));
  }

  private computeBaseFitScale(): number {
    if (!this.stageEl || this.naturalWidth <= 0 || this.naturalHeight <= 0) return 1;
    const availW = Math.max(240, this.stageEl.clientWidth - 32);
    const availH = Math.max(220, this.stageEl.clientHeight - 32);
    return Math.min(1, availW / this.naturalWidth, availH / this.naturalHeight);
  }

  private changePdfPage(delta: number): void {
    if (this.activeAssetType !== 'pdf' || !this.activeObjectUrl) return;
    this.pdfPage = Math.max(1, this.pdfPage + delta);
    this.updatePageUI();
    this.renderPdf(this.activeObjectUrl);
  }

  private applyZoomTransform(): void {
    const img = this.stageEl?.querySelector<HTMLImageElement>('.cert-image-doc');
    if (img && this.naturalWidth > 0 && this.naturalHeight > 0) {
      const baseFit = this.computeBaseFitScale();
      const targetW = Math.round(this.naturalWidth * baseFit * this.zoom);
      const targetH = Math.round(this.naturalHeight * baseFit * this.zoom);
      img.style.width = `${targetW}px`;
      img.style.height = `${targetH}px`;
      img.style.maxWidth = 'none';
      img.style.maxHeight = 'none';
      img.style.transform = 'none';
      this.stageEl?.classList.toggle('is-zoomed', this.zoom > 1.04);
    } else if (img) {
      img.style.transform = `scale(${this.zoom})`;
    }
  }

  private updatePositionUI(): void {
    if (this.posIndicatorEl) {
      const idxStr = String(this.currentIndex + 1).padStart(2, '0');
      const totalStr = String(CREDENTIALS.length).padStart(2, '0');
      this.posIndicatorEl.textContent = `${idxStr} / ${totalStr}`;
    }
  }

  private updateZoomUI(): void {
    if (this.zoomLabelEl) {
      this.zoomLabelEl.textContent = `${Math.round(this.zoom * 100)}%`;
    }
  }

  private updatePageUI(): void {
    if (this.pageIndicatorEl) {
      this.pageIndicatorEl.textContent = `Page ${this.pdfPage}`;
    }
  }

  private toggleFullscreen(): void {
    if (!this.dialog) return;
    if (!document.fullscreenElement) {
      this.dialog.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  public close(restore = true): void {
    this.abortController?.abort();
    this.abortController = null;

    if (document.fullscreenElement === this.dialog) {
      document.exitFullscreen?.().catch(() => {});
    }

    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.isOpen = false;
    if (restore) {
      this.unlockScroll();
      this.previousFocus?.focus({ preventScroll: true });
      this.previousFocus = null;
    }

    const finishClose = () => {
      this.closeTimer = null;
      if (this.backdrop) {
        this.backdrop.hidden = true;
      }
      if (this.stageEl) {
        this.stageEl.innerHTML = '';
      }
      this.revokeObjectUrl();
    };

    if (this.backdrop) {
      this.backdrop.classList.remove('is-open');
    }

    if (!restore || reducedMotion || !this.backdrop) {
      finishClose();
      return;
    }

    this.closeTimer = window.setTimeout(finishClose, 200);
  }

  private revokeObjectUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  private lockScroll(): void {
    if (document.body.dataset.certScrollLocked === '1') return;
    this.savedScrollY = window.scrollY;
    document.body.dataset.certScrollLocked = '1';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${this.savedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
  }

  private unlockScroll(): void {
    if (document.body.dataset.certScrollLocked !== '1') return;
    delete document.body.dataset.certScrollLocked;
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    window.scrollTo({ top: this.savedScrollY, behavior: 'instant' as ScrollBehavior });
  }

  private ensureDom(): void {
    if (this.backdrop) return;

    const backdrop = document.createElement('div');
    backdrop.className = 'cert-modal-backdrop';
    backdrop.id = 'cert-modal-backdrop';
    backdrop.hidden = true;

    backdrop.innerHTML = `
      <div class="cert-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="cert-modal-title">
        <div class="cert-modal-head">
          <div class="cert-modal-meta">
            <h3 id="cert-modal-title">Certificate</h3>
            <span id="cert-modal-org" class="cert-modal-org"></span>
          </div>
          <div class="cert-modal-toolbar">
            <div class="cert-nav-controls" aria-label="Archive navigation">
              <button type="button" class="pill-btn" data-cert-action="prev-cert" id="cert-prev-btn" aria-label="Previous certificate">‹</button>
              <span class="cert-toolbar-val" id="cert-pos-val">01 / 06</span>
              <button type="button" class="pill-btn" data-cert-action="next-cert" id="cert-next-btn" aria-label="Next certificate">›</button>
            </div>
            <div class="cert-page-controls" id="cert-page-controls" hidden>
              <button type="button" class="pill-btn" data-cert-action="prev-page" aria-label="Previous page">‹</button>
              <span class="cert-toolbar-val" id="cert-page-val">Page 1</span>
              <button type="button" class="pill-btn" data-cert-action="next-page" aria-label="Next page">›</button>
            </div>
            <button type="button" class="pill-btn" data-cert-action="zoom-out" aria-label="Zoom out">−</button>
            <span class="cert-toolbar-val" id="cert-zoom-val">100%</span>
            <button type="button" class="pill-btn" data-cert-action="zoom-in" aria-label="Zoom in">+</button>
            <button type="button" class="pill-btn" data-cert-action="zoom-reset" title="Fit to window (0)">Fit</button>
            <button type="button" class="pill-btn" data-cert-action="fit-width" title="Fit width (W)">Width</button>
            <button type="button" class="pill-btn" data-cert-action="actual-size" title="Actual size 1:1 (1)">1:1</button>
            <button type="button" class="pill-btn" data-cert-action="fullscreen" id="cert-fullscreen-btn" aria-label="Toggle fullscreen">⛶</button>
            <a href="#" target="_blank" rel="noopener noreferrer" class="pill-btn cert-open-orig" id="cert-open-original">Open Display Copy ↗</a>
            <button type="button" class="pill-btn" data-cert-action="close" id="cert-close-btn">Close ✕</button>
          </div>
        </div>
        <div class="cert-modal-stage" id="cert-modal-stage"></div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.close();
        return;
      }
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-cert-action]');
      const action = btn?.getAttribute('data-cert-action');
      if (action === 'close') this.close();
      else if (action === 'prev-cert') this.stepCredential(-1);
      else if (action === 'next-cert') this.stepCredential(1);
      else if (action === 'zoom-in') this.adjustZoom(0.25);
      else if (action === 'zoom-out') this.adjustZoom(-0.25);
      else if (action === 'zoom-reset') this.resetZoom();
      else if (action === 'fit-width') this.fitWidthZoom();
      else if (action === 'actual-size') this.actualSizeZoom();
      else if (action === 'prev-page') this.changePdfPage(-1);
      else if (action === 'next-page') this.changePdfPage(1);
      else if (action === 'fullscreen') this.toggleFullscreen();
    });

    backdrop.addEventListener('keydown', this.handleKeyDown);
    document.body.appendChild(backdrop);

    this.backdrop = backdrop;
    this.dialog = backdrop.querySelector('.cert-modal-dialog');
    this.stageEl = backdrop.querySelector('#cert-modal-stage');
    this.titleEl = backdrop.querySelector('#cert-modal-title');
    this.orgEl = backdrop.querySelector('#cert-modal-org');
    this.zoomLabelEl = backdrop.querySelector('#cert-zoom-val');
    this.posIndicatorEl = backdrop.querySelector('#cert-pos-val');
    this.pageIndicatorEl = backdrop.querySelector('#cert-page-val');
    this.pageControlsEl = backdrop.querySelector('#cert-page-controls');
    this.fullscreenBtn = backdrop.querySelector('#cert-fullscreen-btn');
    this.openOriginalLink = backdrop.querySelector('#cert-open-original');
    this.closeBtn = backdrop.querySelector('#cert-close-btn');

    if (this.fullscreenBtn && (!this.dialog?.requestFullscreen || !document.fullscreenEnabled)) {
      this.fullscreenBtn.hidden = true;
    }

    this.stageEl?.addEventListener('dblclick', () => {
      if (this.activeAssetType !== 'image') return;
      if (this.zoom > 1.15) this.resetZoom();
      else this.setZoom(1.75);
    });

    this.stageEl?.addEventListener('pointerdown', (e) => {
      if (!this.stageEl || this.activeAssetType !== 'image') return;
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 2) {
        const pts = Array.from(this.activeTouches.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartZoom = this.zoom;
        this.isPanning = false;
        return;
      }
      if (this.zoom > 1.04) {
        this.isPanning = true;
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
        this.panScrollLeft = this.stageEl.scrollLeft;
        this.panScrollTop = this.stageEl.scrollTop;
        this.stageEl.classList.add('is-panning');
      }
    });

    this.stageEl?.addEventListener('pointermove', (e) => {
      if (!this.stageEl) return;
      if (this.activeTouches.has(e.pointerId)) {
        this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (this.activeTouches.size === 2 && this.pinchStartDist > 10) {
        const pts = Array.from(this.activeTouches.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.setZoom(this.pinchStartZoom * (dist / this.pinchStartDist));
        return;
      }
      if (this.isPanning) {
        this.stageEl.scrollLeft = this.panScrollLeft - (e.clientX - this.panStartX);
        this.stageEl.scrollTop = this.panScrollTop - (e.clientY - this.panStartY);
      }
    });

    const stopPan = (e: PointerEvent) => {
      this.activeTouches.delete(e.pointerId);
      if (this.activeTouches.size < 2) this.pinchStartDist = 0;
      this.isPanning = false;
      this.stageEl?.classList.remove('is-panning');
    };
    this.stageEl?.addEventListener('pointerup', stopPan);
    this.stageEl?.addEventListener('pointercancel', stopPan);
    this.stageEl?.addEventListener('pointerleave', stopPan);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      this.adjustZoom(0.25);
      return;
    }
    if (e.key === '-') {
      e.preventDefault();
      this.adjustZoom(-0.25);
      return;
    }
    if (e.key === '0') {
      e.preventDefault();
      this.resetZoom();
      return;
    }
    if (e.key === '1') {
      e.preventDefault();
      this.actualSizeZoom();
      return;
    }
    if (e.key.toLowerCase() === 'w') {
      e.preventDefault();
      this.fitWidthZoom();
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.stepCredential(-1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.stepCredential(1);
      return;
    }
    if (e.key.toLowerCase() === 'f' && this.fullscreenBtn && !this.fullscreenBtn.hidden) {
      e.preventDefault();
      this.toggleFullscreen();
      return;
    }
    if (e.key !== 'Tab' || !this.dialog) return;

    const focusables = Array.from(
      this.dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hidden && el.offsetParent !== null);

    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  public dispose(): void {
    this.close(false);
    this.unlockScroll();
    this.backdrop?.removeEventListener('keydown', this.handleKeyDown);
    this.backdrop?.remove();
    this.backdrop = null;
    this.dialog = null;
    this.stageEl = null;
  }
}

let sharedViewer: CertificateViewer | null = null;

export function getCertificateViewer(): CertificateViewer {
  if (!sharedViewer) {
    sharedViewer = new CertificateViewer();
  }
  return sharedViewer;
}

export function disposeCertificateViewer(): void {
  sharedViewer?.dispose();
  sharedViewer = null;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
