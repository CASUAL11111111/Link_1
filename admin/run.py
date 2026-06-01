import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "admin.main:app",
        host="0.0.0.0",
        port=9000,
        reload=True,
    )
