import winreg

def delete_registry_key_recursive(hive, subkey):
    """递归删除指定的注册表键及其所有子键"""
    try:
        open_key = winreg.OpenKey(hive, subkey, 0, winreg.KEY_ALL_ACCESS)
        while True:
            try:
                sub_name = winreg.EnumKey(open_key, 0)
                delete_registry_key_recursive(hive, f"{subkey}\\{sub_name}")
            except OSError:
                break
        winreg.CloseKey(open_key)
        winreg.DeleteKey(hive, subkey)
        return True
    except FileNotFoundError:
        return False
    except PermissionError:
        print(f"❌ 权限拒绝: 无法删除 {subkey}。(请以管理员身份运行)")
        return False
    except Exception as e:
        print(f"❌ 删除 {subkey} 时出错: {e}")
        return False

def clean_chrome_registry(target_name):
    print(f"🔍 正在扫描 Chrome 注册表中的: {target_name}...\n")
    
    # Chrome 常见的注册表路径列表 (包括当前用户、本地机器、以及 64位系统上的 32位节点)
    potential_paths = [
        (winreg.HKEY_CURRENT_USER, rf"Software\Google\Chrome\NativeMessagingHosts\{target_name}"),
        (winreg.HKEY_LOCAL_MACHINE, rf"Software\Google\Chrome\NativeMessagingHosts\{target_name}"),
        (winreg.HKEY_LOCAL_MACHINE, rf"Software\WOW6432Node\Google\Chrome\NativeMessagingHosts\{target_name}"),
        (winreg.HKEY_CURRENT_USER, rf"Software\Google\Chrome\Extensions\{target_name}"),
        (winreg.HKEY_LOCAL_MACHINE, rf"Software\Google\Chrome\Extensions\{target_name}"),
        (winreg.HKEY_LOCAL_MACHINE, rf"Software\WOW6432Node\Google\Chrome\Extensions\{target_name}")
    ]

    found_and_deleted = False

    for hive, path in potential_paths:
        hive_name = "HKCU" if hive == winreg.HKEY_CURRENT_USER else "HKLM"
        full_path_display = f"{hive_name}\\{path}"
        
        # 尝试删除
        if delete_registry_key_recursive(hive, path):
            print(f"✅ 成功清除: {full_path_display}")
            found_and_deleted = True

    if not found_and_deleted:
        print("ℹ️ 扫描完成。未发现该注册表项，它可能已经被清理，或者不在标准的 Chrome 路径下。")
    else:
        print("\n🎉 清理完成！")

if __name__ == "__main__":
    # 目标项名称
    TARGET = "com.browser.code_packer"
    clean_chrome_registry(TARGET)