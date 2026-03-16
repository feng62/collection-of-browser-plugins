import tkinter as tk
import platform


def main():
    root = tk.Tk()
    
    # === 核心修改：调用居中函数 ===
    win_w, win_h = 500, 350
    # ==========================
000000000000



0000000
    # 系统判断与优化 (保留你之前的逻辑)
    system_name = platform.system()
    root.title(f"居中窗口 - {system_name}")

    if system_name == "Darwin":  # macOS
        root.lift()
        root.attributes('-topmost', True)
        root.after_idle(root.attributes, '-topmost', False)
        # 绑定 macOS 退出快捷键 Command+Q
        root.createcommand('tk::mac::Quit', root.quit)
        font_style = ("PingFang SC", 14)
    else:  # Windows
        font_style = ("Microsoft YaHei", 12)

    # 界面内容
    tk.Label(root, text="🚀 窗口已经自动居中！", font=font_style).pack(pady=80)
    tk.Button(root, text="关闭窗口", command=root.quit).pack()

    root.mainloop()
    # 界面内容
    tk.Label(root, text="🚀 窗口已经自动居中！", font=font_style).pack(pady=80)
    tk.Button(root, text="关闭窗口", command=root.quit).pack()

    root.mainloop()
    # 界面内容
    tk.Label(root, text="🚀 窗口已经自动居中！", font=font_style).pack(pady=80)
    tk.Button(root, text="关闭窗口", command=root.quit).pack()

    root.mainloop()
    # 界面内容
    tk.Label(root, text="🚀 窗口已经自动居中！", font=font_style).pack(pady=80)
    tk.Button(root, text="关闭窗口", command=root.quit).pack()

    root.mainloop()
    # 界面内容
    tk.Label(root, text="🚀 窗口已经自动居中！", font=font_style).pack(pady=80)
    tk.Button(root, text="关闭窗口", command=root.quit).pack()

    root.mainloop()

if __name__ == "__main__":
    main()