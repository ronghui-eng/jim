let password='', items=[], tab='all', category='all', feed='popular', saved=new Set(JSON.parse(localStorage.getItem('github-radar-saved')||'[]'));
const translations = new Map();
const translationCacheVersion = 'v3';
const $=id=>document.getElementById(id);
$('loginBtn').onclick=async()=>{const p=$('password').value; $('loginMsg').textContent='正在验证…'; try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:p})});const d=await r.json();if(!r.ok)throw Error(d.error);password=d.token;$('login').hidden=true;$('app').hidden=false;load();}catch(e){$('loginMsg').textContent=e.message;}};
$('password').addEventListener('keydown',e=>{if(e.key==='Enter')$('loginBtn').click()});
async function load(nextFeed=feed){
  feed=nextFeed;
  document.querySelectorAll('[data-feed]').forEach(b=>b.classList.toggle('active',b.dataset.feed===feed));
  $('status').textContent=feed==='latest'?'正在查找最近7天新创建的 GitHub 项目…':'正在从 GitHub 获取热门项目…';
  try{
    const r=await fetch('/api/projects?feed='+feed,{headers:{'x-site-password':password}});
    const d=await r.json();
    if(!r.ok)throw Error(d.error);
    items=d;translations.clear();
    $('status').textContent='已加载 '+items.length+' 个项目，正在使用免费翻译服务翻译中文介绍…';
    render();translateDescriptions();
  }catch(e){$('status').textContent=e.message;}
}
async function translateDescriptions(){
  let index=0, finished=0, failed=0;
  const failureReasons=new Set();
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function translateInBrowser(text){
    const params=new URLSearchParams({q:text,langpair:'en|zh-CN'});
    try{
      const mm=await fetch('https://api.mymemory.translated.net/get?'+params.toString(),{headers:{'Accept':'application/json'}});
      if(!mm.ok) throw new Error('MyMemory HTTP '+mm.status);
      const md=await mm.json();
      const translated=md&&md.responseData&&md.responseData.translatedText;
      if(md.responseStatus===200&&translated&&translated.toLowerCase()!==text.toLowerCase()) return translated;
      throw new Error(md&&md.responseDetails?String(md.responseDetails):'MyMemory 未返回有效译文');
    }catch(firstError){
      const googleParams=new URLSearchParams({client:'gtx',sl:'en',tl:'zh-CN',dt:'t',q:text});
      const google=await fetch('https://translate.googleapis.com/translate_a/single?'+googleParams.toString());
      if(!google.ok) throw new Error('MyMemory：'+firstError.message+'；Google HTTP '+google.status);
      const gd=await google.json();
      const fallback=Array.isArray(gd)&&Array.isArray(gd[0])?gd[0].map(part=>part&&part[0]||'').join('').trim():'';
      if(!fallback||fallback.toLowerCase()===text.toLowerCase()) throw new Error('MyMemory：'+firstError.message+'；Google 未返回有效译文');
      return fallback;
    }
  }
  // Use the visitor's browser connection rather than Render's shared server IP.
  // This may avoid server-side IP throttling, but public services can still rate-limit.
  while(index<items.length){
    const item=items[index++];
    if(!item.description||item.description==='暂无项目介绍'){finished++;continue;}
    const key='github-radar-translation:v3:'+item.url;
    const cached=localStorage.getItem(key);
    if(cached){translations.set(item.url,cached);finished++;render();continue;}
    try{
      const zh=await translateInBrowser(item.description);
      translations.set(item.url,zh);
      localStorage.setItem(key,zh);
    }catch(e){
      failed++;
      failureReasons.add(e.message||'免费翻译接口暂时不可用');
    }
    finished++;
    render();
    $('status').textContent='中文翻译进度：'+finished+'/'+items.length+(failed?'（暂时失败 '+failed+' 条）':'');
    // Gentle pacing to reduce the chance of triggering public-service limits.
    if(index<items.length) await sleep(1200);
  }
  $('status').textContent='翻译完成：'+(items.length-failed)+' 条成功'+(failed?'，'+failed+' 条失败':'')+'。'+(failureReasons.size?'失败原因：'+[...failureReasons].join('；'):'所有可翻译项目均已完成')+'。点击刷新可重试。';
}
function projectCategory(x){
  const text=[x.name,x.description,x.language,...(x.topics||[])].join(' ').toLowerCase();
  if(/artificial-intelligence|machine-learning|deep-learning|llm|generative-ai|chatgpt|模型|人工智能|\bai\b|pytorch|tensorflow/.test(text))return 'ai';
  if(/developer-tools|framework|programming|compiler|javascript|typescript|python|rust|golang|java|代码|编程|开发|api|backend|frontend/.test(text))return 'dev';
  if(/productivity|automation|cli|terminal|workflow|browser|工具|效率|automation|搜索|管理/.test(text))return 'tools';
  if(/design|figma|ui|ux|svg|illustration|animation|creative|图像|绘图|设计|字体/.test(text))return 'design';
  if(/data-science|database|analytics|visualization|科学|数据|数据库|可视化|统计/.test(text))return 'data';
  return 'other';
}
function render(){
  const q=$('search').value.toLowerCase();
  const list=items.filter(x=>(tab==='all'||saved.has(x.url))&&(category==='all'||projectCategory(x)===category)&&[x.name,x.description,x.language,...(x.topics||[])].join(' ').toLowerCase().includes(q));
  $('projects').innerHTML=list.map(x=>{
    const zh=translations.get(x.url);
    const topics=(x.topics||[]).slice(0,5).map(t=>'<span class="topic">'+esc(t)+'</span>').join('');
    return `<article class="project"><h3><a href="${x.url}" target="_blank" rel="noopener">${esc(x.name)}</a></h3><p><strong>English / 英文：</strong><br>${esc(x.description)}</p>${zh?`<p><strong>中文翻译：</strong><br>${esc(zh)}</p>`:'<p class="muted">中文翻译：正在翻译…</p>'}<div class="meta"><span>★ ${x.stars.toLocaleString()}</span><span>${esc(x.language)}</span></div>${topics?'<div class="topics">'+topics+'</div>':''}<button class="save" data-url="${x.url}">${saved.has(x.url)?'★ 已收藏':'☆ 收藏项目'}</button></article>`;
  }).join('')||'<p class="muted">没有找到项目</p>';
  document.querySelectorAll('.save').forEach(b=>b.onclick=()=>{saved.has(b.dataset.url)?saved.delete(b.dataset.url):saved.add(b.dataset.url);localStorage.setItem('github-radar-saved',JSON.stringify([...saved]));render();});
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('search').oninput=render;$('refresh').onclick=()=>load();document.querySelectorAll('[data-feed]').forEach(b=>b.onclick=()=>load(b.dataset.feed));document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));render();});document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{category=b.dataset.category;document.querySelectorAll('[data-category]').forEach(x=>x.classList.toggle('active',x===b));render();});