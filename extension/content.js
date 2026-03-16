/**
 * @fileoverview Comic Packer - Content Script 主入口
 * 负责系统的整体启动、组件拼装、DOM 挂载与最高层级的事件调配。
 */

(function() {
    if (document.getElementById('my-comic-host')) return;

    // --- 0. 轮询扫描 DOM 状态 (精准检测是否回答完毕) ---
    setInterval(() => {
        let isGenerating = false;
        
        // 获取页面上所有潜在的“停止”按钮节点 (兼容 Gemini 的 .send-button.stop 以及其他平台的 aria-label)
        const stopBtns = document.querySelectorAll('button.send-button.stop, button[aria-label="停止回答"], button[aria-label*="Stop"]');
        
        for (let i = 0; i < stopBtns.length; i++) {
            const btn = stopBtns[i];
            const rect = btn.getBoundingClientRect();
            
            // 只要找到的停止按钮在屏幕上有真实的物理尺寸 (宽和高大于0)，就判定为正在生成。
            if (rect.width > 0 && rect.height > 0) {
                isGenerating = true;
                break; // 命中即刻锁定状态，跳出循环
            }
        }
        
        // 修复接收不到消息: 既然都在 Content Script 环境内，改用 CustomEvent 进行内部通信，100% 必达
        document.dispatchEvent(new CustomEvent('GEMINI_POLL_STATUS', { 
            detail: { isGenerating: isGenerating } 
        }));
    }, 1000);


    // --- 1. 模块别名引用 ---
    const { Store, Extractor, UIComponents: UI, TreeModal, PageEnhancer, ChatNavigator, TabPacker, TabAgent, TabSettings } = window.ComicPacker;

    // --- 2. 初始化 Shadow DOM 与 CSS ---
    const host = document.createElement('div');
    host.id = 'my-comic-host';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    // 动态引入分离后的4个CSS文件
    ['css/comic.css', 'css/packer.css', 'css/agent.css', 'css/settings.css'].forEach(cssPath => {
        const linkElem = document.createElement('link');
        linkElem.rel = 'stylesheet';
        linkElem.href = chrome.runtime.getURL(cssPath);
        shadow.appendChild(linkElem);
    });

    // --- 3. 构建核心 HTML 结构 ---
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
        <div class="trigger-btn" id="trigger"><span style="font-weight:bold; writing-mode:vertical-rl;">配置面板</span></div>
        <div class="panel" id="panel">
            <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom: 3px solid var(--comic-black); margin-bottom:15px; padding-bottom:0;">
                <div class="comic-tabs">
                    <div class="comic-tab active" id="tab-packer">📦 打包器</div>
                    <div class="comic-tab" id="tab-agent">🤖 智能体</div>
                </div>
                <div style="display:flex; align-items:center; gap: 10px; margin-bottom: 8px;">
                    <div id="settings-btn" style="cursor:pointer; font-size:20px; transition: transform 0.2s;" title="设置">⚙️</div>
                    <div id="close" style="cursor:pointer; font-size:24px; font-weight:bold; color:var(--comic-red);">×</div>
                </div>
            </div>

            <div id="main-view">
                <div id="view-packer" class="tab-view active">
                    <div class="config-wrapper">
                        <div class="target-zone" id="target-area">
                            <label class="label">🎯 目标文件夹 <span id="arrow-icon">▼</span></label>
                            <div class="path-container">
                                <input type="text" class="comic-input" id="path-input" placeholder="例如 D:\\Projects\\..." />
                                <div class="hist-toggle-btn" id="hist-btn" title="查看历史记录">📜</div>
                            </div>
                            <div class="history-dropdown" id="hist-dropdown"></div>
                        </div>

                        <div class="gray-zone" id="hidden-area">
                            <div style="margin-bottom:10px; color:#666; font-size:12px; font-weight:bold;">⚙️ 高级设置</div>
                            <label class="label">📦 包含扩展名</label><div id="ext-selector-container"></div>
                            <label class="label">🚫 忽略文件夹 (基础)</label><div id="ignore-selector-container"></div>
                            <button class="secondary-btn" id="tree-btn" style="margin-bottom: 10px;">🌳 树形选择排除文件</button>
                            <button class="secondary-btn" id="save-history-btn" style="margin-top:10px;">💾 保存配置到历史记录</button>
                        </div>
                    </div>

                    <div id="status" style="text-align:center; font-size:12px; font-weight:bold; margin:15px 0 5px 0;">就绪</div>
                    
                    <div style="position: relative;">
                        <div id="pack-toast" class="comic-toast">成功！</div>
                        <button class="secondary-btn" id="pack-btn" style="background:var(--comic-purple); color:#fff; border:3px solid #000; box-shadow:4px 4px 0px rgba(0,0,0,0.3);">📦 打包本地代码</button>
                    </div>

                    <button class="secondary-btn" id="rollback-btn" style="margin-top: 10px; background: #FFFBEB; color: #D97706; border: 2px dashed #F59E0B;">⏪ 历史版本回退</button>
                    <button class="action-btn" id="save-btn">BOOM! 保存并打包</button>
                </div>

                <div id="view-agent" class="tab-view">
                    <div class="ai-status-box">
                        <div id="ai-status-indicator" class="ai-indicator"></div>
                        <div id="ai-status-text" class="ai-status-text">🤖 网页大模型: 空闲就绪</div>
                    </div>

                    <div class="config-wrapper">
                        <div class="target-zone agent-zone">
                            <label class="label">📂 智能体执行目录</label>
                            <div class="path-container">
                                <input type="text" class="comic-input" id="agent-dir-input" placeholder="指定执行脚本的工作目录..." />
                                <button class="secondary-btn" id="agent-save-config-btn" style="width: auto; padding: 10px; border-color: var(--comic-blue); color: var(--comic-blue);">💾 保存目录</button>
                            </div>
                            <div style="font-size: 11px; color: #666; margin-top: 5px; font-weight: bold;">* 执行成功/失败提示语已在 agent_config.json 中配置</div>
                        </div>

                        <div style="margin-top: 15px;">
                            <label class="label">⚙️ 执行环境</label>
                            <select class="comic-input" id="agent-type-select" style="width: 100%; cursor: pointer;">
                                <option value="python">🐍 Python (纯文本动态执行)</option>
                                <option value="cmd">💻 CMD (命令行提示符)</option>
                                <option value="powershell">⚡ PowerShell</option>
                            </select>
                        </div>

                        <div style="margin-top: 15px;">
                            <label class="label">📝 代码 / 命令指令</label>
                            <textarea class="comic-input" id="agent-code-input" rows="5" style="width: 100%; resize: vertical; font-family: monospace;" placeholder="在此输入需要执行的纯文本代码..."></textarea>
                        </div>

                        <button class="action-btn" id="agent-exec-btn" style="background: var(--comic-blue); box-shadow: 4px 4px 0px var(--comic-black); margin-top: 15px;">🚀 立即执行指令</button>

                        <div style="margin-top: 15px;">
                            <label class="label">📊 执行结果</label>
                            <textarea class="comic-input agent-result-box" id="agent-result-output" rows="6" readonly placeholder="等待执行..."></textarea>
                        </div>
                    </div>
                </div>
            </div>

            <div id="settings-view" class="settings-view">
                <div class="settings-section">
                    <div class="settings-title">🏠 默认启动面板</div>
                    <div class="settings-radio-group">
                        <label class="settings-checkbox-label"><input type="radio" name="default_tab_cfg" value="packer" checked> 📦 打包器</label>
                        <label class="settings-checkbox-label"><input type="radio" name="default_tab_cfg" value="agent"> 🤖 智能体</label>
                    </div>
                </div>

                <div class="settings-section">
                    <label class="settings-checkbox-label">
                        <input type="checkbox" id="nav-toggle-cb"> 🗺️ 开启页面对话导航 (Chat Navigator)
                    </label>
                </div>

                <button class="secondary-btn settings-btn-special" id="pack-skills-btn">📦 自动打包 Skills 资源</button>
                <div id="settings-status" class="settings-status-text">就绪</div>
                
                <div style="flex-grow:1;"></div>
                <button class="action-btn" id="save-host-config-btn" style="background:var(--comic-blue); margin-top:0;">💾 保存系统设置</button>
            </div>
        </div>
        <div id="slash-menu"></div>
    `;
    shadow.appendChild(wrapper);

    // --- 4. DOM 映射提取 ---
    const els = {
        panel: shadow.getElementById('panel'),
        trigger: shadow.getElementById('trigger'),
        close: shadow.getElementById('close'),
        mainView: shadow.getElementById('main-view'),
        settingsView: shadow.getElementById('settings-view'),
        settingsBtn: shadow.getElementById('settings-btn'),
        tabPacker: shadow.getElementById('tab-packer'),
        tabAgent: shadow.getElementById('tab-agent'),
        viewPacker: shadow.getElementById('view-packer'),
        viewAgent: shadow.getElementById('view-agent'),
        defaultTabRadios: shadow.querySelectorAll('input[name="default_tab_cfg"]'),
        saveHostConfigBtn: shadow.getElementById('save-host-config-btn'),
        packSkillsBtn: shadow.getElementById('pack-skills-btn'),
        navToggleCb: shadow.getElementById('nav-toggle-cb'),
        settingsStatus: shadow.getElementById('settings-status'),
        targetArea: shadow.getElementById('target-area'),
        hiddenArea: shadow.getElementById('hidden-area'),
        pathInput: shadow.getElementById('path-input'),
        histBtn: shadow.getElementById('hist-btn'),
        histDropdown: shadow.getElementById('hist-dropdown'),
        saveHistoryBtn: shadow.getElementById('save-history-btn'),
        packBtn: shadow.getElementById('pack-btn'),
        rollbackBtn: shadow.getElementById('rollback-btn'),
        saveBtn: shadow.getElementById('save-btn'),
        treeBtn: shadow.getElementById('tree-btn'),
        status: shadow.getElementById('status'),
        toast: shadow.getElementById('pack-toast'),
        arrow: shadow.getElementById('arrow-icon'),
        agentDirInput: shadow.getElementById('agent-dir-input'),
        agentSaveConfigBtn: shadow.getElementById('agent-save-config-btn'),
        agentTypeSelect: shadow.getElementById('agent-type-select'),
        agentCodeInput: shadow.getElementById('agent-code-input'),
        agentExecBtn: shadow.getElementById('agent-exec-btn'),
        agentResultOutput: shadow.getElementById('agent-result-output'),
        aiStatusIndicator: shadow.getElementById('ai-status-indicator'),
        aiStatusText: shadow.getElementById('ai-status-text')
    };

    let isFirstLoad = true;

    // --- 5. 顶层面板路由调配机制 ---
    function initTopNavigation() {
        // Tab 点击绑定
        els.tabPacker.onclick = () => switchTab('packer');
        els.tabAgent.onclick = () => switchTab('agent');

        function switchTab(tabName) {
            if (tabName === 'packer') {
                els.tabPacker.classList.add('active');
                els.tabAgent.classList.remove('active');
                els.viewPacker.classList.add('active'); els.viewAgent.classList.remove('active');
            } else {
                els.tabAgent.classList.add('active');
                els.tabPacker.classList.remove('active');
                els.viewAgent.classList.add('active'); els.viewPacker.classList.remove('active');
            }
            els.settingsView.style.display = 'none';
            els.mainView.style.display = 'block';
            els.settingsBtn.style.transform = "rotate(0deg)";

            // 同步保存默认启动项
            Store.hostConfigData.default_tab = tabName;
            els.defaultTabRadios.forEach(r => r.checked = (r.value === tabName));
            Store.saveHostConfig(Store.hostConfigData, () => {});
        }

        // 唤起与关闭主面板
        els.trigger.onclick = () => { els.panel.classList.add('active'); window.ComicPacker.refreshUI(); };
        els.close.onclick = () => els.panel.classList.remove('active');

        // 设置面板切换
        els.settingsBtn.onclick = (e) => {
            e.stopPropagation();
            const isSettingsOpen = els.settingsView.style.display === 'flex';
            if (isSettingsOpen) {
                els.settingsView.style.display = 'none';
                els.mainView.style.display = 'block';
                els.settingsBtn.style.transform = "rotate(0deg)";
            } else {
                els.mainView.style.display = 'none';
                els.settingsView.style.display = 'flex';
                els.settingsBtn.style.transform = "rotate(90deg)";
                els.settingsStatus.textContent = "正在加载 Host 配置...";
                Store.fetchHostConfig((data) => {
                    els.navToggleCb.checked = data.enable_chat_navigator !== false;
                    const defaultTab = data.default_tab || 'packer';
                    els.defaultTabRadios.forEach(r => r.checked = (r.value === defaultTab));
                    els.settingsStatus.textContent = "配置已加载";
                });
            }
        };

        // 全局关闭下拉框事件委托
        shadow.addEventListener('click', (e) => {
            if (!els.histBtn.contains(e.target) && !els.histDropdown.contains(e.target)) {
                els.histDropdown.classList.remove('show');
            }
            shadow.querySelectorAll('.dropdown-list').forEach(dd => {
                if (!dd.contains(e.target)) dd.classList.remove('show');
            });
        });
    }

    // 将全局刷新函数挂载以便子模块调用
    window.ComicPacker.refreshUI = function() {
        els.status.textContent = "正在获取配置...";
        Store.fetchConfig(() => {
            els.pathInput.value = Store.configData.target_folder;
            UI.createSmartSelector(shadow, 'ext-selector-container', 'include_extensions', 'extension_library', '添加后缀...');
            UI.createSmartSelector(shadow, 'ignore-selector-container', 'ignore_dirs', 'ignore_library', '添加文件夹...');
            UI.renderHistory(shadow, els);
            els.status.textContent = "配置已加载！";
        });

        Store.fetchAgentConfig((data) => { els.agentDirInput.value = data.work_dir || ""; });
        Store.fetchHostConfig((data) => {
            const isNavEnabled = data.enable_chat_navigator !== false;
            els.navToggleCb.checked = isNavEnabled;
            if (ChatNavigator) ChatNavigator.toggle(isNavEnabled);

            const defaultTab = data.default_tab || 'packer';
            els.defaultTabRadios.forEach(r => r.checked = (r.value === defaultTab));

            if (isFirstLoad) {
                if (defaultTab === 'agent') els.tabAgent.click();
                else els.tabPacker.click();
                isFirstLoad = false;
            }
        });
    };

    // --- 6. 正式启动各模块逻辑 ---
    initTopNavigation();
    TabPacker.init(els, shadow);
    console.log("TabPacker initialized");
    TabAgent.init(els);
    TabSettings.init(els);
    window.ComicPacker.refreshUI();

    if (PageEnhancer) PageEnhancer.init();
    if (ChatNavigator) ChatNavigator.init(shadow);
    setTimeout(() => { if (window.SlashCommandSystem) new window.SlashCommandSystem(shadow, () => Store.configData); }, 500);

})();
