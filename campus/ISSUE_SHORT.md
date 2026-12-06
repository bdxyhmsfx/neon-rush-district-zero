## 背景

把浙江工业大学屏峰校区做成一本可以跑起来的纸艺立体书：真实建筑轮廓、程序化纸艺建模、1.57 km 环线、8 名车手、3 圈比赛。子项目位于 `campus/`，不影响现有城市赛道。

## 已实现

- 60 栋屏峰建筑，保留地图 `sourceId`；`SCALE=0.42` 微缩。
- 程序化挤出楼体、楼层带、窗格、屋顶、楼名贴纸、树/路灯/看台/起跑门。
- 1,566 m 闭合赛道，自交 0，检查点 25/50/75%，起终点南门。
- 8 名车手 / 8 台纸艺卡丁车；漂移、尾流、加速带、道具、AI、碰撞、复活、排名、结算。
- 纸艺材质、硬边阴影、Web Audio 程序化引擎与音效。
- `window.__campus` 测试接口；9 项单测通过（数据/赛道/比赛）。

## 数据

`map.zjut.edu.cn`，`campusId=459599`，快照 2026-12-06。63 条建筑记录、60 栋有轮廓、9 个 VR 点位、12 段步行路网（真实 4,907 m）。照片只作开发期参考，不进入构建产物。

## 验证

```bash
npm run test:campus   # 9/9
npm run build:campus  # ~667 kB (gzip 174 kB)
```

## 已知限制

- 高度/楼层/屋顶为类型与照片推断，不是测绘值。
- 0.42 微缩，不是 1:1 数字孪生。
- 16 处建筑轮廓包含路径点，未做布尔切割。
- 目前只有单赛道/单场竞速，GP、计时赛、幽灵车、领奖台待接入。

完整说明：[`campus/README.md`](https://github.com/bdxyhmsfx/neon-rush-district-zero/blob/feature/campus-paper-rush/campus/README.md)；修订版提示词：[`campus/PROMPT.md`](https://github.com/bdxyhmsfx/neon-rush-district-zero/blob/feature/campus-paper-rush/campus/PROMPT.md)。

实现分支：`feature/campus-paper-rush`。
