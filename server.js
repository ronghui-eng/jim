const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;
const SITE_PASSWORD = process.env.SITE_PASSWORD;
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.post('/api/login', (req, res) => {
  if (!SITE_PASSWORD) return res.status(503).json({error:'网站尚未设置访问密码，请在部署环境变量中设置 SITE_PASSWORD。'});
  if (req.body.password !== SITE_PASSWORD) return res.status(401).json({error:'密码不正确'});
  res.json({ok:true, token: SITE_PASSWORD});
});
app.get('/api/projects', async (req,res) => {
  if (SITE_PASSWORD && req.get('x-site-password') !== SITE_PASSWORD) return res.status(401).json({error:'请先登录'});
  try {
    const headers = {'Accept':'application/vnd.github+json','User-Agent':'github-radar-cn'};
    if (GITHUB_TOKEN) headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
    const feed = req.query.feed === 'latest' ? 'latest' : 'popular';
    let query;
    if (feed === 'latest') {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      query = `stars:>5 created:>=${since}`;
    } else {
      const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      query = `stars:>100 pushed:>=${since}`;
    }
    const q = encodeURIComponent(query);
    const r = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=${feed === 'latest' ? 'created' : 'stars'}&order=desc&per_page=30`, {headers});
    if (!r.ok) throw new Error(`GitHub API ${r.status}`);
    const data = await r.json();
    res.json((data.items || []).map(x => ({name:x.full_name, description:x.description || '暂无项目介绍', url:x.html_url, stars:x.stargazers_count, language:x.language || '未注明', updated:x.updated_at, created:x.created_at, topics:x.topics || []})));
  } catch(e) { res.status(502).json({error:'暂时无法读取 GitHub 项目：'+e.message}); }
});
app.get('/api/repo', async (req,res) => {
  if (SITE_PASSWORD && req.get('x-site-password') !== SITE_PASSWORD) return res.status(401).json({error:'请先登录'});
  const name = String(req.query.name || '');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(name)) return res.status(400).json({error:'项目名称格式不正确'});
  try {
    const headers = {'Accept':'application/vnd.github+json','User-Agent':'github-radar-cn'};
    if (GITHUB_TOKEN) headers.Authorization = 'Bearer ' + GITHUB_TOKEN;
    const base = 'https://api.github.com/repos/' + name;
    const repoResponse = await fetch(base, {headers});
    if (!repoResponse.ok) { const body = await repoResponse.json().catch(()=>({})); const remaining = repoResponse.headers.get('x-ratelimit-remaining'); const reset = repoResponse.headers.get('x-ratelimit-reset'); const message = body && body.message ? body.message : '请求被拒绝'; if (repoResponse.status === 403 && remaining === '0') throw new Error('GitHub 公共 API 请求次数已用完（每小时限额）。请在 Render 添加免费的 GITHUB_TOKEN，或等待限额重置。'); throw new Error('GitHub API ' + repoResponse.status + '：' + message + (remaining !== null ? '；剩余请求次数：' + remaining : '') + (reset ? '；重置时间：' + new Date(Number(reset)*1000).toLocaleString('zh-CN') : '')); }
    const info = await repoResponse.json();
    let readme = '该项目暂未提供 README。';
    const readmeResponse = await fetch(base + '/readme', {headers});
    if (readmeResponse.ok) { const file = await readmeResponse.json(); if (file.content && file.encoding === 'base64') readme = Buffer.from(file.content, 'base64').toString('utf8').slice(0, 7000); } else if (readmeResponse.status === 403) { const remaining = readmeResponse.headers.get('x-ratelimit-remaining'); if (remaining === '0') readme = 'GitHub API 请求次数已达每小时上限。项目基本资料已读取，但 README 暂时无法加载。'; }
    res.json({name:info.full_name,html_url:info.html_url,homepage:info.homepage || '',stars:info.stargazers_count,forks:info.forks_count,open_issues:info.open_issues_count,language:info.language || '未注明',license:info.license ? info.license.name : '未注明',created:info.created_at,updated:info.updated_at,description:info.description || '暂无项目介绍',readme});
  } catch(e) { res.status(502).json({error:'读取项目详情失败：'+e.message}); }
});
const translationCache = new Map();
async function timedFetch(url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, {...options, signal:controller.signal}); }
  finally { clearTimeout(timer); }
}
async function translateWithGemini(text) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('缺少 GEMINI_API_KEY：需要先在 Render 添加 Gemini API Key');
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=' + encodeURIComponent(key);
  const response = await timedFetch(url, {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      contents:[{parts:[{text:'请将下面的 GitHub 开源项目介绍准确翻译成简体中文。保留技术名词、产品名、代码标识和专有名词，不要解释，不要添加内容，只输出译文：\\n\\n'+text}]}],
      generationConfig:{temperature:0.1, maxOutputTokens:500}
    })
  });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) {
    const message = data && data.error && data.error.message ? data.error.message : 'Gemini HTTP '+response.status;
    throw new Error('Gemini API '+response.status+': '+message);
  }
  const translated = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts
    ? data.candidates[0].content.parts.map(p=>p.text||'').join('').trim() : '';
  if (!translated) throw new Error('Gemini 返回了空译文');
  return translated;
}
app.get('/api/translate', async (req,res) => {
  const text = String(req.query.text || '').trim().slice(0,500);
  if (!text) return res.json({translation:''});
  const cacheKey = text.toLowerCase();
  if (translationCache.has(cacheKey)) return res.json({translation:translationCache.get(cacheKey),cached:true});
  try {
    const translation = await translateWithGemini(text);
    translationCache.set(cacheKey, translation);
    if (translationCache.size > 1000) translationCache.delete(translationCache.keys().next().value);
    return res.json({translation});
  } catch (e) {
    console.error('Translation failed:', e.message);
    return res.status(e.message.startsWith('缺少 GEMINI_API_KEY') ? 503 : 502).json({error:'翻译失败',details:[e.message]});
  }
});
app.get('*', (req,res) => res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT, () => console.log(`GitHub Radar listening on ${PORT}`));