import tkinter as tk
from tkinter import filedialog, messagebox
import difflib
from functools import partial
import sys
import os
import re

class DiffApp:
    def __init__(self, root, left_path=None, right_path=None):
        self.root = root
        self.root.title("Python 文本对比工具 (支持智能块级合并 & 全局差异概览)")
        self.root.geometry("1300x800")
        
        # 全局暗黑背景
        self.root.configure(bg="#1E1E1E")
        
        # 保存传入的文件路径
        self.left_path = left_path
        self.right_path = right_path
        
        # 差异块导航状态
        self.diff_blocks_info = [] # 存储字典: {'start': line, 'end': line, 'type': 'insert'/'delete'/'replace'}
        self.current_diff_index = -1

        # --- 顶部按钮区域 ---
        control_frame = tk.Frame(root, pady=10, bg="#252526")
        control_frame.pack(side=tk.TOP, fill=tk.X)

        btn_style = {"padx": 10, "pady": 5, "bg": "#3C3C3C", "fg": "#D4D4D4", "activebackground": "#505050", "activeforeground": "white"}
        
        tk.Button(control_frame, text="📂 1. 加载左侧文件", command=lambda: self.load_file('left'), **btn_style).pack(side=tk.LEFT, padx=5)
        tk.Button(control_frame, text="📂 2. 加载右侧文件", command=lambda: self.load_file('right'), **btn_style).pack(side=tk.LEFT, padx=5)
        
        tk.Button(control_frame, text="🔍 3. 重新对比", command=self.compare_text, bg="#4CAF50", fg="white", font=("Arial", 10, "bold"), padx=10, pady=5).pack(side=tk.LEFT, padx=15)
        
        # 导航按钮
        nav_frame = tk.Frame(control_frame, bg="#252526")
        nav_frame.pack(side=tk.LEFT, padx=15)
        tk.Button(nav_frame, text="⬆️ 上一段", command=lambda: self.navigate_diff(-1), bg="#FF9800", fg="white", font=("Arial", 9, "bold"), padx=5, pady=5).pack(side=tk.LEFT, padx=2)
        tk.Button(nav_frame, text="⬇️ 下一段", command=lambda: self.navigate_diff(1), bg="#FF9800", fg="white", font=("Arial", 9, "bold"), padx=5, pady=5).pack(side=tk.LEFT, padx=2)

        tk.Button(control_frame, text="💾 4. 保存并关闭 (覆盖本地)", command=self.save_and_exit, bg="#2196F3", fg="white", font=("Arial", 10, "bold"), padx=10, pady=5).pack(side=tk.LEFT, padx=20)
        
        tk.Button(control_frame, text="⬅️ 一键全部覆盖", command=self.move_all_right_to_left, bg="#f44336", fg="white", font=("Arial", 10, "bold"), padx=10, pady=5).pack(side=tk.RIGHT, padx=10)

        # --- 主体文本区域 ---
        text_frame = tk.Frame(root, bg="#1E1E1E")
        text_frame.pack(expand=True, fill=tk.BOTH, padx=5, pady=5)

        # 1. 最右侧的全局差异概览条 (Diff Minimap)
        self.diff_map = tk.Canvas(text_frame, width=16, bg="#2D2D2D", highlightthickness=0, cursor="hand2")
        self.diff_map.pack(side=tk.RIGHT, fill=tk.Y, padx=(2, 0))
        self.diff_map.bind("<Button-1>", self.on_diff_map_click)
        self.diff_map.bind("<Configure>", self.draw_diff_map)

        # 2. 文本滚动条
        self.scrollbar_y = tk.Scrollbar(text_frame, orient=tk.VERTICAL)
        self.scrollbar_y.pack(side=tk.RIGHT, fill=tk.Y)
        
        # 3. 左侧文本框 (代表本地原文件)
        self.text_left = tk.Text(text_frame, wrap=tk.NONE, yscrollcommand=self.sync_scroll_get, font=("Consolas", 11))
        self.text_left.pack(side=tk.LEFT, expand=True, fill=tk.BOTH)
        
        # 4. 右侧文本框 (代表大模型生成的临时文件)
        self.text_right = tk.Text(text_frame, wrap=tk.NONE, yscrollcommand=self.sync_scroll_get, font=("Consolas", 11))
        self.text_right.pack(side=tk.LEFT, expand=True, fill=tk.BOTH)

        # 绑定滚动条同步
        self.scrollbar_y.config(command=self.sync_scroll_set)

        # 设置主题与颜色标签
        self.setup_theme()
        
        # 自动加载并对比
        self.auto_load_and_compare()

    def sync_scroll_set(self, *args):
        """同步设置左右文本的滚动位置"""
        self.text_left.yview(*args)
        self.text_right.yview(*args)

    def sync_scroll_get(self, *args):
        """滚动条获取位置并同步给另一个文本框"""
        self.scrollbar_y.set(*args)
        self.text_left.yview_moveto(args[0])
        self.text_right.yview_moveto(args[0])

    def setup_theme(self):
        """配置编辑器暗黑主题与语法高亮标签"""
        for text_widget in (self.text_left, self.text_right):
            text_widget.configure(bg="#1E1E1E", fg="#D4D4D4", insertbackground="white", selectbackground="#264F78")
            
            # Diff 差异块背景色
            text_widget.tag_config("removed", background="#512424")  # 柔和暗红色 (删除)
            text_widget.tag_config("added", background="#234B23")    # 柔和暗绿色 (新增)
            text_widget.tag_config("empty", background="#2D2D2D")    # 虚拟对齐空行底色

            # 语法高亮
            text_widget.tag_config("kw", foreground="#569CD6", font=("Consolas", 11, "bold"))
            text_widget.tag_config("str", foreground="#CE9178")
            text_widget.tag_config("cmt", foreground="#6A9955", font=("Consolas", 11, "italic"))
            text_widget.tag_config("bltin", foreground="#4EC9B0")
            text_widget.tag_config("num", foreground="#B5CEA8")
            text_widget.tag_config("func", foreground="#DCDCAA")

            # 设定层级优先级
            text_widget.tag_raise("removed")
            text_widget.tag_raise("added")
            text_widget.tag_raise("empty")
            text_widget.tag_raise("kw")
            text_widget.tag_raise("bltin")
            text_widget.tag_raise("func")
            text_widget.tag_raise("num")
            text_widget.tag_raise("str")
            text_widget.tag_raise("cmt")

    def apply_syntax_highlighting(self, text_widget):
        content = text_widget.get("1.0", "end-1c")
        if not content: return
        
        for tag in ["kw", "str", "cmt", "bltin", "num", "func"]:
            text_widget.tag_remove(tag, "1.0", "end")
            
        kw_pattern = r'\b(def|class|import|from|return|if|elif|else|for|while|try|except|finally|with|as|pass|break|continue|and|or|not|is|in|lambda|yield|await|async|const|let|var|function|true|false|None|True|False|null|undefined|new|this|super|export|default|extends|implements|width|height|padding|margin|background|color|border|transform|opacity|position|top|left|bottom|right|display|flex|justify-content|align-items|z-index|box-shadow|border-radius|transition|cursor|font-weight|font-size|font-family)\b'
        bltin_pattern = r'\b(print|len|range|str|int|float|list|dict|set|tuple|open|map|filter|type|Exception|console|window|document|Math|Object|Array|String|Promise|px|em|rem|vh|vw|rgba|rgb|var|solid|dashed|absolute|relative|fixed|none|block|column|row|center|space-between|bold|pointer|important)\b'

        rules = [
            ("cmt", r'(//.*?$|#.*?$|/\*.*?\*/)'),
            ("str", r'(".*?"|\'.*?\'|`.*?`)'),
            ("num", r'\b\d+(\.\d+)?\b'),
            ("func", r'\b([a-zA-Z_]\w*)\s*\('),
            ("kw", kw_pattern),
            ("bltin", bltin_pattern),
        ]
        
        for tag_name, pattern in rules:
            for match in re.finditer(pattern, content, re.MULTILINE | re.DOTALL):
                if tag_name == "func":
                    start_idx, end_idx = match.start(1), match.end(1)
                else:
                    start_idx, end_idx = match.start(), match.end()
                text_widget.tag_add(tag_name, f"1.0 + {start_idx}c", f"1.0 + {end_idx}c")

    def draw_diff_map(self, event=None):
        """绘制最右侧的全局差异概览条 (Minimap)"""
        self.diff_map.delete("all")
        canvas_h = self.diff_map.winfo_height()
        if canvas_h <= 1: return

        try:
            total_lines = int(self.text_left.index("end-1c").split(".")[0])
        except:
            return

        if total_lines == 0: return

        for block in self.diff_blocks_info:
            start_y = (block['start'] / total_lines) * canvas_h
            end_y = (block['end'] / total_lines) * canvas_h
            
            # 保证视觉上至少有 4px 高度，防止太细看不见
            if end_y - start_y < 4:
                end_y = start_y + 4

            # 新增或修改显示绿色，单纯删除显示红色
            color = "#4CAF50" if block['type'] in ('insert', 'replace') else "#f44336"
            self.diff_map.create_rectangle(0, start_y, 16, end_y, fill=color, outline="")

    def on_diff_map_click(self, event):
        """点击右侧概览条时，快速跳转到对应代码位置"""
        canvas_h = self.diff_map.winfo_height()
        if canvas_h <= 1: return
        
        fraction = event.y / canvas_h if canvas_h > 0 else 0
        fraction = max(0, fraction - 0.1) # 视距修正：让点击的位置尽量居中偏上
        
        self.text_left.yview_moveto(fraction)
        self.text_right.yview_moveto(fraction)

    def navigate_diff(self, step):
        """点击按钮跳转到上/下一段差异"""
        if not self.diff_blocks_info:
            messagebox.showinfo("提示", "当前文件内容完全一致，没有差异。")
            return

        self.current_diff_index += step
        if self.current_diff_index >= len(self.diff_blocks_info):
            self.current_diff_index = 0
            messagebox.showinfo("提示", "已到达最后一处，回到首处差异。")
        elif self.current_diff_index < 0:
            self.current_diff_index = len(self.diff_blocks_info) - 1
            messagebox.showinfo("提示", "已到达首处，回到最后一处差异。")

        target_line = self.diff_blocks_info[self.current_diff_index]['start']
        total_lines = int(self.text_left.index("end-1c").split(".")[0])
        
        if total_lines > 0:
            fraction = max(0, (target_line - 5) / total_lines)
            self.text_left.yview_moveto(fraction)
            self.text_right.yview_moveto(fraction)

    def auto_load_and_compare(self):
        loaded_left = False
        loaded_right = False
        
        if self.left_path and os.path.exists(self.left_path):
            try:
                with open(self.left_path, 'r', encoding='utf-8') as f:
                    self.text_left.insert(tk.END, f.read())
                loaded_left = True
            except: pass

        if self.right_path and os.path.exists(self.right_path):
            try:
                with open(self.right_path, 'r', encoding='utf-8') as f:
                    self.text_right.insert(tk.END, f.read())
                loaded_right = True
            except: pass
                
        if loaded_left and loaded_right:
            self.compare_text()

    def get_real_text(self, text_widget):
        """过滤视觉占位符，安全获取实际文本内容"""
        last_line = int(text_widget.index("end-1c").split(".")[0])
        real_lines = []
        for i in range(1, last_line + 1):
            # 核心修正：检测行尾(\n)的tag，避免被首部的按钮组件干扰读取
            if "empty" not in text_widget.tag_names(f"{i}.end"):
                real_lines.append(text_widget.get(f"{i}.0", f"{i}.end"))
        return "\n".join(real_lines)

    def get_real_text_in_range(self, text_widget, start_index, end_index):
        start_line = int(text_widget.index(start_index).split(".")[0])
        end_line = int(text_widget.index(end_index).split(".")[0])
        real_lines = []
        for i in range(start_line, end_line):
            if "empty" not in text_widget.tag_names(f"{i}.end"):
                real_lines.append(text_widget.get(f"{i}.0", f"{i}.end"))
        return "\n".join(real_lines) + "\n" if real_lines else ""

    def save_and_exit(self):
        if not self.left_path:
            messagebox.showerror("错误", "没有绑定左侧原文件路径，无法直接保存！")
            return
        try:
            content = self.get_real_text(self.text_left)
            with open(self.left_path, 'w', encoding='utf-8') as f:
                f.write(content)
            if self.right_path and self.right_path.endswith('.llm_temp') and os.path.exists(self.right_path):
                os.remove(self.right_path)
            self.root.destroy()
        except Exception as e:
            messagebox.showerror("保存失败", str(e))

    def load_file(self, side):
        file_path = filedialog.askopenfilename()
        if not file_path: return
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                content = f.read()
            target = self.text_left if side == 'left' else self.text_right
            target.delete(1.0, tk.END)
            target.insert(tk.END, content)
            self.apply_syntax_highlighting(target)
        except Exception as e:
            messagebox.showerror("错误", str(e))

    def compare_text(self):
        left_text = self.get_real_text(self.text_left) if self.text_left.get(1.0, "end-1c") else ""
        right_text = self.get_real_text(self.text_right) if self.text_right.get(1.0, "end-1c") else ""

        left_lines = left_text.split('\n') if left_text else []
        right_lines = right_text.split('\n') if right_text else []

        self.text_left.delete(1.0, tk.END)
        self.text_right.delete(1.0, tk.END)

        # 核心修正：关闭 autojunk，强迫算法精细匹配每一小段，拒绝胡乱合成大块！
        matcher = difflib.SequenceMatcher(None, left_lines, right_lines, autojunk=False)
        ui_line_index = 1
        
        self.block_counter = 0
        self.diff_blocks_info = []
        self.current_diff_index = -1

        for tag, i1, i2, j1, j2 in matcher.get_opcodes():
            if tag == 'equal':
                for line in left_lines[i1:i2]:
                    self.text_left.insert(tk.END, line + "\n")
                    self.text_right.insert(tk.END, line + "\n")
                    ui_line_index += 1
            else:
                self.block_counter += 1
                block_id = self.block_counter
                start_ui_line = ui_line_index

                mark_l_start = f"block_{block_id}_l_start"
                mark_r_start = f"block_{block_id}_r_start"
                self.text_left.mark_set(mark_l_start, f"{ui_line_index}.0")
                self.text_left.mark_gravity(mark_l_start, tk.LEFT)
                self.text_right.mark_set(mark_r_start, f"{ui_line_index}.0")
                self.text_right.mark_gravity(mark_r_start, tk.LEFT)

                if tag == 'replace':
                    max_lines = max(i2 - i1, j2 - j1)
                    for i in range(max_lines):
                        l_line = left_lines[i1 + i] if i < (i2 - i1) else ""
                        r_line = right_lines[j1 + i] if i < (j2 - j1) else ""

                        self.text_left.insert(tk.END, l_line + "\n", "removed" if i < (i2 - i1) else "empty")
                        self.text_right.insert(tk.END, r_line + "\n", "added" if i < (j2 - j1) else "empty")

                        if i == 0: self.add_block_merge_button(ui_line_index, block_id, "replace")
                        ui_line_index += 1

                elif tag == 'insert':
                    for i, line in enumerate(right_lines[j1:j2]):
                        self.text_left.insert(tk.END, "\n", "empty")
                        self.text_right.insert(tk.END, line + "\n", "added")
                        if i == 0: self.add_block_merge_button(ui_line_index, block_id, "insert")
                        ui_line_index += 1
                        
                elif tag == 'delete':
                    for i, line in enumerate(left_lines[i1:i2]):
                        self.text_left.insert(tk.END, line + "\n", "removed")
                        self.text_right.insert(tk.END, "\n", "empty")
                        if i == 0: self.add_block_merge_button(ui_line_index, block_id, "delete")
                        ui_line_index += 1

                mark_l_end = f"block_{block_id}_l_end"
                mark_r_end = f"block_{block_id}_r_end"
                self.text_left.mark_set(mark_l_end, f"{ui_line_index}.0")
                self.text_left.mark_gravity(mark_l_end, tk.RIGHT)
                self.text_right.mark_set(mark_r_end, f"{ui_line_index}.0")
                self.text_right.mark_gravity(mark_r_end, tk.RIGHT)

                # 记录这块差异的信息供 Minimap 绘制
                self.diff_blocks_info.append({
                    'start': start_ui_line,
                    'end': ui_line_index,
                    'type': tag
                })

        self.text_left.delete("end-1c", "end")
        self.text_right.delete("end-1c", "end")
        
        self.apply_syntax_highlighting(self.text_left)
        self.apply_syntax_highlighting(self.text_right)
        
        # 对比结束后，触发绘制右侧 Minimap
        self.draw_diff_map()

    def add_block_merge_button(self, ui_line_index, block_id, action):
        """插入一段独立的合并操作按钮"""
        if action in ('replace', 'insert'):
            btn_text = "⬅️ 覆盖此段" 
            btn_color = "#4CAF50"
        else:
            btn_text = "❌ 删除左侧" 
            btn_color = "#f44336"
            
        btn = tk.Button(self.text_right, text=btn_text, font=("Microsoft YaHei", 8, "bold"), cursor="hand2",
                        bg=btn_color, fg="white", relief=tk.FLAT, padx=6, pady=2,
                        command=partial(self.merge_block, block_id))
        
        self.text_right.window_create(f"{ui_line_index}.0", window=btn)

    def merge_block(self, block_id):
        """真正的逐块覆盖逻辑：只替换此段，不影响其他代码！"""
        y_pos = self.text_left.yview()

        mark_l_start = f"block_{block_id}_l_start"
        mark_l_end = f"block_{block_id}_l_end"
        mark_r_start = f"block_{block_id}_r_start"
        mark_r_end = f"block_{block_id}_r_end"

        # 精确提取这一块的代码
        content_to_insert = self.get_real_text_in_range(self.text_right, mark_r_start, mark_r_end)

        # 仅替换左侧这一段的内容
        self.text_left.delete(mark_l_start, mark_l_end)
        self.text_left.insert(mark_l_start, content_to_insert)

        # 重新对比，此时其他块依旧保留，唯独此块被成功同步并消除
        self.compare_text()

        self.text_left.yview_moveto(y_pos[0])
        self.text_right.yview_moveto(y_pos[0])

    def move_all_right_to_left(self):
        if messagebox.askyesno("确认", "此操作将把右侧全部新增和修改一键覆盖到左侧，确定吗？"):
            raw_right_text = self.get_real_text(self.text_right)
            self.text_left.delete(1.0, tk.END)
            self.text_left.insert(tk.END, raw_right_text)
            self.compare_text()

if __name__ == "__main__":
    root = tk.Tk()
    left_file = sys.argv[1] if len(sys.argv) > 1 else None
    right_file = sys.argv[2] if len(sys.argv) > 2 else None
    app = DiffApp(root, left_file, right_file)
    root.mainloop()