import difflib
import webbrowser
import os

def show_side_by_side_diff(file1_path, file2_path):
    # 1. 读取两个文件的内容
    with open(file1_path, 'r', encoding='utf-8') as f1, \
         open(file2_path, 'r', encoding='utf-8') as f2:
        file1_lines = f1.readlines()
        file2_lines = f2.readlines()

    # 2. 创建 HtmlDiff 对象
    # 它会自动计算差异并生成带 CSS 样式的表格
    diff_engine = difflib.HtmlDiff()
    
    # 3. 生成 HTML 内容
    # make_file 会生成完整的 HTML 页面，包含 Side-by-Side 视图
    html_content = diff_engine.make_file(
        file1_lines, 
        file2_lines, 
        fromdesc='本地版本 (Local)', 
        todesc='远程版本 (Remote)'
    )

    # 4. 保存并打开窗口
    output_path = 'diff_result.html'
    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(html_content)
    
    # 自动调用系统默认浏览器打开这个“对比窗口”
    webbrowser.open('file://' + os.path.realpath(output_path))

# 使用示例（你可以换成你自己的文件路径）
# show_side_by_side_diff('manage.py', 'setup.py')

if __name__ == '__main__':
    show_side_by_side_diff('content copy.js','content.js')