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
app.get('/api/translate', async (req,res) => {
  const text = String(req.query.text || '').trim().slice(0,500);
  if (!text) return res.json({translation:''});
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q=' + encodeURIComponent(text);
    const response = await fetch(url, {signal:controller.signal, headers:{'User-Agent':'Mozilla/5.0'}});
    if (!response.ok) throw new Error('Translation service unavailable');
    const data = await response.json();
    const translation = Array.isArray(data[0]) ? data[0].map(part => part && part[0] || '').join('') : '';
    if (!translation) throw new Error('No translation returned');
    res.json({translation});
  } catch(e) { res.status(502).json({error:'翻译服务暂时繁忙，请稍后刷新'}); }
  finally { clearTimeout(timer); }
});
app.get('*', (req,res) => res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT, () => console.log(`GitHub Radar listening on ${PORT}`));