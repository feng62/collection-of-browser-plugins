import sys
import json
import struct
from src.logger import log_to_txt

def get_message():
    """
    从标准输入读取消息。
    Chrome 发送的消息格式为：[4字节消息长度][JSON 字符串内容]
    """
    try:
        # 1. 首先读取 4 个字节，获取后续消息的长度
        raw_length = sys.stdin.buffer.read(4)
        if not raw_length or len(raw_length) == 0:
            return None

        # 使用原生字节序解码为无符号整数
        message_length = struct.unpack('@I', raw_length)[0]

        # 2. 根据获取的长度读取完整的 JSON 内容
        message_data = sys.stdin.buffer.read(message_length).decode('utf-8')
        if not message_data:
            return None

        return json.loads(message_data)
    except Exception as e:
        log_to_txt(f"❌ Get Message Error: {str(e)}")
        return None

def send_message(message_content):
    """
    向标准输出发送消息返回给 Chrome 扩展。
    必须先发送 4 字节的长度头，再发送实际的字节流。
    """
    try:
        # 将字典转换为 JSON 字符串并编码为 utf-8 字节
        encoded_content = json.dumps(message_content, ensure_ascii=False).encode('utf-8')

        # 准备 4 字节长度头
        encoded_length = struct.pack('@I', len(encoded_content))

        # 依次写入长度头和内容
        sys.stdout.buffer.write(encoded_length)
        sys.stdout.buffer.write(encoded_content)

        # 强制刷新缓冲区，确保浏览器立即接收到
        sys.stdout.buffer.flush()
    except Exception as e:
        log_to_txt(f"❌ Send Message Error: {str(e)}")