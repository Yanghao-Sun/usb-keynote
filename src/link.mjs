// One clock per operation. The OS chooser and live feed have no time limit.
export const limits = Object.freeze({open:10, auth:45, push:12, start:15, frame:10});
export const staleMs=2200;
export const retryMs=10000;

const progress={
    closing:[4,'视频中断，已遮挡','正在确认 USB 状态。'],
    choose:[1,'选择手机','在浏览器弹窗里选手机。列表为空时，检查 USB 调试和数据线。'],
    open:[1,'正在打开 USB','请稍等，保持连接。'],
    auth:[2,'等待手机授权','请解锁手机，核对弹窗并允许本次 USB 调试。'],
    push:[3,'正在准备投屏','请稍等，正在传送临时投屏组件。'],
    start:[3,'正在启动视频','请稍等，保持手机亮屏，不用拔线。'],
    frame:[4,'等待第一帧','请稍等，保持手机竖屏并打开演示应用。']
};
const problem={
    cancel:[1,'没有选择手机','按 U 再选。若列表为空，先打开 USB 调试，重插数据线。'],
    denied:[1,'浏览器未允许 USB','检查浏览器的 USB 权限，再按 U。无需重启手机。'],
    busy:[1,'无法占用 USB 接口','退出其他投屏工具，检查 ADB 占用和 USB 驱动，再按 U。'],
    unplug:[1,'USB 连接已断开','重新插好数据线，再按 U 选择手机。'],
    openError:[1,'USB 打开失败','重插数据线后按 U。若仍失败，检查数据线和 Android USB 驱动。'],
    authError:[2,'授权没有完成','解锁手机，按 U 再试。若没有授权弹窗，重插数据线。'],
    pushError:[3,'投屏组件未就绪','保持手机解锁，按 U 重连。若仍失败，检查手机调试权限。'],
    startError:[3,'手机视频未启动','按 U 重新连接手机，当前页会保留。'],
    frameError:[4,'没有收到首帧','点亮手机，打开演示应用，按 U 重连。'],
    ended:[4,'视频连接已中断','确认手机已亮屏，按 U 重连。'],
    decode:[4,'视频解码中断','按 U 重连。如再次失败，请用最新 Chrome 或 Edge 打开放映文件。'],
    unsupported:[1,'当前环境无法投屏','用桌面 Chrome 或 Edge 打开本地文件，按 D 检查。仍可翻页。'],
    context:[4,'浏览器绘图中断','重新打开放映文件，按 U 连接。无需重启手机。']
};

// State + one next action. Never include a device name, error string or frame.
export function describe(s) {
    const {phase, elapsed, age, fullscreen, focused, title, armed, visible, portrait, failures}=s;
    let step=0, headline, action, tone='neutral', remaining=0;
    const fromWindow=fullscreen?'先遮住观众屏，按 Esc 退出全屏。':'';
    if (phase==='idle' || phase==='stopped') {
        headline=phase==='idle'?'未连接手机':'已停止投屏';
        action=fullscreen?'可继续翻页。连接手机前请先遮住观众屏，按 Esc 退出全屏。':'按 U 选择手机，或按 F 直接放映。';
    } else if (progress[phase]) {
        [step,headline,action]=progress[phase];
        tone='waiting';
        remaining=limits[phase]?Math.max(0,Math.ceil(limits[phase]-elapsed/1000)):0;
        if (phase==='auth' && elapsed>=12000) action='没看到授权弹窗？按 X 取消，解锁手机并重插数据线，再按 U。';
        if (phase==='auth' && elapsed>=12000 && fullscreen) action=fromWindow+action;
    } else if (phase==='live') {
        step=4;
        tone='ready';
        if (age>=staleMs) {
            headline='画面暂停，已遮挡';
            tone='waiting';
            remaining=Math.max(0,Math.ceil((retryMs-age)/1000));
            action='先等新画面。请轻触手机保持亮屏，无需拔线。';
            if (age>=retryMs) {
                tone='error';
                headline='仍未收到新画面';
                action=fromWindow+'按 X 停止投屏，再按 U 重连。无需重启放映。';
            }
        } else if (!portrait) {
            headline='USB 已连接 · 手机横屏';
            action='请转回竖屏，画面暂时隐藏。';
            tone='waiting';
        } else if (!fullscreen) {
            headline='USB 已连接 · 画面就绪';
            action='确认手机内容安全，按 F 全屏，再按 V 显示。';
        } else if (!focused) {
            headline='USB 已连接 · 已遮挡';
            action='切回放映窗口，确认安全后按 V 恢复。';
        } else if (!armed) {
            headline='USB 已连接 · 已遮挡';
            action=title?'按 V 准备展示。首页始终隐藏手机。':'确认手机内容安全，按 V 恢复。';
        } else if (title) {
            headline='USB 已连接 · 首页隐藏';
            action='进入第二页会显示手机。按 B 可保持遮挡。';
        } else if (!visible) {
            headline='USB 已连接 · 等待刷新';
            action='收到下一帧后显示。';
        } else {
            headline='USB 已连接 · 正在投屏';
            action='按 B 立即遮挡。处理私人内容前按 X 断开。';
        }
    } else {
        [step,headline,action]=problem[phase] || problem.ended;
        tone='error';
        if (s.timedOut) headline=({openError:'USB 打开超时',authError:'手机授权超时',pushError:'传送组件超时',startError:'启动视频超时',frameError:'等待首帧超时'})[phase] || headline;
        if (failures>=2 && ['frameError','startError','ended','decode'].includes(phase)) {
            action='请关闭并重新打开放映文件，再按 U。无需重启手机或电脑。';
        }
        if (fullscreen && phase!=='unsupported') action=fromWindow+action;
    }
    return {headline,action,step,remaining,tone};
}
