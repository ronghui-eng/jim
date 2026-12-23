我的 GitHub 宝库（云端部署起步版）

当前包含：
- 简体中文网页
- 网站密码验证（部署时设置 SITE_PASSWORD）
- 从 GitHub 公共 API 获取热门仓库
- 按名称/介绍/语言搜索
- 浏览器本地收藏
- Render 部署配置

重要说明：这是可部署的起步版本，不代表已经部署上线。每日定时采集、AI 中文摘要、云端同步收藏、用户注册等功能尚未实现。收藏目前保存在当前浏览器中。

部署前：
1. 在 Render 选择 New + -> Web Service，连接此 jim 仓库。
2. Build Command: npm install；Start Command: npm start。
3. 在 Render 环境变量中设置 SITE_PASSWORD 为你自己的访问密码。
4. 部署成功后使用 Render 提供的网址访问。

不要把真实密码、GitHub Token 或 .env 文件上传到 GitHub，也不要把密码发到聊天中。