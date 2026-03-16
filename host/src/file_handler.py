import os
import sys
import json
import time
import shutil
import subprocess
from datetime import datetime
from src.logger import log_to_txt

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE_HISTORY_JSON = os.path.join(BASE_DIR, 'code_history.json')
BACKUP_DIR_BASE = os.path.join(BASE_DIR, 'resources', 'code_history')

def read_resource_file(rel_path):
    """读取 Native 端文件内容"""
    full_path = os.path.join(BASE_DIR, rel_path)
    if not os.path.exists(full_path):
        return f"Error: File not found: {rel_path}"

    for enc in ['utf-8', 'gbk', 'latin1']:
        try:
            with open(full_path, 'r', encoding=enc) as f:
                return f.read()
        except:
            continue
    return f"Error: Failed to read file {rel_path}"

def get_directory_tree(base_dir, current_dir):
    """获取目录树结构"""
    tree = []
    try:
        for entry in os.scandir(current_dir):
            if entry.name in ['.git', 'node_modules', '.idea', '__pycache__', 'dist']:
                continue

            rel_path = os.path.relpath(entry.path, base_dir).replace('\\', '/')
            node = {
                "name": entry.name,
                "path": rel_path
            }

            if entry.is_dir():
                node["type"] = "dir"
                if rel_path.count('/') < 4:
                    node["children"] = get_directory_tree(base_dir, entry.path)
                else:
                    node["children"] = []
            else:
                node["type"] = "file"
            tree.append(node)
    except Exception as e:
        log_to_txt(f"Tree Build Error: {e}")
        pass

    tree.sort(key=lambda x: (x.get('type') == 'file', x.get('name').lower()))
    return tree

def get_code_history_data():
    """读取代码回退历史记录 (时光机账本)"""
    if not os.path.exists(CODE_HISTORY_JSON):
        return []
    try:
        with open(CODE_HISTORY_JSON, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        log_to_txt(f"❌ Read History JSON Error: {e}")
        return []

def save_code_history_data(data):
    """保存代码回退历史记录 (时光机账本)"""
    try:
        with open(CODE_HISTORY_JSON, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    except Exception as e:
        log_to_txt(f"❌ Save History JSON Error: {e}")

def clear_all_code_history():
    """清空所有本地时光机备份记录（包含账本与物理文件）"""
    try:
        # 1. 清空 JSON 账本
        save_code_history_data([])
        # 2. 删除物理备份文件夹
        if os.path.exists(BACKUP_DIR_BASE):
            for item in os.listdir(BACKUP_DIR_BASE):
                item_path = os.path.join(BACKUP_DIR_BASE, item)
                if os.path.isdir(item_path):
                    shutil.rmtree(item_path)
        log_to_txt("🗑️ 已清空所有历史版本记录及物理文件。")
        return True
    except Exception as e:
        log_to_txt(f"❌ 清空历史记录失败: {e}")
        return False

def save_extracted_files(target_dir, mode, files_to_save):
    """处理并保存从浏览器提取的代码文件"""
    saved_count = 0
    diff_count = 0

    # === 版本回退备份初始化 ===
    backed_up_files = []
    batch_ts = str(int(time.time() * 1000))
    batch_time_str = datetime.now().strftime("%Y年%m月%d日 %H:%M:%S")
    current_backup_dir = os.path.join(BACKUP_DIR_BASE, batch_ts)

    for item in files_to_save:
        rel_file_path = item['filePath']
        f_path = os.path.normpath(os.path.join(target_dir, rel_file_path))
        os.makedirs(os.path.dirname(f_path), exist_ok=True)

        if mode == 'overwrite':
            # --- 备份逻辑: 如果文件已存在，先读取原有内容进行备份 ---
            if os.path.exists(f_path):
                try:
                    # 读取旧内容
                    old_content = ""
                    for enc in ['utf-8', 'gbk', 'latin1']:
                        try:
                            with open(f_path, 'r', encoding=enc) as f_old:
                                old_content = f_old.read()
                            break
                        except: continue

                    # 写入备份目录，保持相对目录结构
                    backup_file_path = os.path.join(current_backup_dir, rel_file_path)
                    os.makedirs(os.path.dirname(backup_file_path), exist_ok=True)
                    with open(backup_file_path, 'w', encoding='utf-8') as f_backup:
                        f_backup.write(old_content)

                    backed_up_files.append(rel_file_path)
                except Exception as e:
                    log_to_txt(f"❌ 备份文件失败 {f_path}: {e}")

            # 写入新内容直接覆盖本地文件
            with open(f_path, 'w', encoding='utf-8') as f:
                f.write(item['fileContent'])
            saved_count += 1
            log_to_txt(f"⚠️ 用户选择直接覆盖: {f_path}")
        else:
            if os.path.exists(f_path):
                temp_path = f_path + ".llm_temp"
                with open(temp_path, 'w', encoding='utf-8') as f:
                    f.write(item['fileContent'])

                diff_tool_script = os.path.join(BASE_DIR, "src", "win", "my_diff_tool.py")
                if os.path.exists(diff_tool_script):
                    subprocess.Popen([sys.executable, diff_tool_script, f_path, temp_path])
                    diff_count += 1
                    log_to_txt(f"⚠️ 文件已存在，调起合并工具: {f_path}")
                else:
                    with open(f_path, 'w', encoding='utf-8') as f:
                        f.write(item['fileContent'])
                    saved_count += 1
                    log_to_txt(f"❌ 找不到 diff_tool，直接覆盖: {f_path}")
            else:
                with open(f_path, 'w', encoding='utf-8') as f:
                    f.write(item['fileContent'])
                saved_count += 1
                log_to_txt(f"✨ 新建文件保存成功: {f_path}")

    # === 整理历史记录账本 (仅在 overwrite 模式产生覆盖文件时执行) ===
    if backed_up_files:
        history = get_code_history_data()
        new_record = {
            "timestamp": batch_ts,
            "time_str": batch_time_str,
            "files": backed_up_files
        }
        history.insert(0, new_record) # 最新的放在最前面

        # 超过10条，清理旧的记录和物理文件夹
        while len(history) > 10:
            oldest_record = history.pop()
            oldest_ts = oldest_record.get('timestamp')
            oldest_dir = os.path.join(BACKUP_DIR_BASE, oldest_ts)
            if os.path.exists(oldest_dir):
                try:
                    shutil.rmtree(oldest_dir)
                except Exception as e:
                    log_to_txt(f"❌ 删除过期备份文件夹失败 {oldest_dir}: {e}")

        save_code_history_data(history)
        log_to_txt(f"✅ 生成版本备份成功: {batch_time_str}，共 {len(backed_up_files)} 个文件。")

    msg = f"已自动保存 {saved_count} 个文件。"
    if diff_count > 0:
        msg += f" \n注意：有 {diff_count} 个已存在的文件，为您弹出了合并窗口！"

    return True, msg

def rollback_code_history(target_dir, target_ts):
    """执行时光机回退 (链式撤销)"""
    history = get_code_history_data()

    target_index = -1
    for i, record in enumerate(history):
        if record['timestamp'] == target_ts:
            target_index = i
            break

    if target_index == -1:
        return False, "未找到该历史记录，可能已被清理。"

    log_to_txt(f"⏪ 准备执行链式回退，目标时间戳: {target_ts}")

    # 必须从最新 (0) 到 target_index 逐级撤销
    records_to_rollback = history[0:target_index+1]

    try:
        for record in records_to_rollback:
            ts = record['timestamp']
            backup_dir = os.path.join(BACKUP_DIR_BASE, ts)

            log_to_txt(f"  -> 正在撤销时刻: {record['time_str']}")

            for rel_file_path in record['files']:
                src_backup = os.path.join(backup_dir, rel_file_path)
                dst_real = os.path.normpath(os.path.join(target_dir, rel_file_path))

                if os.path.exists(src_backup):
                    # 确保目标目录存在
                    os.makedirs(os.path.dirname(dst_real), exist_ok=True)
                    # 将备份文件覆盖回本地
                    shutil.copy2(src_backup, dst_real)
                    log_to_txt(f"     ✅ 恢复文件: {rel_file_path}")
                else:
                    log_to_txt(f"     ⚠️ 找不到备份文件: {src_backup}")

            # 撤销完毕后，清理该备份文件夹
            if os.path.exists(backup_dir):
                shutil.rmtree(backup_dir)

        # 更新账本，只保留没有被撤销的历史记录
        new_history = history[target_index+1:]
        save_code_history_data(new_history)

        return True, "已成功穿越回指定历史状态！"

    except Exception as e:
        log_to_txt(f"❌ 回退过程中发生异常: {e}")
        return False, f"回退过程发生异常: {str(e)}"
