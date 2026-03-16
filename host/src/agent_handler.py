import os
import sys
import json
import subprocess
from src.logger import log_to_txt

# 获取项目根目录 (由 src 目录向上退一级到达 host 目录)
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 智能体独立配置文件路径
AGENT_CONFIG_FILE = os.path.join(BASE_DIR, "agent_config.json")

def load_agent_config():
    """读取智能体配置，如果不存在则自动创建默认配置"""
    default_config = {
        "work_dir": "",
        "success_msg": "🎉 [系统提示] 智能体指令执行成功！",
        "error_msg": "❌ [系统提示] 智能体指令执行发生错误，请排查："
    }
    if os.path.exists(AGENT_CONFIG_FILE):
        try:
            with open(AGENT_CONFIG_FILE, "r", encoding="utf-8") as f:
                config = json.load(f)
                default_config.update(config)
        except Exception:
            pass
    else:
        save_agent_config(default_config)
        
    return default_config

def save_agent_config(config_data):
    """保存配置到 agent_config.json"""
    current = load_agent_config()
    current.update(config_data)
    with open(AGENT_CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(current, f, indent=4, ensure_ascii=False)
    return current

def execute_agent_command(payload):
    """
    核心执行引擎：接收纯文本指令、环境类型，在指定工作目录运行并返回结果
    """
    code_text = payload.get("code", "")
    code_type = payload.get("type", "cmd")
    
    # 优先获取前端在面板输入框中下发的动态工作目录
    passed_work_dir = payload.get("work_dir", "").strip()
    
    config = load_agent_config()
    log_to_txt(f"payload: {payload}==")
    # 如果前端下发了目录就用前端的，否则回退到 agent_config.json 中的配置
    work_dir = passed_work_dir if passed_work_dir else config.get("work_dir", "")
    
    # 终极容错：如果未设置任何目录，默认在当前目录新建 agent_workspace 作为沙盒
    if not work_dir:
        work_dir = os.path.join(BASE_DIR, "agent_workspace")
        
    if not os.path.exists(work_dir):
        try:
            os.makedirs(work_dir)
        except Exception as e:
            return {"success": False, "data": f"{config.get('error_msg', '')}\n无法创建工作目录: {e}"}

    stdout_val, stderr_val = "", ""
    success = True

    # 1. 执行 CMD 或 PowerShell
    if code_type.lower() in ["cmd", "powershell"]:
        cmd_args = code_text if code_type.lower() == "cmd" else ["powershell", "-Command", code_text]
        try:
            result = subprocess.run(
                cmd_args, 
                shell=(code_type.lower() == "cmd"), 
                cwd=work_dir,
                capture_output=True, 
                text=True, 
                encoding='gbk',   
                errors='replace' 
            )
            stdout_val = result.stdout.strip()
            stderr_val = result.stderr.strip()
            if result.returncode != 0:
                success = False
        except Exception as e:
            stderr_val = str(e)
            success = False

    # 2. 执行 Python
    elif code_type.lower() == "python":
        temp_filename = os.path.join(work_dir, "temp_worker.py")
        try:
            with open(temp_filename, "w", encoding="utf-8") as f:
                f.write(code_text)

            my_env = os.environ.copy()
            my_env["PYTHONIOENCODING"] = "utf-8"
            
            result = subprocess.run(
                [sys.executable, temp_filename], 
                cwd=work_dir,
                capture_output=True, 
                text=True, 
                encoding='utf-8', 
                errors='replace',
                env=my_env        
            )
            stdout_val = result.stdout.strip()
            stderr_val = result.stderr.strip()
            if result.returncode != 0:
                success = False
        except Exception as e:
            stderr_val = str(e)
            success = False

    else:
        return {"success": False, "data": f"{config.get('error_msg', '')}\n不支持的类型: {code_type}"}

    # 3. 拼接最终输出内容（整合配置文件中的自定义提示文字）
    final_output = ""
    if success:
        final_output += config.get("success_msg", "") + "\n\n"
        if stdout_val:
            final_output += stdout_val
        if stderr_val:
            final_output += "\n\n[标准错误输出]:\n" + stderr_val
    else:
        final_output += config.get("error_msg", "") + "\n\n"
        if stdout_val:
            final_output += "[标准输出]:\n" + stdout_val + "\n\n"
        final_output += "[错误信息]:\n" + stderr_val

    return {"success": success, "data": final_output.strip()}
