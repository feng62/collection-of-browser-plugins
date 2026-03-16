/**
 * @fileoverview 页面对话导航模块 (Chat Navigator)
 * 还原 code.txt 原始功能，并增加“去除'你说'前缀”及“折叠功能”
 */

window.ComicPacker = window.ComicPacker || {};

window.ComicPacker.ChatNavigator = {
    timer: null,
    observer: null,
    isEnabled: true,
    shadowRoot: null,

    /**
     * 初始化对话导航组件
     * @param {ShadowRoot} shadowRoot - 用于挂载组件的 Shadow DOM
     */
    init(shadowRoot) {
        this.shadowRoot = shadowRoot;
        
        // 创建初始容器
        this.createContainer();

        // 监听整个body的变化
        this.observer = new MutationObserver(() => this.updateTOC());
        this.observer.observe(document.body, { childList: true, subtree: true });
        
        // 首次更新
        this.updateTOC();
    },

    /**
     * 构建侧边栏 DOM 结构
     */
    createContainer() {
        if (this.shadowRoot.getElementById('gemini-toc-sidebar')) return;
        
        const div = document.createElement('div');
        div.id = 'gemini-toc-sidebar';
        div.innerHTML = `
            <div class="toc-header-row">
              <span class="toc-title">对话导航</span>
              <div class="toc-toolbar">
                <button id="toc-btn-fold" class="toc-btn" title="全局折叠/展开">
                  <svg viewBox="0 0 24 24"><path d="M19 13H5v-2h14v2z"/></svg>
                </button>
                <button id="toc-btn-refresh" class="toc-btn" title="刷新列表">
                  <svg viewBox="0 0 24 24"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>
                </button>
                <button id="toc-btn-bottom" class="toc-btn" title="回到最下面">
                  <svg viewBox="0 0 24 24"><path d="M19 12l-1.41-1.41L13 15.17V4h-2v11.17l-4.58-4.59L5 12l7 7z"/></svg>
                </button>
              </div>
            </div>
            <div id="toc-list"></div>
        `;
        // 附加到 Shadow DOM 中，而不是 document.body
        this.shadowRoot.appendChild(div);

        // --- 全局折叠/展开逻辑 ---
        this.shadowRoot.getElementById('toc-btn-fold').onclick = () => {
            const list = this.shadowRoot.getElementById('toc-list');
            list.classList.toggle('folded');
        };

        // --- 刷新按钮逻辑 ---
        this.shadowRoot.getElementById('toc-btn-refresh').onclick = () => {
            const btn = this.shadowRoot.getElementById('toc-btn-refresh');
            btn.classList.add('spinning');
            setTimeout(() => btn.classList.remove('spinning'), 600);
            const list = this.shadowRoot.getElementById('toc-list');
            if (list) list.dataset.fingerprint = ''; 
            this.updateTOC();
        };

        // --- 回到底部按钮 (核心修复) ---
        this.shadowRoot.getElementById('toc-btn-bottom').onclick = () => {
            // 策略：找到最后一个对话容器，让它滚动到视野底部
            const conversations = document.querySelectorAll('.conversation-container');
            if (conversations.length > 0) {
                const lastConv = conversations[conversations.length - 1];
                // block: 'end' 意思是让元素的底部对齐视窗底部
                lastConv.scrollIntoView({ behavior: 'smooth', block: 'end' });
            } else {
                // 如果找不到对话，尝试滚动 body
                window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
            }
        };
    },

    /**
     * 截断超长文本
     */
    truncateText(text, length) {
        if (text.length <= length) return text;
        return text.substring(0, length) + '...';
    },

    /**
     * 清理标题中的 Markdown 符号
     */
    cleanHeading(text) {
        return text.replace(/^[#\*\-]+\s*/, '').trim();
    },

    /**
     * 更新目录树核心逻辑
     */
    updateTOC() {
        // 受控开关：如果用户在设置中关闭了，直接隐藏
        if (!this.isEnabled) {
            const container = this.shadowRoot.getElementById('gemini-toc-sidebar');
            if (container) container.classList.remove('visible');
            return;
        }

        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.createContainer();
            const container = this.shadowRoot.getElementById('gemini-toc-sidebar');
            const list = this.shadowRoot.getElementById('toc-list');
            
            const conversations = document.querySelectorAll('.conversation-container');
            
            if (conversations.length === 0) {
                container.classList.remove('visible');
                return;
            }
            
            container.classList.add('visible');
            
            // 指纹检查
            const currentFingerprint = document.body.innerText.length; 
            if (list.dataset.fingerprint == currentFingerprint) return;
            list.dataset.fingerprint = currentFingerprint;
            
            list.innerHTML = '';

            // 遍历所有对话模块
            conversations.forEach((conv, index) => {
                const entryDiv = document.createElement('div');
                entryDiv.className = 'toc-entry';

                // 1. 用户提问
                const userBubble = conv.querySelector('.user-query-bubble-with-background');
                if (userBubble) {
                    let rawText = userBubble.textContent || "";
                    // 清理文本：去掉多余空格，并利用正则精确抹除开头的 "你说" 或 "You said"
                    let cleanText = rawText.replace(/\s+/g, ' ').trim();
                    cleanText = cleanText.replace(/^(?:你说|You said)[:：\s]*/i, '');

                    const userLink = document.createElement('a');
                    userLink.className = 'toc-user-query';
                    userLink.href = '#';
                    // 稍微增加一点截断长度，以便显示更多关键信息
                    userLink.textContent = this.truncateText(cleanText, 15);
                    userLink.title = cleanText;
                    
                    userLink.onclick = (e) => {
                        e.preventDefault();
                        // 滚动到对应位置
                        userBubble.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        // 同时独立折叠/展开当前项的所有子节点
                        entryDiv.classList.toggle('folded');
                    };
                    entryDiv.appendChild(userLink);
                }

                // 2. 回答标题与代码块识别
                const headings = conv.querySelectorAll('h2, h3, code-block');
                headings.forEach((node, hIndex) => {
                    const isCode = node.tagName.toLowerCase() === 'code-block';
                    const link = document.createElement('a');
                    link.href = '#';
                    
                    if (isCode) {
                        link.className = 'toc-sub-item toc-code-block';
                        const lang = node.getAttribute('lang') || 'Code';
                        link.textContent = lang;
                    } else {
                        link.className = 'toc-sub-item';
                        link.textContent = this.cleanHeading(node.textContent);
                    }

                    if (!node.id) node.id = `toc-${index}-${hIndex}`;
                    
                    link.onclick = (e) => {
                        e.preventDefault();
                        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    };
                    entryDiv.appendChild(link);
                });

                if (entryDiv.children.length > 0) {
                    list.appendChild(entryDiv);
                }
            });

            // 侧栏目录自动滚动到底部（最新条目）
            requestAnimationFrame(() => {
                list.scrollTop = list.scrollHeight;
            });
        }, 500);
    },

    /**
     * 控制对话导航的显示与隐藏 (对接设置界面的开关)
     * @param {boolean} enable - 是否开启
     */
    toggle(enable) {
        this.isEnabled = enable;
        this.updateTOC(); // 立即触发更新逻辑来显示或隐藏
    }
};
