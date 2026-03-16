import os
import sys
import json
import shutil

# 导入 Windows 注册表模块 (仅在 Windows 下导入)
if sys.platform == 'win32':
    import winreg

def update_host_manifest(base_dir):
    """
    自动判断系统，并更新 run_host.bat (Windows) 或 run_host.sh (Mac/Linux) 到清单中
    """
    print("--- 任务：更新 Native Messaging 清单文件路径 ---")

    # 根据系统决定使用 .bat 还是 .sh
    if sys.platform == 'win32':
        script_name = 'run_host.bat'
    else:
        script_name = 'run_host.sh'

    host_script_path = os.path.abspath(os.path.join(base_dir, script_name))
    manifest_path = os.path.join(base_dir, 'host_manifest.json')

    if not os.path.exists(manifest_path):
        print(f"  ! 错误: 找不到清单文件 {manifest_path}")
        return

    try:
        with open(manifest_path, 'r', encoding='utf-8') as f:
            manifest_data = json.load(f)

        manifest_data['path'] = host_script_path

        with open(manifest_path, 'w', encoding='utf-8') as f:
            json.dump(manifest_data, f, ensure_ascii=False, indent=4)

        print(f"  -> 成功！'path' 已针对当前系统更新为: {host_script_path}")
        
        # 针对 Mac/Linux 提醒执行权限
        if sys.platform != 'win32':
            print(f"  * 重要提示: 在 macOS/Linux 上，请确保在终端运行一次 `chmod +x {script_name}` 给脚本赋权！")

    except Exception as e:
        print(f"  ! 处理清单文件时出错: {e}")

def register_native_host(base_dir):
    """
    跨平台自动注册：
    - Windows: 写入注册表。
    - Mac/Linux: 将 JSON 复制到 Chrome 规定的隐藏文件夹中。
    """
    print("--- 任务：注册 Native Messaging Host 配置文件 ---")
    manifest_path = os.path.abspath(os.path.join(base_dir, 'host_manifest.json'))
    
    if not os.path.exists(manifest_path):
        print(f"  ! 错误: 找不到清单文件 {manifest_path}，无法注册。")
        return

    try:
        with open(manifest_path, 'r', encoding='utf-8') as f:
            manifest_data = json.load(f)
        
        host_name = manifest_data.get('name')
        if not host_name:
            print("  ! 错误: 清单文件中没有找到 'name' 字段。")
            return

        if sys.platform == 'win32':
            # === Windows 注册表逻辑 ===
            registry_path = rf"SOFTWARE\Google\Chrome\NativeMessagingHosts\{host_name}"
            key = winreg.CreateKey(winreg.HKEY_CURRENT_USER, registry_path)
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, manifest_path)
            winreg.CloseKey(key)
            print(f"  -> Windows 注册成功！")
            print(f"  -> 指向文件: {manifest_path}")

        elif sys.platform == 'darwin':
            # === macOS 文件夹复制逻辑 ===
            mac_dir = os.path.expanduser("~/Library/Application Support/Google/Chrome/NativeMessagingHosts")
            os.makedirs(mac_dir, exist_ok=True)  # 如果文件夹不存在则自动创建
            
            # Chrome 规定：Mac 下文件名必须和 host_name 完全一致，并以 .json 结尾
            target_manifest_path = os.path.join(mac_dir, f"{host_name}.json")
            
            # 复制最新配置过去
            shutil.copyfile(manifest_path, target_manifest_path)
            print(f"  -> macOS 注册成功！")
            print(f"  -> 配置文件已写入: {target_manifest_path}")

        elif sys.platform.startswith('linux'):
            # === Linux 文件夹复制逻辑 ===
            linux_dir = os.path.expanduser("~/.config/google-chrome/NativeMessagingHosts")
            os.makedirs(linux_dir, exist_ok=True)
            target_manifest_path = os.path.join(linux_dir, f"{host_name}.json")
            shutil.copyfile(manifest_path, target_manifest_path)
            print(f"  -> Linux 注册成功！")
            print(f"  -> 配置文件已写入: {target_manifest_path}")
            
        print("  * 提示: 如果你修改了 ID 或这是首次注册，请务必彻底重启 Chrome 浏览器！")

    except Exception as e:
        print(f"  ! 注册时出错: {e}")
