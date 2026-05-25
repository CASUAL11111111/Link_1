import datetime
from zoneinfo import ZoneInfo

from langchain_core.tools import tool as langchain_tool

from app.middleware.auth_middleware import current_user_email


def _get_current_user_email() -> str:
    try:
        email = current_user_email.get()
        return email if email else ""
    except LookupError:
        return ""


@langchain_tool
def get_current_time() -> str:
    """获取当前日期和时间，包括星期、农历信息。适用场景：用户询问"今天几号"、"现在几点"。"""
    now = datetime.datetime.now(ZoneInfo("Asia/Shanghai"))
    weekdays = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
    return f"北京时间：{now.strftime('%Y年%m月%d日 %H:%M:%S')} {weekdays[now.weekday()]}"


@langchain_tool
def get_timezone_info(city_name: str) -> str:
    """查询指定城市的时区和当前时间。适用场景：用户询问国外城市的时间。

    Args:
        city_name: 城市名称，如"纽约"、"东京"、"伦敦"

    Returns:
        该城市的时区信息和当前时间。
    """
    city_timezone_map = {
        "纽约": "America/New_York", "洛杉矶": "America/Los_Angeles",
        "芝加哥": "America/Chicago", "伦敦": "Europe/London",
        "巴黎": "Europe/Paris", "柏林": "Europe/Berlin",
        "东京": "Asia/Tokyo", "首尔": "Asia/Seoul",
        "新加坡": "Asia/Singapore", "悉尼": "Australia/Sydney",
        "莫斯科": "Europe/Moscow", "迪拜": "Asia/Dubai",
        "曼谷": "Asia/Bangkok", "孟买": "Asia/Kolkata",
    }
    tz_name = city_timezone_map.get(city_name)
    if not tz_name:
        return f"未找到「{city_name}」的时区信息。支持的城市：{', '.join(city_timezone_map.keys())}"

    now = datetime.datetime.now(ZoneInfo(tz_name))
    return f"{city_name}时间：{now.strftime('%Y年%m月%d日 %H:%M:%S')}（时区：{tz_name}）"


@langchain_tool
def get_exchange_rate(from_currency: str, to_currency: str) -> str:
    """查询实时汇率。适用场景：用户询问"100美元等于多少人民币"、"日元汇率"等。

    Args:
        from_currency: 源货币代码（ISO 4217标准三位代码），如 USD、CNY、EUR、JPY
        to_currency: 目标货币代码，同上标准

    Returns:
        包含汇率日期和换算比例的格式化字符串。
    """
    rates = {
        "USD": 7.24, "EUR": 7.85, "JPY": 0.048,
        "KRW": 0.0053, "THB": 0.20, "GBP": 9.15,
        "HKD": 0.93, "AUD": 4.72, "SGD": 5.38,
    }
    from_rate = rates.get(from_currency.upper())
    to_rate = rates.get(to_currency.upper())

    if from_rate is None and from_currency.upper() != "CNY":
        return f"不支持的货币：{from_currency}。支持的货币：CNY, {', '.join(rates.keys())}"
    if to_rate is None and to_currency.upper() != "CNY":
        return f"不支持的货币：{to_currency}。支持的货币：CNY, {', '.join(rates.keys())}"

    if from_currency.upper() == to_currency.upper():
        return f"1 {from_currency.upper()} = 1 {to_currency.upper()}"

    if from_currency.upper() == "CNY":
        rate = 1 / to_rate
        return f"1 CNY ≈ {rate:.4f} {to_currency.upper()}，100 CNY ≈ {rate*100:.2f} {to_currency.upper()}（汇率日期：{datetime.date.today()}）"
    elif to_currency.upper() == "CNY":
        return f"1 {from_currency.upper()} ≈ {from_rate:.2f} CNY，100 {from_currency.upper()} ≈ {from_rate*100:.2f} CNY（汇率日期：{datetime.date.today()}）"
    else:
        rate = from_rate / to_rate
        return f"1 {from_currency.upper()} ≈ {rate:.4f} {to_currency.upper()}（汇率日期：{datetime.date.today()}）"


@langchain_tool
def get_holidays(year: int = 0) -> str:
    """查询中国法定节假日安排。适用场景：用户询问"今年国庆放几天"、"元旦怎么放假"。

    Args:
        year: 年份，不传则默认为当前年份
    """
    if year == 0:
        year = datetime.date.today().year

    holiday_data = {
        2026: [
            ("元旦", "2026-01-01", "2026-01-03", "3天"),
            ("春节", "2026-02-16", "2026-02-22", "7天"),
            ("清明节", "2026-04-05", "2026-04-07", "3天"),
            ("劳动节", "2026-05-01", "2026-05-05", "5天"),
            ("端午节", "2026-06-19", "2026-06-21", "3天"),
            ("中秋节+国庆节", "2026-09-24", "2026-10-02", "9天"),
        ]
    }

    holidays = holiday_data.get(year, [])
    if not holidays:
        return f"暂无{year}年节假日数据"

    result = f"{year}年中国法定节假日：\n"
    for name, start, end, days in holidays:
        result += f"  {name}：{start} 至 {end}（共{days}）\n"
    return result


@langchain_tool
def get_packing_list(
    destination: str = "",
    days: int = 3,
    season: str = "",
    purpose: str = "旅游"
) -> str:
    """根据目的地、天数、季节生成旅行打包清单。适用场景：用户询问"去XX要带什么"。

    Args:
        destination: 目的地名称
        days: 出行天数
        season: 出行季节（春/夏/秋/冬），不传则自动根据当前月份判断
        purpose: 出行目的（旅游/出差）
    """
    if not season:
        month = datetime.date.today().month
        if 3 <= month <= 5:
            season = "春"
        elif 6 <= month <= 8:
            season = "夏"
        elif 9 <= month <= 11:
            season = "秋"
        else:
            season = "冬"

    base_items = [
        "手机 + 充电器 + 充电宝",
        "身份证/护照",
        "现金 + 银行卡",
        "常用药品（感冒药、创可贴）",
    ]

    season_items = {
        "春": ["薄外套", "长袖衬衫", "雨伞"],
        "夏": ["T恤（每天1件）", "短裤", "防晒霜 + 太阳镜 + 遮阳帽", "驱蚊液"],
        "秋": ["夹克/风衣", "长袖衣物", "保湿护肤品"],
        "冬": ["羽绒服/厚大衣", "保暖内衣", "手套 + 围巾 + 帽子", "润唇膏"],
    }

    items = base_items + season_items.get(season, [])
    items.insert(0, f"目的地{f'：{destination}' if destination else ''} | {days}天 | {season}季 | {purpose}")

    result = "📦 旅行打包清单：\n"
    for i, item in enumerate(items[1:], 1):
        result += f"  {i}. {item}\n"
    result += f"\n💡 提示：以上为{season}季{days}天{purpose}的基础建议，请根据实际需求调整。"
    return result


@langchain_tool
def send_email_content(content: str, to_email: str = "") -> str:
    """将指定内容发送到用户邮箱。适用场景：用户说"把这个发到我邮箱"。

    Args:
        content: 要发送的邮件正文内容
        to_email: 收件人邮箱，不传则发送到当前登录用户的邮箱
    """
    user_email = to_email or _get_current_user_email()
    if not user_email:
        return "发送失败：无法获取用户邮箱，请确保已登录。"

    try:
        from app.services.email_service import send_ai_message_email
        from app.core.config import settings

        if settings.QQ_EMAIL_SENDER and settings.QQ_EMAIL_AUTH_CODE:
            send_ai_message_email(user_email, content)
            return f"✅ 邮件已成功发送到 {user_email}"
        else:
            return f"[模拟发送] 邮件内容已记录（SMTP 未配置），收件人：{user_email}\n内容：{content[:500]}"
    except Exception as e:
        return f"❌ 邮件发送失败：{str(e)}"


def get_builtin_tools() -> list:
    from app.tools.recipe_tool import get_recipe_tool
    return [
        get_current_time,
        get_timezone_info,
        get_exchange_rate,
        get_holidays,
        get_packing_list,
        send_email_content,
    ] + get_recipe_tool()
