/**
 * @fileoverview 核心数据状态管理模块
 * 负责维护插件在 Content Script 中的配置状态，以及与 Background Service Worker 的数据交互
 */

// 初始化全局命名空间，防止变量污染
window.ComicPacker = window.ComicPacker || {};
window.ComicPacker.Store = {
    /**
     * @property {Object} configData 插件运行时的核心配置状态 (config.json)
     */
    configData: {
        target_folder: "", history: [], skill_commands: {}, dynamic_commands: {},
        include_extensions: [], ignore_dirs: [], ignore_files: [],
        extension_library: [], ignore_library: [],
        output_code_path: "resources/code/code.txt"
    },

    /**
     * @property {Object} hostConfigData Host端的设置状态 (host_config.json)
     */
    hostConfigData: {},

    /**
     * @property {Object} agentConfigData 智能体专用配置 (agent_config.json)
     */
    agentConfigData: {
        work_dir: "", success_msg: "", error_msg: ""
    },

    /**
     * 从后台 Native Host 获取最新的项目配置文件
     */
    fetchConfig(callback) {
        chrome.runtime.sendMessage({ action: "trigger_config", type: "get" }, (res) => {
            if (res && res.success) {
                Object.assign(this.configData, res.data);
                if (!this.configData.ignore_files) this.configData.ignore_files = [];
                if (callback) callback();
            }
        });
    },

    /**
     * 将当前的项目配置数据保存到本地
     */
    saveConfig(payload, callback) {
        chrome.runtime.sendMessage({
            action: "trigger_config",
            payload: payload
        }, callback);
    },

    /**
     * 从后台 Native Host 获取系统级别的 Host 配置文件
     */
    fetchHostConfig(callback) {
        chrome.runtime.sendMessage({ action: "trigger_host_config", type: "get" }, (res) => {
            if (res && res.success) {
                this.hostConfigData = res.data || {};
                if (typeof this.hostConfigData.enable_chat_navigator === 'undefined') {
                    this.hostConfigData.enable_chat_navigator = true;
                }
                if (typeof this.hostConfigData.default_tab === 'undefined') {
                    this.hostConfigData.default_tab = 'packer';
                }
                if (callback) callback(this.hostConfigData);
            }
        });
    },

    /**
     * 将 Host 的系统设置保存到本地 host_config.json
     */
    saveHostConfig(payload, callback) {
        chrome.runtime.sendMessage({
            action: "trigger_host_config",
            type: "update",
            payload: payload
        }, callback);
    },

    /**
     * 获取智能体模块配置 (agent_config.json)
     */
    fetchAgentConfig(callback) {
        chrome.runtime.sendMessage({ action: "trigger_agent_config", type: "get" }, (res) => {
            if (res && res.success) {
                this.agentConfigData = res.data || {};
                if (callback) callback(this.agentConfigData);
            }
        });
    },

    /**
     * 保存智能体模块配置
     */
    saveAgentConfig(payload, callback) {
        chrome.runtime.sendMessage({
            action: "trigger_agent_config",
            type: "update",
            payload: payload
        }, callback);
    },

    /**
     * 触发纯文本代码/命令执行引擎
     */
    executeAgentCode(payload, callback) {
        chrome.runtime.sendMessage({
            action: "trigger_agent_execute",
            payload: payload
        }, callback);
    }
};
