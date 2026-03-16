/**
 * @fileoverview 全局设置面板标签页逻辑模块
 */
window.ComicPacker = window.ComicPacker || {};

window.ComicPacker.TabSettings = {
    init(els) {
        const { Store, ChatNavigator } = window.ComicPacker;

        // 对话导航开关监听器
        els.navToggleCb.onchange = (e) => {
            const isEnabled = e.target.checked;
            Store.hostConfigData.enable_chat_navigator = isEnabled;
            if (ChatNavigator) ChatNavigator.toggle(isEnabled);
            els.settingsStatus.textContent = "正在保存导航设置...";
            
            Store.saveHostConfig(Store.hostConfigData, (res) => {
                els.settingsStatus.textContent = (res && res.success) ? "✅ 导航设置已保存！" : "❌ 保存失败";
            });
        };

        // 保存 Host 配置
        els.saveHostConfigBtn.onclick = () => {
            els.settingsStatus.textContent = "正在同步到 Host...";
            let selectedTab = 'packer';
            els.defaultTabRadios.forEach(r => { if (r.checked) selectedTab = r.value; });
            Store.hostConfigData.default_tab = selectedTab;

            Store.saveHostConfig(Store.hostConfigData, (res) => {
                if (res && res.success) {
                    els.settingsStatus.textContent = "✅ 系统设置保存成功！";
                    const isNavEnabled = Store.hostConfigData.enable_chat_navigator !== false;
                    els.navToggleCb.checked = isNavEnabled;
                    if (ChatNavigator) ChatNavigator.toggle(isNavEnabled);
                } else {
                    els.settingsStatus.textContent = "❌ 保存失败: " + (res ? res.msg : "无响应");
                }
            });
        };

        // 打包 Skills
        els.packSkillsBtn.onclick = (e) => {
            e.stopPropagation();
            els.settingsStatus.textContent = "正在打包 Skills，请稍候...";
            els.packSkillsBtn.disabled = true;
            chrome.runtime.sendMessage({ action: "trigger_pack_skills" }, (res) => {
                els.packSkillsBtn.disabled = false;
                if (chrome.runtime.lastError || !res) {
                    els.settingsStatus.textContent = "❌ 连接丢失或无响应";
                } else {
                    els.settingsStatus.textContent = res.success ? `✅ ${res.msg}` : `❌ ${res.msg}`;
                    if (res.success) {
                        Store.fetchConfig(() => {
                            console.log("✅ Store 配置已刷新，Slash 菜单指令数据同步更新。");
                        });
                    }
                }
            });
        };
    }
};
