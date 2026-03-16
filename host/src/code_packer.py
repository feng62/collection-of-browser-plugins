import os

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def pack_project_code(config):
    """打包逻辑：扫描目标文件夹，生成 code.txt"""
    source_dir = config.get('target_folder')
    output_path = config.get('output_code_path', 'resources/code/code.txt')
    if not os.path.isabs(output_path):
        output_path = os.path.join(BASE_DIR, output_path)

    if not source_dir or not os.path.exists(source_dir):
        return False, "Target folder not found."
    
    include_exts = [e.lower() for e in config.get('include_extensions', [])]
    ignore_dirs = [d.lower() for d in config.get('ignore_dirs', [])]
    ignore_files_cfg = [f.replace('\\', '/').lower() for f in config.get('ignore_files', [])]
    default_ignores = {'.git', 'node_modules', '__pycache__', '.idea', '.vscode', 'dist'}

    packed_content = []
    file_count = 0

    try:
        for root, dirs, files in os.walk(source_dir):
            dirs[:] = [d for d in dirs if d.lower() not in ignore_dirs and d.lower() not in default_ignores]
            
            rel_root = os.path.relpath(root, source_dir).replace('\\', '/').lower()
            if rel_root in ignore_files_cfg:
                dirs[:] = []
                continue

            for file in files:
                ext = os.path.splitext(file)[1].lower()
                if include_exts and ext not in include_exts: continue

                f_path = os.path.join(root, file)
                rel_path = os.path.relpath(f_path, source_dir).replace('\\', '/')
               
                if file.lower() in ignore_files_cfg or rel_path.lower() in ignore_files_cfg:
                    continue

                if os.path.abspath(f_path) == os.path.abspath(output_path): continue

                try:
                    content = ""
                    for enc in ['utf-8', 'gbk', 'latin1']:
                        try:
                            with open(f_path, 'r', encoding=enc) as f:
                                content = f.read()
                                break
                        except: continue
        
                    packed_content.append(f"{{x{{{rel_path}}}x}}\n```{ext.replace('.', '')}\n{content}\n```\n")
                    file_count += 1
                except: continue

        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write("\n".join(packed_content))
        return True, f"Pack Success! {file_count} files."
    except Exception as e:
        return False, f"Pack Error: {str(e)}"
