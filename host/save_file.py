import json
import os

# 导入拆分后的核心模块
from src.logger import log_to_txt
from src.config_handler import (
    load_config, save_config, load_history, 
    delete_from_history, add_to_history, 
    load_host_config, save_host_config
)
from src.file_handler import (
    read_resource_file, get_directory_tree, save_extracted_files,
    get_code_history_data, rollback_code_history, clear_all_code_history
)
from src.code_packer import pack_project_code
from src.skills_packer import pack_skills
from src.messaging import get_message, send_message

# ================= 新增：导入智能体处理模块 =================
from src.agent_handler import load_agent_config, save_agent_config, execute_agent_command
# ============================================================

def main():
    log_to_txt("🚀 Native Host Started")
    
    while True:
        try:
            message = get_message()
            log_to_txt("🔥")
       
            if message is None:
                break # 浏览器关闭时退出

            action = message.get('action')
            payload = message.get('payload', {})
            log_to_txt(f"🔥 active====== {action}")

            # 实时加载当前配置状态
            config = load_config()

            # --- 路由分发 ---
            if action == 'get_config':
                history = load_history()
                send_message({
                    "success": True,
                    "data": { **config, "history": history }
                })

            elif action == 'update_config':
                new_target = payload.get('target_folder')
                if new_target:
                    if save_config(payload):
                        # 同步保存额外的 ignore_files 数据至历史记录
                        add_to_history(
                            new_target, 
                            payload.get('include_extensions', []), 
                            payload.get('ignore_dirs', []),
                            payload.get('ignore_files', [])
                        )
                        send_message({"success": True, "msg": "Config synced to JSON & History"})
                    else:
                        send_message({"success": False, "msg": "Failed to write JSON"})
                else:
                    send_message({"success": False, "msg": "Empty path"})

            elif action == 'delete_history':
                path = payload.get('path')
                success, new_history = delete_from_history(path)
                send_message({"success": True, "data": {"history": new_history}})

            elif action == 'get_file_content':
                rel_path = payload.get('path')
                content = read_resource_file(rel_path)
                send_message({"success": True, "content": content})

            elif action == 'trigger_save':
                target_dir = config.get('target_folder')
                if not target_dir:
                    send_message({"success": False, "error": "No target path set in JSON"})
                else:
                    mode = payload.get('mode', 'diff')
                    files_to_save = json.loads(payload.get('filesContent', '[]'))
                    
                    # 调用独立的文件保存模块
                    success, msg = save_extracted_files(target_dir, mode, files_to_save)
                    send_message({"success": success, "data": msg})

            elif action == 'trigger_pack_code':
                # 在执行打包本地代码前，彻底清理历史记录及物理文件！
                clear_all_code_history()
                success, msg = pack_project_code(config)
                send_message({"success": success, "msg": msg})

            elif action == 'trigger_pack_skills':
                # 调用完全独立的 Skills 打包模块
                success, msg = pack_skills()
                send_message({"success": success, "msg": msg})

            elif action == 'get_file_tree':
                target_dir = config.get('target_folder')
                if not target_dir or not os.path.exists(target_dir):
                    send_message({"success": False, "error": "Invalid target_folder"})
                else:
                    tree_data = get_directory_tree(target_dir, target_dir)
                    send_message({"success": True, "tree": tree_data})

            elif action == 'get_host_config':
                host_config = load_host_config()
                send_message({"success": True, "data": host_config})

            elif action == 'update_host_config':
                try:
                    save_host_config(payload)
                    send_message({"success": True, "msg": "Host Config saved"})
                except Exception as e:
                    send_message({"success": False, "msg": str(e)})
            
            # 10. 获取代码覆盖历史记录 (用于版本回退)
            elif action == 'get_code_history':
                history_data = get_code_history_data()
                send_message({"success": True, "data": history_data})

            # 11. 触发版本回退 (时光机)
            elif action == 'rollback_code':
                target_dir = config.get('target_folder')
                ts = payload.get('timestamp')
                if not target_dir or not ts:
                    send_message({"success": False, "msg": "Missing target folder or timestamp."})
                else:
                    success, msg = rollback_code_history(target_dir, ts)
                    send_message({"success": success, "msg": msg})

            # ================= 新增：智能体 Agent 模块路由 =================
            elif action == 'get_agent_config':
                agent_config = load_agent_config()
                send_message({"success": True, "data": agent_config})

            elif action == 'update_agent_config':
                try:
                    save_agent_config(payload)
                    send_message({"success": True, "msg": "Agent Config saved"})
                except Exception as e:
                    send_message({"success": False, "msg": str(e)})

            elif action == 'agent_execute':
                # 执行纯文本代码，并将结果原样返回给浏览器
                result = execute_agent_command(payload)
                send_message(result)
            # ============================================================

        except Exception as e:
            log_to_txt(f"🔥 Critical Error in main loop: {str(e)}")
            try:
                send_message({"success": False, "msg": f"Python Error: {str(e)}"})
            except:
                pass

if __name__ == '__main__':
    main()
