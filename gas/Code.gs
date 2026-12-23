/**
 * 新竹市消防局 到院前緊急輸血系統 - Google Apps Script 雲端後端（v2：含同案號雙軌即時協作同步）
 * 功能：
 *  1. 接收前端填妥之全套 6 份附表 PDF（含簽名），直接存檔至 Google 雲端硬碟備查資料夾
 *  2. 自動於 Google 試算表「輸血案件歸檔總表」寫入案件摘要與雲端 PDF 連結
 *  3. 支援線上醫療指導醫師「一次性遠端簽名連結」建立、簽署回傳與現場平板同步
 *  4. 【v2 新增】同案號雙軌協作同步（現場組＋領血組分頭填寫不同附表，依欄位時間戳智慧合併不互蓋）
 *
 * 更新部署方式（若之前已部署過，請用「管理部署作業」更新版本，網址才不會變！）：
 *  1. 將本檔案完整覆蓋貼入原 Apps Script 的 Code.gs 並儲存
 *  2. 點選右上角「部署」→「管理部署作業」
 *  3. 點選現有部署右上角的「✏️ 編輯」→ 版本選擇「建立新版本」→ 點選「部署」
 *  4. 原本的 /exec 網址完全不變，不需修改 config.js！
 */

const ARCHIVE_FOLDER_NAME = '新竹市消防局_到院前輸血PDF歸檔';
const COLLAB_SUBFOLDER_NAME = '_協作暫存';
const SHEET_ARCHIVE = '輸血案件歸檔總表';
const SHEET_SIGN = '遠端簽名暫存';
const SHEET_COLLAB = '案件協作暫存';

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    ok: true,
    version: 'v2-collab',
    service: '新竹市消防局 到院前緊急輸血雲端歸檔、遠端簽名與同案雙軌協作服務',
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(20000);
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(raw);
    const action = data.action || '';

    if (action === 'ping') {
      return jsonResponse({ ok: true, version: 'v2-collab', message: '連線成功' });
    }
    if (action === 'archiveCase') {
      return handleArchiveCase(data);
    }
    if (action === 'createSignSession') {
      return handleCreateSignSession(data);
    }
    if (action === 'getSignSession') {
      return handleGetSignSession(data);
    }
    if (action === 'submitSignature') {
      return handleSubmitSignature(data);
    }
    if (action === 'syncCase') {
      return handleSyncCase(data);
    }
    if (action === 'loadCase') {
      return handleLoadCase(data);
    }

    return jsonResponse({ ok: false, error: '未知的操作類型：' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function getOrCreateFolder(name, parentFolder) {
  const iter = parentFolder ? parentFolder.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parentFolder ? parentFolder.createFolder(name) : DriveApp.createFolder(name);
}

function getOrCreateSheet(sheetName, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(sheetName);
  if (!sh) {
    sh = ss.insertSheet(sheetName);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#e2e8f0');
    sh.setFrozenRows(1);
  }
  return sh;
}

function formatTwNow() {
  return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm:ss');
}

/* ==================== 1. PDF 雲端歸檔 ==================== */
function handleArchiveCase(data) {
  if (!data.pdfBase64 || !data.fileName) {
    return jsonResponse({ ok: false, error: '缺少 PDF 資料或檔名' });
  }

  const rootFolder = getOrCreateFolder(ARCHIVE_FOLDER_NAME);
  const yearTag = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy') + '年';
  const yearFolder = getOrCreateFolder(yearTag, rootFolder);

  const bytes = Utilities.base64Decode(data.pdfBase64);
  const blob = Utilities.newBlob(bytes, 'application/pdf', data.fileName);
  const file = yearFolder.createFile(blob);
  const fileUrl = file.getUrl();

  const headers = [
    '歸檔時間', '救護紀錄表案號', '出勤日期', '現場分隊', '領血分隊',
    '供血責任醫院', '受血責任醫院', '線上醫療指導醫師', '隨車EMT-P',
    '傷患姓名', '血袋號碼①', '血袋號碼②', '總輸注量(ml)', '疑似不良反應',
    'PDF檔名', '雲端PDF連結'
  ];
  const sh = getOrCreateSheet(SHEET_ARCHIVE, headers);
  const m = data.caseMeta || {};

  sh.appendRow([
    formatTwNow(),
    m.caseNo || '',
    m.date || '',
    m.dispatchUnit || '',
    m.pickupUnit || '',
    m.supplyHospital || '',
    m.receiveHospital || '',
    m.medicalDirector || '',
    m.sceneEmtp || '',
    m.patientName || '',
    m.barcode1 || '',
    m.barcode2 || '',
    m.totalVolumeMl || '',
    m.hasReaction || '否',
    data.fileName,
    fileUrl
  ]);

  return jsonResponse({
    ok: true,
    fileId: file.getId(),
    fileName: data.fileName,
    fileUrl: fileUrl
  });
}

/* ==================== 2. 遠端簽名工作階段 ==================== */
function handleCreateSignSession(data) {
  const headers = [
    'SessionId', 'SigKey', '建立時間', '案件摘要JSON',
    '已簽署', '簽署人', '簽署時間', '簽名資料'
  ];
  const sh = getOrCreateSheet(SHEET_SIGN, headers);
  sh.appendRow([
    data.sessionId,
    data.sigKey || '',
    formatTwNow(),
    JSON.stringify(data.summary || {}),
    'NO',
    '',
    '',
    ''
  ]);
  return jsonResponse({ ok: true, sessionId: data.sessionId });
}

function findRowByCol1(sh, targetVal) {
  const values = sh.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === String(targetVal)) {
      return { rowIdx: i + 1, row: values[i] };
    }
  }
  return null;
}

function handleGetSignSession(data) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SIGN);
  if (!sh) return jsonResponse({ ok: false, error: '尚無遠端簽名資料表' });
  const found = findRowByCol1(sh, data.sessionId);
  if (!found) return jsonResponse({ ok: false, error: '找不到此遠端簽名工作階段' });

  const row = found.row;
  let summary = {};
  try { summary = JSON.parse(row[3] || '{}'); } catch (_) {}

  let sigData = row[7] || '';
  if (sigData.indexOf('DRIVE_FILE:') === 0) {
    const fid = sigData.replace('DRIVE_FILE:', '');
    sigData = DriveApp.getFileById(fid).getBlob().getDataAsString();
  }

  return jsonResponse({
    ok: true,
    sessionId: row[0],
    sigKey: row[1],
    summary: summary,
    signed: row[4] === 'YES',
    signerName: row[5] || '',
    signedAt: row[6] || '',
    signatureDataUrl: sigData
  });
}

function handleSubmitSignature(data) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SIGN);
  if (!sh) return jsonResponse({ ok: false, error: '找不到遠端簽名資料表' });
  const found = findRowByCol1(sh, data.sessionId);
  if (!found) return jsonResponse({ ok: false, error: '無效的簽名連結' });

  const nowStr = formatTwNow();
  let sigPayload = data.signatureDataUrl || '';
  if (sigPayload.length > 45000) {
    const folder = getOrCreateFolder(ARCHIVE_FOLDER_NAME);
    const f = folder.createFile('sig_' + data.sessionId + '.txt', sigPayload, MimeType.PLAIN_TEXT);
    sigPayload = 'DRIVE_FILE:' + f.getId();
  }

  sh.getRange(found.rowIdx, 5, 1, 4).setValues([[
    'YES',
    data.signerName || '',
    nowStr,
    sigPayload
  ]]);

  return jsonResponse({ ok: true, signedAt: nowStr });
}

/* ==================== 3. 同案號雙軌即時協作同步（LWW 欄位級智慧合併） ==================== */
function sanitizeCaseNo(caseNo) {
  return String(caseNo || '').trim().replace(/[^\w\u4e00-\u9fa5-]/g, '_');
}

function getCollabSheet() {
  return getOrCreateSheet(SHEET_COLLAB, [
    '救護紀錄表案號', 'Drive檔案ID', '建立時間', '最後同步時間', '版本號', '參與裝置數'
  ]);
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// 欄位級 Last-Write-Wins 合併：空值與未修改欄位絕不覆蓋另一台平板已填寫的資料
function mergeTrees(cloudObj, clientObj, cloudTs, clientTs, mergedTs, prefix) {
  // 簽名區特殊處理：每格簽名物件作為原子單位（以 signatures.<key> 時間戳判定）
  if (prefix === 'signatures') {
    const out = {};
    const keys = {};
    Object.keys(cloudObj || {}).forEach((k) => { keys[k] = true; });
    Object.keys(clientObj || {}).forEach((k) => { keys[k] = true; });
    Object.keys(keys).forEach((k) => {
      const p = 'signatures.' + k;
      const cTs = Number((clientTs && clientTs[p]) || 0);
      const sTs = Number((cloudTs && cloudTs[p]) || 0);
      const cVal = clientObj ? clientObj[k] : undefined;
      const sVal = cloudObj ? cloudObj[k] : undefined;

      if (cTs > sTs) {
        if (cVal) out[k] = cVal;
        mergedTs[p] = cTs;
      } else if (sTs > cTs) {
        if (sVal) out[k] = sVal;
        mergedTs[p] = sTs;
      } else {
        const chosen = cVal || sVal;
        if (chosen) out[k] = chosen;
        if (cTs || sTs) mergedTs[p] = Math.max(cTs, sTs);
      }
    });
    return out;
  }

  // remoteSessions 合併（供兩邊都能看到待簽遠端連結）
  if (prefix === 'remoteSessions') {
    const out = {};
    const keys = {};
    Object.keys(cloudObj || {}).forEach((k) => { keys[k] = true; });
    Object.keys(clientObj || {}).forEach((k) => { keys[k] = true; });
    Object.keys(keys).forEach((k) => {
      const p = 'remoteSessions.' + k;
      const cTs = Number((clientTs && clientTs[p]) || 0);
      const sTs = Number((cloudTs && cloudTs[p]) || 0);
      const cVal = clientObj ? clientObj[k] : undefined;
      const sVal = cloudObj ? cloudObj[k] : undefined;
      if (cTs > sTs) {
        if (cVal) out[k] = cVal;
        mergedTs[p] = cTs;
      } else if (sTs > cTs) {
        if (sVal) out[k] = sVal;
        mergedTs[p] = sTs;
      } else if (sVal || cVal) {
        out[k] = sVal || cVal;
      }
    });
    return out;
  }

  if (Array.isArray(cloudObj) || Array.isArray(clientObj)) {
    const cArr = Array.isArray(clientObj) ? clientObj : [];
    const sArr = Array.isArray(cloudObj) ? cloudObj : [];
    const len = Math.max(cArr.length, sArr.length);
    const out = [];
    for (let i = 0; i < len; i++) {
      const p = prefix ? prefix + '.' + i : String(i);
      out[i] = mergeTrees(sArr[i], cArr[i], cloudTs, clientTs, mergedTs, p);
    }
    return out;
  }

  if (isPlainObject(cloudObj) || isPlainObject(clientObj)) {
    const out = {};
    const keys = {};
    if (isPlainObject(cloudObj)) Object.keys(cloudObj).forEach((k) => { keys[k] = true; });
    if (isPlainObject(clientObj)) Object.keys(clientObj).forEach((k) => { keys[k] = true; });
    Object.keys(keys).forEach((k) => {
      const p = prefix ? prefix + '.' + k : k;
      // guide.currentStep 為各裝置各自畫面頁碼，不強迫互相跳頁
      if (p === 'guide.currentStep') {
        out[k] = (clientObj && clientObj[k] !== undefined) ? clientObj[k] : (cloudObj ? cloudObj[k] : 1);
        return;
      }
      out[k] = mergeTrees(
        isPlainObject(cloudObj) ? cloudObj[k] : undefined,
        isPlainObject(clientObj) ? clientObj[k] : undefined,
        cloudTs,
        clientTs,
        mergedTs,
        p
      );
    });
    return out;
  }

  // 葉節點（字串、數字、布林）
  const cTs = Number((clientTs && clientTs[prefix]) || 0);
  const sTs = Number((cloudTs && cloudTs[prefix]) || 0);

  if (cTs > sTs) {
    mergedTs[prefix] = cTs;
    return clientObj;
  }
  if (sTs > cTs) {
    mergedTs[prefix] = sTs;
    return cloudObj;
  }
  // 兩邊皆無時間戳時，優先保留有值的那方（避免空白蓋掉已填內容）
  const clientHasVal = clientObj !== '' && clientObj !== false && clientObj !== null && clientObj !== undefined;
  const cloudHasVal = cloudObj !== '' && cloudObj !== false && cloudObj !== null && cloudObj !== undefined;
  if (cloudHasVal && !clientHasVal) return cloudObj;
  if (clientHasVal && !cloudHasVal) return clientObj;
  return clientObj !== undefined ? clientObj : cloudObj;
}

function handleLoadCase(data) {
  const cleanCase = sanitizeCaseNo(data.caseNo);
  if (!cleanCase) return jsonResponse({ ok: false, error: '請先輸入救護紀錄表案號' });

  const sh = getCollabSheet();
  const found = findRowByCol1(sh, cleanCase);
  if (!found) {
    return jsonResponse({ ok: true, exists: false, caseNo: cleanCase });
  }

  const fileId = found.row[1];
  const file = DriveApp.getFileById(fileId);
  const stored = JSON.parse(file.getBlob().getDataAsString() || '{}');
  return jsonResponse({
    ok: true,
    exists: true,
    caseNo: cleanCase,
    state: stored.state || {},
    fieldTs: stored.fieldTs || {},
    revision: Number(found.row[4] || 1),
    updatedAt: found.row[3] || ''
  });
}

function handleSyncCase(data) {
  const cleanCase = sanitizeCaseNo(data.caseNo);
  if (!cleanCase) return jsonResponse({ ok: false, error: '請先輸入救護紀錄表案號' });

  const sh = getCollabSheet();
  const found = findRowByCol1(sh, cleanCase);
  const nowStr = formatTwNow();

  let cloudState = {};
  let cloudTs = {};
  let clients = {};
  let file = null;
  let revision = 1;

  if (found) {
    const fileId = found.row[1];
    try {
      file = DriveApp.getFileById(fileId);
      const stored = JSON.parse(file.getBlob().getDataAsString() || '{}');
      cloudState = stored.state || {};
      cloudTs = stored.fieldTs || {};
      clients = stored.clients || {};
      revision = Number(found.row[4] || 1) + 1;
    } catch (_) {
      file = null;
    }
  }

  const clientState = data.state || {};
  const clientTs = data.fieldTs || {};
  if (data.clientId) clients[data.clientId] = nowStr;

  const mergedTs = {};
  const mergedState = found && file
    ? mergeTrees(cloudState, clientState, cloudTs, clientTs, mergedTs, '')
    : (function () {
        Object.keys(clientTs).forEach((k) => { mergedTs[k] = clientTs[k]; });
        return clientState;
      })();

  // 確保血袋條碼在附表 6 與附表 4 之間保持一致
  if (mergedState.form6 && mergedState.form4 && Array.isArray(mergedState.form4.bags)) {
    const b1 = mergedState.form6.barcode1 || (mergedState.form4.bags[0] && mergedState.form4.bags[0].barcode) || '';
    const b2 = mergedState.form6.barcode2 || (mergedState.form4.bags[1] && mergedState.form4.bags[1].barcode) || '';
    if (b1) {
      mergedState.form6.barcode1 = b1;
      if (mergedState.form4.bags[0]) mergedState.form4.bags[0].barcode = b1;
    }
    if (b2) {
      mergedState.form6.barcode2 = b2;
      if (mergedState.form4.bags[1]) mergedState.form4.bags[1].barcode = b2;
    }
  }

  const payloadStr = JSON.stringify({
    caseNo: cleanCase,
    updatedAt: nowStr,
    revision: revision,
    clients: clients,
    fieldTs: mergedTs,
    state: mergedState
  });

  if (file) {
    file.setContent(payloadStr);
    sh.getRange(found.rowIdx, 4, 1, 3).setValues([[nowStr, revision, Object.keys(clients).length]]);
  } else {
    const rootFolder = getOrCreateFolder(ARCHIVE_FOLDER_NAME);
    const collabFolder = getOrCreateFolder(COLLAB_SUBFOLDER_NAME, rootFolder);
    file = collabFolder.createFile('case_' + cleanCase + '.json', payloadStr, MimeType.PLAIN_TEXT);
    sh.appendRow([cleanCase, file.getId(), nowStr, nowStr, revision, Object.keys(clients).length]);
  }

  return jsonResponse({
    ok: true,
    caseNo: cleanCase,
    revision: revision,
    updatedAt: nowStr,
    deviceCount: Object.keys(clients).length,
    fieldTs: mergedTs,
    state: mergedState
  });
}
