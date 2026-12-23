/* ==========================================================================
   狀態管理、localStorage 自動暫存與欄位級時間戳追蹤（支援同案號雙軌協作合併）
   ========================================================================== */

(function () {
  const STORAGE_KEY = 'hsinchu_ems_transfusion_state_v1';
  const META_KEY = 'hsinchu_ems_transfusion_sync_meta_v1';

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getNowTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function getNowDateTimeLocal() {
    return `${getTodayISO()}T${getNowTime()}`;
  }

  function createDefaultState() {
    const eqReturned = {};
    const eqBorrowed = {};
    HSINCHU_CONFIG.equipmentItems.forEach((it) => {
      eqBorrowed[it.id] = it.defaultQty;
      eqReturned[it.id] = '';
    });

    const drBorrowed = {};
    const drReturned = {};
    HSINCHU_CONFIG.drugItems.forEach((it) => {
      drBorrowed[it.id] = it.defaultQty;
      drReturned[it.id] = '';
    });

    const txVitals = {};
    HSINCHU_CONFIG.treatmentStages.forEach((st) => {
      txVitals[st.id] = {
        time: '',
        sbp: '',
        dbp: '',
        hr: '',
        rr: '',
        spo2: '',
        temp: '',
        checks: {},
        bagFinishedNum: '1',
        bagChangedNum: '2'
      };
    });

    const rxVitals = {};
    HSINCHU_CONFIG.reactionVitalStages.forEach((st) => {
      rxVitals[st.id] = { time: '', sbp: '', dbp: '', hr: '', rr: '', spo2: '', temp: '' };
    });

    return {
      shared: {
        caseNo: '',
        date: getTodayISO(),
        dispatchUnit: '',
        dispatchUnitIsOther: false,
        pickupUnit: '',
        pickupUnitIsOther: false,
        supplyHospital: '',
        receiveHospital: '',
        medicalDirector: '',
        sceneEmtp: '',
        pickupEmt: '',
        patientName: '',
        patientGender: '',
        patientAge: '',
        patientId: '',
        patientBirthday: ''
      },

      guide: {
        currentStep: 1,
        ageOver18: false,
        abcPenetrating: false,
        abcSbp90: false,
        abcHr120: false,
        abcEfast: false,
        uncontrolledBleeding: false,
        commanderDecision: false,
        mdApproved: false,
        hasCertEmtpOnScene: 'yes',
        bt10Normal: false,
        datalogNormal: false,
        datalogTemp: '',
        preChecks: {
          consentDone: false,
          ivIoDone: false,
          drugsReady: false,
          dualVerifyDone: false,
          purpleTubeDone: false
        },
        timerRunning: false,
        timerStartEpoch: null,
        bagOutEpoch: null,
        roomTempStartEpoch: null,
        unusedBlood: false
      },

      form1: {
        borrowed: eqBorrowed,
        returned: eqReturned,
        borrowTime: '',
        returnTime: ''
      },

      form2: {
        borrowed: drBorrowed,
        returned: drReturned,
        borrowTime: '',
        returnTime: ''
      },

      form3: {
        explainTime: '',
        consentType: '',
        patientPhone: '',
        familyName: '',
        familyRelation: '',
        familyPhone: '',
        erMakeupName: '',
        erMakeupRelation: '',
        erMakeupTime: ''
      },

      form4: {
        mechanisms: {},
        mechanismOther: '',
        indications: {
          abcGe2: false,
          sbp90: false,
          hr120: false,
          penetrating: false,
          fastPos: false,
          crushTrap: false,
          siGe1: false,
          mdOrder: false
        },
        verifier1Name: '',
        verifier2Name: '',
        purpleTube3ml: false,
        purpleTubeLabeled: false,
        bags: [
          { barcode: '', tempOk: false, startTime: '', endTime: '', volumeMl: '' },
          { barcode: '', tempOk: false, startTime: '', endTime: '', volumeMl: '' }
        ],
        vitals: txVitals,
        arriveErTime: '',
        totalVolumeMl: '',
        totalUnits: '',
        emptyBagsReturned: '',
        purpleTubeReturned: false,
        unusedReturnChecked: false,
        unusedReturnUnits: '',
        unusedWasteChecked: false,
        unusedWasteUnits: ''
      },

      form5: {
        hasReaction: 'no',
        bloodType: '不詳',
        priorTransfusion: '不詳',
        bagBarcode: '',
        startTime: '',
        onsetTime: '',
        stopTime: '',
        infusedMl: '',
        vitals: rxVitals,
        symptoms: {},
        recommendInvestigation: '否',
        stopTransfusionDone: false,
        notifyMdDone: false,
        emergencyDrugsDone: false,
        drugs: {
          epi: { checked: false, time: '' },
          diphen: { checked: false, time: '' },
          dexa: { checked: false, time: '' },
          aceta: { checked: false, time: '' }
        },
        otherTx: '',
        fillTime: '',
        receiveTime: ''
      },

      form6: {
        authorizedCheck: false,
        units: 2,
        barcode1: '',
        barcode2: '',
        issueTime: '',
        receiveSignTime: ''
      },

      signatures: {},
      remoteSessions: {}
    };
  }

  function isPlainObj(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function deepMerge(target, source) {
    if (!source || typeof source !== 'object') return target;
    Object.keys(source).forEach((key) => {
      const sv = source[key];
      const tv = target[key];
      if (Array.isArray(sv)) {
        target[key] = sv.map((item, idx) =>
          item && typeof item === 'object' && tv && tv[idx]
            ? deepMerge(tv[idx], item)
            : item
        );
      } else if (isPlainObj(sv) && isPlainObj(tv)) {
        deepMerge(tv, sv);
      } else if (sv !== undefined) {
        target[key] = sv;
      }
    });
    return target;
  }

  // 將狀態扁平化為葉節點鍵值表，用來精準偵測本機改動了哪些欄位並打上時間戳
  function flattenForDiff(obj, prefix, out) {
    out = out || {};
    if (prefix === 'signatures' || prefix === 'remoteSessions') {
      Object.keys(obj || {}).forEach((k) => {
        out[`${prefix}.${k}`] = JSON.stringify(obj[k]);
      });
      return out;
    }
    if (Array.isArray(obj)) {
      obj.forEach((item, idx) => {
        flattenForDiff(item, prefix ? `${prefix}.${idx}` : String(idx), out);
      });
      return out;
    }
    if (isPlainObj(obj)) {
      Object.keys(obj).forEach((k) => {
        const p = prefix ? `${prefix}.${k}` : k;
        if (p === 'guide.currentStep') return;
        flattenForDiff(obj[k], p, out);
      });
      return out;
    }
    out[prefix] = obj;
    return out;
  }

  function setByDotPath(root, path, val) {
    const parts = path.split('.');
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      const nextK = parts[i + 1];
      if (cur[k] === undefined || cur[k] === null) {
        cur[k] = /^\d+$/.test(nextK) ? [] : {};
      }
      cur = cur[k];
    }
    const last = parts[parts.length - 1];
    if (val === undefined) {
      delete cur[last];
    } else {
      cur[last] = val;
    }
  }

  function getByDotPath(root, path) {
    return path.split('.').reduce((acc, k) => (acc != null ? acc[k] : undefined), root);
  }

  // 載入同步中繼資料（裝置 ID、綁定案號、各欄位時間戳）
  function loadSyncMeta() {
    const fallback = {
      clientId: 'DEV-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
      activeCaseNo: '',
      lastSyncedAt: '',
      deviceCount: 1,
      fieldTs: {}
    };
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Object.assign(fallback, parsed, { fieldTs: parsed.fieldTs || {} });
      }
    } catch (_) {}
    return fallback;
  }

  let state = createDefaultState();
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      state = deepMerge(createDefaultState(), JSON.parse(saved));
    }
  } catch (e) {
    console.warn('讀取本機暫存失敗，使用預設空白表單', e);
  }

  let syncMeta = loadSyncMeta();
  let lastSnapshot = flattenForDiff(state, '');

  function saveSyncMeta() {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(syncMeta));
    } catch (_) {}
  }

  function recordChangedFieldTimestamps() {
    const curSnap = flattenForDiff(state, '');
    const now = Date.now();
    let changed = false;

    const allKeys = new Set([...Object.keys(lastSnapshot), ...Object.keys(curSnap)]);
    allKeys.forEach((k) => {
      if (curSnap[k] !== lastSnapshot[k]) {
        syncMeta.fieldTs[k] = now;
        changed = true;
      }
    });

    if (changed) {
      lastSnapshot = curSnap;
      saveSyncMeta();
      if (window.CloudSync && window.CloudSync.scheduleAutoSync) {
        window.CloudSync.scheduleAutoSync();
      }
    }
    return changed;
  }

  const listeners = new Set();

  window.AppState = {
    get() {
      return state;
    },
    getSyncMeta() {
      return syncMeta;
    },
    setActiveCollabCase(caseNo) {
      syncMeta.activeCaseNo = (caseNo || '').trim();
      if (!syncMeta.activeCaseNo) {
        syncMeta.lastSyncedAt = '';
        syncMeta.deviceCount = 1;
      }
      saveSyncMeta();
    },
    updateSyncStatus(updatedAt, deviceCount) {
      syncMeta.lastSyncedAt = updatedAt || getNowTime();
      if (deviceCount) syncMeta.deviceCount = deviceCount;
      saveSyncMeta();
    },
    getTodayISO,
    getNowTime,
    getNowDateTimeLocal,
    // 不觸發完整重繪的靜默存檔（文字輸入中用，同時自動記錄欄位時間戳並排程雲端同步）
    persistSilent() {
      recordChangedFieldTimestamps();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (_) {}
    },
    save() {
      recordChangedFieldTimestamps();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        console.warn('localStorage 寫入失敗', e);
      }
      listeners.forEach((fn) => {
        try { fn(state); } catch (err) { console.error(err); }
      });
    },
    // 將雲端合併後的最新案件資料套用到本機（僅更新比本機更新的欄位，絕不覆蓋正在打字的內容）
    applyRemoteMergedState(serverState, serverTs) {
      if (!serverState || typeof serverState !== 'object') return false;
      const mergedBase = deepMerge(createDefaultState(), serverState);
      const serverFlat = flattenForDiff(mergedBase, '');
      const localFlat = flattenForDiff(state, '');
      const allKeys = new Set([...Object.keys(serverFlat), ...Object.keys(localFlat)]);
      let changed = false;

      allKeys.forEach((path) => {
        if (path === 'guide.currentStep') return;
        const sTs = Number((serverTs && serverTs[path]) || 0);
        const lTs = Number(syncMeta.fieldTs[path] || 0);

        const isSigOrSession = path.startsWith('signatures.') || path.startsWith('remoteSessions.');
        const sVal = isSigOrSession
          ? (serverFlat[path] ? JSON.parse(serverFlat[path]) : undefined)
          : getByDotPath(mergedBase, path);
        const lVal = isSigOrSession
          ? (localFlat[path] ? JSON.parse(localFlat[path]) : undefined)
          : getByDotPath(state, path);

        const shouldTakeServer =
          sTs > lTs ||
          (sTs === lTs &&
            (lVal === '' || lVal === false || lVal === null || lVal === undefined) &&
            (sVal !== '' && sVal !== false && sVal !== null && sVal !== undefined));

        if (shouldTakeServer) {
          const sameJson = JSON.stringify(sVal) === JSON.stringify(lVal);
          if (!sameJson) {
            setByDotPath(state, path, sVal);
            changed = true;
          }
          if (sTs > lTs) {
            syncMeta.fieldTs[path] = sTs;
          }
        }
      });

      // 同步快照，避免把剛拉回來的遠端資料當成本機修改重送
      lastSnapshot = flattenForDiff(state, '');
      saveSyncMeta();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (_) {}

      return changed;
    },
    // 切換到全新案件時使用（清空本機資料與時間戳，重新承接新案號）
    resetForNewCase(caseNo) {
      state = createDefaultState();
      if (caseNo) state.shared.caseNo = caseNo;
      syncMeta.fieldTs = {};
      syncMeta.activeCaseNo = caseNo || '';
      syncMeta.lastSyncedAt = '';
      syncMeta.deviceCount = 1;
      lastSnapshot = flattenForDiff(state, '');
      saveSyncMeta();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (_) {}
      listeners.forEach((fn) => {
        try { fn(state); } catch (err) { console.error(err); }
      });
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    reset() {
      this.resetForNewCase('');
      try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    },
    setSignature(sigKey, payload) {
      if (!payload) {
        delete state.signatures[sigKey];
      } else {
        state.signatures[sigKey] = payload;
      }
      this.save();
    },
    getSignature(sigKey) {
      return state.signatures[sigKey] || null;
    },
    getCloudUrl() {
      return (window.HSINCHU_CONFIG && window.HSINCHU_CONFIG.gasWebAppUrl
        ? window.HSINCHU_CONFIG.gasWebAppUrl
        : ''
      ).trim();
    }
  };
})();
