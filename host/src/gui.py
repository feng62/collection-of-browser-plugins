import os
import sys
import subprocess
import json
import tkinter as tk
from tkinter import simpledialog, messagebox

def update_extension_id_gui(base_dir):
    """通过弹窗更新 Extension ID (自定义带链接版本)"""
    print("--- 任务：通过弹窗更新 Extension ID ---")
    manifest_path = os.path.join(base_dir, 'host_manifest.json')
    if not os.path.exists(manifest_path):
        return

    root = tk.Tk()
    root.title("输入 Extension ID")
    
    # 居中显示窗口
    window_width = 420
    window_height = 220
    screen_width = root.winfo_screenwidth()
    screen_height = root.winfo_screenheight()
    x_cordinate = int((screen_width/2) - (window_width/2))
    y_cordinate = int((screen_height/2) - (window_height/2))
    root.geometry(f"{window_width}x{window_height}+{x_cordinate}+{y_cordinate}")

    dialog_result = {"id": None}

    def on_ok(event=None):
        dialog_result["id"] = entry_var.get()
        root.quit()

    def on_cancel(event=None):
        root.quit()

    def copy_extensions_url(event):
        """由于安全限制外部程序无法直达 chrome://，通过复制剪贴板实现"""
        root.clipboard_clear()
        root.clipboard_append("chrome://extensions/")
        messagebox.showinfo("地址已复制", "由于浏览器安全限制，无法直接从外部跳转。\n\n已将地址 'chrome://extensions/' 复制到剪贴板！\n请打开浏览器，在地址栏粘贴并回车访问。")

    # --- 界面 UI 绘制 ---
    lbl_msg = tk.Label(root, text="请输入新的 Chrome 扩展 ID:\n(例如: hkoeapelbndhhfaalgmhenmgeokbjikh)", justify=tk.LEFT)
    lbl_msg.pack(padx=20, pady=(20, 5), anchor="w")

    # 可点击的超链接 Label
    lbl_link = tk.Label(root, text="👉 点击复制浏览器插件页地址 (chrome://extensions/)", fg="#0066cc", cursor="hand2", font=("", 9, "underline"))
    lbl_link.pack(padx=20, pady=(0, 15), anchor="w")
    lbl_link.bind("<Button-1>", copy_extensions_url)

    entry_var = tk.StringVar()
    entry = tk.Entry(root, textvariable=entry_var, width=50)
    entry.pack(padx=20, pady=5)
    entry.focus_set()
    
    # 绑定回车和退出快捷键
    entry.bind("<Return>", on_ok)
    entry.bind("<Escape>", on_cancel)

    btn_frame = tk.Frame(root)
    btn_frame.pack(pady=15)

    btn_ok = tk.Button(btn_frame, text="OK", width=10, command=on_ok)
    btn_ok.pack(side=tk.LEFT, padx=10)

    btn_cancel = tk.Button(btn_frame, text="Cancel", width=10, command=on_cancel)
    btn_cancel.pack(side=tk.LEFT, padx=10)

    # 拦截直接关闭窗口的事件（点红叉）
    root.protocol("WM_DELETE_WINDOW", on_cancel)
    
    root.mainloop()
    
    # 获取输入结果并销毁窗口
    new_id = dialog_result["id"]
    root.destroy()

    if not new_id:
        print("  -> 跳过更新 Extension ID。")
        return
    
    new_id = new_id.strip()
    try:
        with open(manifest_path, 'r', encoding='utf-8') as f:
            manifest_data = json.load(f)

        new_origin = f"chrome-extension://{new_id}/"
        manifest_data['allowed_origins'] = [new_origin]

        with open(manifest_path, 'w', encoding='utf-8') as f:
            json.dump(manifest_data, f, ensure_ascii=False, indent=4)
        print(f"  -> 成功！'allowed_origins' 已更新为: {new_origin}")
    except Exception as e:
        print(f"  ! 更新 Extension ID 时出错: {e}")


def open_extension_location_gui():
    """跳转到浏览器插件的本地安装目录"""
    print("--- 任务：打开浏览器插件目录 ---")
    root = tk.Tk()
    root.withdraw()
    ext_id = simpledialog.askstring(
        "输入 Extension ID",
        "请填入浏览器插件ID:\n(将自动打开该插件在电脑上的安装文件夹)"
    )

    if not ext_id:
        print("  -> 跳过打开插件目录。")
        root.destroy()
        return

    ext_id = ext_id.strip()

    # 跨平台获取 Chrome 插件的默认安装路径
    if sys.platform == 'win32':
        base_path = os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions")
    elif sys.platform == 'darwin':
        base_path = os.path.expanduser("~/Library/Application Support/Google/Chrome/Default/Extensions")
    else:
        base_path = os.path.expanduser("~/.config/google-chrome/Default/Extensions")

    target_path = os.path.join(base_path, ext_id)

    if not os.path.exists(target_path):
        messagebox.showwarning(
            "找不到目录", 
            f"找不到该插件的安装目录:\n{target_path}\n\n可能原因:\n1. 插件未安装或ID输入错误\n2. 你使用的不是 Default 用户配置(Profile)"
        )
    else:
        try:
            # 跨平台打开文件夹
            if sys.platform == 'win32':
                os.startfile(target_path)
            elif sys.platform == 'darwin':
                subprocess.call(['open', target_path])
            else:
                subprocess.call(['xdg-open', target_path])
            print(f"  -> 已成功打开插件目录: {target_path}")
        except Exception as e:
            messagebox.showerror("打开失败", f"无法打开目录: {e}")

    root.destroy()