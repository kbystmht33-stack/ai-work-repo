/**
 * 見本6: 問い合わせを AI（Gemini）で種類に分け、返信の下書きを作る（架空の会社）
 * - シート「問い合わせ」の A列=受付日時, B列=問い合わせ内容
 * - C列=種類, D列=急ぎ度, E列=返信の下書き を AI が書く
 * - F列=確認（人がチェックしてから送る。AI の下書きはそのまま送らない）
 * API キーはコードに書かず、スクリプト プロパティ GEMINI_API_KEY に入れる
 * モデル名はスクリプト プロパティ GEMINI_MODEL で変えられる（無ければ下の DEFAULT_MODEL）
 */

const DEFAULT_MODEL = 'gemini-2.5-flash';
const SHEET_NAME = '問い合わせ';
const CATEGORIES = ['配送・発送', '注文の変更', '交換・返品', '商品の質問', '大口・見積り', '定期便', 'お礼・感想', 'その他'];
const URGENCY = ['高', '中', '低'];

const SHOP_INFO = [
  '会社: こむぎ焼菓子店（架空のお菓子の通販店）',
  '方針: ていねいで短い返信。約束できない日付は書かない。',
  '担当者が確かめることは「担当者が確認して改めてご連絡します」と書く。',
].join('\n');

/** メニューを足す（スプレッドシートを開いたとき） */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('AI 下書き')
    .addItem('空いている行を処理する', 'processInquiries')
    .addToUi();
}

/** C列が空、または「エラー」の行だけ AI で処理する（処理済みの行は飛ばす） */
function processInquiries() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('シート「' + SHEET_NAME + '」がありません（下のタブの名前を確かめてください）');
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('GEMINI_API_KEY');
  if (!key) throw new Error('スクリプト プロパティに GEMINI_API_KEY を入れてください');
  const model = props.getProperty('GEMINI_MODEL') || DEFAULT_MODEL;

  sheet.getRange(1, 3, 1, 4).setValues([['種類', '急ぎ度', '返信の下書き（AI）', '確認（人）']]);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const rows = sheet.getRange(2, 1, lastRow - 1, 3).getValues();

  let done = 0;
  let stopped = '';
  for (let i = 0; i < rows.length; i++) {
    const text = String(rows[i][1] || '').trim();
    const status = rows[i][2];
    if (!text || (status && status !== 'エラー')) continue; // 内容が空、または処理済み
    const result = askGemini_(key, model, text);
    const row = i + 2;
    sheet.getRange(row, 3, 1, 3).setValues([[result.category, result.urgency, result.reply]]);
    if (result.category === 'エラー') {
      if (result.code === 429) { stopped = '（回数の上限に当たったので止めました。1分待ってもう一度実行すると続きから動きます）'; break; }
      continue;
    }
    sheet.getRange(row, 6).insertCheckboxes();
    if (result.urgency === '高') sheet.getRange(row, 1, 1, 6).setBackground('#F8D7DA');
    done++;
    Utilities.sleep(1000); // 無料枠の回数制限に当たらないよう少し待つ
  }
  if (done === 0 && !stopped) {
    SpreadsheetApp.getActive().toast('処理する行がありませんでした。B列に問い合わせの文章が入っているか確かめてください。');
    return;
  }
  SpreadsheetApp.getActive().toast(done + ' 件を処理しました' + stopped + '。送る前に必ず人が確認してください。');
}

/** Gemini に1件を渡し、{category, urgency, reply, code} を受け取る */
function askGemini_(key, model, inquiry) {
  const prompt = [
    SHOP_INFO,
    '',
    '次のお客様の問い合わせを読み、種類・急ぎ度・返信の下書きを返してください。',
    '急ぎ度: 破損・届かない・発送前の変更は「高」',
    '返信の下書き: お客様への返信（150字以内・敬語・署名なし）',
    '',
    '問い合わせ: ' + inquiry,
  ].join('\n');

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            category: { type: 'STRING', enum: CATEGORIES },
            urgency: { type: 'STRING', enum: URGENCY },
            reply: { type: 'STRING' },
          },
          required: ['category', 'urgency', 'reply'],
        },
      },
    }),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code !== 200) {
    return { category: 'エラー', urgency: '', reply: 'AI の呼び出しに失敗（' + code + '）。キーとモデル名を確かめてください', code: code };
  }
  try {
    const body = JSON.parse(res.getContentText());
    const out = JSON.parse(body.candidates[0].content.parts[0].text);
    const category = CATEGORIES.indexOf(out.category) >= 0 ? out.category : 'その他';
    const urgency = URGENCY.indexOf(out.urgency) >= 0 ? out.urgency : '中';
    return { category: category, urgency: urgency, reply: out.reply || '', code: code };
  } catch (e) {
    return { category: 'エラー', urgency: '', reply: 'AI の答えを読み取れませんでした。もう一度実行してください', code: code };
  }
}
