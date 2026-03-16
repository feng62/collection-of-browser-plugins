/**
 * @fileoverview 扩展后台 Service Worker
 * 负责接收 Content Script 的消息，通过 Native Messaging 协议转发给底层 Python 程序处理
 */

/** Native Host 配置文件中声明的名称 */
const HOST_NAME = "com.browser.code_packer";

/**
 * 封装 Native Messaging 调用
 * 增加了对端口断开和 runtime.lastError 的详细记录
 */
function sendNativeMessage(action, payload, sendResponse) {
    try {
        chrome.runtime.sendNativeMessage(HOST_NAME, { action: action, payload: payload }, function(response) {
            if (chrome.runtime.lastError) {
                const errorMsg = chrome.runtime.lastError.message;
                console.error("Native Messaging Error:", errorMsg);
                // 常见的错误：Host not found (注册表问题) 或 Host exited (Python 崩溃)
                sendResponse({
                    success: false,
                    msg: `Native Host 通信失败: ${errorMsg}. 请检查 Host 是否注册以及 ID 是否匹配。`
                });
            } else {
                sendResponse(response);
            }
        });
    } catch (err) {
        console.error("Critical Background Error:", err);
        sendResponse({ success: false, msg: "后台脚本发生异常" });
    }
}

/**
 * 监听内容脚本传来的消息指令，并按类型路由到对应的 Native 通信函数
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // 1. 保存/覆盖/对比本地代码文件
    if (request.action === "trigger_save") {
        sendNativeMessage(request.action, request.payload, sendResponse);
        return true;
    }
    // 2. 读取/更新配置文件与操作历史 (config.json)
    else if (request.action === "trigger_config") {
        const nativeAction = request.type === "get" ? "get_config" : "update_config";
        sendNativeMessage(nativeAction, request.payload, sendResponse);
        return true;
    }
    // 读取更新 host config
    else if (request.action === "trigger_host_config") {
        const nativeAction = request.type === "get" ? "get_host_config" : "update_host_config";
        sendNativeMessage(nativeAction, request.payload, sendResponse);
        return true;
    }
    // 3. 原有的读取日志指令
    else if (request.action === "trigger_read_log") {
        sendNativeMessage("trigger_read_log", null, sendResponse);
        return true;
    }
    // 4. 删除特定的历史记录
    else if (request.action === "delete_history") {
        sendNativeMessage("delete_history", request.payload, sendResponse);
        return true;
    }
    // 5. 打包代码
    else if (request.action === "trigger_pack_code") {
        sendNativeMessage("trigger_pack_code", request.payload, sendResponse);
        return true;
    }
    // 6. 获取代码历史记录
    else if (request.action === "get_code_history") {
        sendNativeMessage("get_code_history", request.payload, sendResponse);
        return true;
    }
    // 7. 回滚代码
    else if (request.action === "rollback_code") {
        sendNativeMessage("rollback_code", request.payload, sendResponse);
        return true;
    }
    // 8. 打包 skills
    else if (request.action === "trigger_pack_skills") {
        sendNativeMessage("trigger_pack_skills", request.payload, sendResponse);
        return true;
    }
    // 9. 获取单个文件内容 (用于斜杠菜单粘贴)
    else if (request.action === "get_file_content") {
        sendNativeMessage("get_file_content", request.payload, sendResponse);
        return true;
    }
    // 10. 获取目录树 (用于树形选择排除文件)
    else if (request.action === "get_file_tree") {
        sendNativeMessage("get_file_tree", request.payload, sendResponse);
        return true;
    }
    // ================= 智能体 Agent 模块路由 =================
    else if (request.action === "trigger_agent_config") {
        const nativeAction = request.type === "get" ? "get_agent_config" : "update_agent_config";
        sendNativeMessage(nativeAction, request.payload, sendResponse);
        return true;
    }
    else if (request.action === "trigger_agent_execute") {
        sendNativeMessage("agent_execute", request.payload, sendResponse);
        return true;
    }
});