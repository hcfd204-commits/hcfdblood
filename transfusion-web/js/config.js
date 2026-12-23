/* ==========================================================================
   新竹市消防局 到院前緊急輸血流程 - 靜態設定與標準清單
   完全對應「115年新竹市醫導會(12.23).drawio.pdf」P.1～P.11
   ========================================================================== */

window.HSINCHU_CONFIG = {
  // =========================================================================
  // 【管理員後台設定】Google Apps Script 雲端歸檔與遠端簽名網址
  // 部署完 gas/Code.gs 後，將取得的 https://script.google.com/macros/s/.../exec
  // 直接貼入下方引號內即可啟用（前端畫面已隱藏設定按鈕，避免現場誤植）
  // =========================================================================
  gasWebAppUrl: 'https://script.google.com/macros/s/AKfycby1tgQi9t0FrZksWTf-UotYejPo0kCHMkNZHMsqyYMoNo1YvuXvKwcXfVWGzX_vmLoh/exec',

  agencyName: '新竹市消防局',
  systemTitle: '新竹市消防局 到院前緊急輸血輔助系統',
  systemSubtitle: 'Prehospital Emergency Blood Transfusion Guide & e-Forms',
  bloodSpecFull: 'O 型 Rh 陽性減白紅血球濃厚液 E 陰性、c 陰性（O+ LPR E(-)c(-)）',
  bloodSpecShort: 'O+ LPR (減白紅血球)',
  tempRange: '2~10℃',
  defaultUnits: 2,
  maxRoomTempMinutes: 30,
  maxTransfusionHours: 4,

  // 新竹市消防局分隊下拉選單
  unitPresets: [
    '竹光分隊',
    '三民分隊',
    '中山分隊',
    '光復分隊',
    '埔頂分隊',
    '金山分隊',
    '香山分隊',
    '明湖分隊',
    '南寮分隊',
    '朝山分隊'
  ],

  // 新竹市常見責任醫院（下拉提示，仍可自由手動輸入）
  hospitalPresets: [
    '臺大醫院新竹分院（新竹臺大分院新竹醫院）',
    '新竹馬偕紀念醫院',
    '新竹國泰綜合醫院',
    '國軍新竹地區醫院',
    '南門綜合醫院',
    '新竹臺大分院生醫醫院竹北院區',
    '東元綜合醫院',
    '中國醫藥大學新竹附設醫院'
  ],

  // 附表 1：器材與耗材點交清單（P.6）
  equipmentItems: [
    { id: 'eq1', no: 1, name: '攜帶型輸血加溫器', defaultQty: 1, unit: '組' },
    { id: 'eq2', no: 2, name: '冷鏈移動冰箱', defaultQty: 1, unit: '組' },
    { id: 'eq3', no: 3, name: '輸液加壓袋（可提供並維持小於300mmHg之壓力）', defaultQty: 1, unit: '組' },
    { id: 'eq4', no: 4, name: '靜脈輸液延長管', defaultQty: 2, unit: '組' },
    { id: 'eq5', no: 5, name: '輸血輸液套件', defaultQty: 2, unit: '組' },
    { id: 'eq6', no: 6, name: '500ml生理食鹽水', defaultQty: 1, unit: '瓶' },
    { id: 'eq7', no: 7, name: '紫頭備血採血管（含EDTA管）', defaultQty: 2, unit: '支' }
  ],

  // 附表 2：雙軌派遣藥物點交清單（P.7）
  drugItems: [
    { id: 'dr1', no: 1, ingredient: 'Sodium Bicarbonate', name: '碳酸氫鈉注射液70公絲/公撮', defaultQty: 4 },
    { id: 'dr2', no: 2, ingredient: 'Calcium gluconate', name: '鈣克康靜脈注射液 Calglon I.V. Injection 10mL(4.52mEq) amp', defaultQty: 3 },
    { id: 'dr3', no: 3, ingredient: 'Diphenhydramine', name: '"榮民" 去敏注射液30毫克/毫升（塩酸二苯胺明）', defaultQty: 2 },
    { id: 'dr4', no: 4, ingredient: 'Dexamethasone', name: 'Dexamethasone 注射液 5mg/mL（類固醇抗發炎，抽取即推注）', defaultQty: 2 },
    { id: 'dr5', no: 5, ingredient: 'Acetaminophen', name: '"瑞安"愛舒疼錠500毫克（對位乙醯氨基酚）', defaultQty: 10 }
  ],

  // 附表 3：不良反應與發生機率文獻表（P.8）
  consentRiskTable: [
    { type: '發熱反應', symptoms: '輸血中或輸血後體溫升高≧1℃、畏寒、發抖', rate: '約1%（百分之一）' },
    { type: '輕度過敏反應', symptoms: '皮膚局部紅疹、蕁麻疹、搔癢、臉部潮紅', rate: '約1%（百分之一）' },
    { type: '嚴重過敏性休克', symptoms: '呼吸困難、喘鳴、喉頭水腫、急性低血壓', rate: '約0.01%（萬分之一）' },
    { type: '急性溶血反應', symptoms: '寒顫、下背劇痛、血紅素尿、急性低血壓休克', rate: '約0.01%（萬分之一）' },
    { type: '輸血相關急性肺損傷', symptoms: '輸血中或輸血後突發嚴重呼吸窘迫、低血氧', rate: '罕見（＜ 十萬分之一）' },
    { type: '病原體感染(檢驗空窗期)', symptoms: 'B/C 肝炎病毒、人類免疫缺乏病毒 (HIV) 感染', rate: '極罕見（三十萬至百萬分之一）' }
  ],

  // 附表 4：外傷機轉（P.9）
  traumaMechanisms: [
    { id: 'carTrap', label: '車禍夾困' },
    { id: 'penetrating', label: '穿透性創傷' },
    { id: 'amputation', label: '大肢體截肢' },
    { id: 'pelvis', label: '骨盆骨折' },
    { id: 'crush', label: '壓砸傷' },
    { id: 'other', label: '其他' }
  ],

  // 附表 4：生命徵象 5 階段監測（P.9）
  treatmentStages: [
    {
      id: 'pre',
      label: '輸血前',
      checks: [
        { key: 'iv18', label: '18G IV' },
        { key: 'io', label: '骨針IO' },
        { key: 'warmer', label: '加溫' },
        { key: 'consent', label: '同意書' }
      ]
    },
    {
      id: 'min5',
      label: '輸注5分後',
      checks: [
        { key: 'pressureBag', label: '加壓袋' },
        { key: 'keepWarm', label: '保暖' }
      ]
    },
    {
      id: 'min15',
      label: '輸注15分後',
      checks: [
        { key: 'assessReaction', label: '評估輸血反應' },
        { key: 'continueNormal', label: '無異常持續輸注' }
      ]
    },
    {
      id: 'arrive',
      label: '抵達受血醫院',
      checks: [
        { key: 'bagFinished', label: '袋輸畢', hasNum: true, prefix: '第', suffix: '袋輸畢' },
        { key: 'bagChanged', label: '換袋', hasNum: true, prefix: '換第', suffix: '袋' }
      ]
    },
    {
      id: 'handover',
      label: '急診交接後',
      checks: [
        { key: 'bedsideHandover', label: '完成床邊交接' },
        { key: 'transferRecord', label: '移交治療紀錄表' }
      ]
    }
  ],

  // 附表 5：生命徵象對比 5 階段（P.10）
  reactionVitalStages: [
    { id: 'pre', label: '輸血前' },
    { id: 'onset', label: '發生反應時' },
    { id: 'postTx', label: '急救處置後' },
    { id: 'min5', label: '5分鐘監測' },
    { id: 'min10', label: '10分鐘監測' }
  ],

  // 附表 5：四大系統輸血不良反應徵候（P.10）
  reactionSymptomGroups: [
    {
      group: '全身性與過敏症狀',
      items: [
        { id: 'chills', label: '發冷/畏寒' },
        { id: 'fever', label: '發熱（體溫升高≧1℃）' },
        { id: 'localRash', label: '局部皮疹/搔癢' },
        { id: 'urticaria', label: '全身蕁麻疹' },
        { id: 'flushing', label: '臉部潮紅' },
        { id: 'angioedema', label: '血管性水腫' }
      ]
    },
    {
      group: '呼吸與循環系統徵候',
      items: [
        { id: 'dyspnea', label: '突發呼吸困難' },
        { id: 'wheezing', label: '呼吸喘鳴/哮鳴音' },
        { id: 'hypotension', label: '急性低血壓休克' },
        { id: 'tachycardia', label: '心搏過速(＞120)' },
        { id: 'cyanosis', label: '發紺/血氧顯著下降' }
      ]
    },
    {
      group: '疼痛與神經系統',
      items: [
        { id: 'chestPain', label: '胸骨後壓迫感/胸痛' },
        { id: 'backPain', label: '下背部劇痛' },
        { id: 'headache', label: '頭痛/頭暈' },
        { id: 'sitePain', label: '注射部位紅腫熱痛' }
      ]
    },
    {
      group: '消化與泌尿系統',
      items: [
        { id: 'nausea', label: '噁心/嘔吐' },
        { id: 'abdPain', label: '腹痛' },
        { id: 'oliguria', label: '尿量驟減（少尿/無尿）' },
        { id: 'hemoglobinuria', label: '血紅素尿（深茶色尿）' }
      ]
    }
  ],

  // 附表 5：院前急救給藥選項（P.10，保留日後隨醫師確認快速調整）
  reactionDrugs: [
    { id: 'epi', label: 'Epinephrine (1:1000) 0.3~0.5mg IM（過敏性休克/喉頭水腫）' },
    { id: 'diphen', label: 'Diphenhydramine 25~50mg IV（急性過敏蕁麻疹）' },
    { id: 'dexa', label: 'Dexamethasone 5~10mg IV（類固醇抗發炎，抽取即推注）' },
    { id: 'aceta', label: 'Acetaminophen（發熱反應退燒）' }
  ]
};
