from fastapi.templating import Jinja2Templates
from starlette.requests import Request
from starlette.testclient import TestClient
from fastapi import FastAPI
import inspect

app = FastAPI()
templates = Jinja2Templates(directory="admin/templates")

# 检查 TemplateResponse 的签名
print("TemplateResponse signature:")
print(inspect.signature(templates.TemplateResponse))
