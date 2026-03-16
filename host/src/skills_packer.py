import os
from src.config_handler import load_config, save_config
from src.logger import log_to_txt

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def pack_directory(source_dir, output_file, ignore_dirs, ignore_files):
    """独立的技能目录打包函数"""
    if not os.path.exists(source_dir):
        return False
    
    os.makedirs(os.path.dirname(output_file), exist_ok=True)
    processed_count = 0
    
    try:
        with open(output_file, 'w', encoding='utf-8') as outfile:
            for root, dirs, files in os.walk(source_dir):
                # 过滤需要忽略的文件夹
                dirs[:] = [d for d in dirs if d not in ignore_dirs]
                
                for file in files:
                    if file in ignore_files: 
                        continue
                    
                    file_path = os.path.join(root, file)
                    rel_path = os.path.relpath(file_path, source_dir).replace('\\', '/')
                    
                    try:
                        with open(file_path, 'r', encoding='utf-8') as infile:
                            content = infile.read()
                        
                        outfile.write(f"\n{'='*80}\n")
                        outfile.write(f"FILE PATH: {rel_path}\n")
                        outfile.write(f"{'='*80}\n\n")
                        outfile.write(content)
                        outfile.write("\n\n")
                        processed_count += 1
                    except Exception as e:
                        log_to_txt(f"❌ Read skill file error {rel_path}: {e}")
                        
        return processed_count > 0
    except Exception as e:
        log_to_txt(f"❌ Pack directory error: {e}")
        return False

def pack_skills():
    """打包主入口：遍历所有 Skills 子文件夹并生成产物记录配置"""
    log_to_txt("--- 开始打包 Skills 资源 ---")
    config = load_config()
    
    raw_source = config.get('skills_source_dir', '../skills')
    skills_root = os.path.abspath(os.path.join(BASE_DIR, raw_source))
    
    raw_output = config.get('skills_output_dir', 'resources/skills')
    output_root = os.path.abspath(os.path.join(BASE_DIR, raw_output))

    if not os.path.exists(skills_root):
        msg = f"找不到 Skills 源码目录: {skills_root}"
        log_to_txt(msg)
        return False, msg

    i_dirs = config.get('ignore_dirs', [])
    i_files = config.get('ignore_files', [])
    commands = {}

    subdirs = [d for d in os.listdir(skills_root) if os.path.isdir(os.path.join(skills_root, d))]
    
    if not subdirs:
        msg = "Skills 目录下没有子文件夹，无内容可打包。"
        log_to_txt(msg)
        return False, msg

    for item in subdirs:
        item_path = os.path.join(skills_root, item)
        output_file = os.path.join(output_root, f"{item}.txt")
        
        if pack_directory(item_path, output_file, i_dirs, i_files):
            # 将生成的技能文件路径写入命令字典
            commands[f"/skill-{item}"] = f"{raw_output}/{item}.txt".replace("\\", "/")

    if commands:
        config['skill_commands'] = commands
        save_config(config)
        msg = f"打包成功! 更新了 {len(commands)} 个 Skills 指令。"
        log_to_txt(msg)
        return True, msg
    else:
        return False, "未打包任何有效文件。"
