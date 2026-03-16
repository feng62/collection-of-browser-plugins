/**
 * @fileoverview 网页原生交互增强模块
 * 提供：1. 禁用默认回车发送，改为 Ctrl+Enter 发送；2. 划词悬浮引用按钮
 */

window.ComicPacker = window.ComicPacker || {};

window.ComicPacker.PageEnhancer = {
    /**
     * 初始化网页增强功能
     */
    init() {
        this.initCtrlEnter();
        this.initQuoteButton();
        console.log("✨ PageEnhancer loaded: Ctrl+Enter to send & Text quote enabled.");
    },

    /**
     * 功能 1: 拦截默认 Enter 发送，强制修改为 Ctrl+Enter 发送
     */
    initCtrlEnter() {
        // 使用 capture (捕获阶段) 为 true，确保在页面本身（例如 Gemini）的事件监听器之前触发
        document.addEventListener('keydown', (e) => {
            const target = e.target;
            
            // 仅在各类聊天/文本输入框内生效
            const isInputBox = target.matches('textarea, [contenteditable="true"], .ql-editor, [role="textbox"], rich-textarea');
            if (!isInputBox) return;

            if (e.key === 'Enter') {
                // 如果只按了 Enter (没有按 Ctrl, Cmd, Shift 等)，则阻止发送，强制执行普通换行
                if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    document.execCommand('insertText', false, '\n');
                } 
                // 如果按下了 Ctrl + Enter 或 Cmd + Enter，则寻找页面的发送按钮并点击
                else if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    // 兼容绝大多数 LLM 页面的发送按钮 aria-label
                    const sendBtn = document.querySelector('button[aria-label="Send message"], button[aria-label="发送消息"], button[aria-label*="Send"], .send-button');
                    if (sendBtn && !sendBtn.disabled) {
                        sendBtn.click();
                    }
                }
            }
        }, true);
    },

    /**
     * 功能 2: 划词引用悬浮按钮
     */
    initQuoteButton() {
        // 创建独立于 Shadow DOM 的悬浮按钮，附加在 body 上以保证绝对定位计算简单
        this.quoteBtn = document.createElement('div');
        this.quoteBtn.className = 'comic-quote-btn';
        this.quoteBtn.innerHTML = '💬 引用文本';
        document.body.appendChild(this.quoteBtn);

        // 监听鼠标抬起，获取选区
        document.addEventListener('mouseup', (e) => {
            // 如果点击的本身就是悬浮按钮，直接忽略
            if (this.quoteBtn.contains(e.target)) return;

            // 稍微延时，确保系统的选区范围已经完全确立
            setTimeout(() => {
                const sel = window.getSelection();
                const text = sel.toString().trim();
                
                if (text.length > 0) {
                    const range = sel.getRangeAt(0);
                    const rect = range.getBoundingClientRect();
                    
                    // 将按钮展示在选区正上方居中
                    this.quoteBtn.style.display = 'block';
                    this.quoteBtn.style.left = `${rect.left + (rect.width / 2) + window.scrollX}px`;
                    this.quoteBtn.style.top = `${rect.top + window.scrollY - 10}px`;
                } else {
                    this.quoteBtn.style.display = 'none';
                }
            }, 10);
        });

        // 鼠标按下页面其他地方时，隐藏按钮
        document.addEventListener('mousedown', (e) => {
            if (!this.quoteBtn.contains(e.target)) {
                this.quoteBtn.style.display = 'none';
            }
        });

        // 防止在点击按钮时触发 mousedown 导致失去文本选区
        this.quoteBtn.addEventListener('mousedown', (e) => {
            e.preventDefault(); 
        });

        // 点击引用按钮，将文字填入输入框
        this.quoteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const sel = window.getSelection();
            const text = sel.toString().trim();
            if (text) {
                this.insertQuote(text);
            }
            // 隐藏按钮并取消文本的高亮选中状态
            this.quoteBtn.style.display = 'none';
            sel.removeAllRanges();
        });
    },

    /**
     * 将格式化的引用文字插入到页面输入框中
     * @param {string} text - 要引用的原始文本
     */
    insertQuote(text) {
        // 尝试寻找页面的主输入框 (适配大多数前沿大模型网页)
        const inputBox = document.querySelector('rich-textarea [contenteditable="true"], .ql-editor, textarea, [contenteditable="true"], [role="textbox"]');
        if (!inputBox) {
            console.warn("⚠️ Comic Packer: 未能找到聊天输入框，引用失败。");
            return;
        }

        // 必须先获取焦点，否则 execCommand 无法插入到正确位置
        inputBox.focus();
        
        // 构建带有上下换行的 Markdown 引用格式
        const formattedText = `\n\n> ${text}\n\n`;

        // 使用 execCommand 插入文本，这样能最好地兼容 React/Vue 底层的输入状态响应
        try {
            document.execCommand('insertText', false, formattedText);
        } catch (err) {
            // 降级兼容：直接拼接
            if (inputBox.value !== undefined) {
                inputBox.value += formattedText;
            } else {
                inputBox.innerText += formattedText;
            }
        }
    }
};
