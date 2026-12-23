/* ==========================================================================
   雲端歸檔（Google Drive PDF）、遠端簽名連結 與 同案號雙軌即時協作同步模組
   支援：自動背景同步（變更防抖 + 每 5 秒）與 手動一鍵即時同步 兩者兼具
   ========================================================================== */

(function () {
  let bgPollTimer = null;
  let activeModalSigKey = null;

  // 同案號雙軌協作狀態
  let collabPollTimer = null;
  let collabDebounceTimer = null;
  let collabSyncInFlight = false;
  let collabNeedsRetry = false;

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function postToGas(gasUrl, payload) {
    const res = await fetch(gasUrl, {
      method: 'POST',
      redirect: 'follow',
      cache: 'no-store',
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

  function exportCompactSignature(sourceCanvas) {
    const out = document.createElement('canvas');
    out.width = 520;
    out.height = 200;
    const octx = out.getContext('2d');
    octx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }

  function copyTextToClipboard(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => window.showToast(okMsg, 'success'),
        () => fallbackCopy(text, okMsg)
      );
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      window.showToast(okMsg, 'success');
    } catch (_) {
      window.showToast('複製失敗，請手動複製網址', 'warning');
    }
    ta.remove();
  }

  function updateCloudPill() {
    const pill = document.getElementById('cloud-status-pill');
    if (!pill) return;
    const url = AppState.getCloudUrl();
    const meta = AppState.getSyncMeta();
    if (url && meta.activeCaseNo) {
      pill.classList.add('connected');
      pill.innerHTML = `<span class="dot"></span> 雙軌同步中`;
    } else if (url) {
      pill.classList.add('connected');
      pill.innerHTML = '<span class="dot"></span> 雲端已連線';
    } else {
      pill.classList.remove('connected');
      pill.innerHTML = '<span class="dot"></span> 本機模式';
    }
  }

  /* ==================== 同案號雙軌協作同步 UI 與核心邏輯 ==================== */
  function renderCollabStatusBar() {
    const bar = document.getElementById('collab-sync-bar');
    const headPill = document.getElementById('chip-collab');
    const meta = AppState.getSyncMeta();
    const active = Boolean(meta.activeCaseNo);
    const shortTime = meta.lastSyncedAt ? String(meta.lastSyncedAt).slice(-8) : '';

    updateCloudPill();

    if (headPill) {
      if (active) {
        headPill.style.display = 'inline-flex';
        headPill.className = 'summary-chip collab-active';
        headPill.textContent = collabSyncInFlight
          ? '🔄 同步中…'
          : `🟢 雙軌同步${shortTime ? ' ' + shortTime : ''}`;
      } else {
        headPill.style.display = 'none';
      }
    }

    if (!bar) return;
    if (!active) {
      bar.className = 'collab-bar';
      bar.innerHTML = `
        <div class="collab-info">
          <strong>👥 雙軌同案協作：</strong>
          <span>現場組與領血組輸入<strong>同一個案號</strong>點右側啟動，兩台平板填寫的附表與簽名將自動合併為同一份檔案。</span>
        </div>
        <div class="collab-actions">
          <button type="button" class="btn btn-sm btn-blue" id="btn-collab-join">🔗 啟動／加入同案同步</button>
        </div>
      `;
    } else {
      bar.className = 'collab-bar active';
      bar.innerHTML = `
        <div class="collab-info">
          <strong>🟢 同案雙軌同步中：<code>${esc(meta.activeCaseNo)}</code></strong>
          <span>（每 5 秒自動同步${meta.deviceCount > 1 ? `｜目前 ${meta.deviceCount} 台裝置協作` : ''}${shortTime ? `｜最後同步 ${shortTime}` : ''}）</span>
        </div>
        <div class="collab-actions">
          <button type="button" class="btn btn-sm btn-emerald" id="btn-collab-sync-now" ${collabSyncInFlight ? 'disabled' : ''}>🔄 ${collabSyncInFlight ? '同步中…' : '立即同步'}</button>
          <button type="button" class="btn btn-sm btn-blue" id="btn-collab-copy-link">📲 分享協作連結</button>
          <button type="button" class="btn btn-sm btn-outline" id="btn-collab-leave">離開同步</button>
        </div>
      `;
    }
  }

  function ensureCollabPolling() {
    const active = AppState.getSyncMeta().activeCaseNo;
    if (!active) {
      stopCollabPolling();
      return;
    }
    if (!collabPollTimer) {
      collabPollTimer = setInterval(() => {
        if (!document.hidden && AppState.getSyncMeta().activeCaseNo) {
          syncActiveCaseNow({ manual: false });
        }
      }, 5000);
    }
  }

  function stopCollabPolling() {
    if (collabPollTimer) {
      clearInterval(collabPollTimer);
      collabPollTimer = null;
    }
    if (collabDebounceTimer) {
      clearTimeout(collabDebounceTimer);
      collabDebounceTimer = null;
    }
  }

  function scheduleAutoSync() {
    const meta = AppState.getSyncMeta();
    if (!meta.activeCaseNo || !AppState.getCloudUrl()) return;
    if (collabDebounceTimer) clearTimeout(collabDebounceTimer);
    collabDebounceTimer = setTimeout(() => {
      syncActiveCaseNow({ manual: false });
    }, 1500);
  }

  async function syncActiveCaseNow(opts) {
    const manual = Boolean(opts && opts.manual);
    const gasUrl = AppState.getCloudUrl();
    const meta = AppState.getSyncMeta();
    const caseNo = (meta.activeCaseNo || '').trim();

    if (!gasUrl || !caseNo) {
      if (manual) window.showToast('尚未啟動同案同步或後台未設定雲端網址', 'warning');
      return false;
    }

    if (collabSyncInFlight) {
      collabNeedsRetry = true;
      return false;
    }

    collabSyncInFlight = true;
    renderCollabStatusBar();

    try {
      const resp = await postToGas(gasUrl, {
        action: 'syncCase',
        caseNo,
        clientId: meta.clientId,
        fieldTs: meta.fieldTs,
        state: AppState.get()
      });

      if (!resp || !resp.ok) {
        throw new Error((resp && resp.error) || '雲端同步失敗（請確認 Apps Script 已更新至 v2 並建立新版本部署）');
      }

      const changed = AppState.applyRemoteMergedState(resp.state, resp.fieldTs);
      AppState.updateSyncStatus(resp.updatedAt || AppState.getNowTime(), resp.deviceCount || 1);

      if (changed && window.AppUI) {
        const active = document.activeElement;
        const isTyping =
          active &&
          !active.readOnly &&
          (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') &&
          !['checkbox', 'radio', 'button'].includes(active.type);
        if (!isTyping) {
          window.AppUI.renderAllViews();
        } else if (window.AppUI.syncSharedInputsFromState) {
          window.AppUI.syncSharedInputsFromState();
        }
      }

      if (manual) {
        const t = String(resp.updatedAt || '').slice(-8) || AppState.getNowTime();
        window.showToast(
          `✅ 雙軌同步完成（${t}${resp.deviceCount > 1 ? `，共 ${resp.deviceCount} 台裝置協作` : ''}）`,
          'success'
        );
      }
      return true;
    } catch (err) {
      console.warn('syncActiveCaseNow failed:', err);
      if (manual) {
        window.showToast(`同步失敗：${err.message}`, 'error');
      }
      return false;
    } finally {
      collabSyncInFlight = false;
      renderCollabStatusBar();
      if (collabNeedsRetry) {
        collabNeedsRetry = false;
        setTimeout(() => syncActiveCaseNow({ manual: false }), 600);
      }
    }
  }

  async function joinOrStartCaseSync(inputCaseNo, opts) {
    const gasUrl = AppState.getCloudUrl();
    if (!gasUrl) {
      window.showToast('後台（js/config.js）尚未設定雲端網址，無法啟用雙軌同步', 'warning');
      return;
    }

    const s = AppState.get();
    const caseNo = (inputCaseNo !== undefined ? inputCaseNo : s.shared.caseNo || '').trim();
    if (!caseNo) {
      window.showToast('請先在上方輸入「救護紀錄表案號」，再點啟動／加入同案同步', 'warning');
      const caseInput = document.querySelector('[data-shared-field="caseNo"]');
      if (caseInput) caseInput.focus();
      return;
    }

    const fromUrl = Boolean(opts && opts.fromUrl);
    const prevCase = AppState.getSyncMeta().activeCaseNo;

    // 若原本正在看別的案號，透過連結加入新案號時先切乾淨避免兩個不同案件混在一起
    if (prevCase && prevCase !== caseNo) {
      if (fromUrl || confirm(`目前本機已綁定案號「${prevCase}」，要切換並加入新案件「${caseNo}」嗎？`)) {
        AppState.resetForNewCase(caseNo);
      } else {
        return;
      }
    } else if (fromUrl && s.shared.caseNo && s.shared.caseNo !== caseNo) {
      AppState.resetForNewCase(caseNo);
    } else {
      s.shared.caseNo = caseNo;
      AppState.setActiveCollabCase(caseNo);
      AppState.persistSilent();
    }

    renderCollabStatusBar();
    window.showToast(`正在連線並同步案件「${caseNo}」…`, 'info');
    const ok = await syncActiveCaseNow({ manual: true });
    if (ok) {
      ensureCollabPolling();
      if (window.AppUI && window.AppUI.renderAllViews) {
        window.AppUI.renderAllViews();
      }
    }
  }

  function copyCollabLink() {
    const caseNo = AppState.getSyncMeta().activeCaseNo || AppState.get().shared.caseNo;
    if (!caseNo) {
      window.showToast('請先輸入案號並啟動同案同步', 'warning');
      return;
    }
    if (window.location.protocol === 'file:') {
      window.showToast('請從 GitHub Pages 線上網址開啟，分享連結別台手機才連得到', 'warning');
    }
    const baseUrl = window.location.origin + window.location.pathname;
    const shareUrl = `${baseUrl}?case=${encodeURIComponent(caseNo)}`;
    copyTextToClipboard(
      shareUrl,
      `📋 已複製案號 ${caseNo} 協作連結！貼到群組，另一組點開就能共同填寫同一份案件`
    );
  }

  function leaveCaseSync() {
    stopCollabPolling();
    AppState.setActiveCollabCase('');
    renderCollabStatusBar();
    window.showToast('已停止此案自動同步（已填資料仍保留在本機）', 'warning');
  }

  async function initCollabSyncOnBoot() {
    const params = new URLSearchParams(window.location.search);
    const urlCase = (params.get('case') || '').trim();
    if (urlCase) {
      await joinOrStartCaseSync(urlCase, { fromUrl: true });
      // 清除網址列 query 避免重整重複觸發，但保留本機 activeCaseNo 持續自動同步
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (_) {}
      return;
    }

    const active = AppState.getSyncMeta().activeCaseNo;
    renderCollabStatusBar();
    if (active && AppState.getCloudUrl()) {
      ensureCollabPolling();
      syncActiveCaseNow({ manual: false });
    }
  }

  /* -------------------- 一鍵上傳完整 PDF 至 Google Drive -------------------- */
  async function uploadFullPdfToCloud() {
    const gasUrl = AppState.getCloudUrl();
    if (!gasUrl) {
      window.showToast('雲端歸檔網址尚未於後台（js/config.js）設定，請聯繫系統管理員', 'warning');
      return;
    }

    try {
      // 若有開啟同案雙軌同步，歸檔前先自動拉齊另一組最新資料與簽名
      if (AppState.getSyncMeta().activeCaseNo) {
        window.showToast('步驟 1/3：正在同步兩組最新資料與簽名…', 'info');
        await syncActiveCaseNow({ manual: false });
      }

      const s = AppState.get();
      window.showToast('正在產生完整填妥之 6 頁 A4 PDF（含兩組所有簽名）…', 'info');
      const { fileName, pdfBase64 } = await window.PDFGenerator.buildFullPdfBase64();

      window.showToast('正在上傳 PDF 至 Google 雲端硬碟並寫入備查總表…', 'info');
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
            <div>檔名：<strong>${esc(fileName)}</strong></div>
            <div style="margin-top:6px;"><a href="${esc(driveLink)}" target="_blank" rel="noopener" class="btn btn-sm btn-emerald">📂 開啟雲端 PDF 檔案</a></div>
          </div>`;
      }
      window.showToast('已成功將完整 PDF 上傳至 Google 雲端硬碟並完成備查登錄！', 'success');
    } catch (err) {
      console.error(err);
      window.showToast(`雲端歸檔失敗：${err.message}`, 'error');
    }
  }

  /* -------------------- 線上醫導遠端簽名連結產生、持久化與背景輪詢 -------------------- */
  function showRemoteModalForKey(sigKey) {
    const sess = AppState.get().remoteSessions[sigKey];
    if (!sess) return;
    activeModalSigKey = sigKey;
    document.getElementById('remote-link-title').textContent = `遠端簽名連結：${sess.label}`;
    document.getElementById('remote-link-url').value = sess.remoteUrl;
    document.getElementById('remote-poll-status').textContent =
      '⏳ 等待醫師於手機開啟連結並簽署（關閉此視窗後仍會在背景自動同步）…';
    document.getElementById('remote-link-modal').classList.add('open');
  }

  async function openRemoteSignModal(sigKey, label, role) {
    const gasUrl = AppState.getCloudUrl();
    if (!gasUrl) {
      window.showToast('遠端簽名功能需先於後台（js/config.js）設定雲端網址，請聯繫系統管理員', 'warning');
      return;
    }

    if (window.location.protocol === 'file:') {
      window.showToast('請從 GitHub Pages 線上網址開啟本系統，產生的遠端連結手機才連得到！', 'warning');
    }

    const s = AppState.get();
    const sessionId =
      'SIG-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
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
      const remoteUrl = `${baseUrl}?signSession=${encodeURIComponent(sessionId)}`;

      s.remoteSessions[sigKey] = {
        sessionId,
        sigKey,
        label,
        remoteUrl,
        createdAt: AppState.getNowDateTimeLocal().replace('T', ' ')
      };
      AppState.save();

      showRemoteModalForKey(sigKey);
      ensureBackgroundPolling();
    } catch (err) {
      window.showToast(`無法產生遠端連結：${err.message}`, 'error');
    }
  }

  async function checkSingleRemoteSession(sigKey, notifyIfPending) {
    const gasUrl = AppState.getCloudUrl();
    const s = AppState.get();
    const sess = s.remoteSessions && s.remoteSessions[sigKey];
    if (!gasUrl || !sess) return false;

    try {
      const resp = await postToGas(gasUrl, { action: 'getSignSession', sessionId: sess.sessionId });
      if (resp && resp.ok && resp.signed && resp.signatureDataUrl) {
        if (resp.signerName && !s.shared.medicalDirector) {
          s.shared.medicalDirector = resp.signerName;
        }
        delete s.remoteSessions[sigKey];
        AppState.setSignature(sigKey, {
          dataUrl: resp.signatureDataUrl,
          signedAt: resp.signedAt || AppState.getNowDateTimeLocal().replace('T', ' '),
          signerName: resp.signerName || '',
          viaRemote: true
        });

        if (activeModalSigKey === sigKey) {
          const modal = document.getElementById('remote-link-modal');
          if (modal) modal.classList.remove('open');
          activeModalSigKey = null;
        }

        if (window.AppUI && window.AppUI.renderAllViews) {
          window.AppUI.renderAllViews();
        }
        window.showToast(`✅ 已收到遠端簽名並自動回填：${sess.label}`, 'success');
        cleanupPollingIfEmpty();
        return true;
      } else if (notifyIfPending) {
        window.showToast('雲端尚未收到醫師簽名，請確認醫師已點選「確認授權並送出簽名」', 'warning');
      }
    } catch (err) {
      if (notifyIfPending) {
        window.showToast(`檢查遠端簽名失敗：${err.message}`, 'error');
      }
    }
    return false;
  }

  async function checkAllPendingSessions() {
    const sessions = AppState.get().remoteSessions || {};
    const keys = Object.keys(sessions);
    if (!keys.length) {
      cleanupPollingIfEmpty();
      return;
    }
    for (const k of keys) {
      await checkSingleRemoteSession(k, false);
    }
  }

  function ensureBackgroundPolling() {
    const keys = Object.keys(AppState.get().remoteSessions || {});
    if (!keys.length) return;
    if (!bgPollTimer) {
      bgPollTimer = setInterval(checkAllPendingSessions, 4000);
    }
  }

  function cleanupPollingIfEmpty() {
    const keys = Object.keys(AppState.get().remoteSessions || {});
    if (!keys.length && bgPollTimer) {
      clearInterval(bgPollTimer);
      bgPollTimer = null;
    }
  }

  function resumePendingPolls() {
    const keys = Object.keys(AppState.get().remoteSessions || {});
    if (keys.length) {
      checkAllPendingSessions();
      ensureBackgroundPolling();
    }
  }

  // 從 LINE 或其他視窗切回網頁時，同時檢查遠端簽名與同案雙軌同步
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      checkAllPendingSessions();
      if (AppState.getSyncMeta().activeCaseNo) {
        syncActiveCaseNow({ manual: false });
      }
    }
  });
  window.addEventListener('focus', () => {
    checkAllPendingSessions();
    if (AppState.getSyncMeta().activeCaseNo) {
      syncActiveCaseNow({ manual: false });
    }
  });

  /* -------------------- 遠端簽署端介面（醫師從 LINE 點開連結時顯示） -------------------- */
  async function initRemoteSignerPageIfPresent() {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('signSession');
    if (!sessionId) return false;

    const gasUrl = AppState.getCloudUrl() || params.get('gas') || '';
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

    if (!gasUrl) {
      document.getElementById('remote-signer-body').innerHTML = `
        <div class="alert alert-danger">
          <div class="alert-title">系統尚未設定雲端網址</div>
          <div>請聯繫系統管理員於 js/config.js 設定 gasWebAppUrl。</div>
        </div>`;
      return true;
    }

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
            簽署時間：${esc(resp.signedAt || '已完成')}。您可關閉此頁面，現場救護人員平板將自動同步。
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
            <canvas id="remote-sig-canvas" style="display:block;width:100%;height:220px;touch-action:none;"></canvas>
            <div class="sig-guide-line"></div>
          </div>
        </div>

        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline" id="btn-remote-clear">清除重寫</button>
          <button type="button" class="btn btn-primary btn-lg" id="btn-remote-submit">✅ 確認授權並送出簽名</button>
        </div>
      `;

      const cvs = document.getElementById('remote-sig-canvas');
      const rect = cvs.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = Math.max(rect.width, 300) * dpr;
      cvs.height = 220 * dpr;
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
          const dataUrl = exportCompactSignature(cvs);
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

  // 全域事件綁定
  document.addEventListener('click', (e) => {
    if (e.target.id === 'btn-collab-join') {
      joinOrStartCaseSync();
      return;
    }
    if (e.target.id === 'btn-collab-sync-now' || e.target.id === 'btn-header-sync-now') {
      if (AppState.getSyncMeta().activeCaseNo) {
        syncActiveCaseNow({ manual: true });
      } else {
        joinOrStartCaseSync();
      }
      return;
    }
    if (e.target.id === 'btn-collab-copy-link') {
      copyCollabLink();
      return;
    }
    if (e.target.id === 'btn-collab-leave') {
      leaveCaseSync();
      return;
    }

    const remoteBtn = e.target.closest('[data-remote-sign]');
    if (remoteBtn) {
      openRemoteSignModal(
        remoteBtn.dataset.remoteSign,
        remoteBtn.dataset.remoteLabel,
        remoteBtn.dataset.remoteRole
      );
      return;
    }
    const reopenBtn = e.target.closest('[data-reopen-remote]');
    if (reopenBtn) {
      showRemoteModalForKey(reopenBtn.dataset.reopenRemote);
      return;
    }
    const syncNowBtn = e.target.closest('[data-sync-remote]');
    if (syncNowBtn) {
      checkSingleRemoteSession(syncNowBtn.dataset.syncRemote, true);
      return;
    }
    if (e.target.id === 'btn-upload-cloud') uploadFullPdfToCloud();

    if (e.target.id === 'btn-copy-remote-url') {
      const inp = document.getElementById('remote-link-url');
      if (inp) {
        inp.blur();
        copyTextToClipboard(inp.value, '已複製遠端簽名連結，可直接貼至 LINE 傳給醫療指導醫師！');
      }
    }
    if (e.target.id === 'btn-check-remote-now') {
      if (activeModalSigKey) {
        checkSingleRemoteSession(activeModalSigKey, true);
      } else {
        checkAllPendingSessions();
      }
    }
    if (e.target.id === 'btn-close-remote-modal') {
      document.getElementById('remote-link-modal').classList.remove('open');
      activeModalSigKey = null;
      ensureBackgroundPolling();
    }
  });

  window.CloudSync = {
    updateCloudPill,
    uploadFullPdfToCloud,
    initRemoteSignerPageIfPresent,
    resumePendingPolls,
    initCollabSyncOnBoot,
    renderCollabStatusBar,
    scheduleAutoSync,
    syncActiveCaseNow,
    stopCollabPolling
  };
})();
