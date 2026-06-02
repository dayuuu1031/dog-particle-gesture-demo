# Web 互动粒子手势 Demo

一个基于 Vite + React + MediaPipe Tasks Vision 的实时手势图片粒子 Demo。用户授权摄像头后，网页会识别手部关键点，并用 Canvas 把小狗图片采样成可交互粒子：

- 默认：Dog 1 的颜色粒子全屏随机散开，看不出小狗轮廓。
- 握拳：粒子从全屏散点快速聚合成完整当前小狗图片。
- 松开拳头：粒子从图片位置重新飞散回全屏随机分布。
- 食指左右晃动：Dog 1 / Dog 2 平滑切换。
- 张开手掌：仍保持全屏散开，并带轻微流动/排斥感。

## 性能控制

页面右上角提供性能面板：

- Particle Density：Low 约 2400 粒子，Medium 约 4500 粒子，High 约 7800 粒子。
- Image Size：Small / Medium / Large，默认 Large。
- Scatter Strength：Low / Medium / High，默认 Medium。
- Particle Radius：0.8-3px，默认 1.4px，形成图片时优先保证清晰度。
- Detection FPS：手势识别可选 15 / 24 FPS，默认 15 FPS。
- Glow：开启或关闭低成本发光层，并可调节 0-20 的 Glow Strength，默认关闭、强度 4。
- Camera：隐藏或半透明显示摄像头预览，默认隐藏。
- Next Dog：点击按钮或按键盘 N 可切换 Dog 1 / Dog 2。
- Force Form Dog / Force Scatter：调试用按钮，可强制聚合或散开。
- Reset Controls：恢复安全默认参数并重新生成当前狗狗粒子。

默认使用 Medium 粒子密度、Large 图片尺寸、Medium 散开强度和 15 FPS 手势识别。

## 项目结构

```text
gesture-particle-demo/
├── index.html
├── package.json
├── vite.config.js
├── README.md
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── styles.css
    ├── components/
    │   ├── HandTracker.jsx
    │   └── ParticleCanvas.jsx
    ├── hooks/
    │   ├── useGestureSwitch.js
    │   └── useHandTracking.js
    └── utils/
        ├── imageToParticles.js
        └── gestureDetection.js
```

## 安装

```bash
npm install
```

## 运行

```bash
npm run dev
```

打开终端中显示的本地地址，点击启动按钮并允许摄像头权限。

## 构建

```bash
npm run build
```
