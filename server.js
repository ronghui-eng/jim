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
    const q = encodeURIComponent('stars:>100 pushed:>2025-01-01');
    const r = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=30`, {headers});
    if (!r.ok) throw new Error(`GitHub API ${r.status}`);
    const data = await r.json();
    res.json((data.items || []).map(x => ({name:x.full_name, description:x.description || '暂无项目介绍', url:x.html_url, stars:x.stargazers_count, language:x.language || '未注明', updated:x.updated_at, topics:x.topics || []})));
  } catch(e) { res.status(502).json({error:'暂时无法读取 GitHub 项目：'+e.message}); }
});
const translationCache = new Map();
async function timedFetch(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, {...options, signal:controller.signal}); }
  finally { clearTimeout(timer); }
}
async function translateWithMyMemory(text) {
  const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=en|zh-CN';
  const response = await timedFetch(url, {headers:{'User-Agent':'jim-github-radar/1.0'}});
  if (!response.ok) throw new Error('MyMemory HTTP ' + response.status);
  const data = await response.json();
  const translated = data && data.responseData && data.responseData.translatedText;
  if (Number(data.responseStatus) !== 200 || !translated || translated.toLowerCase() === text.toLowerCase()) throw new Error('MyMemory did not return a translation');
  return translated.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}
async function translateWithGoogle(text) {
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q=' + encodeURIComponent(text);
  const response = await timedFetch(url, {headers:{'User-Agent':'Mozilla/5.0'}});
  if (!response.ok) throw new Error('Google HTTP ' + response.status);
  const data = await response.json();
  const translated = Array.isArray(data[0]) ? data[0].map(part => part && part[0] || '').join('') : '';
  if (!translated || translated.toLowerCase() === text.toLowerCase()) throw new Error('Google returned no translation');
  return translated;
}
app.get('/api/translate', async (req,res) => {
  const text = String(req.query.text || '').trim().slice(0,500);
  if (!text) return res.json({translation:''});
  const cacheKey = text.toLowerCase();
  if (translationCache.has(cacheKey)) return res.json({translation:translationCache.get(cacheKey),cached:true});
  const errors = [];
  for (const provider of [translateWithMyMemory, translateWithGoogle]) {
    try {
      const translation = await provider(text);
      translationCache.set(cacheKey, translation);
      if (translationCache.size > 1000) translationCache.delete(translationCache.keys().next().value);
      return res.json({translation});
    } catch (e) { errors.push(e.message); }
  }
  console.error('All translation providers failed:', errors.join('; '));
  res.status(502).json({error:'翻译服务请求失败', details:errors});
});
app.get('*', (req,res) => res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT, () => console.log(`GitHub Radar listening on ${PORT}`));