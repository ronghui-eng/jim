let password=sessionStorage.getItem('jim-site-session')||'', items=[], tab='all', category='all', feed='popular', page=1, hasMore=false, isLoadingMore=false, language='all', license='all', topicFilter='all', saved=new Set(JSON.parse(localStorage.getItem('github-radar-saved')||'[]')), recentViewed=JSON.parse(localStorage.getItem('jim-recent-viewed')||'[]');
const translations = new Map();
let savedSearches=JSON.parse(localStorage.getItem('jim-saved-searches')||'[]');
let projectNotes=JSON.parse(localStorage.getItem('jim-project-notes')||'{}'), myRatings=JSON.parse(localStorage.getItem('jim-project-ratings')||'{}'), projectStatuses=JSON.parse(localStorage.getItem('jim-project-statuses')||'{}'), pinnedProjects=new Set(JSON.parse(localStorage.getItem('jim-pinned-projects')||'[]')), bulkSelection=new Set(), projectTags=JSON.parse(localStorage.getItem('jim-project-tags')||'{}'), tagFilter='all', projectCollections=JSON.parse(localStorage.getItem('jim-project-collections')||'{}'), collectionFilter='all', hiddenProjects=new Set(JSON.parse(localStorage.getItem('jim-hidden-projects')||'[]')), compareSelection=[];
const translationCacheVersion = 'v4';
function currentFilterSnapshot(){return {q:$('search').value,language:$('languageFilter').value,license:$('licenseFilter').value,tag:$('tagFilter').value,collection:$('collectionFilter').value,minForks:$('minForks').value,updatedWithin:$('updatedWithin').value,status:$('statusFilter').value,rating:$('ratingFilter').value,minStars:$('minStars').value,sort:$('sort').value,category,tab,topicFilter};}
function updateSavedSearchOptions(){const select=$('savedSearchSelect');if(!select)return;const previous=select.value;select.innerHTML='<option value="">我的已保存筛选…</option>'+savedSearches.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('');if(previous&&savedSearches[Number(previous)])select.value=previous;}
function saveCurrentSearch(){const name=prompt('给这组筛选起个名字，例如：高星 AI 工具');if(!name||!name.trim())return;const clean=name.trim().slice(0,40),snapshot=currentFilterSnapshot();const index=savedSearches.findIndex(x=>x.name===clean);if(index>=0)savedSearches[index]={name:clean,filters:snapshot};else savedSearches.push({name:clean,filters:snapshot});savedSearches=savedSearches.slice(-30);localStorage.setItem('jim-saved-searches',JSON.stringify(savedSearches));updateSavedSearchOptions();$('status').textContent='已保存筛选：'+clean;}
function applySavedSearch(index){const entry=savedSearches[Number(index)];if(!entry||!entry.filters)return;const f=entry.filters;const set=(id,key)=>{if($(id)&&f[key]!==undefined)$(id).value=f[key];};set('search','q');set('languageFilter','language');set('licenseFilter','license');set('tagFilter','tag');set('collectionFilter','collection');set('minForks','minForks');set('updatedWithin','updatedWithin');set('statusFilter','status');set('ratingFilter','rating');set('minStars','minStars');set('sort','sort');language=f.language||'all';license=f.license||'all';tagFilter=f.tag||'all';collectionFilter=f.collection||'all';category=f.category||'all';tab=f.tab||'all';topicFilter=f.topicFilter||'all';document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('[data-category]').forEach(b=>b.classList.toggle('active',b.dataset.category===category));$('clearRecent').hidden=tab!=='recent';render();$('status').textContent='已应用筛选：'+entry.name;}
function deleteSavedSearch(){const select=$('savedSearchSelect'),index=Number(select.value);if(!select.value||!savedSearches[index]){ $('status').textContent='请先选择一组已保存筛选。';return;}const name=savedSearches[index].name;if(!confirm('删除已保存筛选「'+name+'」？'))return;savedSearches.splice(index,1);localStorage.setItem('jim-saved-searches',JSON.stringify(savedSearches));updateSavedSearchOptions();$('status').textContent='已删除筛选：'+name;}
const $=id=>document.getElementById(id);
const mobileFilterDrawer=document.querySelector('.filter-drawer');
if(mobileFilterDrawer&&window.matchMedia('(max-width:700px)').matches)mobileFilterDrawer.open=false;
document.querySelectorAll('.mobile-top-button').forEach(button=>button.onclick=()=>window.scrollTo({top:0,behavior:'smooth'}));
const dateText=value=>value?new Date(value).toLocaleDateString('zh-CN'):'未知';
$('loginBtn').onclick=async()=>{const p=$('password').value; $('loginMsg').textContent='正在验证…'; try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:p})});const d=await r.json();if(!r.ok)throw Error(d.error);password=d.token;sessionStorage.setItem('jim-site-session',password);$('login').hidden=true;$('app').hidden=false;load();}catch(e){$('loginMsg').textContent=e.message;}};
$('password').addEventListener('keydown',e=>{if(e.key==='Enter')$('loginBtn').click()});
async function load(nextFeed=feed){
  feed=nextFeed;page=1;hasMore=false;isLoadingMore=false;language='all';license='all';topicFilter='all';tagFilter='all';compareSelection=[];updateCompareBar();$('languageFilter').value='all';$('licenseFilter').value='all';if($('tagFilter'))$('tagFilter').value='all';
  document.querySelectorAll('[data-feed]').forEach(b=>b.classList.toggle('active',b.dataset.feed===feed));
  $('status').textContent=feed==='latest'?'正在查找最近7天新创建的 GitHub 项目…':'正在从 GitHub 获取热门项目…';$('loadMore').hidden=true;
  try{const r=await fetch('/api/projects?feed='+feed+'&page=1',{headers:{'x-site-password':password}});const d=await r.json();if(!r.ok)throw Error(d.error);
    items=d;hasMore=d.length===30;translations.clear();updateLanguageOptions();updateLicenseOptions();updateTagOptions();updateCollectionOptions();$('status').textContent='已加载 '+items.length+' 个项目，正在翻译中文介绍…';render();translateDescriptions(items);
  }catch(e){$('status').textContent=e.message;}
}
async function loadMoreProjects(){
  if(isLoadingMore||!hasMore)return;isLoadingMore=true;$('loadMore').disabled=true;$('loadMore').textContent='正在加载…';
  try{const nextPage=page+1;const r=await fetch('/api/projects?feed='+feed+'&page='+nextPage,{headers:{'x-site-password':password}});const d=await r.json();if(!r.ok)throw Error(d.error);
    const known=new Set(items.map(x=>x.url)),fresh=d.filter(x=>!known.has(x.url));items.push(...fresh);page=nextPage;hasMore=d.length===30&&page<10;updateLanguageOptions();updateLicenseOptions();render();
    $('status').textContent='已加载 '+items.length+' 个项目'+(hasMore?'，还可以继续加载':'，已显示当前结果');translateDescriptions(fresh);
  }catch(e){$('status').textContent='加载更多失败：'+e.message;}
  finally{isLoadingMore=false;$('loadMore').disabled=false;$('loadMore').textContent='加载更多项目';$('loadMore').hidden=!hasMore;}
}
function updateLicenseOptions(){
  const select=$('licenseFilter'),previous=license,licenses=[...new Set(items.map(x=>x.license).filter(x=>x&&x!=='未注明'))].sort((a,b)=>a.localeCompare(b));
  select.innerHTML='<option value="all">全部许可证</option>'+licenses.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
  license=licenses.includes(previous)?previous:'all';select.value=license;
}
function updateCollectionOptions(){
  const select=$('collectionFilter');if(!select)return;const previous=collectionFilter,groups=[...new Set(Object.values(projectCollections).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  select.innerHTML='<option value="all">全部我的清单</option>'+groups.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
  collectionFilter=groups.includes(previous)?previous:'all';select.value=collectionFilter;
}
function updateTagOptions(){
  const select=$('tagFilter');if(!select)return;const previous=tagFilter,tags=[...new Set(Object.values(projectTags).flat().filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  select.innerHTML='<option value="all">全部我的标签</option>'+tags.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
  tagFilter=tags.includes(previous)?previous:'all';select.value=tagFilter;
}
function updateLanguageOptions(){
  const select=$('languageFilter'),previous=language,langs=[...new Set(items.map(x=>x.language).filter(x=>x&&x!=='未注明'))].sort((a,b)=>a.localeCompare(b));
  select.innerHTML='<option value="all">全部编程语言</option>'+langs.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
  language=langs.includes(previous)?previous:'all';select.value=language;$('loadMore').hidden=!hasMore;
}
async function translateDescriptions(targetItems=items){
  let finished=0, failed=0;
  const failureReasons=new Set();
  for(const item of targetItems){
    if(!item.description||item.description==='暂无项目介绍'){finished++;continue;}
    const key='github-radar-translation:v4:'+item.url;
    const cached=localStorage.getItem(key);
    if(cached){translations.set(item.url,cached);updateDescriptionTranslation(item,cached);finished++;continue;}
    try{
      const zh=await translateTextFree(item.description);
      translations.set(item.url,zh);
      localStorage.setItem(key,zh);
      updateDescriptionTranslation(item,zh);
    }catch(e){
      failed++;
      failureReasons.add(e.message||'Google Apps Script 翻译失败');
    }
    finished++;
    $('status').textContent='中文翻译进度：'+finished+'/'+targetItems.length+(failed?'（失败 '+failed+' 条）':'');
    if(finished<targetItems.length) await new Promise(resolve=>setTimeout(resolve,900));
  }
  $('status').textContent='翻译完成：'+(targetItems.length-failed)+' 条成功'+(failed?'，'+failed+' 条失败':'')+'。'+(failureReasons.size?'失败原因：'+[...failureReasons].join('；'):'全部使用你的 Google Apps Script 免费翻译服务')+'。';
}
function updateDescriptionTranslation(item, translated){
  const saveButton=[...document.querySelectorAll('.save')].find(button=>button.dataset.url===item.url);
  const card=saveButton?.closest('.project');
  const target=card?.querySelector('.translated-description');
  if(target) target.innerHTML='<strong>中文翻译：</strong><br>'+esc(translated);
}
async function translateTextFree(text){
  const params=new URLSearchParams({text});
  const response=await fetch('/api/translate?'+params.toString(),{headers:{'x-site-password':password,'Accept':'application/json'}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.details||data.error||'翻译请求失败（HTTP '+response.status+'）');
  const translation=String(data.translation||'').trim();
  if(!translation||translation.toLowerCase()===String(text).trim().toLowerCase())throw new Error('免费翻译服务未返回有效译文');
  return translation;
}
async function translateReadme(source){
  const lines=String(source||'').replace(/\r/g,'').split('\n'),out=[];let inCode=false,buffer=[],translatedChunks=0;
  const flush=async()=>{if(!buffer.length)return;if(translatedChunks)await new Promise(resolve=>setTimeout(resolve,1000));const tokens=[],raw=buffer.join('\n');const safe=raw.replace(/(!?\[[^\]]*\]\([^)]*\)|\x60[^\x60]*\x60|https?:\/\/[^\s)]+|<[^>]+>)/g,m=>{const key='ZXQKEEP'+tokens.length+'QXZ';tokens.push(m);return key;});let translated;try{translated=await translateTextFree(safe);}catch(error){if(String(error.message||'').includes('没有返回有效译文')){out.push(raw);translatedChunks++;buffer=[];return;}throw error;}out.push(translated.replace(/ZXQKEEP(\d+)QXZ/g,(_,n)=>tokens[Number(n)]||''));translatedChunks++;buffer=[];};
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
function recordRecent(url){
  if(!url)return;
  recentViewed=[url,...recentViewed.filter(x=>x!==url)].slice(0,50);
  localStorage.setItem('jim-recent-viewed',JSON.stringify(recentViewed));
}
function render(){
  const q=$('search').value.toLowerCase();
  $('loadMore').hidden=!hasMore;
  const sortBy=$('sort').value;
  const list=items.filter(x=>(tab==='all'||(tab==='saved'&&saved.has(x.url))||(tab==='recent'&&recentViewed.includes(x.url))||(tab==='pinned'&&pinnedProjects.has(x.url))||(tab==='hidden'&&hiddenProjects.has(x.url)))&&(category==='all'||projectCategory(x)===category)&&(language==='all'||x.language===language)&&(license==='all'||x.license===license)&&(! $('statusFilter')||$('statusFilter').value==='all'||(projectStatuses[x.url]||'unread')===$('statusFilter').value)&&(topicFilter==='all'||(x.topics||[]).includes(topicFilter))&&(tagFilter==='all'||(projectTags[x.url]||[]).includes(tagFilter))&&(collectionFilter==='all'||projectCollections[x.url]===collectionFilter)&&(!Number($('ratingFilter').value)||Number(myRatings[x.url]||0)>=Number($('ratingFilter').value))&&Number(x.stars||0)>=Number($('minStars').value||0)&&Number(x.forks||0)>=Number($('minForks').value||0)&&(!Number($('updatedWithin').value)||Date.now()-new Date(x.updated||0).getTime()<=Number($('updatedWithin').value)*86400000)&&[x.name,x.description,translations.get(x.url)||'',projectNotes[x.url]||'',(projectTags[x.url]||[]).join('、'),myRatings[x.url]||'',projectStatuses[x.url]||'',(projectTags[x.url]||[]).join(' '),pinnedProjects.has(x.url)?'重点关注':'',x.language,...(x.topics||[])].join(' ').toLowerCase().includes(q)).sort((a,b)=>tab==='recent'?recentViewed.indexOf(a.url)-recentViewed.indexOf(b.url):sortBy==='updated'?new Date(b.updated||0)-new Date(a.updated||0):sortBy==='created'?new Date(b.created||0)-new Date(a.created||0):sortBy==='name'?a.name.localeCompare(b.name):sortBy==='forks'?Number(b.forks||0)-Number(a.forks||0):sortBy==='issues'?Number(b.openIssues||0)-Number(a.openIssues||0):sortBy==='rating'?Number(myRatings[b.url]||0)-Number(myRatings[a.url]||0):sortBy==='status'?(['done','using','planned','unread','ignored'].indexOf(projectStatuses[a.url]||'unread')-['done','using','planned','unread','ignored'].indexOf(projectStatuses[b.url]||'unread')):sortBy==='pinned'?Number(pinnedProjects.has(b.url))-Number(pinnedProjects.has(a.url)):Number(b.stars||0)-Number(a.stars||0));
  $('projects').innerHTML=list.map(x=>{
    const zh=translations.get(x.url);
    const topics=(x.topics||[]).slice(0,5).map(t=>'<button type="button" class="topic topic-filter" data-topic="'+esc(t)+'" title="点击筛选此主题">'+esc(t)+'</button>').join('');
    return `<article class="project${bulkSelection.has(x.url)?' bulk-selected':''}" data-url="${esc(x.url)}"><label class="bulk-select"><input type="checkbox" class="select-project" data-url="${esc(x.url)}" ${bulkSelection.has(x.url)?'checked':''}> 选择</label><h3><a href="${x.url}" target="_blank" rel="noopener">${esc(x.name)}</a></h3><p><strong>English / 英文：</strong><br>${esc(x.description)}</p>${zh?`<p class="translated-description"><strong>中文翻译：</strong><br>${esc(zh)}</p>`:'<p class="translated-description muted">中文翻译：正在翻译…</p>'}<div class="meta"><span>★ ${Number(x.stars||0).toLocaleString()}</span><span>Fork ${Number(x.forks||0).toLocaleString()}</span><span>Issue ${Number(x.openIssues||0).toLocaleString()}</span><span>${esc(x.language)}</span><span>许可证 ${esc(x.license||'未注明')}</span><span>创建于 ${dateText(x.created)}</span><span>更新于 ${dateText(x.updated)}</span></div>${topics?'<div class="topics">'+topics+'</div>':''}${projectCollections[x.url]?'<p class="project-collection"><strong>我的清单：</strong>'+esc(projectCollections[x.url])+'</p>':''}${(projectTags[x.url]||[]).length?'<div class="personal-tags">'+projectTags[x.url].map(t=>'<button type="button" class="personal-tag" data-tag="'+esc(t)+'">'+esc(t)+'</button>').join('')+'</div>':''}${projectNotes[x.url]?'<p class="project-note"><strong>我的备注：</strong>'+esc(projectNotes[x.url])+'</p>':''}${myRatings[x.url]?'<p class="project-rating"><strong>我的评分：</strong>'+('★'.repeat(Number(myRatings[x.url])))+('☆'.repeat(5-Number(myRatings[x.url])))+'（'+myRatings[x.url]+'/5）</p>':''}<div class="project-status-row"><label>项目进度：</label><select class="project-status" data-url="${esc(x.url)}"><option value="unread" ${(projectStatuses[x.url]||'unread')==='unread'?'selected':''}>未开始</option><option value="planned" ${projectStatuses[x.url]==='planned'?'selected':''}>想尝试</option><option value="using" ${projectStatuses[x.url]==='using'?'selected':''}>正在使用</option><option value="done" ${projectStatuses[x.url]==='done'?'selected':''}>已完成</option><option value="ignored" ${projectStatuses[x.url]==='ignored'?'selected':''}>暂不考虑</option></select></div><div class="card-actions"><button class="hide-project" data-url="${esc(x.url)}">${hiddenProjects.has(x.url)?'恢复显示':'暂时隐藏'}</button><button class="pin-project" data-url="${esc(x.url)}">${pinnedProjects.has(x.url)?'★ 已重点关注':'☆ 重点关注'}</button><button class="compare-project" data-url="${esc(x.url)}">${compareSelection.includes(x.url)?'✓ 已加入对比':'加入对比'}</button><button class="note-project" data-url="${esc(x.url)}" data-name="${esc(x.name)}">${projectNotes[x.url]?'编辑备注':'添加备注'}</button><button class="manage-tags" data-url="${esc(x.url)}" data-name="${esc(x.name)}">管理标签</button><button class="manage-collection" data-url="${esc(x.url)}" data-name="${esc(x.name)}">设置清单</button><button class="rate-project" data-url="${esc(x.url)}" data-name="${esc(x.name)}">${myRatings[x.url]?'修改评分':'个人评分'}</button><button class="save" data-url="${x.url}">${saved.has(x.url)?'★ 已收藏':'☆ 收藏项目'}</button><button class="details" data-name="${esc(x.name)}" data-url="${esc(x.url)}">查看详情</button><button class="copy-link" data-url="${esc(x.url)}">复制链接</button></div><div class="detail" hidden></div></article>`;
  }).join('')||'<p class="muted">没有找到项目</p>';
  const statusCounts={planned:0,using:0,done:0,ignored:0};Object.values(projectStatuses).forEach(v=>{if(statusCounts[v]!==undefined)statusCounts[v]++;});
  $('summary').textContent='已加载 '+items.length+' 个项目 · 当前符合条件 '+document.querySelectorAll('.project').length+' 个 · 已收藏 '+saved.size+' 个 · 想尝试 '+statusCounts.planned+' · 正在使用 '+statusCounts.using+' · 已完成 '+statusCounts.done+(tab==='recent'?' · 最近浏览 '+recentViewed.length+' 个':'')+' · 重点关注 '+pinnedProjects.size+' 个'+(topicFilter!=='all'?' · 主题：'+topicFilter:'');
  document.querySelectorAll('.hide-project').forEach(b=>b.onclick=()=>{const url=b.dataset.url;if(hiddenProjects.has(url))hiddenProjects.delete(url);else hiddenProjects.add(url);localStorage.setItem('jim-hidden-projects',JSON.stringify([...hiddenProjects]));render();$('status').textContent=hiddenProjects.has(url)?'项目已隐藏，可在「已隐藏」标签中恢复。':'项目已恢复显示。';});
  const detailModal=$('detailModal'),detailPanel=$('detailModalBody');
  const closeDetail=()=>{detailModal.hidden=true;document.body.classList.remove('modal-open');};
  $('closeDetail').onclick=closeDetail;
  detailModal.addEventListener('click',event=>{if(event.target===detailModal)closeDetail();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!detailModal.hidden)closeDetail();});
  document.querySelectorAll('.details').forEach(button=>button.onclick=async()=>{
    const repo=button.dataset.name;recordRecent(button.dataset.url);
    $('detailModalTitle').textContent=repo;
    detailModal.hidden=false;document.body.classList.add('modal-open');
    detailPanel.scrollTop=0;
    if(detailPanel.dataset.repo===repo&&detailPanel.dataset.loaded==='1')return;
    detailPanel.dataset.repo=repo;detailPanel.dataset.loaded='0';
    detailPanel.innerHTML='<p class="detail-loading">正在读取 GitHub 项目详情和 README…</p>';
    try{
      const response=await fetch('/api/repo?name='+encodeURIComponent(repo),{headers:{'x-site-password':password}});
      const data=await response.json();if(!response.ok)throw Error(data.error);
      detailPanel.innerHTML='<div class="detail-meta">★ '+Number(data.stars).toLocaleString()+' · Fork '+Number(data.forks).toLocaleString()+' · Issue '+Number(data.open_issues).toLocaleString()+'<br>语言：'+esc(data.language)+' · 许可：'+esc(data.license)+'<br>创建：'+dateText(data.created)+' · 最近更新：'+dateText(data.updated)+(data.homepage?'<br>官网：<a href="'+esc(data.homepage)+'" target="_blank" rel="noopener">'+esc(data.homepage)+'</a>':'')+'</div><p>'+esc(data.description)+'</p><h4>README 项目说明</h4><div class="readme-tools"><button class="readme-translate">翻译 README 为中文</button><span class="readme-status muted">点击后开始免费翻译</span></div><div class="readme-view-tools"><button type="button" class="readme-view active" data-readme-view="original">英文原文</button><button type="button" class="readme-view" data-readme-view="chinese">中文译文</button></div><nav class="readme-toc" hidden></nav><section class="readme-pane readme-original-pane"><h5>英文原文</h5><div class="readme-content readme-original">'+renderMarkdown(data.readme)+'</div></section><section class="readme-pane readme-chinese" hidden><h5>中文翻译</h5><div class="readme-content readme-result"></div></section><a href="'+esc(data.html_url)+'" target="_blank" rel="noopener">在 GitHub 打开完整仓库 ↗</a>';
      const originalPane=detailPanel.querySelector('.readme-original-pane'),chinesePane=detailPanel.querySelector('.readme-chinese'),toc=detailPanel.querySelector('.readme-toc');
      buildReadmeToc(detailPanel.querySelector('.readme-original'),toc);bindReadmeTools(detailPanel);
      detailPanel.querySelectorAll('[data-readme-view]').forEach(view=>view.onclick=()=>{
        const chinese=view.dataset.readmeView==='chinese',hasChinese=!!detailPanel.querySelector('.readme-result').innerHTML;
        if(chinese&&!hasChinese){detailPanel.querySelector('.readme-status').textContent='请先点击“翻译 README 为中文”';return;}
        originalPane.hidden=chinese;chinesePane.hidden=!chinese;
        detailPanel.querySelectorAll('[data-readme-view]').forEach(item=>item.classList.toggle('active',item===view));
        buildReadmeToc(chinese?detailPanel.querySelector('.readme-result'):detailPanel.querySelector('.readme-original'),toc);
        detailPanel.scrollTop=0;
      });
      detailPanel.querySelector('.readme-translate').onclick=async()=>{
        const btn=detailPanel.querySelector('.readme-translate'),status=detailPanel.querySelector('.readme-status'),area=detailPanel.querySelector('.readme-chinese'),output=detailPanel.querySelector('.readme-result');
        const cacheKey='github-radar-readme:v5:'+repo,cached=localStorage.getItem(cacheKey);
        if(cached){output.innerHTML=renderMarkdown(cached);area.hidden=false;bindReadmeTools(area);status.textContent='已使用本地缓存译文';detailPanel.querySelector('[data-readme-view="chinese"]').click();return;}
        btn.disabled=true;status.textContent='正在逐段翻译 README，请稍候…';
        try{const translated=await translateReadme(data.readme||'');output.innerHTML=renderMarkdown(translated);area.hidden=false;bindReadmeTools(area);localStorage.setItem(cacheKey,translated);status.textContent='README 中文翻译完成';detailPanel.querySelector('[data-readme-view="chinese"]').click();buildReadmeToc(output,toc);}
        catch(error){status.textContent='翻译暂时失败：'+error.message;}
        finally{btn.disabled=false;}
      };
      detailPanel.dataset.loaded='1';
    }catch(error){detailPanel.innerHTML='<p class="detail-error">读取详情失败：'+esc(error.message)+'</p>';}
  });
  document.querySelectorAll('.topic-filter').forEach(b=>b.onclick=()=>{topicFilter=b.dataset.topic;render();$('status').textContent='已按主题筛选：'+topicFilter+'；再次点击清空筛选可恢复全部。';});
  document.querySelectorAll('.select-project').forEach(input=>input.onchange=()=>{if(input.checked)bulkSelection.add(input.dataset.url);else bulkSelection.delete(input.dataset.url);updateBulkBar();input.closest('.project')?.classList.toggle('bulk-selected',input.checked);});
  document.querySelectorAll('.personal-tag').forEach(b=>b.onclick=()=>{tagFilter=b.dataset.tag;$('tagFilter').value=tagFilter;render();$('status').textContent='已按我的标签筛选：'+tagFilter+'。';});
  document.querySelectorAll('.manage-collection').forEach(b=>b.onclick=()=>{const current=projectCollections[b.dataset.url]||'';const value=window.prompt('为 '+b.dataset.name+' 设置清单名称（例如：AI工具、待研究、开发框架）；留空并确定可移出清单：',current);if(value===null)return;const name=value.trim().slice(0,30);if(name)projectCollections[b.dataset.url]=name;else delete projectCollections[b.dataset.url];localStorage.setItem('jim-project-collections',JSON.stringify(projectCollections));updateCollectionOptions();render();$('status').textContent=name?'已加入清单「'+name+'」。':'已移出个人清单。';});
  document.querySelectorAll('.manage-tags').forEach(b=>b.onclick=()=>{const current=(projectTags[b.dataset.url]||[]).join(', ');const value=window.prompt('为 '+b.dataset.name+' 设置个人标签，用逗号分隔；留空可清除：',current);if(value===null)return;const tags=[...new Set(value.split(/[,，、]/).map(x=>x.trim()).filter(Boolean))].slice(0,12);if(tags.length)projectTags[b.dataset.url]=tags;else delete projectTags[b.dataset.url];localStorage.setItem('jim-project-tags',JSON.stringify(projectTags));updateTagOptions();render();$('status').textContent=tags.length?'个人标签已保存。':'个人标签已清除。';});
  document.querySelectorAll('.pin-project').forEach(b=>b.onclick=()=>{const url=b.dataset.url;if(pinnedProjects.has(url))pinnedProjects.delete(url);else pinnedProjects.add(url);localStorage.setItem('jim-pinned-projects',JSON.stringify([...pinnedProjects]));render();$('status').textContent=pinnedProjects.has(url)?'已加入重点关注。':'已取消重点关注。';});
  document.querySelectorAll('.compare-project').forEach(b=>b.onclick=()=>{const url=b.dataset.url;if(compareSelection.includes(url))compareSelection=compareSelection.filter(x=>x!==url);else if(compareSelection.length>=3){$('status').textContent='最多同时对比 3 个项目，请先移除一个。';return;}else compareSelection.push(url);render();updateCompareBar();});
  document.querySelectorAll('.project-status').forEach(select=>select.onchange=()=>{const value=select.value;if(value==='unread')delete projectStatuses[select.dataset.url];else projectStatuses[select.dataset.url]=value;localStorage.setItem('jim-project-statuses',JSON.stringify(projectStatuses));render();$('status').textContent='项目进度已更新。';});
  document.querySelectorAll('.rate-project').forEach(b=>b.onclick=()=>{const current=myRatings[b.dataset.url]||'';const value=window.prompt('给 '+b.dataset.name+' 评分（1-5 分，输入 0 可清除）：',current);if(value===null)return;const score=Number(value);if(!Number.isInteger(score)||score<0||score>5){$('status').textContent='评分请输入 1 到 5 的整数；输入 0 可清除。';return;}if(score)myRatings[b.dataset.url]=score;else delete myRatings[b.dataset.url];localStorage.setItem('jim-project-ratings',JSON.stringify(myRatings));render();$('status').textContent=score?'项目评分已保存。':'项目评分已清除。';});
  document.querySelectorAll('.note-project').forEach(b=>b.onclick=()=>{const current=projectNotes[b.dataset.url]||'';const value=window.prompt('给 '+b.dataset.name+' 写备注（留空并确定可删除备注）：',current);if(value===null)return;const note=value.trim();if(note)projectNotes[b.dataset.url]=note;else delete projectNotes[b.dataset.url];localStorage.setItem('jim-project-notes',JSON.stringify(projectNotes));render();$('status').textContent=note?'项目备注已保存。':'项目备注已清除。';});
  document.querySelectorAll('.save').forEach(b=>b.onclick=()=>{saved.has(b.dataset.url)?saved.delete(b.dataset.url):saved.add(b.dataset.url);localStorage.setItem('github-radar-saved',JSON.stringify([...saved]));render();});
  document.querySelectorAll('.copy-link').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.url);b.textContent='已复制';}catch{b.textContent='复制失败';}setTimeout(()=>b.textContent='复制链接',1500);});
  updateBulkBar();
}

function updateBulkBar(){const bar=$('bulkBar');if(!bar)return;bar.hidden=false;$('bulkCount').textContent='已选择 '+bulkSelection.size+' 个项目';}
function bulkItems(){return [...bulkSelection].map(url=>items.find(x=>x.url===url)).filter(Boolean);}
$('selectVisible').onclick=()=>{document.querySelectorAll('#projects .project').forEach(card=>bulkSelection.add(card.dataset.url));render();};
$('clearBulk').onclick=()=>{bulkSelection.clear();render();};
$('bulkSave').onclick=()=>{bulkItems().forEach(x=>saved.add(x.url));localStorage.setItem('github-radar-saved',JSON.stringify([...saved]));$('status').textContent='已将 '+bulkSelection.size+' 个项目加入收藏。';bulkSelection.clear();render();};
$('bulkHide').onclick=()=>{const selected=bulkItems();const restore=tab==='hidden';selected.forEach(x=>{if(restore)hiddenProjects.delete(x.url);else hiddenProjects.add(x.url);});localStorage.setItem('jim-hidden-projects',JSON.stringify([...hiddenProjects]));$('status').textContent=restore?'已恢复 '+selected.length+' 个项目。':'已隐藏 '+selected.length+' 个项目，可在「已隐藏」标签中恢复。';bulkSelection.clear();render();};
$('bulkCollection').onclick=()=>{const selected=bulkItems();if(!selected.length){$('status').textContent='请先勾选项目。';return;}const name=window.prompt('给选中的 '+selected.length+' 个项目设置清单名称；留空并确定可移出清单：','');if(name===null)return;const value=name.trim().slice(0,30);selected.forEach(x=>{if(value)projectCollections[x.url]=value;else delete projectCollections[x.url];});localStorage.setItem('jim-project-collections',JSON.stringify(projectCollections));updateCollectionOptions();$('status').textContent=value?'已将 '+selected.length+' 个项目加入清单「'+value+'」。':'已将 '+selected.length+' 个项目移出个人清单。';bulkSelection.clear();render();};
$('bulkPin').onclick=()=>{bulkItems().forEach(x=>pinnedProjects.add(x.url));localStorage.setItem('jim-pinned-projects',JSON.stringify([...pinnedProjects]));$('status').textContent='已将 '+bulkSelection.size+' 个项目加入重点关注。';bulkSelection.clear();render();};
$('bulkStatus').onchange=()=>{const value=$('bulkStatus').value;if(!value)return;bulkItems().forEach(x=>{if(value==='unread')delete projectStatuses[x.url];else projectStatuses[x.url]=value;});localStorage.setItem('jim-project-statuses',JSON.stringify(projectStatuses));$('status').textContent='已批量更新 '+bulkSelection.size+' 个项目的进度。';bulkSelection.clear();$('bulkStatus').value='';render();};
function updateCompareBar(){const bar=$('compareBar');if(!bar)return;bar.hidden=compareSelection.length===0;$('compareCount').textContent='已选择 '+compareSelection.length+' / 3 个项目';}
function openCompare(){const selected=compareSelection.map(url=>items.find(x=>x.url===url)).filter(Boolean);if(selected.length<2){$('status').textContent='请至少选择 2 个项目再进行对比。';return;}const fields=[['项目名称',x=>x.name],['英文介绍',x=>x.description],['中文介绍',x=>translations.get(x.url)||'尚未翻译'],['我的备注',x=>projectNotes[x.url]||'无'],['个人评分',x=>myRatings[x.url]?(myRatings[x.url]+'/5'):'未评分'],['项目进度',x=>({unread:'未开始',planned:'想尝试',using:'正在使用',done:'已完成',ignored:'暂不考虑'})[projectStatuses[x.url]||'unread']],['我的标签',x=>(projectTags[x.url]||[]).join('、')||'无'],['我的清单',x=>projectCollections[x.url]||'未分组'],['Star',x=>Number(x.stars||0).toLocaleString()],['Fork',x=>Number(x.forks||0).toLocaleString()],['Issue',x=>Number(x.openIssues||0).toLocaleString()],['编程语言',x=>x.language||'未注明'],['许可证',x=>x.license||'未注明'],['创建时间',x=>dateText(x.created)],['更新时间',x=>dateText(x.updated)]];$('compareContent').innerHTML='<div class="compare-table-wrap"><table class="compare-table"><thead><tr><th>对比项目</th>'+selected.map(x=>'<th>'+esc(x.name)+'</th>').join('')+'</tr></thead><tbody>'+fields.map(([label,get])=>'<tr><th>'+label+'</th>'+selected.map(x=>'<td>'+esc(get(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';$('compareDialog').hidden=false;}
$('openCompare').onclick=openCompare;$('closeCompare').onclick=()=>{$('compareDialog').hidden=true;};$('clearCompare').onclick=()=>{compareSelection=[];render();updateCompareBar();};$('compareDialog').addEventListener('click',e=>{if(e.target===$('compareDialog'))$('compareDialog').hidden=true;});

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
$('search').oninput=()=>{render();$('clearSearch').hidden=!$('search').value;};
$('clearSearch').onclick=()=>{$('search').value='';$('search').focus();render();$('clearSearch').hidden=true;$('status').textContent='搜索内容已清空。';};
$('clearSearch').hidden=!$('search').value;
document.addEventListener('keydown',event=>{
  const target=event.target,typing=target&&(target.tagName==='INPUT'||target.tagName==='TEXTAREA'||target.tagName==='SELECT'||target.isContentEditable);
  if((event.key==='/'||((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'))&&!typing){event.preventDefault();$('search').focus();$('search').select();}
  if(event.key==='Escape'&&target===$('search')&&$('search').value){$('search').value='';render();$('clearSearch').hidden=true;}
});if($('saveSearch'))$('saveSearch').onclick=saveCurrentSearch;if($('savedSearchSelect'))$('savedSearchSelect').onchange=()=>{if($('savedSearchSelect').value!=='')applySavedSearch($('savedSearchSelect').value);};if($('deleteSearch'))$('deleteSearch').onclick=deleteSavedSearch;if($('tagFilter'))$('tagFilter').onchange=()=>{tagFilter=$('tagFilter').value;render();};if($('collectionFilter'))$('collectionFilter').onchange=()=>{collectionFilter=$('collectionFilter').value;render();};$('sort').onchange=render;$('minStars').onchange=render;$('ratingFilter').onchange=render;$('statusFilter').onchange=render;$('minForks').onchange=render;$('updatedWithin').onchange=render;$('languageFilter').onchange=()=>{language=$('languageFilter').value;render();};$('licenseFilter').onchange=()=>{license=$('licenseFilter').value;render();};$('loadMore').onclick=loadMoreProjects;$('refresh').onclick=()=>load();document.querySelectorAll('[data-feed]').forEach(b=>b.onclick=()=>load(b.dataset.feed));document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));$('clearRecent').hidden=tab!=='recent';render();});document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{category=b.dataset.category;document.querySelectorAll('[data-category]').forEach(x=>x.classList.toggle('active',x===b));render();});

$('clearRecent').onclick=()=>{recentViewed=[];localStorage.removeItem('jim-recent-viewed');render();$('status').textContent='最近浏览记录已清空。';};
$('randomProject').onclick=()=>{const cards=[...document.querySelectorAll('#projects .project')];if(!cards.length){$('status').textContent='当前没有可供随机发现的项目，请先加载项目。';return;}const card=cards[Math.floor(Math.random()*cards.length)];card.classList.add('random-highlight');card.scrollIntoView({behavior:'smooth',block:'center'});const details=card.querySelector('.details');if(details&&details.textContent==='查看详情')details.click();$('status').textContent='已为你随机挑选：'+(card.querySelector('h3')?.textContent||'一个项目');setTimeout(()=>card.classList.remove('random-highlight'),2600);};
$('resetFilters').onclick=()=>{
  $('search').value='';$('languageFilter').value='all';$('licenseFilter').value='all';if($('tagFilter'))$('tagFilter').value='all';tagFilter='all';if($('collectionFilter'))$('collectionFilter').value='all';collectionFilter='all';$('minStars').value='0';$('minForks').value='0';$('ratingFilter').value='0';$('statusFilter').value='all';$('updatedWithin').value='0';$('sort').value='stars';
  language='all';license='all';topicFilter='all';tab='all';category='all';$('clearRecent').hidden=true;
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab==='all'));
  document.querySelectorAll('[data-category]').forEach(b=>b.classList.toggle('active',b.dataset.category==='all'));
  render();$('status').textContent='已清空所有筛选条件。';
};
$('exportVisible').onclick=()=>{
  const visible=new Set([...document.querySelectorAll('.project')].map(card=>card.dataset.url));
  const rows=items.filter(x=>visible.has(x.url));
  if(!rows.length){$('status').textContent='当前没有可导出的项目。';return;}
  const fields=['项目名称','英文介绍','中文介绍','我的备注','我的标签','我的清单','是否隐藏','我的评分','项目进度','重点关注','Star','Fork','Issue','编程语言','许可证','创建时间','更新时间','GitHub链接'];
  const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
  const csv=[fields,...rows.map(x=>[x.name,x.description,translations.get(x.url)||'',projectNotes[x.url]||'',(projectTags[x.url]||[]).join('、'),projectCollections[x.url]||'',hiddenProjects.has(x.url)?'是':'否',myRatings[x.url]||'',({unread:'未开始',planned:'想尝试',using:'正在使用',done:'已完成',ignored:'暂不考虑'})[projectStatuses[x.url]||'unread'],pinnedProjects.has(x.url)?'是':'否',x.stars,x.forks,x.openIssues,x.language,x.license,x.created,x.updated,x.url])].map(row=>row.map(quote).join(',')).join('\r\n');
  const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='jim-当前项目列表-'+new Date().toISOString().slice(0,10)+'.csv';a.click();URL.revokeObjectURL(url);
  $('status').textContent='已导出 '+rows.length+' 个当前显示项目。';
};

$('exportSaved').onclick=()=>{
  const data={format:'jim-favorites',version:9,exportedAt:new Date().toISOString(),favorites:[...saved],notes:projectNotes,tags:projectTags,ratings:myRatings,statuses:projectStatuses,pinned:[...pinnedProjects],recent:recentViewed,collections:projectCollections,hidden:[...hiddenProjects],savedSearches,translations:Object.fromEntries(translations)};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='jim-收藏备份-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);
};
$('importSaved').onclick=()=>$('importSavedFile').click();
$('importSavedFile').onchange=async event=>{
  const file=event.target.files?.[0];if(!file)return;
  try{
    const data=JSON.parse(await file.text()),list=Array.isArray(data)?data:data.favorites;
    if(!Array.isArray(list))throw Error('备份文件格式不正确');
    const valid=list.filter(x=>typeof x==='string'&&/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(x));
    if(!valid.length&&list.length)throw Error('文件中没有有效的 GitHub 项目链接');
    const before=saved.size;valid.forEach(x=>saved.add(x));const added=saved.size-before;localStorage.setItem('github-radar-saved',JSON.stringify([...saved]));
    if(data&&Array.isArray(data.savedSearches)){savedSearches=[...savedSearches,...data.savedSearches.filter(x=>x&&typeof x.name==='string'&&x.filters&&typeof x.filters==='object')].slice(-30);localStorage.setItem('jim-saved-searches',JSON.stringify(savedSearches));updateSavedSearchOptions();}let translationsAdded=0;if(data&&data.translations&&typeof data.translations==='object'&&!Array.isArray(data.translations)){for(const [url,translation] of Object.entries(data.translations)){if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url)&&typeof translation==='string'&&translation.trim()){translations.set(url,translation);localStorage.setItem('github-radar-translation:v4:'+url,translation);translationsAdded++;}}}let hiddenAdded=0;if(data&&Array.isArray(data.hidden)){const validHidden=data.hidden.filter(url=>typeof url==='string'&&/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url));const beforeHidden=hiddenProjects.size;validHidden.forEach(url=>hiddenProjects.add(url));hiddenAdded=hiddenProjects.size-beforeHidden;localStorage.setItem('jim-hidden-projects',JSON.stringify([...hiddenProjects]));}
    let collectionsAdded=0;if(data&&data.collections&&typeof data.collections==='object'&&!Array.isArray(data.collections)){for(const [url,name] of Object.entries(data.collections)){if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url)&&typeof name==='string'&&name.trim()){if(!projectCollections[url])collectionsAdded++;projectCollections[url]=name.trim().slice(0,30);}}localStorage.setItem('jim-project-collections',JSON.stringify(projectCollections));updateCollectionOptions();}
    let notesAdded=0;if(data&&data.notes&&typeof data.notes==='object'&&!Array.isArray(data.notes)){for(const [url,note] of Object.entries(data.notes)){if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url)&&typeof note==='string'&&note.trim()){if(!projectNotes[url])notesAdded++;projectNotes[url]=note;}}localStorage.setItem('jim-project-notes',JSON.stringify(projectNotes));}
    let tagsAdded=0;if(data&&data.tags&&typeof data.tags==='object'&&!Array.isArray(data.tags)){for(const [url,tags] of Object.entries(data.tags)){if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url)&&Array.isArray(tags)){const clean=[...new Set(tags.filter(t=>typeof t==='string').map(t=>t.trim()).filter(Boolean))].slice(0,12);if(clean.length){if(!projectTags[url])tagsAdded++;projectTags[url]=[...new Set([...(projectTags[url]||[]),...clean])].slice(0,12);}}}localStorage.setItem('jim-project-tags',JSON.stringify(projectTags));updateTagOptions();}
    let ratingsAdded=0;if(data&&data.ratings&&typeof data.ratings==='object'&&!Array.isArray(data.ratings)){for(const [url,score] of Object.entries(data.ratings)){if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url)&&Number.isInteger(Number(score))&&Number(score)>=1&&Number(score)<=5){if(!myRatings[url])ratingsAdded++;myRatings[url]=Number(score);}}localStorage.setItem('jim-project-ratings',JSON.stringify(myRatings));}
    let recentAdded=0;if(data&&Array.isArray(data.recent)){const validRecent=data.recent.filter(url=>typeof url==='string'&&/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url));const beforeRecent=recentViewed.length;recentViewed=[...new Set([...validRecent,...recentViewed])].slice(0,50);recentAdded=Math.max(0,recentViewed.length-beforeRecent);localStorage.setItem('jim-recent-viewed',JSON.stringify(recentViewed));}
    let pinnedAdded=0;if(data&&Array.isArray(data.pinned)){const validPins=data.pinned.filter(url=>typeof url==='string'&&/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url));const beforePins=pinnedProjects.size;validPins.forEach(url=>pinnedProjects.add(url));pinnedAdded=pinnedProjects.size-beforePins;localStorage.setItem('jim-pinned-projects',JSON.stringify([...pinnedProjects]));}
    let statusesAdded=0;if(data&&data.statuses&&typeof data.statuses==='object'&&!Array.isArray(data.statuses)){for(const [url,status] of Object.entries(data.statuses)){if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url)&&['planned','using','done','ignored'].includes(status)){if(!projectStatuses[url])statusesAdded++;projectStatuses[url]=status;}}localStorage.setItem('jim-project-statuses',JSON.stringify(projectStatuses));}
    render();$('status').textContent='恢复完成：新增收藏 '+added+' 个，跳过重复 '+(valid.length-added)+' 个，恢复备注 '+notesAdded+' 条，恢复标签 '+tagsAdded+' 个项目，恢复清单 '+collectionsAdded+' 个项目，隐藏项目 '+hiddenAdded+' 个，恢复评分 '+ratingsAdded+' 条，恢复进度 '+statusesAdded+' 条，重点关注 '+pinnedAdded+' 个，最近浏览 '+recentAdded+' 条。当前收藏 '+saved.size+' 个。';
  }catch(error){$('status').textContent='恢复收藏失败：'+error.message;}
  finally{event.target.value='';}
};
updateCompareBar();updateBulkBar();updateCollectionOptions();updateSavedSearchOptions();
if(password){$('login').hidden=true;$('app').hidden=false;load();}