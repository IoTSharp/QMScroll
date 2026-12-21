# 宋境 · 清明上河图漫游

这是一个从零搭建的浏览器可游览原型。仓库当前不嵌入故宫原作扫描或第三方图片，场景由 Canvas 2D 程序化绘制，浏览器支持 WebGPU 时会启用一层 WebGPU 氛围底图，并自动回退到 Canvas 2D 兼容模式。

## 本地运行

在仓库目录启动静态服务器即可。仓库附带零依赖 Node 启动脚本：

```bash
node serve.mjs
```

然后打开 <http://localhost:4173/>。也可以使用任意静态文件服务器托管根目录。直接双击 `index.html` 能看到 Canvas 版本，但 WebGPU 的可用性取决于浏览器对本地文件的安全策略。

## 操作

- `W A S D` 或方向键移动
- `Shift` 疾行
- `Space` 轻跃
- `E` 观察附近人物并触发叫卖/动作提示
- `Q` 打开人物细节考据卡，查看衣着、器物、动作和时代线索
- `O` 从考据卡进入局部观察画布，放大查看人物动作和器物层
- `V` 切换巳时薄雾和纸墨颗粒氛围层
- 鼠标滚轮调整视野倍率，`R` 复位为 1.00×
- `M` 打开卷轴地图，`?` 打开漫游手册
- 点击画面后可使用鼠标轻转视线

## 第二阶段功能

当前版本已经加入一层轻量的考据与行为系统：

- 小贩、驮队、船工、货郎和巡卒拥有不同的行为标签
- 行为会根据时间和玩家距离变化，包含叫卖、整理酒具、驮队缓行、收篙提醒、推车穿行和巡视车队
- 人物观察卡会显示衣着、器物、动作、时代和场景段落
- `Q` 细节卡会保留故宫与 Wikimedia Commons 的来源入口
- `V` 可以切换薄雾、漂浮颗粒和纸墨氛围层，便于在沉浸观察与线稿辨识之间切换

## 史料与图像参考

界面和场景分段参考了故宫博物院藏张择端《清明上河图卷》的公开信息，以及公开图像索引。原作右向左展开，常用的复原分段是郊野、汴河虹桥、城门市肆。人物服饰与活动以北宋城市生活为基线，包含幞头、长袍、短褐、襦裙、轿夫、纤夫、船工、车推小贩和驮队。

- 故宫博物院藏品页：<https://www.dpm.org.cn/collection/paint/228226.html>
- 故宫数字卷轴入口：<https://www.dpm.org.cn/dyx.html?path=/Uploads/tilegenerator/dest/files/image/8831/2007/1900/img0009.xml>
- Google 图片检索：<https://www.google.com/search?tbm=isch&q=%E6%B8%85%E6%98%8E%E4%B8%8A%E6%B2%B3%E5%9B%BE>
- 百度图片检索：<https://image.baidu.com/search/index?tn=baiduimage&word=%E6%B8%85%E6%98%8E%E4%B8%8A%E6%B2%B3%E5%9B%BE>
- Wikimedia Commons 搜索 API：<https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=Qingming%20Scroll&gsrnamespace=6&gsrlimit=10&prop=imageinfo&iiprop=url&format=json>
- Wikimedia 代表文件：<https://commons.wikimedia.org/wiki/File:Along_the_River_During_the_Qingming_Festival_(detail_of_original).jpg>

网络图片仅作研究参考，后续如果接入高精度人物或建筑资产，应逐项确认版权、来源和可再分发许可。
