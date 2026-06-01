from hdfs import InsecureClient

# 连接 WebHDFS（端口 9870）
client = InsecureClient('http://192.168.20.100:9870', user='wwx')

# 列出根目录
files = client.list('/')
print(files)

# 列出指定目录，返回详细信息
status = client.list('/user/hive/marketsales', status=True)
for name, info in status:
    print(f"{name}  大小:{info['length']}  类型:{info['type']}")

# 递归列出所有文件
for path, dirs, files in client.walk('/user'):
    print(f"目录: {path}")
    for f in files:
        print(f"  └── {f}")