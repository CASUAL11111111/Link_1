from fastapi.templating import Jinja2Templates
import os

templates_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "admin", "templates")
templates = Jinja2Templates(directory=templates_dir)
template = templates.get_template("dashboard.html")
print(f"Template loaded: {template.name}")
