/**
 * @fileoverview 斜杠命令控制模块 (Slash Menu) - 强力调试版 (Debug Mode)
 * 提供输入框的拦截监听，解析 "/" 触发内容插入，支持动态与静态文件的拉取填充
 */

class SlashCommandSystem {
    /**
     * @param {ShadowRoot} shadowRoot - 用于挂载菜单的 Shadow DOM 节点
     * @param {Function} getConfigCallback - 实时获取全局 Store 的获取函数
     */
    constructor(shadowRoot, getConfigCallback) {
        this.shadowRoot = shadowRoot;
        this.getConfig = getConfigCallback; 
        this.slashMenu = this.shadowRoot.getElementById('slash-menu');
        this.filteredCommands = [];
        this.activeIndex = 0;
        this.currentInput = null;
        this.isMenuOpen = false;
        this.triggerRange = null;
        
        this.initListeners();
        console.log("✅ SlashCommandSystem Initialized. Waiting for input...");
    }

    /**
     * 初始化全局的输入与按键事件监听器
     */
    initListeners() {
        document.addEventListener('input', (e) => this.handleInput(e));
        document.addEventListener('keydown', (e) => this.handleKeydown(e), true);
        document.addEventListener('click', (e) => {
            if (this.isMenuOpen && !this.shadowRoot.contains(e.target)) {
                this.closeMenu();
            }
        });
    }

    /**
     * 处理输入事件，识别并激活 "/" 唤醒逻辑
     * @param {Event} e 
     */
    handleInput(e) {
        const target = e.target;
        if (!target.matches('input, textarea, [contenteditable="true"], .ql-editor, [role="textbox"]')) return;
        
        const pluginInput = this.shadowRoot.getElementById('path-input');
        if (target === pluginInput) return;

        const textInfo = this.getTextBeforeCursor(target);
        if (!textInfo) return;

        const { text, range } = textInfo;
        const lastSlashIndex = text.lastIndexOf('/');
        
        if (lastSlashIndex !== -1) {
            const query = text.substring(lastSlashIndex + 1);
            if (query.includes(' ') || query.includes('\n')) {
                this.closeMenu();
                return;
            }

            this.triggerRange = range;
            this.updateCommandList(query.toLowerCase(), target);
        } else {
            this.closeMenu();
        }
    }

    /**
     * 根据当前光标安全提取其前侧文字
     * @param {HTMLElement} target - 当前焦点的输入框或可编辑节点
     * @returns {Object|null} { text: 字符串, range: 选区对象 } 
     */
    getTextBeforeCursor(target) {
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
            const cursorPos = target.selectionStart;
            const text = target.value.substring(0, cursorPos);
            return { text, range: null };
        } else {
            const sel = window.getSelection();
            if (!sel.rangeCount) return null;
            const range = sel.getRangeAt(0);
            if (range.startContainer.nodeType === Node.TEXT_NODE) {
                const text = range.startContainer.textContent.substring(0, range.startOffset);
                return { text, range: range.cloneRange() };
            }
            return { text: "", range: range.cloneRange() };
        }
    }

    /**
     * 基于命令查询更新并过滤菜单项，考虑优先级
     * @param {string} query - 拦截到的 / 后的文本
     * @param {HTMLElement} target - 触发来源元素
     */
    updateCommandList(query, target) {
        const configData = this.getConfig(); // 获取最新配置
        
        let allCmds = [];
        // 核心排序优先级：数值越小排越前
        const topPriorities = { '/code': 1 };
        let dynamicPriorityCounter = 2; // 给 dynamic_commands 动态分配紧跟其后的优先级

        // 1. 添加默认 /code
        allCmds.push({ 
            cmd: '/code', 
            desc: '📂 粘贴当前项目完整代码 (config配置)', 
            path: configData.output_code_path || 'resources/code/code.txt',
            fileName: 'code.txt',
            isDynamic: false
        });

        // 2. 遍历专门存放置顶命令的 dynamic_commands 属性
        if (configData.dynamic_commands) {
            Object.entries(configData.dynamic_commands).forEach(([cmd, value]) => {
                topPriorities[cmd] = dynamicPriorityCounter++; // 赋予高优先级
                allCmds.push({
                    cmd: cmd,
                    desc: `💡 ${value.title || '动态命令'}`,
                    content: value.content || '',
                    fileName: `${cmd.replace('/', '')}.txt`,
                    isDynamic: true
                });
            });
        }

        // 3. 遍历原有的 skill_commands (普通技能文件)
        if (configData.skill_commands) {
            Object.entries(configData.skill_commands).forEach(([cmd, value]) => {
                if (typeof value === 'string') {
                    // 原有逻辑: 字符串为文件路径
                    let fname = value.split(/[/\\]/).pop(); 
                    if (!fname || fname.trim() === "") fname = `${cmd.replace('/', '')}.txt`;
                    allCmds.push({ 
                        cmd: cmd, 
                        desc: `📄 粘贴技能文件: ${fname}`, 
                        path: value,
                        fileName: fname,
                        isDynamic: false
                    });
                } else if (typeof value === 'object') {
                    // 兼容如果在 JSON 里配错了放到这里的情况
                    allCmds.push({
                        cmd: cmd,
                        desc: `💡 ${value.title || '动态命令'}`,
                        content: value.content || '',
                        fileName: `${cmd.replace('/', '')}.txt`,
                        isDynamic: true
                    });
                }
            });
        }

        this.filteredCommands = allCmds.filter(c => c.cmd.toLowerCase().includes(query));
        
        // 置顶排序逻辑
        this.filteredCommands.sort((a, b) => {
            const pA = topPriorities[a.cmd] || 999;
            const pB = topPriorities[b.cmd] || 999;
            if (pA !== pB) return pA - pB;
            return a.cmd.localeCompare(b.cmd);
        });
        
        if (this.filteredCommands.length > 0) {
            this.currentInput = target;
            this.showMenu();
        } else {
            this.closeMenu();
        }
    }

    /**
     * 处理键盘方向键和确认回车逻辑
     * @param {Event} e 
     */
    handleKeydown(e) {
        if (!this.isMenuOpen) return;
        
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            this.activeIndex = (this.activeIndex + 1) % this.filteredCommands.length;
            this.renderMenu();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.activeIndex = (this.activeIndex - 1 + this.filteredCommands.length) % this.filteredCommands.length;
            this.renderMenu();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            this.selectItem(this.activeIndex);
        } else if (e.key === ' ' || e.code === 'Space') { 
            e.preventDefault();
            e.stopPropagation();
            this.selectItem(this.activeIndex, true); // true 代表是空格触发
        } else if (e.key === 'Escape') {
            this.closeMenu();
        }
    }

    /**
     * 显示与位置定位浮动的斜杠菜单
     */
    showMenu() {
        let rect;
        const sel = window.getSelection();
        
        if (sel.rangeCount > 0 && this.currentInput.isContentEditable) {
            const range = sel.getRangeAt(0);
            rect = range.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) {
                 const editorRect = this.currentInput.getBoundingClientRect();
                 rect = { top: editorRect.top, left: editorRect.left + 20, height: 20 };
            }
        } else if (this.currentInput) {
            rect = this.currentInput.getBoundingClientRect();
        }

        if (rect) {
            this.slashMenu.style.display = 'flex';
            this.slashMenu.style.left = `${rect.left}px`;
            
            const viewportHeight = window.innerHeight;
            const distanceFromBottom = viewportHeight - rect.top;
            this.slashMenu.style.top = 'auto';
            this.slashMenu.style.bottom = `${distanceFromBottom + 5}px`;
        }
        
        this.isMenuOpen = true;
        this.activeIndex = 0;
        this.renderMenu();
    }

    /**
     * 将下拉选项渲染到 DOM
     */
    renderMenu() {
        this.slashMenu.innerHTML = this.filteredCommands.map((item, i) => `
            <div class="slash-item ${i === this.activeIndex ? 'active' : ''}" data-index="${i}">
                <span class="cmd-name">${item.cmd}</span>
                <span class="cmd-desc">${item.desc}</span>
            </div>
        `).join('');
        
        const items = this.slashMenu.querySelectorAll('.slash-item');
        items.forEach(el => {
            el.onclick = () => this.selectItem(parseInt(el.dataset.index));
        });
        
        const activeItem = this.slashMenu.querySelector('.slash-item.active');
        if (activeItem) {
            activeItem.scrollIntoView({ block: 'nearest' });
        }
    }

    /**
     * 处理用户的选中项，执行替换与粘贴逻辑
     * @param {number} index - 被选项索引
     * @param {boolean} isSpaceTrigger - 标识是否因为敲击空格而触发
     */
    selectItem(index, isSpaceTrigger = false) {
        const selected = this.filteredCommands[index];
        if (!selected) return;

        // 获取需要删除的字符串精确长度
        let triggerText = selected.cmd;
        if (isSpaceTrigger) triggerText += " "; // 空格触发时，连带空格一起删掉
        
        this.deleteTriggerText(triggerText);
        
        if (selected.isDynamic) {
            // 处理动态加载的对象内容
            console.log(`✅ [Dynamic Content] Preview: ${selected.content.substring(0, 50)}...`);
            this.simulateFilePaste(selected.content, selected.fileName);
            this.closeMenu();
        } else {
            // 原有逻辑：向后端请求文件
            console.log(`📡 [Sending Request] Asking backend for file: ${selected.path}`);
            chrome.runtime.sendMessage({ 
                action: "get_file_content", 
                payload: { path: selected.path } 
            }, (res) => {
                if (res && res.success) {
                    console.log(`✅ [Received Content] Length: ${res.content.length} chars.`);
                    this.simulateFilePaste(res.content, selected.fileName);
                } else {
                    console.error("❌ [Error] Failed to read file:", res);
                    alert("读取文件失败，请检查 Python 后台日志");
                }
                this.closeMenu();
            });
        }
    }

    /**
     * 智能删除用户在光标处敲击的触发词段
     * @param {string} cmdName - 需要移除的具体触发命令串
     */
    deleteTriggerText(cmdName) {
        if (!this.currentInput) return;
        // 获取焦点，选中刚输入的触发词，然后删除
        this.currentInput.focus();
        
        if (this.currentInput.tagName === 'INPUT' || this.currentInput.tagName === 'TEXTAREA') {
            const start = this.currentInput.selectionStart;
            const text = this.currentInput.value;
            const len = cmdName.length;
            this.currentInput.value = text.substring(0, start - len) + text.substring(start);
            this.currentInput.selectionStart = this.currentInput.selectionEnd = start - len;
        } else if (this.currentInput.isContentEditable) {
            const sel = window.getSelection();
            if (sel.rangeCount > 0) {
                const range = sel.getRangeAt(0);
                if (range.startContainer.nodeType === Node.TEXT_NODE) {
                    const startOffset = range.startOffset;
                    const len = cmdName.length;
                    if (startOffset >= len) {
                        range.setStart(range.startContainer, startOffset - len);
                        range.deleteContents();
                    }
                }
            } else {
                // 兜底降级方案
                for(let i=0; i<cmdName.length; i++) {
                    document.execCommand('delete');
                }
            }
        }
    }

    /**
     * 模拟剪贴板行为向编辑器投递内容
     * @param {string} content - 待粘贴的文件或数据字符串
     * @param {string} fileName - 要仿制的虚拟文件名
     */
    simulateFilePaste(content, fileName) {
        if (!this.currentInput) return;
        this.currentInput.focus();

        try {
            const file = new File([content], fileName, { type: "text/plain" });
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(file);

            const pasteEvent = new ClipboardEvent('paste', {
                bubbles: true,
                cancelable: true,
                clipboardData: dataTransfer
            });
            
            this.currentInput.dispatchEvent(pasteEvent);
            console.log(`📋 [Paste Event] Dispatched for ${fileName}`);

        } catch (err) {
            console.error("❌ Paste failed:", err);
            document.execCommand('insertText', false, content);
        }
    }

    /**
     * 彻底重置菜单状态
     */
    closeMenu() {
        this.slashMenu.style.display = 'none';
        this.isMenuOpen = false;
        this.triggerRange = null;
    }
}

// 将类挂载至全局属性以便其它模块加载调用
window.SlashCommandSystem = SlashCommandSystem;
