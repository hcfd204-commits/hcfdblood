/* ==========================================================================
   狀態管理與 localStorage 自動暫存（單一資料源、全表自動連動）
   ========================================================================== */

(function () {
  const STORAGE_KEY = 'hsinchu_ems_transfusion_state_v1';
  const CLOUD_URL_KEY = 'hsinchu_ems_transfusion_gas_url_v1';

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
      // 共用基本與派遣資料（連動所有六張附表）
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

      // 步驟導引專用狀態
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
        hasCertEmtpOnScene: 'yes', // 'yes' | 'no'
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

      // 附表 1：器材領用/繳回表
      form1: {
        borrowed: eqBorrowed,
        returned: eqReturned,
        borrowTime: '',
        returnTime: ''
      },

      // 附表 2：藥物領用/繳回表
      form2: {
        borrowed: drBorrowed,
        returned: drReturned,
        borrowTime: '',
        returnTime: ''
      },

      // 附表 3：到院前輸血同意書
      form3: {
        explainTime: '',
        consentType: '', // 'patient' | 'family' | 'emergency'
        patientPhone: '',
        familyName: '',
        familyRelation: '',
        familyPhone: '',
        erMakeupName: '',
        erMakeupRelation: '',
        erMakeupTime: ''
      },

      // 附表 4：到院前緊急輸血傷患治療紀錄表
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

      // 附表 5：到院前輸血反應通知單
      form5: {
        hasReaction: 'no', // 'no' | 'yes'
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

      // 附表 6：到院前緊急輸血領血單
      form6: {
        authorizedCheck: false,
        units: 2,
        barcode1: '',
        barcode2: '',
        issueTime: '',
        receiveSignTime: ''
      },

      // 全表電子簽名（key -> { dataUrl, signedAt, signerName, viaRemote }）
      signatures: {},

      // 遠端簽名追蹤
      remoteSessions: {}
    };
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
      } else if (sv && typeof sv === 'object' && tv && typeof tv === 'object') {
        deepMerge(tv, sv);
      } else if (sv !== undefined) {
        target[key] = sv;
      }
    });
    return target;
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

  const listeners = new Set();

  window.AppState = {
    get() {
      return state;
    },
    getTodayISO,
    getNowTime,
    getNowDateTimeLocal,
    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        console.warn('localStorage 寫入失敗', e);
      }
      listeners.forEach((fn) => {
        try { fn(state); } catch (err) { console.error(err); }
      });
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    reset() {
      state = createDefaultState();
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      this.save();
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
    },
    // 載入實務演練範例資料
    loadSample() {
      const today = getTodayISO();
      const s = createDefaultState();
      s.shared = {
        caseNo: '20261223000015002',
        date: today,
        dispatchUnit: '光復分隊',
        dispatchUnitIsOther: false,
        pickupUnit: '三民分隊',
        pickupUnitIsOther: false,
        supplyHospital: '臺大醫院新竹分院（新竹臺大分院新竹醫院）',
        receiveHospital: '臺大醫院新竹分院（新竹臺大分院新竹醫院）',
        medicalDirector: '陳志明 醫師',
        sceneEmtp: '林建宏 (EMT-P)',
        pickupEmt: '張家豪 (EMT-2)',
        patientName: '王大明',
        patientGender: '男',
        patientAge: '42',
        patientId: 'O123456789',
        patientBirthday: '1984-05-12'
      };
      s.guide.ageOver18 = true;
      s.guide.abcSbp90 = true;
      s.guide.abcHr120 = true;
      s.guide.abcEfast = true;
      s.guide.mdApproved = true;
      s.guide.hasCertEmtpOnScene = 'yes';
      s.guide.bt10Normal = true;
      s.guide.datalogNormal = true;
      s.guide.datalogTemp = '4.2';

      s.form1.borrowTime = `${today}T14:18`;
      s.form1.returnTime = `${today}T15:05`;
      s.form1.returned = { eq1: 1, eq2: 1, eq3: 1, eq4: 1, eq5: 1, eq6: 0, eq7: 1 };

      s.form2.borrowTime = `${today}T14:18`;
      s.form2.returnTime = `${today}T15:05`;
      s.form2.returned = { dr1: 4, dr2: 3, dr3: 2, dr4: 2, dr5: 10 };

      s.form3.explainTime = `${today}T14:26`;
      s.form3.consentType = 'emergency';

      s.form4.mechanisms = { carTrap: true, pelvis: true };
      s.form4.indications = {
        abcGe2: true, sbp90: true, hr120: true, penetrating: false,
        fastPos: true, crushTrap: true, siGe1: true, mdOrder: true
      };
      s.form4.verifier1Name = '林建宏 (EMT-P)';
      s.form4.verifier2Name = '張家豪 (EMT-2)';
      s.form4.purpleTube3ml = true;
      s.form4.purpleTubeLabeled = true;
      s.form4.bags[0] = { barcode: 'HC1150421-001', tempOk: true, startTime: '14:30', endTime: '14:48', volumeMl: '250' };
      s.form4.bags[1] = { barcode: 'HC1150421-002', tempOk: true, startTime: '14:50', endTime: '', volumeMl: '100' };
      s.form4.vitals.pre = {
        time: '14:28', sbp: '78', dbp: '48', hr: '132', rr: '26', spo2: '94', temp: '36.1',
        checks: { iv18: true, warmer: true, consent: true }, bagFinishedNum: '1', bagChangedNum: '2'
      };
      s.form4.vitals.min5 = {
        time: '14:35', sbp: '84', dbp: '52', hr: '124', rr: '24', spo2: '96', temp: '36.2',
        checks: { pressureBag: true, keepWarm: true }, bagFinishedNum: '1', bagChangedNum: '2'
      };
      s.form4.vitals.min15 = {
        time: '14:45', sbp: '94', dbp: '58', hr: '112', rr: '22', spo2: '98', temp: '36.4',
        checks: { assessReaction: true, continueNormal: true }, bagFinishedNum: '1', bagChangedNum: '2'
      };
      s.form4.vitals.arrive = {
        time: '14:58', sbp: '98', dbp: '62', hr: '106', rr: '20', spo2: '98', temp: '36.5',
        checks: { bagFinished: true, bagChanged: true }, bagFinishedNum: '1', bagChangedNum: '2'
      };
      s.form4.vitals.handover = {
        time: '15:02', sbp: '100', dbp: '64', hr: '104', rr: '20', spo2: '99', temp: '36.5',
        checks: { bedsideHandover: true, transferRecord: true }, bagFinishedNum: '1', bagChangedNum: '2'
      };
      s.form4.arriveErTime = '14:58';
      s.form4.totalVolumeMl = '350';
      s.form4.totalUnits = '2';
      s.form4.emptyBagsReturned = '1';
      s.form4.purpleTubeReturned = true;

      s.form5.hasReaction = 'no';
      s.form5.bagBarcode = 'HC1150421-001';
      s.form5.startTime = '14:30';
      s.form5.fillTime = `${today}T15:03`;

      s.form6.authorizedCheck = true;
      s.form6.units = 2;
      s.form6.barcode1 = 'HC1150421-001';
      s.form6.barcode2 = 'HC1150421-002';
      s.form6.issueTime = '14:18';
      s.form6.receiveSignTime = '15:00';

      state = s;
      this.save();
    }
  };
})();
