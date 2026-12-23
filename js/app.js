/* ==========================================================================
   主應用程式進入點（分頁切換、角色篩選、共用欄同步、Toast 通知）
   ========================================================================== */

(function () {
  let currentTab = 'guide';
  let currentRole = 'all';

  window.showToast = function (msg, type) {
    const box = document.getElementById('toast-container');
    if (!box) return;
    const div = document.createElement('div');
    div.className = `toast ${type || ''}`;
    div.textContent = msg;
    box.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 3400);
  };

  // 24小時制時間格式化工具（00:00 ~ 23:59）
  window.Time24 = {
    formatTyping(raw) {
      const digits = String(raw || '').replace(/\D/g, '').slice(0, 4);
      if (digits.length <= 2) return digits;
      return `${digits.slice(0, 2)}:${digits.slice(2)}`;
    },
    normalizeOnBlur(raw) {
      const digits = String(raw || '').replace(/\D/g, '');
      if (!digits) return '';
      let h = 0;
      let m = 0;
      if (digits.length <= 2) {
        h = Number(digits);
        m = 0;
      } else if (digits.length === 3) {
        h = Number(digits.slice(0, 1));
        m = Number(digits.slice(1, 3));
      } else {
        h = Number(digits.slice(0, 2));
        m = Number(digits.slice(2, 4));
      }
      if (h > 23) h = 23;
      if (m > 59) m = 59;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    },
    splitDateTime(dtVal) {
      if (!dtVal) return { date: '', time: '' };
      const parts = String(dtVal).replace(' ', 'T').split('T');
      return {
        date: parts[0] || '',
        time: (parts[1] || '').slice(0, 5)
      };
    },
    combineDateTime(datePart, timePart) {
      const d = (datePart || '').trim();
      const t = (timePart || '').trim();
      if (!d && !t) return '';
      return `${d || AppState.getTodayISO()}T${t}`;
    }
  };

  function populateHospitalDatalist() {
    const dl = document.getElementById('hospital-datalist');
    if (!dl) return;
    dl.innerHTML = HSINCHU_CONFIG.hospitalPresets
      .map((h) => `<option value="${h}"></option>`)
      .join('');
  }

  function syncSharedInputsFromState() {
    const sh = AppState.get().shared;
    document.querySelectorAll('[data-shared-field]').forEach((el) => {
      const key = el.dataset.sharedField;
      if (document.activeElement !== el && sh[key] !== undefined) {
        el.value = sh[key];
      }
    });

    // 同步分隊下拉選單與「其他」手動輸入框
    ['dispatchUnit', 'pickupUnit'].forEach((key) => {
      const val = sh[key] || '';
      const isPreset = HSINCHU_CONFIG.unitPresets.includes(val);
      const isOther = Boolean(sh[key + 'IsOther']) || (val !== '' && !isPreset);

      document.querySelectorAll(`[data-unit-select="${key}"]`).forEach((sel) => {
        sel.value = isOther ? '__OTHER__' : val;
      });
      document.querySelectorAll(`[data-unit-other="${key}"]`).forEach((inp) => {
        inp.style.display = isOther ? 'block' : 'none';
        if (document.activeElement !== inp) {
          inp.value = isOther ? val : '';
        }
      });
    });

    const chipCase = document.getElementById('chip-case');
    const chipPatient = document.getElementById('chip-patient');
    const chipHosp = document.getElementById('chip-hosp');
    if (chipCase) {
      chipCase.textContent = sh.caseNo ? `案號：${sh.caseNo}` : '案號：未填';
      chipCase.className = `summary-chip ${sh.caseNo ? 'filled' : ''}`;
    }
    if (chipPatient) {
      chipPatient.textContent = sh.patientName
        ? `傷患：${sh.patientName} (${sh.patientGender || '?'}/${sh.patientAge || '?'}歲)`
        : '傷患：未填';
      chipPatient.className = `summary-chip ${sh.patientName ? 'filled' : ''}`;
    }
    if (chipHosp) {
      chipHosp.textContent = sh.supplyHospital ? `供血：${sh.supplyHospital.slice(0, 10)}` : '供血醫院：未填';
      chipHosp.className = `summary-chip ${sh.supplyHospital ? 'filled' : ''}`;
    }
  }

  function switchTab(tabId) {
    currentTab = tabId;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    const protoBtn = document.getElementById('btn-open-protocol');
    if (protoBtn) {
      protoBtn.classList.toggle('active', tabId === 'protocol');
    }
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `panel-${tabId}`);
    });
    renderAllViews();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function applyRoleFilter(role) {
    currentRole = role;
    document.querySelectorAll('.role-pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.role === role);
    });
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const btnRole = btn.dataset.tabRole || 'common';
      const hidden = role !== 'all' && btnRole !== 'common' && btnRole !== role;
      btn.classList.toggle('role-hidden', hidden);
    });
  }

  function renderAllViews() {
    syncSharedInputsFromState();
    WorkflowGuide.render();
    ProtocolViewer.render();
    FormsUI.renderAll();
  }

  function bindGlobalEvents() {
    // 共用欄折疊
    const sharedHead = document.getElementById('shared-bar-head');
    if (sharedHead) {
      sharedHead.addEventListener('click', () => {
        const bar = document.getElementById('shared-bar');
        bar.classList.toggle('collapsed');
        const toggleText = document.getElementById('shared-toggle-label');
        if (toggleText) {
          toggleText.textContent = bar.classList.contains('collapsed') ? '▼ 展開填寫' : '▲ 收合';
        }
      });
    }

    // 共用欄欄位與「其他分隊」輸入同步
    document.addEventListener('input', (e) => {
      const t = e.target;
      if (t.classList && t.classList.contains('time24-input')) {
        const formatted = window.Time24.formatTyping(t.value);
        if (t.value !== formatted) t.value = formatted;
      }

      if (t.dataset.unitOther) {
        const key = t.dataset.unitOther;
        const s = AppState.get();
        s.shared[key] = t.value;
        s.shared[key + 'IsOther'] = true;
        document.querySelectorAll(`[data-unit-other="${key}"]`).forEach((el) => {
          if (el !== t) el.value = t.value;
        });
        try {
          localStorage.setItem('hsinchu_ems_transfusion_state_v1', JSON.stringify(s));
        } catch (_) {}
        syncSharedInputsFromState();
        return;
      }

      if (t.dataset.sharedField) {
        const key = t.dataset.sharedField;
        const s = AppState.get();
        s.shared[key] = t.value;
        document.querySelectorAll(`[data-shared-field="${key}"]`).forEach((el) => {
          if (el !== t) el.value = t.value;
        });
        try {
          localStorage.setItem('hsinchu_ems_transfusion_state_v1', JSON.stringify(s));
        } catch (_) {}
        syncSharedInputsFromState();
      }
    });

    document.addEventListener('blur', (e) => {
      const t = e.target;
      if (t.classList && t.classList.contains('time24-input')) {
        const norm = window.Time24.normalizeOnBlur(t.value);
        if (t.value !== norm) {
          t.value = norm;
          t.dispatchEvent(new Event('input', { bubbles: true }));
          t.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }, true);

    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.unitSelect) {
        const key = t.dataset.unitSelect;
        const s = AppState.get();
        if (t.value === '__OTHER__') {
          s.shared[key + 'IsOther'] = true;
          if (HSINCHU_CONFIG.unitPresets.includes(s.shared[key])) {
            s.shared[key] = '';
          }
          AppState.save();
          const otherInput = t.parentElement && t.parentElement.querySelector(`[data-unit-other="${key}"]`);
          if (otherInput) setTimeout(() => otherInput.focus(), 30);
        } else {
          s.shared[key + 'IsOther'] = false;
          s.shared[key] = t.value;
          AppState.save();
        }
        return;
      }
      if (t.dataset.unitOther) {
        const key = t.dataset.unitOther;
        AppState.get().shared[key] = t.value;
        AppState.get().shared[key + 'IsOther'] = true;
        AppState.save();
        return;
      }
      if (t.dataset.sharedField) {
        AppState.get().shared[t.dataset.sharedField] = t.value;
        AppState.save();
      }
    });

    // 分頁、角色篩選、快捷跳轉與頂部按鈕
    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('.tab-btn');
      if (tabBtn) {
        switchTab(tabBtn.dataset.tab);
        return;
      }
      const protoQuick = e.target.closest('#btn-open-protocol');
      if (protoQuick) {
        switchTab('protocol');
        return;
      }
      const roleBtn = e.target.closest('.role-pill');
      if (roleBtn) {
        applyRoleFilter(roleBtn.dataset.role);
        return;
      }
      const jumpBtn = e.target.closest('[data-jump-tab]');
      if (jumpBtn) {
        if (jumpBtn.dataset.fromStep) {
          AppState.get().guide.currentStep = Number(jumpBtn.dataset.fromStep);
          AppState.save();
        }
        applyRoleFilter('all');
        switchTab(jumpBtn.dataset.jumpTab);
        return;
      }
      const returnBtn = e.target.closest('[data-return-guide]');
      if (returnBtn) {
        const step = Number(returnBtn.dataset.returnGuide) || AppState.get().guide.currentStep || 1;
        AppState.get().guide.currentStep = step;
        AppState.save();
        switchTab('guide');
        window.showToast(`已返回步驟指引 Step ${step}，請繼續下一步操作`, 'success');
        return;
      }

      if (e.target.id === 'btn-export-all') {
        PDFGenerator.exportAllForms();
        return;
      }
      if (e.target.id === 'btn-reset-all') {
        if (confirm('確定要清空本機所有已填寫資料與電子簽名嗎？此動作無法復原。')) {
          AppState.reset();
          window.showToast('已重設全部表單為空白狀態', 'warning');
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    populateHospitalDatalist();

    // 若是由線上醫療指導醫師點開遠端簽名連結，切換至精簡簽署頁面
    const isRemoteMode = await CloudSync.initRemoteSignerPageIfPresent();
    if (isRemoteMode) return;

    CloudSync.updateCloudPill();
    bindGlobalEvents();
    CloudSync.resumePendingPolls();

    // 狀態變更時重繪（避免覆蓋正在輸入中的文字框；readonly 欄位不阻擋重繪）
    AppState.subscribe(() => {
      const active = document.activeElement;
      const isTextTyping =
        active &&
        !active.readOnly &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') &&
        !['checkbox', 'radio', 'button'].includes(active.type);
      if (!isTextTyping) {
        renderAllViews();
      } else {
        syncSharedInputsFromState();
      }
    });

    renderAllViews();
  });

  window.AppUI = { switchTab, applyRoleFilter, renderAllViews };
})();
