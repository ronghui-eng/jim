let password=sessionStorage.getItem('jim-site-session')||'', items=[], tab='all', category='all', feed='popular', saved=new Set(JSON.parse(localStorage.getItem('github-radar-saved')||'[]'));
const translations = new Map();
const translationCacheVersion = 'v3';
const $=id=>document.getElementById(id);
const dateText=value=>value?new Date(value).toLocaleDateString('zh-CN'):'未知';
$('loginBtn').onclick=async()=>{const p=$('password').value; $('loginMsg').textContent='正在验证…'; try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:p})});const d=await r.json();if(!r.ok)throw Error(d.error);password=d.token;sessionStorage.setItem('jim-site-session',password);$('login').hidden=true;$('app').hidden=false;load();}catch(e){$('loginMsg').textContent=e.message;}};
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
async function translateTextFree(text){
  const clean=value=>String(value||'').replace(/\\s+/g,' ').trim();
  const valid=value=>{const v=clean(value);return v&&v.toLowerCase()!==clean(text).toLowerCase()&&!/^\\[?\\s*(error|blocked|captcha)/i.test(v)?v:'';};
  const parseGoogle=data=>{
    if(!Array.isArray(data))return '';
    const parts=Array.isArray(data[0])?data[0]:[];
    return parts.map(part=>Array.isArray(part)?part[0]||'':'').join('').trim();
  };
  const errors=[];
  try{
    const params=new URLSearchParams({q:text,langpair:'en|zh-CN'});
    const response=await fetch('https://api.mymemory.translated.net/get?'+params.toString(),{headers:{'Accept':'application/json'}});
    if(!response.ok)throw new Error('MyMemory HTTP '+response.status);
    const data=await response.json(),translated=valid(data&&data.responseData&&data.responseData.translatedText);
    if(data.responseStatus===200&&translated)return translated;
    throw new Error(data&&data.responseDetails?String(data.responseDetails):'MyMemory 无有效译文');
  }catch(error){errors.push(error.message||'MyMemory 不可用');}
  for(const host of ['https://translate.googleapis.com','https://translate.google.com']){
    for(let attempt=0;attempt<2;attempt++){
      try{
        const params=new URLSearchParams({client:'gtx',sl:'en',tl:'zh-CN',dt:'t',q:text});
        const response=await fetch(host+'/translate_a/single?'+params.toString(),{headers:{'Accept':'application/json,text/plain,*/*'}});
        if(!response.ok)throw new Error('Google HTTP '+response.status);
        const data=await response.json(),translated=valid(parseGoogle(data));
        if(translated)return translated;
        throw new Error('Google 返回内容为空或无效');
      }catch(error){errors.push(error.message||'Google 翻译不可用');}
      if(attempt===0)await new Promise(resolve=>setTimeout(resolve,700));
    }
  }
  throw new Error('免费翻译接口暂时不可用（'+errors.join('；')+'）');
}
async function translateReadme(source){
  const lines=String(source||'').replace(/\r/g,'').split('\n'),out=[];let inCode=false,buffer=[],translatedChunks=0;
  const flush=async()=>{if(!buffer.length)return;if(translatedChunks)await new Promise(resolve=>setTimeout(resolve,1000));const tokens=[],raw=buffer.join('\n');const safe=raw.replace(/(!?\[[^\]]*\]\([^)]*\)|\x60[^\x60]*\x60|https?:\/\/[^\s)]+|<[^>]+>)/g,m=>{const key='ZXQKEEP'+tokens.length+'QXZ';tokens.push(m);return key;});const translated=await translateTextFree(safe);out.push(translated.replace(/ZXQKEEP(\d+)QXZ/g,(_,n)=>tokens[Number(n)]||''));translatedChunks++;buffer=[];};
  for(const line of lines){if(/^\s*(\x60{3}|~~~)/.test(line)){await flush();inCode=!inCode;out.push(line);continue;}if(inCode||!line.trim()){await flush();out.push(line);continue;}buffer.push(line);if(buffer.join('\n').length>=350)await flush();}
  await flush();return out.join('\n');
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
  $('summary').textContent='当前列表 '+items.length+' 个项目 · 已收藏 '+saved.size+' 个';
  const sortBy=$('sort').value;
  const list=items.filter(x=>(tab==='all'||saved.has(x.url))&&(category==='all'||projectCategory(x)===category)&&[x.name,x.description,x.language,...(x.topics||[])].join(' ').toLowerCase().includes(q)).sort((a,b)=>sortBy==='updated'?new Date(b.updated||0)-new Date(a.updated||0):sortBy==='created'?new Date(b.created||0)-new Date(a.created||0):sortBy==='name'?a.name.localeCompare(b.name):Number(b.stars||0)-Number(a.stars||0));
  $('projects').innerHTML=list.map(x=>{
    const zh=translations.get(x.url);
    const topics=(x.topics||[]).slice(0,5).map(t=>'<span class="topic">'+esc(t)+'</span>').join('');
    return `<article class="project"><h3><a href="${x.url}" target="_blank" rel="noopener">${esc(x.name)}</a></h3><p><strong>English / 英文：</strong><br>${esc(x.description)}</p>${zh?`<p><strong>中文翻译：</strong><br>${esc(zh)}</p>`:'<p class="muted">中文翻译：正在翻译…</p>'}<div class="meta"><span>★ ${x.stars.toLocaleString()}</span><span>${esc(x.language)}</span><span>创建于 ${dateText(x.created)}</span><span>更新于 ${dateText(x.updated)}</span></div>${topics?'<div class="topics">'+topics+'</div>':''}<div class="card-actions"><button class="save" data-url="${x.url}">${saved.has(x.url)?'★ 已收藏':'☆ 收藏项目'}</button><button class="details" data-name="${esc(x.name)}">查看详情</button></div><div class="detail" hidden></div></article>`;
  }).join('')||'<p class="muted">没有找到项目</p>';
  document.querySelectorAll('.details').forEach(b=>b.onclick=async()=>{
    const panel=b.parentElement.nextElementSibling;
    if(!panel.hidden){panel.hidden=true;b.textContent='查看详情';return;}
    panel.hidden=false;b.textContent='收起详情';if(panel.dataset.loaded==='1')return;
    panel.textContent='正在读取 GitHub 项目详情和 README…';
    try{
      const r=await fetch('/api/repo?name='+encodeURIComponent(b.dataset.name),{headers:{'x-site-password':password}});
      const d=await r.json();if(!r.ok)throw Error(d.error);
      panel.innerHTML='<div class="detail-meta">★ '+Number(d.stars).toLocaleString()+' · Fork '+Number(d.forks).toLocaleString()+' · Issue '+Number(d.open_issues).toLocaleString()+'<br>语言：'+esc(d.language)+' · 许可：'+esc(d.license)+'<br>创建：'+dateText(d.created)+' · 最近更新：'+dateText(d.updated)+(d.homepage?'<br>官网：<a href="'+esc(d.homepage)+'" target="_blank" rel="noopener">'+esc(d.homepage)+'</a>':'')+'</div><p>'+esc(d.description)+'</p><h4>README 项目说明</h4><div class="readme-tools"><button class="readme-translate">翻译 README 为中文</button><span class="readme-status muted">点击后开始免费翻译</span></div><div class="readme-view-tools"><button type="button" class="readme-view active" data-readme-view="original">英文原文</button><button type="button" class="readme-view" data-readme-view="chinese">中文译文</button></div><nav class="readme-toc" hidden></nav><section class="readme-pane readme-original-pane"><h5>英文原文</h5><div class="readme-content readme-original">'+renderMarkdown(d.readme)+'</div></section><section class="readme-pane readme-chinese" hidden><h5>中文翻译</h5><div class="readme-content readme-result"></div></section><a href="'+esc(d.html_url)+'" target="_blank" rel="noopener">在 GitHub 打开完整仓库 ↗</a>';
      const originalPane=panel.querySelector('.readme-original-pane'),chinesePane=panel.querySelector('.readme-chinese'),toc=panel.querySelector('.readme-toc');
      buildReadmeToc(panel.querySelector('.readme-original'),toc);bindReadmeTools(panel);
      panel.querySelectorAll('[data-readme-view]').forEach(view=>view.onclick=()=>{
        const chinese=view.dataset.readmeView==='chinese',hasChinese=!!panel.querySelector('.readme-result').innerHTML;
        if(chinese&&!hasChinese){panel.querySelector('.readme-status').textContent='请先点击“翻译 README 为中文”';return;}
        originalPane.hidden=chinese;chinesePane.hidden=!chinese;
        panel.querySelectorAll('[data-readme-view]').forEach(x=>x.classList.toggle('active',x===view));
        buildReadmeToc(chinese?panel.querySelector('.readme-result'):panel.querySelector('.readme-original'),toc);
      });
      panel.querySelector('.readme-translate').onclick=async()=>{
        const btn=panel.querySelector('.readme-translate'),status=panel.querySelector('.readme-status'),area=panel.querySelector('.readme-chinese'),output=panel.querySelector('.readme-result');
        const cacheKey='github-radar-readme:v3:'+b.dataset.name;
        const cached=localStorage.getItem(cacheKey);
        if(cached){output.innerHTML=renderMarkdown(cached);area.hidden=false;bindReadmeTools(area);status.textContent='已使用本地缓存译文';panel.querySelector('[data-readme-view="chinese"]').click();buildReadmeToc(output,panel.querySelector('.readme-toc'));return;}
        btn.disabled=true;status.textContent='正在逐段翻译 README，请稍候…';
        try{const translated=await translateReadme(d.readme||'');output.innerHTML=renderMarkdown(translated);area.hidden=false;bindReadmeTools(area);localStorage.setItem(cacheKey,translated);status.textContent='README 中文翻译完成';panel.querySelector('[data-readme-view="chinese"]').click();buildReadmeToc(output,toc);}
        catch(err){status.textContent='翻译暂时失败：'+err.message;}
        finally{btn.disabled=false;}
      };
      panel.dataset.loaded='1';
    }catch(e){panel.textContent=e.message;}
  });
  document.querySelectorAll('.save').forEach(b=>b.onclick=()=>{saved.has(b.dataset.url)?saved.delete(b.dataset.url):saved.add(b.dataset.url);localStorage.setItem('github-radar-saved',JSON.stringify([...saved]));render();});
}

function safeUrl(url){
  try{const u=new URL(url,location.href);return ['http:','https:','mailto:'].includes(u.protocol)?esc(u.href):'#';}catch{return '#';}
}
function inlineMarkdown(value){
  let s=esc(value);const code=[];
  s=s.replace(/\x60([^\x60]+)\x60/g,(_,v)=>{const k='@@CODE'+code.length+'@@';code.push('<code>'+v+'</code>');return k;});
  s=s.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)(?:\s+[^)]*)?\)/g,(_,alt,url)=>'<img src="'+safeUrl(url)+'" alt="'+alt+'" loading="lazy">');
  s=s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)(?:\s+[^)]*)?\)/g,(_,label,url)=>'<a href="'+safeUrl(url)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>');
  s=s.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/~~([^~]+)~~/g,'<del>$1</del>');
  return s.replace(/@@CODE(\d+)@@/g,(_,i)=>code[Number(i)]);
}
function slugifyHeading(value){return String(value).toLowerCase().replace(/<[^>]*>/g,'').replace(/[^a-z0-9\u4e00-\u9fff]+/g,'-').replace(/^-|-$/g,'')||'section';}
function renderMarkdown(source){
  const lines=String(source||'').replace(/\r/g,'').split('\n'),out=[];let paragraph=[],listType='',listItems=[],codeLines=[],inCode=false,codeLang='',codeIndex=0,headingCounts={};
  const flushParagraph=()=>{if(paragraph.length){out.push('<p>'+paragraph.map(inlineMarkdown).join('<br>')+'</p>');paragraph=[];}};
  const flushList=()=>{if(listItems.length){out.push('<'+listType+'>'+listItems.map(x=>'<li>'+x+'</li>').join('')+'</'+listType+'>');listItems=[];listType='';}};
  const flushCode=()=>{const n=codeIndex++;out.push('<div class="readme-code"><div class="readme-code-bar"><span>'+esc(codeLang||'代码')+'</span><button type="button" class="copy-code" data-code-index="'+n+'">复制代码</button></div><pre><code>'+esc(codeLines.join('\n'))+'</code></pre></div>');codeLines=[];};
  for(let i=0;i<lines.length;i++){
    const line=lines[i],fence=line.match(/^\s*(\x60{3}|~~~)(.*)$/);
    if(fence){flushParagraph();flushList();if(!inCode){inCode=true;codeLang=fence[2].trim();}else{flushCode();inCode=false;codeLang='';}continue;}
    if(inCode){codeLines.push(line);continue;}if(!line.trim()){flushParagraph();flushList();continue;}
    const heading=line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if(heading){flushParagraph();flushList();const n=heading[1].length,label=heading[2],base=slugifyHeading(label),count=headingCounts[base]||0;headingCounts[base]=count+1;out.push('<h'+n+' id="readme-'+base+(count?'-'+count:'')+'">'+inlineMarkdown(label)+'</h'+n+'>');continue;}
    if(/^\s*\|?.+\|.+\|?\s*$/.test(line)&&i+1<lines.length&&/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i+1])){
      flushParagraph();flushList();const rows=[line];i+=2;while(i<lines.length&&/^\s*\|.*\|\s*$/.test(lines[i]))rows.push(lines[i++]);i--;
      const cells=row=>row.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
      let table='<div class="readme-table-wrap"><table><thead><tr>'+cells(rows[0]).map(x=>'<th>'+inlineMarkdown(x)+'</th>').join('')+'</tr></thead><tbody>';
      rows.slice(1).forEach(r=>{table+='<tr>'+cells(r).map(x=>'<td>'+inlineMarkdown(x)+'</td>').join('')+'</tr>';});out.push(table+'</tbody></table></div>');continue;
    }
    const quote=line.match(/^\s*>\s?(.*)$/);if(quote){flushParagraph();flushList();out.push('<blockquote>'+inlineMarkdown(quote[1])+'</blockquote>');continue;}
    const item=line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if(item){flushParagraph();const type=/^\d/.test(item[2])?'ol':'ul';if(listType&&listType!==type)flushList();listType=type;const task=item[3].match(/^\[([ xX])\]\s*(.*)$/);listItems.push(task?'<span class="task-marker">'+(task[1].toLowerCase()==='x'?'☑':'☐')+'</span> '+inlineMarkdown(task[2]):inlineMarkdown(item[3]));continue;}
    if(/^\s*([-*_])\1\1+\s*$/.test(line)){flushParagraph();flushList();out.push('<hr>');continue;}
    flushList();paragraph.push(line.trim());
  }
  flushParagraph();flushList();if(inCode)flushCode();return out.join('');
}
function bindReadmeTools(root){
  root.querySelectorAll('.copy-code').forEach(button=>button.onclick=async()=>{const code=button.closest('.readme-code').querySelector('pre code').textContent;try{await navigator.clipboard.writeText(code);button.textContent='已复制';}catch{button.textContent='请手动复制';}setTimeout(()=>button.textContent='复制代码',1600);});
}
function buildReadmeToc(root,toc){
  const headings=[...root.querySelectorAll('h1[id],h2[id],h3[id]')];if(!headings.length){toc.hidden=true;return;}
  toc.hidden=false;toc.innerHTML='<strong>本页目录</strong><ol>'+headings.map(h=>'<li class="toc-level-'+h.tagName.toLowerCase()+'"><a href="#'+h.id+'">'+esc(h.textContent)+'</a></li>').join('')+'</ol>';
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('search').oninput=render;$('sort').onchange=render;$('refresh').onclick=()=>load();document.querySelectorAll('[data-feed]').forEach(b=>b.onclick=()=>load(b.dataset.feed));document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));render();});document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{category=b.dataset.category;document.querySelectorAll('[data-category]').forEach(x=>x.classList.toggle('active',x===b));render();});
if(password){$('login').hidden=true;$('app').hidden=false;load();}