/**
 * @fileoverview 打包器标签页逻辑模块
 */
window.ComicPacker = window.ComicPacker || {};

window.ComicPacker.TabPacker = {
    init(els, shadow) {
        const { Store, Extractor, UIComponents: UI, TreeModal } = window.ComicPacker;

        // UI 展开折叠交互
        els.targetArea.onclick = (e) => {
            if (e.target === els.pathInput || els.histBtn.contains(e.target) || els.histDropdown.contains(e.target)) return;
            const isExp = els.hiddenArea.classList.toggle('expanded');
            els.arrow.textContent = isExp ? '▲' : '▼';
        };

        els.histBtn.onclick = (e) => {
            e.stopPropagation();
            els.histDropdown.classList.toggle('show');
        };

        els.pathInput.onclick = (e) => e.stopPropagation();

        // 唤醒树形排除目录
        els.treeBtn.onclick = (e) => {
            e.stopPropagation();
            if (!els.pathInput.value.trim()) {
                els.status.textContent = "❌ 路径不能为空";
                return;
            }
            TreeModal.show(els.panel, els);
        };

        // 保存配置到 JSON (同步到底层 Native Host)
        els.saveHistoryBtn.onclick = (e) => {
            e.stopPropagation();
            const payload = {
                target_folder: els.pathInput.value.trim(),
                include_extensions: Array.from(Store.configData.include_extensions || []),
                ignore_dirs: Array.from(Store.configData.ignore_dirs || []),
                ignore_files: Array.from(Store.configData.ignore_files || []),
                output_code_path: Store.configData.output_code_path || "resources/code/code.txt"
            };

            if (!payload.target_folder) {
                els.status.textContent = "❌ 路径不能为空";
                return;
            }

            els.status.textContent = "正在同步...";
            Store.saveConfig(payload, (res) => {
                if (res && res.success) {
                    els.status.textContent = "✅ 已保存至 JSON 和历史记录！";
                    // 触发布局全局的刷新 (依赖外层回调)
                    if (window.ComicPacker.refreshUI) window.ComicPacker.refreshUI();
                } else {
                    els.status.textContent = "❌ 失败: " + (res ? res.msg : "原因未知");
                }
            });
        };

        // 提取代码并在宿主环境落盘保存
        els.saveBtn.onclick = async () => {
            const extractedData = Extractor.extractContent();
            if (!extractedData || !extractedData.success) {
                els.status.textContent = "❌ 未找到代码内容";
                return;
            }

            const files = JSON.parse(extractedData.data);
            const filePaths = files.map(f => f.filePath);

            UI.showComicConfirmModal(els.panel, filePaths, (mode) => {
                els.status.textContent = "正在保存...";
                chrome.runtime.sendMessage({
                    action: "trigger_save",
                    payload: { filesContent: extractedData.data, mode: mode }
                }, (res) => {
                    if (chrome.runtime.lastError || !res) {
                        els.toast.textContent = "❌ 端口已关闭";
                    } else {
                        els.toast.textContent = res.success ? "✅ 已保存！" : "❌ 保存失败";
                    }
                    els.toast.classList.add('show');
                    setTimeout(() => els.toast.classList.remove('show'), 3000);
                });
            });
        };

        // 发送打包本地代码指令 (包含清空历史记录弹窗确认逻辑)
        els.packBtn.onclick = (e) => {
            e.stopPropagation();
            const modal = document.createElement('div');
            modal.className = 'comic-modal-overlay';
            modal.style.position = 'absolute';
            modal.style.top = '0'; modal.style.left = '0'; modal.style.width = '100%'; modal.style.height = '100%';
            modal.style.zIndex = '999'; modal.style.borderRadius = 'inherit';

            modal.innerHTML = `
                <div class="comic-confirm-box" style="width: 85%;">
                    <div class="comic-modal-title" style="color: var(--comic-red);">⚠️ 危险操作</div>
                    <div style="font-size:13px; font-weight:bold; margin: 15px 0; color: #333;">
                        打包本地代码将会<span style="color:red; font-size:14px;">清除所有</span>的历史版本记录！<br><br>您确定要继续吗？
                    </div>
                    <div class="comic-modal-actions" style="display:flex; gap:10px;">
                        <button class="comic-btn-cancel cancel-btn" style="font-size:12px; flex:1;">取消</button>
                        <button class="comic-btn-confirm confirm-btn" style="background:var(--comic-red); font-size:12px; flex:1;">是的，打包</button>
                    </div>
                </div>
            `;
            els.panel.appendChild(modal);

            modal.querySelector('.cancel-btn').onclick = (ev) => { ev.stopPropagation(); modal.remove(); };
            modal.querySelector('.confirm-btn').onclick = (ev) => {
                ev.stopPropagation(); modal.remove();
                els.status.textContent = "打包中..."; els.packBtn.disabled = true;
                chrome.runtime.sendMessage({ action: "trigger_pack_code" }, (res) => {
                    els.packBtn.disabled = false;
                    if (chrome.runtime.lastError || !res) {
                        els.toast.textContent = "❌ 连接丢失或无响应"; els.status.textContent = "打包异常";
                    } else {
                        els.toast.textContent = res.success ? "✅ 打包成功！" : "❌ " + (res.msg || "打包失败");
                        els.status.textContent = res.success ? "打包完成并清理记录" : "打包出错";
                    }
                    els.toast.classList.add('show');
                    setTimeout(() => els.toast.classList.remove('show'), 3000);
                });
            };
        };

        // 发送获取历史版本列表及回退请求
        els.rollbackBtn.onclick = (e) => {
            e.stopPropagation();
            els.status.textContent = "正在拉取时光机记录...";
            els.rollbackBtn.disabled = true;
            chrome.runtime.sendMessage({ action: "get_code_history" }, (res) => {
                els.rollbackBtn.disabled = false;
                if (chrome.runtime.lastError || !res) {
                    els.status.textContent = "❌ 连接底层 Host 丢失"; return;
                }
                if (res.success) {
                    UI.showRollbackModal(els.panel, res.data, (timestamp) => {
                        els.status.textContent = "正在穿越回历史版本...";
                        chrome.runtime.sendMessage({ action: "rollback_code", payload: { timestamp: timestamp } }, (rollbackRes) => {
                            if (chrome.runtime.lastError || !rollbackRes) {
                                els.toast.textContent = "❌ 端口已关闭";
                            } else {
                                els.toast.textContent = rollbackRes.success ? "✅ 时光倒流成功！" : "❌ 回退失败";
                                els.status.textContent = rollbackRes.success ? "✅ 代码已回到该时刻！" : "❌ 穿越发生故障";
                            }
                            els.toast.classList.add('show'); setTimeout(() => els.toast.classList.remove('show'), 3000);
                        });
                    });
                    els.status.textContent = "已打开时光机";
                } else {
                    els.status.textContent = "❌ 暂无可以回退的记录";
                }
            });
        };
    }
};
