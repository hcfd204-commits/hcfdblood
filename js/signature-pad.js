/* ==========================================================================
   平板/手機高解析電子簽名板（支援觸控、觸控筆、滑鼠 + 遠端簽名整合）
   ========================================================================== */

(function () {
  let activeKey = null;
  let activeLabel = '';
  let onSavedCallback = null;
  let canvas = null;
  let ctx = null;
  let drawing = false;
  let hasStroke = false;
  let lastPt = null;

  function setupCanvas() {
    canvas = document.getElementById('signature-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(rect.width, 300) * dpr;
    canvas.height = Math.max(rect.height, 220) * dpr;
    ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#0f172a';
    hasStroke = false;
  }

  function getPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  function bindCanvasEvents() {
    canvas = document.getElementById('signature-canvas');
    if (!canvas || canvas.dataset.bound) return;
    canvas.dataset.bound = '1';

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      drawing = true;
      lastPt = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(lastPt.x + 0.1, lastPt.y + 0.1);
      ctx.stroke();
      hasStroke = true;
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const pt = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPt = pt;
      hasStroke = true;
    });

    const endDraw = (e) => {
      if (!drawing) return;
      drawing = false;
      lastPt = null;
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    };

    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);
  }

  function openModal(sigKey, label, callback) {
    activeKey = sigKey;
    activeLabel = label || '電子簽名';
    onSavedCallback = callback || null;

    const modal = document.getElementById('signature-modal');
    const titleEl = document.getElementById('sig-modal-title');
    if (titleEl) titleEl.textContent = `電子簽名：${activeLabel}`;
    modal.classList.add('open');

    requestAnimationFrame(() => {
      setupCanvas();
      bindCanvasEvents();
    });
  }

  function closeModal() {
    const modal = document.getElementById('signature-modal');
    if (modal) modal.classList.remove('open');
    activeKey = null;
    onSavedCallback = null;
  }

  function clearCanvas() {
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    hasStroke = false;
  }

  function confirmSignature() {
    if (!hasStroke) {
      window.showToast('請先在簽名區手寫簽名後再確認', 'warning');
      return;
    }
    // 壓縮輸出為輕量清晰的 520x200 PNG，兼顧雙機即時同步速度與 PDF 列印清晰度
    const compact = document.createElement('canvas');
    compact.width = 520;
    compact.height = 200;
    compact.getContext('2d').drawImage(canvas, 0, 0, compact.width, compact.height);
    const dataUrl = compact.toDataURL('image/png');
    const payload = {
      dataUrl,
      signedAt: AppState.getNowDateTimeLocal().replace('T', ' '),
      viaRemote: false
    };
    if (activeKey) {
      AppState.setSignature(activeKey, payload);
    }
    if (typeof onSavedCallback === 'function') {
      onSavedCallback(payload);
    }
    closeModal();
    window.showToast(`已完成簽署：${activeLabel}`, 'success');
  }

  // 渲染通用簽名欄 HTML（支援選配遠端簽名按鈕與背景等待狀態）
  function renderSlotHtml({ key, label, hint, allowRemote, remoteRole }) {
    const sig = AppState.getSignature(key);
    const pendingRemote = !sig && AppState.get().remoteSessions && AppState.get().remoteSessions[key];
    const signedClass = sig ? 'signed' : '';
    const statusText = sig
      ? sig.viaRemote
        ? '遠端已簽'
        : '已簽名'
      : pendingRemote
        ? '⏳ 等待遠端簽名'
        : '尚未簽署';
    const previewHtml = sig
      ? `<img src="${sig.dataUrl}" alt="${label}">`
      : pendingRemote
        ? `<span class="sig-placeholder" style="color:var(--blue);font-weight:600;">⏳ 已發出遠端連結，等待醫師簽署中（或點擊直接現場簽）</span>`
        : `<span class="sig-placeholder">✍️ ${hint || '點擊開啟手寫簽名板'}</span>`;

    let remoteBtns = '';
    if (allowRemote && !sig) {
      if (pendingRemote) {
        remoteBtns = `
          <button type="button" class="btn btn-sm btn-emerald" data-sync-remote="${key}">🔄 立即同步簽名</button>
          <button type="button" class="btn btn-sm btn-outline" data-reopen-remote="${key}">🔗 查看連結</button>
        `;
      } else {
        remoteBtns = `<button type="button" class="btn btn-sm btn-blue" data-remote-sign="${key}" data-remote-label="${label}" data-remote-role="${remoteRole || 'md'}">🔗 產生遠端簽名連結</button>`;
      }
    }

    const clearBtn = sig
      ? `<button type="button" class="btn btn-sm btn-danger-outline" data-clear-sig="${key}">清除</button>`
      : '';

    return `
      <div class="sig-box ${signedClass}" data-sig-box="${key}">
        <div class="sig-box-head">
          <span class="sig-box-label">${label}</span>
          <span class="sig-status">${statusText}</span>
        </div>
        <div class="sig-preview" data-open-sig="${key}" data-sig-label="${label}">
          ${previewHtml}
        </div>
        <div class="sig-box-footer">
          <span class="sig-time">${sig ? `簽署時間：${sig.signedAt}` : pendingRemote ? `連結建立：${pendingRemote.createdAt}` : '支援手指 / 觸控筆簽署'}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${remoteBtns}
            ${clearBtn}
          </div>
        </div>
      </div>
    `;
  }

  // 全域事件代理
  document.addEventListener('click', (e) => {
    const openEl = e.target.closest('[data-open-sig]');
    if (openEl) {
      openModal(openEl.dataset.openSig, openEl.dataset.sigLabel);
      return;
    }
    const clearEl = e.target.closest('[data-clear-sig]');
    if (clearEl) {
      AppState.setSignature(clearEl.dataset.clearSig, null);
      window.showToast('已清除該簽名', 'warning');
      return;
    }
    if (e.target.id === 'btn-sig-clear') clearCanvas();
    if (e.target.id === 'btn-sig-cancel' || e.target.id === 'btn-sig-close') closeModal();
    if (e.target.id === 'btn-sig-confirm') confirmSignature();
  });

  window.SignaturePadUI = {
    openModal,
    closeModal,
    clearCanvas,
    renderSlotHtml
  };
})();
