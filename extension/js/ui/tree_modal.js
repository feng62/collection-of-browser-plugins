/**
 * @fileoverview 树形目录选择交互模块
 * 负责从后台请求目标目录结构，展示在模态框中并允许用户手动勾选排除文件夹或文件
 */

window.ComicPacker = window.ComicPacker || {};

window.ComicPacker.TreeModal = {
    /**
     * 构建并展示目录树形弹窗
     * * @param {HTMLElement} panel - 挂载模态框的面板 DOM
     * @param {Object} els - 缓存了各主要 DOM 节点的引用对象
     */
    show(panel, els) {
        const configData = window.ComicPacker.Store.configData;
        els.status.textContent = "正在获取目录结构...";

        chrome.runtime.sendMessage({ 
            action: "get_file_tree", 
            payload: { target_folder: els.pathInput.value.trim() } 
        }, (res) => {
            if (!res || !res.success) {
                els.status.textContent = "❌ 获取目录失败";
                return;
            }
            els.status.textContent = "就绪";
            
            const modal = document.createElement('div');
            modal.className = 'comic-modal-overlay';
            // 确保在面板内
            modal.style.position = 'absolute';
            modal.style.top = '0';
            modal.style.left = '0';
            modal.style.width = '100%';
            modal.style.height = '100%';
            modal.style.zIndex = '999';
            
            modal.innerHTML = `
                <div class="comic-confirm-box" style="width: 90%; max-height: 90vh;">
                    <div class="comic-modal-title">🌳 勾选要排除的文件/文件夹</div>
                    <div class="tree-container" id="tree-root"></div>
                    <div class="comic-modal-actions">
                        <button class="comic-btn-cancel" id="tree-cancel">取消</button>
                        <button class="comic-btn-confirm" id="tree-confirm">保存排除配置</button>
                    </div>
                </div>
            `;
            
            panel.appendChild(modal);

            const treeRoot = modal.querySelector('#tree-root');
            
            /**
             * 递归渲染树形 DOM
             * @param {Array} nodes - 目录节点数据
             * @param {HTMLElement} container - 要附加到的 DOM 容器
             * @param {boolean} isRoot - 是否是根层级
             */
            function renderTree(nodes, container, isRoot = false) {
                const ul = document.createElement('ul');
                ul.className = isRoot ? 'comic-tree root' : 'comic-tree';
                
                nodes.forEach(item => {
                    const li = document.createElement('li');
                    const isDir = item.type === 'dir';
                    const currentPath = item.path;

                    const row = document.createElement('div');
                    row.className = 'tree-row';

                    const toggle = document.createElement('span');
                    toggle.className = 'tree-toggle';
                    toggle.textContent = isDir ? '▶' : '📄';

                    const checkbox = document.createElement('input');
                    checkbox.type = 'checkbox';
                    checkbox.checked = configData.ignore_files.includes(currentPath);

                    checkbox.onchange = (e) => {
                        if (e.target.checked) {
                            if (!configData.ignore_files.includes(currentPath)) {
                                configData.ignore_files.push(currentPath);
                            }
                        } else {
                            configData.ignore_files = configData.ignore_files.filter(p => p !== currentPath);
                        }
                    };

                    const label = document.createElement('span');
                    label.textContent = item.name;

                    row.appendChild(toggle);
                    row.appendChild(checkbox);
                    row.appendChild(label);
                    li.appendChild(row);

                    if (isDir && item.children && item.children.length > 0) {
                        const childUl = renderTree(item.children, null);
                        childUl.style.display = 'none';
                        li.appendChild(childUl);
                        toggle.onclick = () => {
                            const isHidden = childUl.style.display === 'none';
                            childUl.style.display = isHidden ? 'block' : 'none';
                            toggle.textContent = isHidden ? '▼' : '▶';
                        };
                    } else if (isDir) {
                        toggle.textContent = '📁';
                        toggle.style.cursor = 'default';
                    }
                    ul.appendChild(li);
                });
                if (container) container.appendChild(ul);
                return ul;
            }

            // 初始化渲染
            renderTree(res.tree, treeRoot, true);

            // 绑定关闭/确认事件
            modal.querySelector('#tree-cancel').onclick = () => modal.remove();
            modal.querySelector('#tree-confirm').onclick = () => {
                modal.remove();
                els.status.textContent = "✅ 已更新排除列表 (请点击保存配置)";
            };
        });
    }
};
