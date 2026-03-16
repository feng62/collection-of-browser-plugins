import os
import json
import sys
import time

# 获取当前脚本所在目录
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(BASE_DIR, 'config.json')
HISTORY_FILE = os.path.join(BASE_DIR, 'history.json')

def load_config():
    if not os.path.exists(CONFIG_FILE):
        print(f"错误: 找不到配置文件 {CONFIG_FILE}")
        return None
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        print(f"错误: 读取配置失败 {e}")
        return None

def save_config(config):
    with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
        json.dump(config, f, indent=2, ensure_ascii=False)

def print_progress(iteration, total, prefix='', suffix='', decimals=1, length=50, fill='█'):
    """绘制控制台进度条"""
    if total == 0:
        return
    percent = ("{0:." + str(decimals) + "f}").format(100 * (iteration / float(total)))
    filled_length = int(length * iteration // total)
    bar = fill * filled_length + '-' * (length - filled_length)
    sys.stdout.write(f'\r{prefix} |{bar}| {percent}% {suffix}')
    sys.stdout.flush()
    if iteration == total:
        print()

def count_files_to_pack(source_dir, extensions, ignore_dirs, ignore_files):
    """预先扫描一遍，计算需要打包的文件总数"""
    count = 0
    if not os.path.exists(source_dir):
        return 0
    for root, dirs, files in os.walk(source_dir):
        dirs[:] = [d for d in dirs if d not in ignore_dirs]
        for file in files:
            if file in ignore_files:
                continue
            if extensions is None:
                count += 1
            else:
                ext = os.path.splitext(file)[1]
                if ext in extensions:
                    count += 1
    return count

def pack_directory(source_dir, output_file, extensions, ignore_dirs, ignore_files, task_name="打包"):
    """通用打包函数"""
    os.makedirs(os.path.dirname(output_file), exist_ok=True)
    print(f"[{task_name}] 加载路径: {source_dir}")
    print(f"正在扫描文件...")
    total_files = count_files_to_pack(source_dir, extensions, ignore_dirs, ignore_files)

    if total_files == 0:
        print(f"  [提示] 目录中没有符合条件的文件，跳过生成: {os.path.basename(output_file)}")
        return False

    processed_count = 0
    print_progress(0, total_files, prefix='打包进度:', suffix='准备中', length=40)

    try:
        with open(output_file, 'w', encoding='utf-8') as outfile:
            outfile.write(f"Source Directory: {source_dir}\n")
            outfile.write(f"Packed Time: {time.strftime('%Y-%m-%d %H:%M:%S', time.localtime())}\n\n")

            for root, dirs, files in os.walk(source_dir):
                dirs[:] = [d for d in dirs if d not in ignore_dirs]
                for file in files:
                    if file in ignore_files:
                        continue

                    should_pack = False
                    if extensions is None:
                        should_pack = True
                    else:
                        ext = os.path.splitext(file)[1]
                        if ext in extensions:
                            should_pack = True

                    if should_pack:
                        file_path = os.path.join(root, file)
                        rel_path = os.path.relpath(file_path, source_dir)
                        try:
                            with open(file_path, 'r', encoding='utf-8') as infile:
                                content = infile.read()

                            outfile.write(f"\n{'='*80}\n")
                            outfile.write(f"FILE PATH: {rel_path}\n")
                            outfile.write(f"{'='*80}\n\n")
                            outfile.write(content)
                            outfile.write("\n\n")

                            processed_count += 1
                            print_progress(processed_count, total_files, prefix='打包进度:', suffix=f'({processed_count}/{total_files})', length=40)
                        except Exception as e:
                            print(f"\n  ! [跳过] 读取文件失败 {rel_path}: {e}")

        print(f"  -> 已成功生成包: {output_file}\n")
        return True
    except Exception as e:
        print(f"\n打包过程严重出错: {e}")
        return False

def pack_code(config):
    """打包主代码库"""
    print("--- 任务 1/2: 处理主项目代码 ---")
    source = config.get('target_folder')
    output_rel = config.get('output_code_path', 'output.txt')
    output = os.path.join(BASE_DIR, output_rel)
    exts = config.get('include_extensions', [])
    i_dirs = config.get('ignore_dirs', [])
    i_files = config.get('ignore_files', [])

    if not source or not os.path.exists(source):
        print("错误: 目标文件夹不存在或未设置。\n")
        return
    pack_directory(source, output, exts, i_dirs, i_files, task_name="主代码库")

if __name__ == "__main__":
    print(f"当前系统平台: {sys.platform}")
    conf = load_config()
    
    if conf:
        # 将 src 目录添加到 sys.path 以便导入新模块
        sys.path.append(os.path.join(BASE_DIR, 'src'))
        
        from cross_platform import update_host_manifest, register_native_host
        from gui import update_extension_id_gui
        from skills_packer import pack_skills

        # 1. 自动适配 Mac/Win 更新 path (.bat / .sh)
        update_host_manifest(BASE_DIR)
        
        # 2. 弹窗更新 Extension ID 
        update_extension_id_gui(BASE_DIR)

        # 3. 跨平台自动注册 (自动写注册表 或 拷贝文件到 ~/Library/...)
        register_native_host(BASE_DIR)

        # 4. 其它打包任务
        # pack_code(conf)
        pack_skills(conf, BASE_DIR, pack_directory, save_config)

    print("\n所有任务执行完毕。")
