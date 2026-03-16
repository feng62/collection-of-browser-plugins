/**
 * @fileoverview 智能体标签页逻辑模块 (包含每秒轮询状态拦截器通信)
 */
window.ComicPacker = window.ComicPacker || {};
window.ComicPacker.TabAgent = {
    wasGenerating: false, // 增加状态变量跟踪大模型是否正在生成中

    init(els) {
        const { Store, Extractor } = window.ComicPacker;
        // 监听 Content Script 内部派发的 CustomEvent 状态
        document.addEventListener('GEMINI_POLL_STATUS', (event) => {
            const isGenerating = event.detail.isGenerating;
            
            if (isGenerating) {
                this.wasGenerating = true; // 记录正在生成状态
                els.aiStatusIndicator.style.background = '#F59E0B';
                els.aiStatusIndicator.style.boxShadow = '0 0 8px #F59E0B';
                els.aiStatusIndicator.style.animation = 'aiPulse 1s infinite';
                els.aiStatusText.textContent = '⏳ 大模型正在思考输出中...';
                els.aiStatusText.style.color = '#D97706';
            } else {
                // 状态反转检测：检测到刚刚生成完毕的瞬间
                if (this.wasGenerating) {
                    this.wasGenerating = false; 
                    
                    // 稍微延时等待 DOM 完全渲染完毕后，提取执行指令并自动触发
                    setTimeout(() => {
                        const cmd = Extractor.extractAgentCommand();
                        if (cmd && cmd.code) {
                            els.agentCodeInput.value = cmd.code;
                            els.agentTypeSelect.value = cmd.type || 'python';
                            console.log("🤖 [Agent] 自动拦截到执行指令并推送到 Python 底层！");
                            els.agentExecBtn.click(); // 自动模拟点击执行
                        }
                    }, 500);
                }

                els.aiStatusIndicator.style.background = '#10B981';
                els.aiStatusIndicator.style.boxShadow = '0 0 5px #10B981';
                els.aiStatusIndicator.style.animation = 'none';
                els.aiStatusText.textContent = '✅ 网页大模型: 回答完毕 (空闲)';
                els.aiStatusText.style.color = 'var(--comic-black)';
            }
        });

        // 1. 保存智能体执行目录配置
        els.agentSaveConfigBtn.onclick = () => {
            Store.agentConfigData.work_dir = els.agentDirInput.value.trim();
            els.agentResultOutput.value = "正在保存配置...";
            Store.saveAgentConfig(Store.agentConfigData, (res) => {
                if (res && res.success) {
                    els.agentResultOutput.value = `✅ 配置保存成功！\n\n当前智能体工作目录设定为：\n${Store.agentConfigData.work_dir}`;
                } else {
                    els.agentResultOutput.value = "❌ 配置保存失败，请检查 Native 宿主连接。";
                }
            });
        };

        // 2. 触发代码执行核心
        els.agentExecBtn.onclick = () => {
            const codeText = els.agentCodeInput.value.trim();
            const codeType = els.agentTypeSelect.value;
            const currentWorkDir = els.agentDirInput.value.trim(); // 实时获取前台目录
            
            if (!codeText) {
                els.agentResultOutput.value = "⚠️ 请先输入要执行的代码或命令内容！";
                return;
            }

            els.agentExecBtn.disabled = true;
            els.agentExecBtn.textContent = "⏳ 执行中...";
            els.agentResultOutput.value = "正在向底层 Host 分发指令，请稍候...\n...";

            Store.executeAgentCode({ code: codeText, type: codeType, work_dir: currentWorkDir }, (res) => {
                els.agentExecBtn.disabled = false;
                els.agentExecBtn.textContent = "🚀 立即执行指令";
                
                if (chrome.runtime.lastError || !res) {
                    els.agentResultOutput.value = "❌ 连接底层 Host 丢失或超时。";
                    return;
                }
                
                // 1. 首先将执行结果显示在插件面板的输入框中
                const outputText = res.data || (res.success ? "执行成功 (无输出信息)" : "执行失败");
                els.agentResultOutput.value = outputText;

                // 2. 确保从界面输入框中提取最新内容（满足先收到输入框内容再投递的顺序规范）
                const currentBoxContent = els.agentResultOutput.value;
                console.log('currentBoxContent', currentBoxContent);
                // --- 自动化回传：将结果填入大模型聊天输入框并提交 ---
                const editor = document.querySelector('rich-textarea .ql-editor, .ql-editor, textarea, [role="textbox"][contenteditable="true"]');
                if (editor) {
                    editor.focus();
                    
                    // 3. 将从面板输入框读取的最新内容放入大模型输入框
                    const replyText = `执行结果:\n\`\`\`text\n${currentBoxContent}\n\`\`\``;
                    console.log('replyText', replyText);

                    // 替代废弃的 document.execCommand 的现代规范写法
                    if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
                        editor.value = replyText;
                        editor.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
                    } else {
                        // 清空 contenteditable 内容
                        editor.textContent = '';
                        
                        // 插入新文本节点
                        const textNode = document.createTextNode(replyText);
                        editor.appendChild(textNode);
                        
                        // 将光标范围移动到文本末尾
                        const range = document.createRange();
                        range.selectNodeContents(editor);
                        range.collapse(false); // false 表示折叠到末尾
                        
                        const sel = window.getSelection();
                        sel.removeAllRanges();
                        sel.addRange(range);
                        
                        // 触发 input 事件，确保 React/Vue/Angular 等框架能监听到输入框的变化
                        editor.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
                    }

                    // 检查结果是否包含成功结束标识
                    const stopSignal = currentBoxContent.includes('"status": "success"') ||
                                       currentBoxContent.includes("'status': 'success'") || 
                                       currentBoxContent.includes('{"status": "success"}');
                    
                    if (stopSignal) {
                        console.log("🛑 执行结果包含 success 信号，结果已放置在输入框，停止自动提交命令。");
                        els.aiStatusText.textContent = '✅ 任务链执行完毕！';
                    } else {
                        // 4. 如果没有成功标识，则自动触发发送按钮进行回提交
                        setTimeout(() => {
                            const sendBtn = document.querySelector('.send-button, button[aria-label="发送消息"], button[aria-label*="Send"], button.submit');
                            if (sendBtn && !sendBtn.disabled) {
                                sendBtn.click();
                            } else {
                                console.warn("未找到发送按钮或发送按钮当前不可用");
                            }
                        }, 2000); // 延迟 800ms 确保 Angular/React 框架侦测到 DOM 内容变化并激活发送按钮
                    }
                } else {
                    console.warn("未找到大模型聊天输入框 DOM。");
                }
                // ----------------------------------------------------
            });
        };
    }
};
