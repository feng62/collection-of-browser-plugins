import os
from datetime import datetime

# 基础路径配置：__file__ 是 src/logger.py，向上两级到达 host/ 目录
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG_FILE = os.path.join(BASE_DIR, "debug_log.txt")

def log_to_txt(info):
    """记录调试日志，增加日期时间"""
    try:
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(f"[{timestamp}] {info}\n")
            f.flush()
    except:
        pass
