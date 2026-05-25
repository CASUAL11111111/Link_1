import os
import sys
import asyncio
import logging

os.chdir('d:/claude-project/Link/backend')
sys.path.insert(0, 'd:/claude-project/Link/backend')

logging.basicConfig(level=logging.DEBUG, format='%(levelname)s: %(message)s')

from app.kb.retriever import process_document, search_kb

async def test():
    file_path = './uploads/6a192b9c-d79b-4dac-a1e1-13ec15e21d66.pdf'
    print(f'文件存在: {os.path.exists(file_path)}')
    print(f'文件大小: {os.path.getsize(file_path)} bytes')
    print('\n开始处理文档...')
    count = await process_document(file_path, 'agent')
    print(f'处理结果: {count} 个 chunk')
    
    if count > 0:
        print('\n测试搜索...')
        results = search_kb('langchain', 'agent')
        print(f'搜索结果: {len(results)} 条')
        for i, r in enumerate(results[:3]):
            print(f'  [{i}] score={r["score"]:.4f}')
            print(f'      {r["content"][:100]}...')

asyncio.run(test())
