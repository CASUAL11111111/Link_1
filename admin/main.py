from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from .routes import router

app = FastAPI(
    title="Link 管理后台",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/test", response_class=HTMLResponse)
async def test_page():
    return "<h1>Test OK!</h1><p>Raw HTML works.</p>"


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    import traceback
    detail = traceback.format_exc()
    return HTMLResponse(
        content=f"<pre style='color:red;padding:20px;'>{detail}</pre>",
        status_code=500,
    )


app.include_router(router)
