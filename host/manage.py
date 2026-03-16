import os
import json
import sys
import time

# === 核心路径锚点 ===
# 无论 bat 在哪里运行，BASE_DIR 永远指向 manage.py 所在的 host 文件夹
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(BASE_DIR, 'config.json')
LOG_FILE = os.path.join(BASE_DIR, 'packed_files.log')  # 日志文件路径

def init_log():
    """初始化日志文件，每次运行清空旧日志"""
    try:
        with open(LOG_FILE, 'w', encoding='utf-8') as f:
            f.write(f"=== 打包日志开始 {time.strftime('%Y-%m-%d %H:%M:%S')} ===\n")
            f.write(f"工作目录: {BASE_DIR}\n\n")
    except Exception as e:
        print(f"警告: 无法创建日志文件 {e}")

def write_log(msg):
    """追加写入日志"""
    try:
        with open(LOG_FILE, 'a', encoding='utf-8') as f:
            f.write(msg + "\n")
    except:
        pass

def load_config():
    if not os.path.exists(CONFIG_FILE):
        print(f"错误: 找不到配置文件 {CONFIG_FILE}")
        return None
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except json.JSONDecodeError as e:
        print(f"错误: 配置文件 JSON 格式错误 {e}")
        return None

def save_config(config):
    with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
        json.dump(config, f, indent=2, ensure_ascii=False)

def print_progress(iteration, total, prefix='', suffix='', decimals=1, length=50, fill='█'):
    if total == 0: return
    percent = ("{0:." + str(decimals) + "f}").format(100 * (iteration / float(total)))
    filled_length = int(length * iteration // total)
    bar = fill * filled_length + '-' * (length - filled_length)
    sys.stdout.write(f'\r{prefix} |{bar}| {percent}% {suffix}')
    sys.stdout.flush()
    if iteration == total: print()

def get_file_list(source_dir, extensions, ignore_dirs, ignore_files):
    """
    获取文件列表。
    extensions=None 时，不限制后缀，打包所有文件。
    """
    file_list = []
    if not os.path.exists(source_dir): return file_list

    for root, dirs, files in os.walk(source_dir):
        # 1. 过滤忽略的文件夹
        dirs[:] = [d for d in dirs if d not in ignore_dirs]

        for file in files:
            # 2. 过滤忽略的文件
            if file in ignore_files: continue

            # 3. 后缀过滤逻辑：只有当传入了 extensions 时才过滤
            if extensions is not None:
                ext = os.path.splitext(file)[1]
                if ext not in extensions:
                    continue

            file_list.append(os.path.join(root, file))
    return file_list

def pack_files(file_list, source_base_dir, output_file, task_name="打包"):
    if not file_list: return False
    os.makedirs(os.path.dirname(output_file), exist_ok=True)

    print(f"正在处理: {task_name} (共 {len(file_list)} 个文件)")
    print_progress(0, len(file_list), prefix='进度:', suffix='Waiting...', length=40)

    try:
        with open(output_file, 'w', encoding='utf-8') as outfile:
            outfile.write(f"Source: {source_base_dir}\n")
            outfile.write(f"Date: {time.strftime('%Y-%m-%d %H:%M:%S', time.localtime())}\n\n")

            for i, file_path in enumerate(file_list):
                rel_path = os.path.relpath(file_path, source_base_dir)

                try:
                    with open(file_path, 'r', encoding='utf-8') as infile:
                        content = infile.read()

                    outfile.write(f"\n{'='*80}\n")
                    outfile.write(f"FILE PATH: {rel_path}\n")
                    outfile.write(f"{'='*80}\n\n")
                    outfile.write(content)
                    outfile.write("\n\n")

                    # [日志] 记录成功打包的文件
                    write_log(f"[OK] {task_name}: {rel_path}")

                except UnicodeDecodeError:
                    print(f"\n[跳过二进制文件] {rel_path}")
                    # [日志] 记录跳过的文件
                    write_log(f"[SKIP-BINARY] {task_name}: {rel_path}")
                except Exception as e:
                    print(f"\n[读取错误] {rel_path}: {e}")
                    # [日志] 记录错误
                    write_log(f"[ERROR] {task_name}: {rel_path} -> {e}")

                print_progress(i + 1, len(file_list), prefix='进度:', suffix='完成', length=40)

        write_log(f"--- 任务完成: {task_name} -> {output_file} ---\n")
        return True
    except Exception as e:
        print(f"\n[写入错误] {e}\n")
        write_log(f"[FATAL ERROR] {task_name}: {e}")
        return False

def pack_code(config):
    """打包主项目代码 (遵守配置的后缀限制)"""
    print("=== [1/2] 主项目代码打包 ===")
    source = config.get('target_folder')
    output_rel = config.get('output_code_path', 'resources/code/code.txt')
    output = os.path.join(BASE_DIR, output_rel)

    if not source or not os.path.exists(source):
        print(f"跳过: target_folder 不存在或未配置: {source}\n")
        return

    exts = config.get('include_extensions', [])
    i_dirs = config.get('ignore_dirs', [])
    i_files = config.get('ignore_files', [])

    files = get_file_list(source, exts, i_dirs, i_files)
    if files:
        if pack_files(files, source, output, task_name="Main Code"):
            print(f"  -> 生成: {output_rel}\n")
    else:
        print("未找到代码文件。\n")

def pack_skills(config):
    """打包 Skills 资源 (忽略后缀限制，全部打包)"""
    print("=== [2/2] Skills 资源打包 ===")

    # 1. 路径解析
    raw_source = config.get('skills_source_dir', '../skills')
    skills_root = os.path.abspath(os.path.join(BASE_DIR, raw_source))

    raw_output = config.get('skills_output_dir', 'resources/skills')
    output_root = os.path.abspath(os.path.join(BASE_DIR, raw_output))

    print(f"源目录 (Source): {skills_root}")
    print(f"输出到 (Target): {output_root}")

    if not os.path.exists(skills_root):
        print(f"❌ 错误: 找不到 Skills 目录: {skills_root}")
        return

    # 2. 获取忽略配置
    i_dirs = config.get('ignore_dirs', [])
    i_files = config.get('ignore_files', [])

    # 3. 关键设置：extensions = None 表示不限制后缀，打包所有类型
    skill_exts = None

    commands = {}

    # 扫描 skills 下的一级子目录
    subdirs = [d for d in os.listdir(skills_root) if os.path.isdir(os.path.join(skills_root, d))]

    if not subdirs:
        print("Skills 目录下没有子文件夹，尝试打包根目录所有文件...")
        files = get_file_list(skills_root, skill_exts, i_dirs, i_files)
        if files:
            output_file = os.path.join(output_root, "default_skill.txt")
            if pack_files(files, skills_root, output_file, task_name="Default Skill"):
                commands["/skill-default"] = f"{raw_output}/default_skill.txt"
    else:
        for item in subdirs:
            item_path = os.path.join(skills_root, item)
            output_file = os.path.join(output_root, f"{item}.txt")

            files = get_file_list(item_path, skill_exts, i_dirs, i_files)

            if pack_files(files, item_path, output_file, task_name=f"Skill-{item}"):
                key = f"/skill-{item}"
                val = f"{raw_output}/{item}.txt".replace("\\", "/")
                commands[key] = val

    if commands:
        config['skill_commands'] = commands
        save_config(config)
        print(f"✅ 配置已更新! skill_commands 包含: {', '.join(commands.keys())}")
        write_log(f"配置更新完成，新增指令: {list(commands.keys())}")
    else:
        print("未生成任何 Skills 包。")

if __name__ == "__main__":
    init_log()  # 初始化日志
    conf = load_config()
    if conf:
        pack_code(conf)
        pack_skills(conf)
    print(f"\n所有任务完成。日志已保存至: {os.path.basename(LOG_FILE)}")