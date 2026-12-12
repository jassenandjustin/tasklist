# 每日清单 · 打卡 & 待办

一个轻量的打卡 + 待办事项网页应用。首页只显示「待打卡」和「未完成待办」，今日已打卡 / 已完成的条目会自动从首页列表中消失。

技术栈：Node.js 24（内置 `node:sqlite`，**零第三方依赖**）+ 原生 HTML/CSS/JS，数据落在单个 SQLite 文件里，用 Docker 运行。

## 快速开始（Docker）

1. 设置管理员密码（只用密码，不需要用户名）：

```bash
cp .env.example .env      # 然后编辑 .env，把 ADMIN_PASSWORD 改成自己的密码
```

或者直接写进 `docker-compose.yml`：

```yaml
environment:
  ADMIN_PASSWORD: "你的密码"
```

> 密码只是**部署时的一个配置项**，请放进 `.env`（已在 `.gitignore` 中）而不是提交到仓库。
> 不设置密码时应用不做登录校验，任何人都能编辑，仅建议内网自己用。

2. 启动：

```bash
docker compose up -d --build
```

打开 http://localhost:3000 ，输入密码进入。

数据保存在 Docker 命名卷 `tasklist-data` 里（容器内 `/data/tasklist.db`），`docker compose down` 不会丢数据；要清空数据用 `docker compose down -v`。

### 不用 compose

```bash
docker build -t tasklist .
docker run -d --name tasklist -p 3000:3000 -v tasklist-data:/data tasklist
```

### 映射到本机目录（方便备份）

把 compose 里的 `volumes` 换成：

```yaml
volumes:
  - ./data:/data
```

注意：Linux 下容器以非 root 用户（uid 1000）运行，宿主机目录需要可写：`mkdir data && sudo chown 1000:1000 data`。

## 本地开发（可选）

需要 Node.js ≥ 22.13（用到内置 `node:sqlite`）：

```bash
npm start          # http://localhost:3000，数据在 ./data/tasklist.db
PORT=8080 DATA_DIR=./data npm start
```

## 配置

| 环境变量 | 默认值        | 说明                                                       |
| -------- | ------------- | ---------------------------------------------------------- |
| `ADMIN_PASSWORD` | 空 | 管理员密码，**留空则不启用登录**（任何人可编辑）           |
| `PORT`   | `3000`        | 监听端口                                                   |
| `DATA_DIR` | `./data`    | SQLite 文件所在目录                                        |
| `APP_TZ` | `Asia/Shanghai` | 计算「今天」所用时区，决定打卡按哪天记账                   |

## 管理员登录

- 只需要密码，不需要用户名；密码由 `ADMIN_PASSWORD` 决定，改了密码重启容器即可（旧会话自动失效）。
- 未登录时页面**只读**：可以查看今日待打卡和待办，但「添加 / 修改 / 删除 / 打卡 / 完成」全部隐藏，直接调接口也会返回 `401`。
- 登录状态存在签名的 HttpOnly Cookie 里，有效期 30 天，点顶栏「退出」即清除。
- 同一 IP 连续输错 5 次密码会锁 10 分钟（返回 `429`）。
- 密码校验使用定长比较，避免时序侧信道；Cookie 用 HMAC-SHA256 签名，无法伪造或篡改有效期。

compose 里已设置 `TZ=Asia/Shanghai`，容器日志时间与页面日期一致。如果宿主机用 Docker Desktop（Windows），容器内时区由 `TZ` 变量决定，无需额外挂载时区文件。

## 功能

### 打卡项目
- 新建 / 修改（名称、备注、起始日期）/ 删除
- 起始日期当天及以后才出现在首页「待打卡」中
- 一键打卡 / 取消打卡，记录精确到日期
- 今日已打卡的项目从首页待打卡列表移除
- 打卡管理页显示累计次数、连续天数、最近 14 天打卡小方块

### 待办事项
- 新建 / 修改（内容、类型、完成日期）/ 删除
- 类型：个人 / 工作，可用标签筛选
- 标记完成 / 取消完成，记录完成日期
- 已完成的待办不再出现在首页待办列表
- 有完成日期且已过期的未完成待办会标红「逾期」
- 管理页可切换「显示已完成」

### 交互细节
- 首页顶部环形进度：今日打卡 + 待办的完成比例
- 操作即时生效（乐观更新，失败自动回滚并提示）
- 删除有二次确认；打卡删除会级联删除其打卡记录
- 支持深色模式（跟随系统）、移动端布局
- 快捷键：在「打卡」「待办」页按 `n` 新建

## 页面结构

- `#/today` 今日：待打卡 + 待办事项（默认）
- `#/habits` 打卡管理
- `#/todos` 待办管理

## API

所有接口返回 JSON，错误格式 `{ "error": "..." }`。

读写区分：`GET` 类接口公开可读；会改动数据的接口（新建 / 修改 / 删除 / 打卡 / 完成）在设置了 `ADMIN_PASSWORD` 时必须携带登录 Cookie，否则返回 `401`。

| 方法     | 路径                          | 说明                                   |
| -------- | ----------------------------- | -------------------------------------- |
| `GET`    | `/api/auth/me`                | 当前登录状态 `{enabled, loggedIn}`     |
| `POST`   | `/api/auth/login`             | 登录 `{password}`，成功写入 Cookie     |
| `POST`   | `/api/auth/logout`            | 退出登录                               |
| `GET`    | `/api/state`                  | 首页数据：today + habits + todos + auth |
| `GET`    | `/api/habits`                 | 打卡列表（含 streak / last14 / 今日状态） |
| `POST`   | `/api/habits`                 | 新建打卡 `{name, note?, start_date}`   |
| `PUT`    | `/api/habits/:id`             | 修改打卡，字段同上                     |
| `DELETE` | `/api/habits/:id`             | 删除打卡（级联删除记录）               |
| `POST`   | `/api/habits/:id/check`       | 打卡 `{checked?, date?}`，默认今天     |
| `GET`    | `/api/habits/:id/history`     | 最近打卡日期                           |
| `GET`    | `/api/todos`                  | 待办列表                               |
| `POST`   | `/api/todos`                  | 新建待办 `{title, type, due_date?}`    |
| `PUT`    | `/api/todos/:id`              | 修改待办，字段同上                     |
| `DELETE` | `/api/todos/:id`              | 删除待办                               |
| `POST`   | `/api/todos/:id/done`         | 完成 / 取消 `{done?, date?}`，默认今天 |
| `GET`    | `/api/health`                 | 健康检查                               |

## 目录结构

```
server.js         HTTP 服务 + 路由 + 鉴权 + 静态文件
db.js             SQLite schema 与数据访问
public/index.html 页面结构（含登录门禁）
public/styles.css 样式（含深色模式、响应式）
public/app.js     前端逻辑（无框架）
Dockerfile        镜像构建（node:24-alpine，非 root 运行）
docker-compose.yml
.env.example      管理员密码示例配置
```
