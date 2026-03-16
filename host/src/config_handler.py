import os
import json
from datetime import datetime
from src.logger import log_to_txt

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_FILE = os.path.join(BASE_DIR, 'config.json')
HISTORY_FILE = os.path.join(BASE_DIR, 'history.json')
HOST_CONFIG_FILE = os.path.join(BASE_DIR, 'host_config.json')

# 默认库定义 (防止 JSON 丢失或为空时 UI 无法加载)
DEFAULT_EXT_LIB = [
    ".vue", ".ts", ".js", ".json", ".css", ".html", ".py", ".java",
    ".md", ".yaml", ".xml", ".sh", ".bat", ".go", ".c", ".cpp", ".h"
]
DEFAULT_IGNORE_LIB = [
    "node_modules", ".git", "dist", "coverage", ".idea", ".vscode",
    "__pycache__", "public", "assets", "build", "target", "logs", "temp", "tmp"
]

def load_config():
    """加载当前活跃配置 (JSON)，并合并默认值"""
    config = {}
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
                config = json.load(f) or {}
        except Exception as e:
            log_to_txt(f"❌ Load Config Error: {e}")
            config = {}

    if not config.get("extension_library"):
        config["extension_library"] = DEFAULT_EXT_LIB
    if not config.get("ignore_library"):
        config["ignore_library"] = DEFAULT_IGNORE_LIB

    return config

def save_config(new_data):
    """保存配置到 config.json (读取旧配置 -> 合并新数据)"""
    try:
        current_config = load_config()

        if 'target_folder' in new_data:
            current_config['target_folder'] = new_data['target_folder']
        if 'include_extensions' in new_data:
            current_config['include_extensions'] = new_data['include_extensions']
        if 'ignore_dirs' in new_data:
            current_config['ignore_dirs'] = new_data['ignore_dirs']
        if 'ignore_files' in new_data:
            current_config['ignore_files'] = new_data['ignore_files']
        if 'output_code_path' in new_data:
            current_config['output_code_path'] = new_data['output_code_path']
        if 'skill_commands' in new_data:
            current_config['skill_commands'] = new_data['skill_commands']
        if 'dynamic_commands' in new_data:
            current_config['dynamic_commands'] = new_data['dynamic_commands']

        config_to_save = {
            "target_folder": current_config.get("target_folder", ""),
            "include_extensions": current_config.get("include_extensions", []),
            "ignore_dirs": current_config.get("ignore_dirs", []),
            "ignore_files": current_config.get("ignore_files", []),
            "extension_library": current_config.get("extension_library", DEFAULT_EXT_LIB),
            "ignore_library": current_config.get("ignore_library", DEFAULT_IGNORE_LIB),
            "dynamic_commands": current_config.get("dynamic_commands", {}),
            "skill_commands": current_config.get("skill_commands", {}),
            "output_code_path": current_config.get("output_code_path", "resources/code/code.txt")
        }

        os.makedirs(os.path.dirname(CONFIG_FILE), exist_ok=True)
        with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
            json.dump(config_to_save, f, indent=2, ensure_ascii=False)
        return True
    except Exception as e:
        log_to_txt(f"❌ Save Config Error: {e}")
        return False

def load_history():
    """从 history.json 加载存档列表"""
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except:
            return []
    return []

def save_history_file(data):
    """保存历史记录列表"""
    try:
        os.makedirs(os.path.dirname(HISTORY_FILE), exist_ok=True)
        with open(HISTORY_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        return True
    except Exception as e:
        log_to_txt(f"❌ Write History Error: {e}")
        return False

def normalize_for_match(p):
    if not p: return ""
    return str(p).strip().lower().replace('\\', '/').rstrip('/')

def add_to_history(path, exts, ignores, ignore_files=None):
    """存档：更新 history.json，并置顶当前路径，包含排除的独立文件"""
    if ignore_files is None:
        ignore_files = []
        
    history = load_history()
    target_norm = normalize_for_match(path)

    new_entry = {
        "path": os.path.normpath(path),
        "exts": exts,
        "ignores": ignores,
        "ignore_files": ignore_files,
        "time": datetime.now().strftime("%Y-%m-%d %H:%M")
    }

    history = [item for item in history if normalize_for_match(item.get("path", "")) != target_norm]
    history.insert(0, new_entry)
    save_history_file(history[:20]) # 保留最近20条

def delete_from_history(path_to_delete):
    """删除历史记录"""
    history = load_history()
    target_norm = normalize_for_match(path_to_delete)
    new_history = [item for item in history if normalize_for_match(item.get("path", "")) != target_norm]
    if save_history_file(new_history):
        return True, new_history
    return False, history

def load_host_config():
    """加载底层 Host 设置"""
    host_config = {}
    if os.path.exists(HOST_CONFIG_FILE):
        try:
            with open(HOST_CONFIG_FILE, 'r', encoding='utf-8') as f:
                host_config = json.load(f) or {}
        except Exception as e:
            log_to_txt(f"❌ Load Host Config Error: {e}")
    return host_config

def save_host_config(payload):
    """保存底层 Host 设置"""
    try:
        os.makedirs(os.path.dirname(HOST_CONFIG_FILE), exist_ok=True)
        with open(HOST_CONFIG_FILE, 'w', encoding='utf-8') as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
        return True
    except Exception as e:
        log_to_txt(f"❌ Save Host Config Error: {e}")
        raise e
