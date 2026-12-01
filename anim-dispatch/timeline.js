// AI 派活短片 · 时间轴（草稿 v2，2026-11-03，未接入页面；v1 25 秒 7 幕存 历史/）
// 时间轴模式读本文件：window.__seek(t) 时按 t 找当前幕、插值镜头、画屏幕、切字幕。
// 坐标取自 public/anim/main.js：DESK (.1, .74, -1.62)、电视 (1.15, 1.68, -2.03)、手机在桌面 DESK_X-.22 处。

export const META = { dur: 20, fps: 30, w: 1920, h: 1080 };

export const COLOR = {
  lilac: '#6b6880', lilacBg: '#e8e6ee', rug: '#cfcbd9',
  ai: '#ffcf1f', ok: '#3ddc84',
  scrBg: '#f4f3f7', scrInk: '#23212b',
};

export const FLOW = ['总管接活', '写收件箱', '派后台', '开工卡', '执行', '回报给你'];

// 镜头机位：[位置, 看向点, fov]
export const SHOT = {
  wide:   [[8.2, 7.3, 7.0], [0, 1.2, -.75], 24],
  phone:  [[-.05, 1.05, -1.15], [-.12, .75, -1.37], 40],
  tv:     [[1.15, 1.68, -.9], [1.15, 1.68, -2.03], 40],
  laptop: [[.1, 1.0, -1.15], [.1, .86, -1.45], 46],
};

// 每幕：起止秒、流程条节点、字幕、镜头关键帧 [秒(幕内), 机位, 过渡秒]、屏幕状态
// cap 为数组时按 [秒(幕内), 文案] 换字幕（只有第 6 幕用）
export const BEATS = [
  { t0: 0, t1: 2.5, flow: 0, cap: '手机上说一句，总管接活',
    cam: [[0, 'wide', 0], [.4, 'phone', 1.0]],
    screen: { phone: [
      [.8, 'msgMe', '做个 20 秒短片脚本'],
      [1.6, 'msgBot', '收到，编号 T12'],
    ] } },

  { t0: 2.5, t1: 5, flow: 1, cap: '先记进收件箱',
    cam: [[0, 'tv', .8]],
    screen: { tv: [
      [.6, 'file', 'inbox/requests.md'],
      [.9, 'typeLine', '## T12 短片脚本'],
      [2.0, 'dot', 'ai'],
    ] } },

  { t0: 5, t1: 8.5, flow: 2, cap: '后台最多 3 个并行，多的排队',
    cam: [[0, 'laptop', .8]],
    beam: [[0, 'tv', 'laptop', .7]],
    screen: { laptop: [
      [.8, 'lane', 1], [1.0, 'lane', 2], [1.2, 'lane', 3],
      [1.5, 'queue', 'T13'],
      [2.3, 'laneDone', 2],
      [2.8, 'queueToLane', 2],
    ] } },

  { t0: 8.5, t1: 11.5, flow: 3, cap: '先出开工卡，我回一个「行」',
    cam: [[0, 'laptop', 0], [1.2, 'phone', .7]],
    screen: {
      laptop: [[.2, 'card', ['目标', '默认值', '待定 3 条']]],
      phone: [[1.9, 'card', '开工卡 T12'], [2.3, 'msgMe', '行'], [2.6, 'cursorTap', '✓']],
    } },

  { t0: 11.5, t1: 15, flow: 4, cap: 'AI 执行，交付前先自查',
    cam: [[0, 'laptop', .8]],
    screen: { laptop: [
      [.8, 'log', '读现有场景'], [1.25, 'log', '写分镜'], [1.7, 'log', '写时间轴'], [2.15, 'log', '写渲染脚本'],
      [2.5, 'ring', '自查通过'],
    ] } },

  // v1 第 6 幕「回报」+ 第 7 幕「转给你」合并：电视 → 手机 → 广角一镜走完
  { t0: 15, t1: 20, flow: 5, cap: [[0, '做完自动回报总管'], [3.2, 'AI 先干，我来拍板']],
    cam: [[0, 'tv', .8], [1.9, 'phone', .7], [3.2, 'wide', 1.2]],
    beam: [[0, 'laptop', 'tv', .6], [3.4, 'loop', null, .9]],   // loop：手机→电视→笔记本→手机连成环
    screen: {
      tv: [[.9, 'status', 'T12 已完成 · 分镜说明.md']],
      phone: [[2.4, 'notify', 'T12 已完成']],
    } },
];
