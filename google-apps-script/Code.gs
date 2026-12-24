/**
 * jim 网站免费 README 翻译服务
 * 部署为 Web 应用：执行身份选择“我”，访问权限选择“任何人”。
 * 使用 Google Apps Script 内置 LanguageApp，不需要 API Key 或绑定付费账户。
 */
function doGet(e) {
  try {
    var text = String((e && e.parameter && e.parameter.text) || '').trim();
    if (!text) return json_({ error: '缺少待翻译文本' });
    if (text.length > 1800) return json_({ error: '单次文本不能超过 1800 个字符' });
    var translated = LanguageApp.translate(text, 'en', 'zh-CN');
    if (!translated || translated.trim().toLowerCase() === text.toLowerCase()) {
      return json_({ error: 'Google Apps Script 没有返回有效译文' });
    }
    return json_({ translation: translated, provider: 'Google Apps Script' });
  } catch (err) {
    return json_({ error: String(err && err.message || err) });
  }
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
