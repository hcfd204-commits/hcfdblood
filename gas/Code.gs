/**
 * 新竹市消防局 到院前緊急輸血系統 - Google Apps Script 雲端後端
 * 功能：
 *  1. 接收前端填妥之全套 6 份附表 PDF（含簽名），直接存檔至 Google 雲端硬碟備查資料夾
 *  2. 自動於 Google 試算表「輸血案件歸檔總表」寫入案件摘要與雲端 PDF 連結
 *  3. 支援線上醫療指導醫師「一次性遠端簽名連結」建立、簽署回傳與現場平板同步
 *
 * 部署方式：
 *  1. 建立一個新的 Google 試算表（例如：新竹市消防局_到院前輸血歸檔總表）
 *  2. 點選上方選單「擴充功能」→「Apps Script」
 *  3. 將本檔案完整貼入 Code.gs 並儲存
 *  4. 點選右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *  5. 執行身分：「我」；誰可以存取：「所有人」→ 點選「部署」並授權
 *  6. 複製產生的網頁應用程式網址（.../exec），直接貼入專案 js/config.js 的 gasWebAppUrl 欄位即可啟用！
 */

const ARCHIVE_FOLDER_NAME = '新竹市消防局_到院前輸血PDF歸檔';
const SHEET_ARCHIVE = '輸血案件歸檔總表';
const SHEET_SIGN = '遠端簽名暫存';

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: '新竹市消防局 到院前緊急輸血雲端歸檔與遠端簽名服務',
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(15000);
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(raw);
    const action = data.action || '';

    if (action === 'ping') {
      return jsonResponse({ ok: true, message: '連線成功' });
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

    return jsonResponse({ ok: false, error: '未知的操作類型：' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function getOrCreateFolder(name) {
  const iter = DriveApp.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return DriveApp.createFolder(name);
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

function handleArchiveCase(data) {
  if (!data.pdfBase64 || !data.fileName) {
    return jsonResponse({ ok: false, error: '缺少 PDF 資料或檔名' });
  }

  const rootFolder = getOrCreateFolder(ARCHIVE_FOLDER_NAME);
  const yearTag = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy') + '年';
  const subIter = rootFolder.getFoldersByName(yearTag);
  const yearFolder = subIter.hasNext() ? subIter.next() : rootFolder.createFolder(yearTag);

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

function findSignRow(sh, sessionId) {
  const values = sh.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === String(sessionId)) {
      return { rowIdx: i + 1, row: values[i] };
    }
  }
  return null;
}

function handleGetSignSession(data) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SIGN);
  if (!sh) return jsonResponse({ ok: false, error: '尚無遠端簽名資料表' });
  const found = findSignRow(sh, data.sessionId);
  if (!found) return jsonResponse({ ok: false, error: '找不到此遠端簽名工作階段' });

  const row = found.row;
  let summary = {};
  try { summary = JSON.parse(row[3] || '{}'); } catch (_) {}

  let sigData = row[7] || '';
  // 若簽名過大改存 Drive 檔案 ID，於此自動讀回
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
  const found = findSignRow(sh, data.sessionId);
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
