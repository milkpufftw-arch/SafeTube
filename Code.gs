// 安裝前在這裡設定工作人員密碼。請使用至少 12 字元的隨機密碼。
// 留空會停用快速上架，許願與試算表人工審核仍可使用。
const ADMIN_PIN = '';

const SHEET_NAME = '影片白名單';
const SHEET_ID_KEY = 'SAFETUBE_SPREADSHEET_ID';
const HEADERS = [
  '狀態', '影片網址', '影片標題', '頻道名稱', '分類標籤', '適齡分層',
  '許願者／新增者', '審核人員與備註'
];
const APPROVED = '已核准';
const PENDING = '待審核';
const STATUSES = [APPROVED, PENDING, '已下架'];
const CATEGORIES = ['科普探索', '動物自然', '手作美術', '運動遊戲', '故事卡通', '音樂放鬆'];
const AGE_GROUPS = ['全齡 (7-12歲)', '低中年級 (7-9歲)', '高年級 (10-12歲)'];
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

// 建立或檢查工作表。第一次請在「試算表 → 擴充功能 → Apps Script」手動執行。
function setupSheet() {
  if (ADMIN_PIN && ADMIN_PIN.length < 12) {
    throw new Error('請在 Code.gs 頂部設定至少 12 字元的 ADMIN_PIN，或留空停用快速上架。');
  }
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error('請由要使用的試算表開啟 Apps Script，再執行 setupSheet。');
  }
  const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  }
  checkHeaders_(sheet);
  sheet.setFrozenRows(1);

  // 套用下拉選單，不改動既有資料值。
  const rowCount = sheet.getMaxRows() - 1;
  [[1, STATUSES], [5, CATEGORIES], [6, AGE_GROUPS]].forEach(function (entry) {
    const rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(entry[1], true)
      .setAllowInvalid(false)
      .build();
    sheet.getRange(2, entry[0], rowCount, 1).setDataValidation(rule);
  });
  PropertiesService.getScriptProperties().setProperty(SHEET_ID_KEY, spreadsheet.getId());
}

// 預設回傳白名單，也支援 GET action=add。公開前端以簡單 POST 送出表單，避免把
// 工作人員密碼及小名放在請求網址中。兩種方式使用相同的寫入邏輯。
function doGet(e) {
  const params = (e && e.parameter) || {};
  return handleRequest_(params, params.action || 'list');
}

function doPost(e) {
  const params = (e && e.parameter) || {};
  return handleRequest_(params, params.action || 'add');
}

function handleRequest_(params, action) {
  try {
    if (action === 'list') return json_({ ok: true, videos: listApproved_() });
    if (action === 'add') return json_(addVideo_(params));
    return json_({ ok: false, code: 'UNKNOWN_ACTION', message: '這項操作目前無法使用。' });
  } catch (_) {
    // 不把試算表資訊、請求參數或例外內容回傳至共用平板。
    return json_({ ok: false, code: 'SERVER_ERROR', message: '目前無法連線到影音館，請稍後再試。' });
  }
}

function getSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(SHEET_ID_KEY);
  if (!id) throw new Error('請先執行 setupSheet。');
  const sheet = SpreadsheetApp.openById(id).getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('找不到影片白名單工作表。');
  checkHeaders_(sheet);
  return sheet;
}

function checkHeaders_(sheet) {
  const actual = sheet.getRange(1, 1, 1, HEADERS.length).getDisplayValues()[0];
  if (!HEADERS.every(function (header, index) { return header === actual[index]; })) {
    throw new Error('請按照部署手冊確認 A 到 H 欄標題，再重新執行 setupSheet。');
  }
}

function listApproved_() {
  const sheet = getSheet_();
  const count = sheet.getLastRow() - 1;
  if (count < 1) return [];
  const videos = [];

  // 公開 API 只讀取 A 到 F 欄。小名、人員及交接備註只留在試算表。
  sheet.getRange(2, 1, count, 6).getDisplayValues().forEach(function (row) {
    if (row[0] !== APPROVED) return;
    const id = parseVideoId_(row[1]);
    if (!id) return;
    videos.push({
      id: id,
      title: row[2].trim() || '未命名影片',
      channel: row[3].trim() || '未知頻道',
      category: CATEGORIES.includes(row[4]) ? row[4] : '',
      ageGroup: AGE_GROUPS.includes(row[5]) ? row[5] : ''
    });
  });
  return videos;
}

function addVideo_(params) {
  const id = parseVideoId_(params.url);
  if (!id) {
    return { ok: false, code: 'INVALID_URL', message: '請貼上有效的 YouTube 影片網址或 11 碼影片 ID。' };
  }

  const sheet = getSheet_();
  if (hasVideo_(sheet, id)) return duplicate_();
  const metadata = fetchMetadata_(id);
  const approved = ADMIN_PIN.length >= 12 && params.pin === ADMIN_PIN;
  const category = CATEGORIES.includes(params.category) ? params.category : '';
  const ageGroup = approved && AGE_GROUPS.includes(params.ageGroup) ? params.ageGroup : AGE_GROUPS[0];

  // 查重與寫入共用一把鎖。外部 oEmbed 請求在取鎖前完成。
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    return { ok: false, code: 'BUSY', message: '這時有其他人正在送出影片，請稍等一下再試。' };
  }
  try {
    if (hasVideo_(sheet, id)) return duplicate_();
    sheet.appendRow([
      approved ? APPROVED : PENDING,
      watchUrl_(id),
      safeCell_(metadata.title),
      safeCell_(metadata.channel),
      category,
      ageGroup,
      safeCell_(oneLine_(params.requester, 80)),
      approved ? '工作人員直上' : ''
    ]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    status: approved ? APPROVED : PENDING,
    message: approved ? '影片已核准並上架。' : '許願成功，等待老師審核'
  };
}

function hasVideo_(sheet, id) {
  const count = sheet.getLastRow() - 1;
  return count > 0 && sheet.getRange(2, 2, count, 1).getDisplayValues().some(function (row) {
    return parseVideoId_(row[0]) === id;
  });
}

function duplicate_() {
  return { ok: false, code: 'DUPLICATE', message: '這部影片已經有人登記囉！可以請老師幫忙查看。' };
}

function parseVideoId_(value) {
  const input = typeof value === 'string' ? value.trim() : '';
  if (input.length > 2048) return '';
  if (VIDEO_ID_PATTERN.test(input)) return input;

  // Apps Script 沒有瀏覽器的 URL 類別。先比對完整的主機部分，再處理路徑及參數。
  const url = input.match(/^(?:https?:\/\/)?((?:(?:www|m)\.)?youtube\.com|(?:www\.)?youtu\.be)(\/[^\s]*)$/i);
  if (!url) return '';
  const host = url[1].toLowerCase();
  const suffix = url[2].split('#', 1)[0];
  const separator = suffix.indexOf('?');
  const path = separator === -1 ? suffix : suffix.slice(0, separator);
  const query = separator === -1 ? '' : suffix.slice(separator + 1);
  let id = '';

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    id = (path.match(/^\/([^/]+)\/?$/) || [])[1];
  } else if (path === '/watch') {
    const matches = query.split('&').filter(function (param) { return param.startsWith('v='); });
    if (matches.length === 1) id = matches[0].slice(2);
  } else {
    id = (path.match(/^\/shorts\/([^/]+)\/?$/) || [])[1];
  }

  return id && VIDEO_ID_PATTERN.test(id) ? id : '';
}

function watchUrl_(id) {
  return 'https://www.youtube.com/watch?v=' + id;
}

function fetchMetadata_(id) {
  const fallback = { title: '未命名影片', channel: '未知頻道' };
  try {
    const url = 'https://www.youtube.com/oembed?url=' + encodeURIComponent(watchUrl_(id)) + '&format=json';
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) return fallback;
    const data = JSON.parse(response.getContentText());
    return {
      title: oneLine_(data.title, 250) || fallback.title,
      channel: oneLine_(data.author_name, 150) || fallback.channel
    };
  } catch (_) {
    return fallback;
  }
}

function oneLine_(value, maxLength) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLength) : '';
}

function safeCell_(value) {
  // 公開輸入與外部影片資訊應原樣顯示，避免被試算表當成公式。
  return /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
