/* ==========================================================================
   雲端歸檔（Google Drive PDF 儲存 + Google Sheets 紀錄）與遠端簽名連結模組
   透過 Google Apps Script Web App 運作，支援 GitHub Pages 純前端部署
   ========================================================================== */

(function () {
  let activePollTimer = null;
  let activeRemoteMeta = null;

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function postToGas(gasUrl, payload) {
    // 使用 text/plain 避免 GAS CORS OPTIONS preflight 失敗
    const res = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (_) {
      throw new Error('雲端回傳格式異常，請確認 GAS 已正確部署為「所有人可存取」');
    }
  }

  function updateCloudPill() {
    const pill = document.getElementById('cloud-status-pill');
    if (!pill) return;
    const url = AppState.getCloudUrl();
    if (url) {
      pill.classList.add('connected');
      pill.innerHTML = '<span class="dot"></span> 雲端已連線';
    } else {
      pill.classList.remove('connected');
      pill.innerHTML = '<span class="dot"></span> 本機模式';
    }
  }

  /* -------------------- 一鍵上傳完整 PDF 至 Google Drive -------------------- */
  async function uploadFullPdfToCloud() {
    const gasUrl = AppState.getCloudUrl();
    if (!gasUrl) {
      window.showToast('雲端歸檔網址尚未於後台（js/config.js）設定，請聯繫系統管理員', 'warning');
      return;
    }

    const s = AppState.get();
    try {
      window.showToast('步驟 1/2：正在產生完整填妥之 6 頁 A4 PDF（含簽名）…', 'info');
      const { fileName, pdfBase64 } = await window.PDFGenerator.buildFullPdfBase64();

      window.showToast('步驟 2/2：正在上傳 PDF 至 Google 雲端硬碟並寫入備查總表…', 'info');
      const resp = await postToGas(gasUrl, {
        action: 'archiveCase',
        fileName,
        pdfBase64,
        caseMeta: {
          caseNo: s.shared.caseNo || '未填案號',
          date: s.shared.date,
          dispatchUnit: s.shared.dispatchUnit,
          pickupUnit: s.shared.pickupUnit,
          supplyHospital: s.shared.supplyHospital,
          receiveHospital: s.shared.receiveHospital,
          medicalDirector: s.shared.medicalDirector,
          sceneEmtp: s.shared.sceneEmtp,
          patientName: s.shared.patientName,
          barcode1: s.form6.barcode1,
          barcode2: s.form6.barcode2,
          totalVolumeMl: s.form4.totalVolumeMl,
          hasReaction: s.form5.hasReaction === 'yes' ? '是' : '否'
        }
      });

      if (!resp || !resp.ok) {
        throw new Error((resp && resp.error) || '雲端儲存失敗');
      }

      const driveLink = resp.fileUrl || '';
      const resultEl = document.getElementById('cloud-upload-result');
      if (resultEl && driveLink) {
        resultEl.innerHTML = `
          <div class="alert alert-success" style="margin-bottom:0;">
            <div class="alert-title">✅ 已成功歸檔至雲端硬碟！</div>
            <div>檔名：<strong>${fileName}</strong></div>
            <div style="margin-top:6px;"><a href="${driveLink}" target="_blank" rel="noopener" class="btn btn-sm btn-emerald">📂 開啟雲端 PDF 檔案</a></div>
          </div>`;
      }
      window.showToast('已成功將完整 PDF 上傳至 Google 雲端硬碟並完成備查登錄！', 'success');
    } catch (err) {
      console.error(err);
      window.showToast(`雲端歸檔失敗：${err.message}`, 'error');
    }
  }

  /* -------------------- 線上醫導遠端簽名連結產生與輪詢 -------------------- */
  async function openRemoteSignModal(sigKey, label, role) {
    const gasUrl = AppState.getCloudUrl();
    if (!gasUrl) {
      window.showToast('遠端簽名功能需先於後台（js/config.js）設定雲端網址，請聯繫系統管理員', 'warning');
      return;
    }

    const s = AppState.get();
    const sessionId = 'SIG-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const pre = s.form4.vitals.pre;
    const summary = {
      caseNo: s.shared.caseNo || '未填案號',
      date: s.shared.date,
      dispatchUnit: s.shared.dispatchUnit || '未填',
      supplyHospital: s.shared.supplyHospital || '未填',
      receiveHospital: s.shared.receiveHospital || '未填',
      medicalDirector: s.shared.medicalDirector || '線上醫療指導醫師',
      patientName: s.shared.patientName || '未詳',
      patientGenderAge: `${s.shared.patientGender || '不詳'} / ${s.shared.patientAge ? s.shared.patientAge + '歲' : '年齡不詳'}`,
      vitals: `BP ${pre.sbp || '--'}/${pre.dbp || '--'}、HR ${pre.hr || '--'}、SpO2 ${pre.spo2 || '--'}%`,
      barcodes: [s.form6.barcode1, s.form6.barcode2].filter(Boolean).join(' / ') || '尚未登錄',
      signTargetLabel: label,
      role
    };

    try {
      window.showToast('正在建立一次性遠端簽名連結…', 'info');
      const resp = await postToGas(gasUrl, {
        action: 'createSignSession',
        sessionId,
        sigKey,
        summary
      });
      if (!resp || !resp.ok) throw new Error((resp && resp.error) || '建立遠端簽名工作階段失敗');

      const baseUrl = window.location.origin + window.location.pathname;
      const remoteUrl = `${baseUrl}?signSession=${encodeURIComponent(sessionId)}&gas=${encodeURIComponent(gasUrl)}&sigKey=${encodeURIComponent(sigKey)}`;

      activeRemoteMeta = { sessionId, gasUrl, sigKey, label };
      document.getElementById('remote-link-title').textContent = `遠端簽名連結：${label}`;
      document.getElementById('remote-link-url').value = remoteUrl;
      document.getElementById('remote-poll-status').textContent = '⏳ 等待對方於手機開啟連結並完成簽署（每 4 秒自動同步）…';
      document.getElementById('remote-link-modal').classList.add('open');

      startPollingRemoteSignature();
    } catch (err) {
      window.showToast(`無法產生遠端連結：${err.message}`, 'error');
    }
  }

  async function checkRemoteSignatureOnce() {
    if (!activeRemoteMeta) return;
    const { sessionId, gasUrl, sigKey, label } = activeRemoteMeta;
    try {
      const resp = await postToGas(gasUrl, { action: 'getSignSession', sessionId });
      if (resp && resp.ok && resp.signed && resp.signatureDataUrl) {
        AppState.setSignature(sigKey, {
          dataUrl: resp.signatureDataUrl,
          signedAt: resp.signedAt || AppState.getNowDateTimeLocal().replace('T', ' '),
          signerName: resp.signerName || '',
          viaRemote: true
        });
        stopPollingRemoteSignature();
        document.getElementById('remote-link-modal').classList.remove('open');
        window.showToast(`✅ 已收到遠端簽名並自動回填：${label}`, 'success');
      }
    } catch (_) {
      // 網路暫時波動時靜默等待下次輪詢
    }
  }

  function startPollingRemoteSignature() {
    stopPollingRemoteSignature();
    activePollTimer = setInterval(checkRemoteSignatureOnce, 4000);
  }

  function stopPollingRemoteSignature() {
    if (activePollTimer) {
      clearInterval(activePollTimer);
      activePollTimer = null;
    }
  }

  /* -------------------- 遠端簽署端介面（醫師從 LINE 點開連結時顯示） -------------------- */
  async function initRemoteSignerPageIfPresent() {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('signSession');
    const gasUrl = params.get('gas');
    if (!sessionId || !gasUrl) return false;

    document.getElementById('main-app-shell').style.display = 'none';
    const remoteRoot = document.getElementById('remote-sign-app');
    remoteRoot.style.display = 'block';
    remoteRoot.innerHTML = `
      <div class="remote-sign-shell">
        <div class="card">
          <div class="card-header" style="background:var(--primary);color:#fff;">
            <h2 class="card-title" style="color:#fff;">🩸 新竹市消防局 到院前緊急輸血遠端授權簽署</h2>
          </div>
          <div class="card-body" id="remote-signer-body">
            <div class="alert alert-info">正在向雲端載入案件資訊，請稍候…</div>
          </div>
        </div>
      </div>
    `;

    try {
      const resp = await postToGas(gasUrl, { action: 'getSignSession', sessionId });
      if (!resp || !resp.ok || !resp.summary) {
        throw new Error((resp && resp.error) || '找不到此簽名連結或連結已逾期');
      }
      const sum = resp.summary;
      const bodyEl = document.getElementById('remote-signer-body');

      if (resp.signed) {
        bodyEl.innerHTML = `
          <div class="alert alert-success">
            <div class="alert-title">✅ 本筆遠端授權已完成簽署</div>
            簽署時間：${resp.signedAt || '已完成'}。您可關閉此頁面，現場救護人員平板將自動同步。
          </div>`;
        return true;
      }

      bodyEl.innerHTML = `
        <div class="alert alert-warning">
          <div class="alert-title">簽署項目：${esc(sum.signTargetLabel)}</div>
          <div>案號：<strong>${esc(sum.caseNo)}</strong>｜日期：${esc(sum.date)}｜分隊：${esc(sum.dispatchUnit)}</div>
          <div>供血醫院：${esc(sum.supplyHospital)} → 受血醫院：${esc(sum.receiveHospital)}</div>
          <div>傷患：${esc(sum.patientName)}（${esc(sum.patientGenderAge)}）</div>
          <div>生命徵象：${esc(sum.vitals)}</div>
          <div>血品規格：O+ LPR E(-)c(-)｜血袋條碼：${esc(sum.barcodes)}</div>
        </div>

        <div class="field mb-12">
          <label>簽署醫師姓名</label>
          <input type="text" id="remote-signer-name" value="${esc(sum.medicalDirector || '')}" placeholder="請輸入醫師姓名">
        </div>

        <div class="field mb-12">
          <label>請於下方空白框內手寫簽名（支援手指/觸控筆）</label>
          <div class="sig-canvas-wrap">
            <canvas id="remote-sig-canvas" style="display:block;width:100%;height:240px;touch-action:none;"></canvas>
            <div class="sig-guide-line"></div>
          </div>
        </div>

        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline" id="btn-remote-clear">清除重寫</button>
          <button type="button" class="btn btn-primary btn-lg" id="btn-remote-submit">✅ 確認授權並送出簽名</button>
        </div>
      `;

      // 初始化遠端簽名畫布
      const cvs = document.getElementById('remote-sig-canvas');
      const rect = cvs.getBoundingClientRect();
      const dpr = Math.max(window.devicePixelRatio || 1, 2);
      cvs.width = Math.max(rect.width, 300) * dpr;
      cvs.height = 240 * dpr;
      const cctx = cvs.getContext('2d');
      cctx.scale(dpr, dpr);
      cctx.lineCap = 'round';
      cctx.lineJoin = 'round';
      cctx.lineWidth = 2.8;
      cctx.strokeStyle = '#0f172a';

      let isDrawing = false;
      let hasInk = false;
      let last = null;
      const pt = (ev) => {
        const r = cvs.getBoundingClientRect();
        return { x: ev.clientX - r.left, y: ev.clientY - r.top };
      };
      cvs.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        cvs.setPointerCapture(ev.pointerId);
        isDrawing = true;
        hasInk = true;
        last = pt(ev);
        cctx.beginPath();
        cctx.moveTo(last.x, last.y);
        cctx.lineTo(last.x + 0.1, last.y + 0.1);
        cctx.stroke();
      });
      cvs.addEventListener('pointermove', (ev) => {
        if (!isDrawing) return;
        ev.preventDefault();
        const cur = pt(ev);
        cctx.beginPath();
        cctx.moveTo(last.x, last.y);
        cctx.lineTo(cur.x, cur.y);
        cctx.stroke();
        last = cur;
      });
      const stop = () => { isDrawing = false; };
      cvs.addEventListener('pointerup', stop);
      cvs.addEventListener('pointercancel', stop);

      document.getElementById('btn-remote-clear').addEventListener('click', () => {
        cctx.save();
        cctx.setTransform(1, 0, 0, 1, 0, 0);
        cctx.clearRect(0, 0, cvs.width, cvs.height);
        cctx.restore();
        hasInk = false;
      });

      document.getElementById('btn-remote-submit').addEventListener('click', async () => {
        if (!hasInk) {
          alert('請先在畫布上手寫簽名後再送出');
          return;
        }
        const submitBtn = document.getElementById('btn-remote-submit');
        submitBtn.disabled = true;
        submitBtn.textContent = '傳送中…';
        try {
          const dataUrl = cvs.toDataURL('image/png');
          const signerName = document.getElementById('remote-signer-name').value.trim();
          const res = await postToGas(gasUrl, {
            action: 'submitSignature',
            sessionId,
            signerName,
            signatureDataUrl: dataUrl
          });
          if (!res || !res.ok) throw new Error((res && res.error) || '送出失敗');
          bodyEl.innerHTML = `
            <div class="alert alert-success">
              <div class="alert-title">✅ 遠端授權簽名已成功回傳！</div>
              <div>感謝您，現場救護人員的平板將自動帶入您的簽名。您現在可以安全關閉此網頁。</div>
            </div>`;
        } catch (err) {
          alert('送出失敗：' + err.message);
          submitBtn.disabled = false;
          submitBtn.textContent = '✅ 確認授權並送出簽名';
        }
      });
    } catch (err) {
      document.getElementById('remote-signer-body').innerHTML = `
        <div class="alert alert-danger">
          <div class="alert-title">無法載入遠端簽名工作階段</div>
          <div>${esc(err.message)}</div>
        </div>`;
    }
    return true;
  }

  // 事件綁定
  document.addEventListener('click', (e) => {
    const remoteBtn = e.target.closest('[data-remote-sign]');
    if (remoteBtn) {
      openRemoteSignModal(
        remoteBtn.dataset.remoteSign,
        remoteBtn.dataset.remoteLabel,
        remoteBtn.dataset.remoteRole
      );
      return;
    }
    if (e.target.id === 'btn-upload-cloud') uploadFullPdfToCloud();

    if (e.target.id === 'btn-copy-remote-url') {
      const inp = document.getElementById('remote-link-url');
      if (inp) {
        navigator.clipboard.writeText(inp.value).then(() =>
          window.showToast('已複製遠端簽名連結，可直接貼至 LINE 傳給醫療指導醫師！', 'success')
        );
      }
    }
    if (e.target.id === 'btn-check-remote-now') {
      checkRemoteSignatureOnce();
      window.showToast('已向雲端檢查遠端簽名狀態', 'info');
    }
    if (e.target.id === 'btn-close-remote-modal') {
      stopPollingRemoteSignature();
      document.getElementById('remote-link-modal').classList.remove('open');
    }
  });

  window.CloudSync = {
    updateCloudPill,
    uploadFullPdfToCloud,
    initRemoteSignerPageIfPresent
  };
})();
