let password='', items=[], tab='all', saved=new Set(JSON.parse(localStorage.getItem('github-radar-saved')||'[]'));
const translations = new Map();
const translationCacheVersion = 'v2';
const $=id=>document.getElementById(id);
$('loginBtn').onclick=async()=>{const p=$('password').value; $('loginMsg').textContent='正在验证…'; try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:p})});const d=await r.json();if(!r.ok)throw Error(d.error);password=d.token;$('login').hidden=true;$('app').hidden=false;load();}catch(e){$('loginMsg').textContent=e.message;}};
$('password').addEventListener('keydown',e=>{if(e.key==='Enter')$('loginBtn').click()});
async function load(){ $('status').textContent='正在从 GitHub 获取热门项目…';try{const r=await fetch('/api/projects',{headers:{'x-site-password':password}});const d=await r.json();if(!r.ok)throw Error(d.error);items=d;translations.clear();$('status').textContent=`已加载 ${items.length} 个项目，正在翻译中文介绍（自动切换备用翻译服务）…`;render();translateDescriptions();}catch(e){$('status').textContent=e.message;}}
async function translateDescriptions(){
  let index=0, finished=0, failed=0; const failureReasons=new Set();
  async function worker(){while(index<items.length){const item=items[index++];if(!item.description||item.description==='暂无项目介绍')continue;
    const key='github-radar-translation:'+translationCacheVersion+':'+item.url;
    const cached=localStorage.getItem(key);if(cached){translations.set(item.url,cached);finished++;render();continue;}
    try{const r=await fetch('/api/translate?text='+encodeURIComponent(item.description));const d=await r.json();if(r.ok&&d.translation){translations.set(item.url,d.translation);localStorage.setItem(key,d.translation);}else{failed++;if(d.details) d.details.forEach(x=>failureReasons.add(x));else failureReasons.add(d.error||'请求失败');}}catch(e){failed++;failureReasons.add(e.message||'网络连接失败');}
    finished++;render();$('status').textContent=`中文翻译进度：${finished}/${items.length}${failed?'（暂时失败 '+failed+' 条）':''}`;
  }}
  await Promise.all(Array.from({length:4},()=>worker()));
  $('status').textContent=`翻译完成：${translations.size} 条成功${failed?'，'+failed+' 条失败':''}。${failureReasons.size?'失败原因：'+[...failureReasons].join('；'):'所有可翻译项目均已完成'}。点击页面刷新按钮可重试。`;
}
function render(){const q=$('search').value.toLowerCase();const list=items.filter(x=>(tab==='all'||saved.has(x.url))&&[x.name,x.description,x.language].join(' ').toLowerCase().includes(q));$('projects').innerHTML=list.map(x=>{const zh=translations.get(x.url);return `<article class="project"><h3><a href="${x.url}" target="_blank" rel="noopener">${esc(x.name)}</a></h3><p><strong>English / 英文：</strong><br>${esc(x.description)}</p>${zh?`<p><strong>中文翻译：</strong><br>${esc(zh)}</p>`:'<p class="muted">中文翻译：正在翻译…</p>'}<div class="meta"><span>★ ${x.stars.toLocaleString()}</span><span>${esc(x.language)}</span></div><button class="save" data-url="${x.url}">${saved.has(x.url)?'★ 已收藏':'☆ 收藏项目'}</button></article>`}).join('')||'<p class="muted">没有找到项目</p>';document.querySelectorAll('.save').forEach(b=>b.onclick=()=>{saved.has(b.dataset.url)?saved.delete(b.dataset.url):saved.add(b.dataset.url);localStorage.setItem('github-radar-saved',JSON.stringify([...saved]));render();});}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('search').oninput=render;$('refresh').onclick=load;document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));render();});