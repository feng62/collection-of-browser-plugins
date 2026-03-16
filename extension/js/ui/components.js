/**
 * @fileoverview UI 组件库模块
 * 包含项目中所有可复用的 UI 组件生成函数，如智能选择器、下拉列表渲染和弹窗
 */

window.ComicPacker = window.ComicPacker || {};

window.ComicPacker.UIComponents = {
    /**
     * 在 Shadow DOM 内部构建智能标签选择器
     * * @param {ShadowRoot} shadow - 宿主 Shadow DOM
     * @param {string} containerId - 容器的 DOM ID
     * @param {string} dataKey - Store 中保存已选项的字段名
     * @param {string} libraryKey - Store 中保存备选库的字段名
     * @param {string} ph - 搜索框的占位符 (Placeholder)
     */
    createSmartSelector(shadow, containerId, dataKey, libraryKey, ph) {
        const container = shadow.getElementById(containerId);
        if (!container) return;

        // 获取对全局 Store 中数据的引用
        const configData = window.ComicPacker.Store.configData;
        container.innerHTML = `
            <div class="smart-selector">
                <div class="tags-area"></div>
                <input type="text" class="search-input" placeholder="${ph}" />
                <div class="dropdown-list"></div>
            </div>
        `;
        const tagsArea = container.querySelector('.tags-area');
        const input = container.querySelector('.search-input');
        const dropdown = container.querySelector('.dropdown-list');
        
        const renderTags = () => {
            tagsArea.innerHTML = '';
            (configData[dataKey] || []).forEach((item, index) => {
                const tag = document.createElement('div');
                tag.className = 'tag';
                tag.innerHTML = `${item} <span>×</span>`;
                tag.onclick = (e) => {
                    e.stopPropagation();
                    configData[dataKey].splice(index, 1);
                    renderTags();
                };
                tagsArea.appendChild(tag);
            });
        };

        const renderDropdown = () => {
            dropdown.innerHTML = '';
            const filter = input.value.trim().toLowerCase();
            const libraryItems = configData[libraryKey] || [];
            const activeItems = configData[dataKey] || [];
            const visibleItems = libraryItems.filter(item => !activeItems.includes(item) && item.toLowerCase().includes(filter));

            if (filter && !libraryItems.includes(filter) && !activeItems.includes(filter)) {
                const newItem = document.createElement('div');
                newItem.className = 'dropdown-item';
                newItem.textContent = `➕ 添加: "${filter}"`;
                newItem.onclick = () => {
                    configData[dataKey].push(filter);
                    if (!configData[libraryKey].includes(filter)) {
                        configData[libraryKey].push(filter);
                    }
                    input.value = '';
                    renderTags(); 
                    renderDropdown();
                };
                dropdown.appendChild(newItem);
            }

            visibleItems.forEach(item => {
                const div = document.createElement('div');
                div.className = 'dropdown-item';
                div.textContent = item;
                div.onclick = () => {
                    configData[dataKey].push(item);
                    input.value = ''; 
                    renderTags(); 
                    renderDropdown();
                };
                dropdown.appendChild(div);
            });
        };

        input.onfocus = () => {
            renderDropdown();
            dropdown.classList.add('show');
        };
        input.oninput = renderDropdown;
        input.onclick = (e) => e.stopPropagation();

        // 挂载刷新方法到容器 DOM 上供外部调用
        container.refresh = renderTags;
        renderTags();
    },

    /**
     * 渲染目标文件夹历史记录的下拉菜单
     * * @param {ShadowRoot} shadow - 宿主 Shadow DOM
     * @param {Object} els - 缓存了 DOM 节点的引用字典
     */
    renderHistory(shadow, els) {
        const configData = window.ComicPacker.Store.configData;
        els.histDropdown.innerHTML = '';

        (configData.history || []).forEach(h => {
            const path = typeof h === 'string' ? h : h.path;
            const div = document.createElement('div');
            div.className = 'hist-item';
            div.innerHTML = `<strong>${path}</strong><br><small style="font-size:10px; opacity:0.6;">${h.time || ''}</small>`;

            div.onclick = (e) => {
                e.stopPropagation();
                els.pathInput.value = path;
                configData.target_folder = path;
                configData.include_extensions = h.exts ? [...h.exts] : [];
                configData.ignore_dirs = h.ignores ? [...h.ignores] : [];
                // 恢复树形菜单单独勾选排除的文件
                configData.ignore_files = h.ignore_files ? [...h.ignore_files] : [];
                
                // 刷新 UI 标签
                if (shadow.getElementById('ext-selector-container').refresh) {
                    shadow.getElementById('ext-selector-container').refresh();
                }
                if (shadow.getElementById('ignore-selector-container').refresh) {
                    shadow.getElementById('ignore-selector-container').refresh();
                }

                els.histDropdown.classList.remove('show');
                els.status.textContent = "正在预览历史记录...";
            };
            els.histDropdown.appendChild(div);
        });
    },

    /**
     * 创建并展示漫画风确认弹窗 (用于保存文件的最后确认)
     * * @param {HTMLElement} panel - 要挂载模态框的父级 DOM (主面板)
     * @param {Array<string>} paths - 即将保存的文件路径列表
     * @param {Function} onAction - 点击确认(覆盖/对比)时的回调函数，接收 action string 作为参数
     */
    showComicConfirmModal(panel, paths, onAction) {
        const modal = document.createElement('div');
        modal.className = 'comic-modal-overlay';
        
        // 强制设置为绝对定位，约束在 panel 内部
        modal.style.position = 'absolute';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100%';
        modal.style.height = '100%';
        modal.style.zIndex = '999';
        modal.style.borderRadius = 'inherit';
        
        // 智能截断函数：主要显示后面，其次显示前面
        const smartTruncate = (str, maxLen = 42) => {
            if (str.length <= maxLen) return str;
            const keepTail = Math.floor((maxLen - 3) * 0.7);
            const keepHead = maxLen - keepTail - 3;
            if (keepHead < 4) {
                return "..." + str.substring(str.length - (maxLen - 3));
            }
            return str.substring(0, keepHead) + '...' + str.substring(str.length - keepTail);
        };

        const listHtml = paths.map(path =>
            `<li title="${path}">📄 ${smartTruncate(path)}</li>`
        ).join('');
        
        modal.innerHTML = `
            <div class="comic-confirm-box">
                <div class="comic-modal-title">⚠️ 确认保存</div>
                <div style="font-size:12px; color:#666;">
                    即将保存 <strong>${paths.length}</strong> 个文件到本地：
                </div>
                <ul class="comic-file-list">
                    ${listHtml}
                </ul>
                <div class="comic-modal-actions" style="display:flex; gap:10px; margin-top:5px;">
                    <button class="comic-btn-cancel cancel-btn" style="font-size:12px; flex:1;">取消</button>
                    <button class="comic-btn-confirm overwrite-btn" style="background:var(--comic-red, #EF4444); font-size:12px; flex:1.2;">⚠️ 直接覆盖</button>
                    <button class="comic-btn-confirm diff-btn" style="font-size:12px; flex:1.2;">🔍 文件对比</button>
                </div>
            </div>
        `;
        panel.appendChild(modal);

        const cleanup = () => modal.remove();

        modal.querySelector('.cancel-btn').onclick = (e) => {
            e.stopPropagation();
            cleanup();
        };
        
        modal.querySelector('.overwrite-btn').onclick = (e) => {
            e.stopPropagation();
            onAction('overwrite');
            cleanup();
        };
        
        modal.querySelector('.diff-btn').onclick = (e) => {
            e.stopPropagation();
            onAction('diff');
            cleanup();
        };
    },

    /**
     * 创建并展示版本回退 (时光机) 弹窗
     * @param {HTMLElement} panel - 要挂载模态框的父级 DOM (主面板)
     * @param {Array<Object>} historyList - 历史备份记录数组
     * @param {Function} onConfirm - 确认回退时的回调函数，接收 timestamp 作为参数
     */
    showRollbackModal(panel, historyList, onConfirm) {
        const modal = document.createElement('div');
        modal.className = 'comic-modal-overlay';
        modal.style.position = 'absolute';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100%';
        modal.style.height = '100%';
        modal.style.zIndex = '999';
        modal.style.borderRadius = 'inherit';

        let listHtml = '';
        if (!historyList || historyList.length === 0) {
            listHtml = '<div style="padding: 20px; text-align: center; color: #666; font-size: 13px;">暂无本地备份记录</div>';
        } else {
            listHtml = historyList.map(item => `
                <div class="rollback-item" data-ts="${item.timestamp}">
                    <div class="rb-time">🕒 ${item.time_str}</div>
                    <div class="rb-files">📄 包含 ${item.files.length} 个被覆盖文件</div>
                    <div class="rb-files-detail" title="${item.files.join('\n')}">${item.files.join(', ')}</div>
                </div>
            `).join('');
        }

        modal.innerHTML = `
            <div class="comic-confirm-box" style="width: 90%;">
                <div class="comic-modal-title">⏪ 时光机回退 (Rollback)</div>
                <div style="font-size:11px; color:var(--comic-red); font-weight:bold; line-height: 1.2; text-align: left;">
                    ⚠️ 注意: 选中某条记录后，将强制回退该记录及其之后的所有覆盖操作！代码将回到那一刻！
                </div>
                <div class="rollback-list-container">
                    ${listHtml}
                </div>
                <div class="comic-modal-actions" style="display:flex; gap:10px; margin-top:5px;">
                    <button class="comic-btn-cancel cancel-btn" style="font-size:12px; flex:1;">取消</button>
                    <button class="comic-btn-confirm confirm-btn" style="font-size:12px; flex:1.5;" disabled>确认穿越</button>
                </div>
            </div>
        `;

        panel.appendChild(modal);

        let selectedTimestamp = null;
        const confirmBtn = modal.querySelector('.confirm-btn');
        const items = modal.querySelectorAll('.rollback-item');

        // 绑定列表项选中事件
        items.forEach(item => {
            item.onclick = (e) => {
                e.stopPropagation();
                items.forEach(i => i.classList.remove('selected'));
                item.classList.add('selected');
                selectedTimestamp = item.getAttribute('data-ts');
                confirmBtn.disabled = false;
                confirmBtn.style.background = 'var(--comic-red, #EF4444)';
            };
        });

        const cleanup = () => modal.remove();

        modal.querySelector('.cancel-btn').onclick = (e) => {
            e.stopPropagation();
            cleanup();
        };

        confirmBtn.onclick = (e) => {
            e.stopPropagation();
            if (selectedTimestamp) {
                onConfirm(selectedTimestamp);
                cleanup();
            }
        };
    }
};
