#!/bin/bash

# 获取当前脚本所在的绝对目录
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# 执行对应的 python 脚本
# 考虑到 macOS/Linux 现代环境通常以 python3 作为默认调用，此处使用 python3
python3 "$DIR/save_file.py"
