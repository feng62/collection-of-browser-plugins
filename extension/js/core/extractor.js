/**
 * @fileoverview 页面内容提取解析模块
 * 负责扫描当前 DOM，查找特定规则的文本标签，并提取其对应的代码块内容
 */

window.ComicPacker = window.ComicPacker || {};
window.ComicPacker.Extractor = {
    /**
     * 查找页面中的所有对话块，并仅从最后一个回复中提取被 `{x{...}x}` 标记的文件代码内容
     * * @returns {Object|null} 提取成功时返回对象 { success: true, data: JSON string }, 否则返回 null
     */
    extractContent() {
        const conversations = document.querySelectorAll('.conversation-container, [class*="Conversation"]');
        if (conversations.length === 0) return null;
        
        const lastTurn = conversations[conversations.length - 1];
        const tagRegex = /\{x\{(.*?)\}x\}/;
        const filePathRegex = /^[\w\-\./\\]+\.[a-zA-Z0-9]+$/;
        const results = [];

        lastTurn.querySelectorAll('p').forEach((p) => {
            const match = (p.textContent || "").match(tagRegex);
            if (match) {
                const filePath = match[1].trim();
                if (!filePathRegex.test(filePath)) return;
                
                let codeContent = null, targetNode = p, attempts = 0;
                
                // 向下寻找紧随其后的 code / pre 标签（最多尝试 5 个相邻节点）
                while (targetNode && attempts < 5) {
                    targetNode = targetNode.nextElementSibling;
                    if (!targetNode) break;
                    
                    const codeEl = targetNode.matches('code, pre') ? targetNode : targetNode.querySelector('code, pre');
                    if (codeEl) {
                        codeContent = codeEl.textContent;
                        break;
                    }
                    attempts++;
                }
                 
                if (codeContent !== null) {
                    results.push({ filePath, fileContent: codeContent });
                }
            }
        });
        if (results.length === 0) return null;
        return { success: true, data: JSON.stringify(results, null, 2) };
    },

    /**
     * 提取最后一个回答中的智能体 JSON 指令
     * @returns {Object|null} { code: "...", type: "..." }
     */
    extractAgentCommand() {
        const conversations = document.querySelectorAll('.conversation-container, [class*="Conversation"], .model-response');
        if (conversations.length === 0) return null;
        
        const lastTurn = conversations[conversations.length - 1];
        
        // 策略1: 优先在代码块中寻找 JSON
        const codeBlocks = lastTurn.querySelectorAll('code, pre, code-block, .markdown p');
        for (let i = 0; i < codeBlocks.length; i++) {
            const text = codeBlocks[i].textContent;
            // 尝试提取包裹在大括号中的内容
            const match = text.match(/\{[\s\S]*\}/);
            if (match) {
                try {
                    const parsed = JSON.parse(match[0]);
                    if (parsed.code && parsed.type) {
                        return parsed;
                    }
                } catch (e) {}
            }
        }
        
        // 策略2: 全局正则匹配兜底
        const text = lastTurn.textContent || "";
        const jsonRegex = /\{[\s\S]*?"code"\s*:[\s\S]*?"type"\s*:[\s\S]*?\}/g;
        let match;
        while ((match = jsonRegex.exec(text)) !== null) {
            try {
                const parsed = JSON.parse(match[0]);
                if (parsed.code && (parsed.type === 'python' || parsed.type === 'cmd' || parsed.type === 'powershell')) {
                    return parsed;
                }
            } catch (e) {}
        }
        
        return null;
    }
};
