/**
 * 店舗別売上の週次集計と Slack 通知（見本）
 * シート「日次売上」: A=日付, B=店舗, C=売上（円）
 */
const SOURCE_SHEET = '日次売上';
const REPORT_SHEET = '週次集計';
const ALERT_THRESHOLD = -0.10; // 前週比 -10% 以下で通知

function weeklyReport() {
  runReport(new Date());
}

// 練習・確認用: 見本データ（9/14〜9/27）の週で動かす
function weeklyReportSample() {
  runReport(new Date(2026, 8, 28)); // 2026/09/28（月）
}

function runReport(baseDate) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const source = ss.getSheetByName(SOURCE_SHEET) || ss.getSheets()[0]; // 名前が違っても1枚目のシートを読む
  const rows = source.getDataRange().getValues().slice(1);

  const today = new Date(baseDate);
  today.setHours(0, 0, 0, 0);
  const lastWeekStart = addDays(today, -7);  // 先週の月曜
  const prevWeekStart = addDays(today, -14); // 前々週の月曜

  const lastWeek = {};
  const prevWeek = {};
  rows.forEach(([date, store, sales]) => {
    if (!date || !store) return;
    const d = new Date(date);
    if (typeof sales !== 'number') throw new Error(`売上が数字ではありません: ${store} ${d.toLocaleDateString()}`);
    if (d >= lastWeekStart && d < today) lastWeek[store] = (lastWeek[store] || 0) + sales;
    else if (d >= prevWeekStart && d < lastWeekStart) prevWeek[store] = (prevWeek[store] || 0) + sales;
  });

  const stores = [...new Set([...Object.keys(lastWeek), ...Object.keys(prevWeek)])].sort();
  const table = stores.map(store => {
    const cur = lastWeek[store] || 0;
    const prev = prevWeek[store] || 0;
    const change = prev ? (cur - prev) / prev : null;
    return [store, prev, cur, change];
  });

  writeReport(ss, lastWeekStart, table);

  const alerts = table.filter(([, , , change]) => change !== null && change <= ALERT_THRESHOLD);
  if (!alerts.length) return;
  if (PropertiesService.getScriptProperties().getProperty('SLACK_WEBHOOK_URL')) notifySlack(lastWeekStart, alerts);
  else Logger.log('通知先が未設定のため、Slack には送りませんでした: ' + alerts.map(a => a[0]).join('、'));
}

function writeReport(ss, weekStart, table) {
  const sheet = ss.getSheetByName(REPORT_SHEET) || ss.insertSheet(REPORT_SHEET);
  sheet.clear();
  sheet.getRange(1, 1).setValue(`${fmt(weekStart)} の週`);
  sheet.getRange(2, 1, 1, 4).setValues([['店舗', '前々週', '先週', '前週比']]);
  if (table.length) {
    sheet.getRange(3, 1, table.length, 4).setValues(table.map(r => [r[0], r[1], r[2], r[3] === null ? '―' : r[3]]));
    sheet.getRange(3, 2, table.length, 2).setNumberFormat('#,##0');
    sheet.getRange(3, 4, table.length, 1).setNumberFormat('0.0%');
    // 前週比が基準以下の店舗の行に色を付ける
    table.forEach((r, i) => {
      if (r[3] !== null && r[3] <= ALERT_THRESHOLD) sheet.getRange(3 + i, 1, 1, 4).setBackground('#F8D7DA');
    });
  }
}

function notifySlack(weekStart, alerts) {
  const url = PropertiesService.getScriptProperties().getProperty('SLACK_WEBHOOK_URL');
  if (!url) throw new Error('スクリプト プロパティ SLACK_WEBHOOK_URL が設定されていません');
  const lines = alerts.map(([store, prev, cur, change]) =>
    `・${store}: ${cur.toLocaleString()}円（前週比 ${(change * 100).toFixed(1)}%）`);
  const text = `【売上注意】${fmt(weekStart)} の週、前週比 ${ALERT_THRESHOLD * 100}% 以下の店舗\n${lines.join('\n')}`;
  UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ text }) });
}

function addDays(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function fmt(d) {
  return Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy/MM/dd');
}
