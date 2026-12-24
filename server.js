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
      query = `stars:>5 created:>=${since} fork:false`;
    } else {
      const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      query = `stars:>100 pushed:>=${since} fork:false`;
    }
    const page = Math.min(10, Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1));
    const q = encodeURIComponent(query);
    const r = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=${feed === 'latest' ? 'created' : 'stars'}&order=desc&per_page=30&page=${page}`, {headers});
    if (!r.ok) throw new Error(`GitHub API ${r.status}`);
    const data = await r.json();
    res.json((data.items || []).map(x => ({name:x.full_name, description:x.description || '暂无项目介绍', url:x.html_url, stars:x.stargazers_count, forks:x.forks_count || 0, openIssues:x.open_issues_count || 0, license:x.license ? (x.license.spdx_id || x.license.name) : '未注明', language:x.language || '未注明', updated:x.updated_at, created:x.created_at, topics:x.topics || []})));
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
async function timedFetch(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, {...options, signal:controller.signal}); }
  finally { clearTimeout(timer); }
}
function splitUtf8(text, maxBytes = 450) {
  const chunks = [];
  let current = '';
  for (const char of text) {
    if (Buffer.byteLength(current + char, 'utf8') > maxBytes && current) {
      chunks.push(current);
      current = '';
    }
    current += char;
  }
  if (current) chunks.push(current);
  return chunks;
}
async function translateWithMyMemory(text) {
  const chunks = splitUtf8(text, 430);
  const results = [];
  for (let i = 0; i < chunks.length; i++) {
    const params = new URLSearchParams({q:chunks[i],langpair:'en|zh-CN',mt:'1'});
    const response = await timedFetch('https://api.mymemory.translated.net/get?'+params.toString(), {
      headers:{'Accept':'application/json','User-Agent':'jim-github-project-explorer/1.0'}
    }, 12000);
    const data = await response.json().catch(()=>({}));
    if (!response.ok || Number(data.responseStatus) !== 200) {
      throw new Error('MyMemory '+(data.responseDetails || ('HTTP '+response.status)));
    }
    const translated = String(data.responseData?.translatedText || '').trim();
    if (!translated || translated.toLowerCase() === chunks[i].trim().toLowerCase()) {
      throw new Error('MyMemory 没有返回有效译文');
    }
    results.push(translated);
    if (i < chunks.length - 1) await new Promise(resolve=>setTimeout(resolve,350));
  }
  return results.join('');
}
async function translateWithLibreMirror(baseUrl, text) {
  const response = await timedFetch(baseUrl+'/translate', {
    method:'POST',
    headers:{'Content-Type':'application/json','Accept':'application/json','User-Agent':'jim-github-project-explorer/1.0'},
    body:JSON.stringify({q:text,source:'en',target:'zh'})
  }, 15000);
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(new URL(baseUrl).host+' HTTP '+response.status+(data.error?': '+data.error:''));
  const translated = String(data.translatedText || '').trim();
  if (!translated || translated.toLowerCase() === text.trim().toLowerCase()) throw new Error(new URL(baseUrl).host+' 未返回有效译文');
  return translated;
}
app.get('/api/translate', async (req,res) => {
  if (SITE_PASSWORD && req.get('x-site-password') !== SITE_PASSWORD) return res.status(401).json({error:'请先登录'});
  const text = String(req.query.text || '').trim().slice(0,1800);
  if (!text) return res.json({translation:''});
  const cacheKey = text.toLowerCase();
  if (translationCache.has(cacheKey)) return res.json({translation:translationCache.get(cacheKey),cached:true});
  const appsScriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  if (!appsScriptUrl) return res.status(503).json({error:'尚未连接 Google Apps Script 翻译服务，请在 Render 设置 GOOGLE_APPS_SCRIPT_URL。'});
  try {
    const params = new URLSearchParams({text});
    const response = await timedFetch(appsScriptUrl + (appsScriptUrl.includes('?') ? '&' : '?') + params.toString(), {
      headers:{'Accept':'application/json','User-Agent':'jim-github-project-explorer/1.0'}
    }, 30000);
    const body = await response.text();
    let data;
    try { data = JSON.parse(body); }
    catch (_) {
      const preview = body.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,180);
      const host = (()=>{try{return new URL(response.url).host;}catch(_){return 'unknown';}})();
      throw new Error('Google Apps Script 没有返回 JSON（HTTP '+response.status+'，最终地址 '+host+'，内容类型 '+(response.headers.get('content-type')||'未知')+'）。响应内容：'+(preview||'空白')+'。请检查 Web App 是否部署为“执行身份：我自己、访问权限：任何人”，并使用 /exec 结尾的部署网址。');
    }
    if (!response.ok) throw new Error('Google Apps Script HTTP '+response.status+'：'+(data.error||'请求失败'));
    const translation = String(data.translation || '').trim();
    if (!translation || translation.toLowerCase() === text.toLowerCase()) throw new Error(data.error || 'Google Apps Script 返回了空译文。请检查 Apps Script 的执行记录及 LanguageApp 授权。');
    translationCache.set(cacheKey,translation);
    return res.json({translation,provider:'Google Apps Script'});
  } catch (e) {
    console.error('Google Apps Script translation failed:',e.message);
    return res.status(502).json({error:'Google Apps Script 翻译失败：'+e.message});
  }
});
app.get('*', (req,res) => res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT, () => console.log(`GitHub Radar listening on ${PORT}`));